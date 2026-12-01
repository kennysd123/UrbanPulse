import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { io as crearClienteSocket, type Socket as ClienteSocket } from "socket.io-client";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { AdaptadorSocketAgendaPublica } from "../../src/disponibilidad/infraestructura/adaptador-socket-agenda-publica.js";
import { RepositorioAgendaPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import {
  ServidorSocketAgendaPublica, type RespuestaAckAgenda,
} from "../../src/disponibilidad/infraestructura/servidor-socket-agenda-publica.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { sembrarEntornoFuncionalDemo } from "../../src/sembrar-entorno-funcional-demo.js";
import { RepositorioSolicitudesEventoSql } from "../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";

function conectarCliente(url: string): Promise<ClienteSocket> {
  return new Promise((resolve, reject) => {
    const cliente = crearClienteSocket(url, {
      path: "/socket.io",
      transports: ["websocket"],
      reconnection: false,
      timeout: 3000,
    });
    cliente.once("connect", () => resolve(cliente));
    cliente.once("connect_error", reject);
  });
}

function emitirAck(cliente: ClienteSocket, evento: string, payload: unknown): Promise<RespuestaAckAgenda> {
  return new Promise((resolve) => {
    cliente.emit(evento, payload, (res: RespuestaAckAgenda) => resolve(res));
  });
}

test("Notificaciones en tiempo real de agenda: elegibilidad, ACK, límites, post-commit y recuperación REST", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-rt-test-"));
  const ruta = join(dir, "piloto-rt.sqlite");
  const fecha = "2026-12-10";
  const { escenarioA: a, escenarioB: b } = await sembrarEntornoFuncionalDemo(ruta, fecha);

  const db = new DatabaseSync(ruta);
  const clientes: ClienteSocket[] = [];
  let servidor: ServidorDemoSolicitudesHttp | undefined;
  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.prepare(`
      INSERT INTO demo_recursos_establecimiento
        (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo)
      VALUES ('demo-rec-inactiva', ?, 'Cancha Inactiva', 'gras_sintetico', 0)
    `).run(b.establecimiento);

    const perfil = componerRegistroPrivadoDemo(db, true);
    const prop = perfil.emitir("propietario");
    assert.equal(prop.estado, "emitida");
    const token = prop.credencial;

    let socketAgenda: ServidorSocketAgendaPublica | undefined;
    let adaptador: AdaptadorSocketAgendaPublica | undefined;
    const notificador = {
      notificarCambio: (cambio: { recursoId: string; fechas: readonly string[] }) => adaptador?.notificarCambio(cambio),
    };

    const perfilRt = componerRegistroPrivadoDemo(db, true, notificador);
    const autonomas = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorDemoSolicitudesHttp({
      registro: autonomas,
      lecturaIndividual: autonomas,
      registroEstablecimiento: perfilRt.controlador,
      recursosPropios: perfilRt.recursosPropios(),
      configuracionTemporal: perfilRt.configuracionTemporal(),
      revisionBloques: perfilRt.revisionBloques(),
      solicitudesContextuales: perfilRt.solicitudesContextuales(),
      disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioDisponibilidadPublicaCanchaSql(db, undefined, undefined, true),
      ),
      agendaCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioAgendaPublicaCanchaSql(db, undefined, true),
        "agenda",
      ),
      alDetener: async () => { await socketAgenda?.cerrar(); },
    });
    socketAgenda = new ServidorSocketAgendaPublica(servidor.obtenerServidorHttp(), db, {
      maxSuscripcionesPorSocket: 2,
    });
    adaptador = new AdaptadorSocketAgendaPublica(socketAgenda);

    const { url } = await servidor.iniciar();

    const http = async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
      const res = await fetch(`${url}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, data: await res.json() as Record<string, unknown> };
    };

    const c1 = await conectarCliente(url);
    const c2 = await conectarCliente(url);
    clientes.push(c1, c2);

    // 1. Elegibilidad pública, payload inválido, idempotencia y límite
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", null), { ok: false, codigo: "payload_invalido" });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: "../invalido" }), { ok: false, codigo: "payload_invalido" });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: "no-existe" }), { ok: false, codigo: "recurso_no_suscribible" });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: "demo-rec-inactiva" }), { ok: false, codigo: "recurso_no_suscribible" });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: "demo-rec-salon-01-a" }), { ok: false, codigo: "recurso_no_suscribible" });

    // Suscripción válida + duplicada idempotente (no consume cupo del límite 2)
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: b.recurso }), { ok: true, recursoId: b.recurso });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: b.recurso }), { ok: true, recursoId: b.recurso });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: a.recursoId }), { ok: true, recursoId: a.recursoId });
    assert.deepEqual(await emitirAck(c1, "agenda.suscribir", { recursoId: a.vecinoId }), { ok: false, codigo: "limite_suscripciones" });

    // Desuscripción idempotente y aislamiento entre salas
    assert.deepEqual(await emitirAck(c1, "agenda.desuscribir", { recursoId: a.recursoId }), { ok: true, recursoId: a.recursoId });
    assert.deepEqual(await emitirAck(c1, "agenda.desuscribir", { recursoId: a.recursoId }), { ok: true, recursoId: a.recursoId });
    assert.deepEqual(await emitirAck(c2, "agenda.suscribir", { recursoId: a.recursoId }), { ok: true, recursoId: a.recursoId });

    const recibidosC1: Array<Record<string, unknown>> = [];
    const recibidosC2: Array<Record<string, unknown>> = [];
    c1.on("agenda.cambiada", (ev: Record<string, unknown>) => recibidosC1.push(ev));
    c2.on("agenda.cambiada", (ev: Record<string, unknown>) => recibidosC2.push(ev));

    // 2. Mutación RF09-D válida con bloque nocturno (23:00 a 01:00 del día siguiente)
    const eventoPromesa = new Promise<Record<string, unknown>>((resolve) => {
      c1.once("agenda.cambiada", resolve);
    });
    const bloquesNocturnos = [
      { inicio: { fecha, hora: "08:00" }, fin: { fecha, hora: "09:00" } },
      { inicio: { fecha, hora: "23:00" }, fin: { fecha: "2026-12-11", hora: "01:00" } },
    ];
    const post201 = await http(
      `/api/v1/propietario/establecimientos/${b.establecimiento}/recursos/${b.recurso}/revisiones-bloques`,
      { fecha, revisionEsperada: "r1", bloques: bloquesNocturnos },
    );
    assert.equal(post201.status, 201);
    assert.equal(post201.data.cambioAplicado, true);
    const rev2 = String(post201.data.revisionConfiguracion);

    const ev = await eventoPromesa;
    assert.deepEqual(Object.keys(ev).sort(), ["eventoId", "fechas", "recursoId"]);
    assert.equal(ev.recursoId, b.recurso);
    assert.deepEqual(ev.fechas, [fecha]); // Nocturno no invalida 2026-12-11
    assert.equal(recibidosC2.length, 0); // Aislamiento entre salas

    // Lectura inmediata en R3 refleja rev2
    const r3 = await http(`/api/v1/demo/canchas/${b.recurso}/agenda?fecha=${fecha}`, undefined, "GET");
    assert.equal(r3.status, 200);
    assert.equal(r3.data.revisionConfiguracion, rev2);

    // 3. No emisión ante cambioAplicado: false (200) ni ante 409
    const post200 = await http(
      `/api/v1/propietario/establecimientos/${b.establecimiento}/recursos/${b.recurso}/revisiones-bloques`,
      { fecha, revisionEsperada: rev2, bloques: bloquesNocturnos },
    );
    assert.equal(post200.status, 200);
    assert.equal(post200.data.cambioAplicado, false);

    const post409 = await http(
      `/api/v1/propietario/establecimientos/${b.establecimiento}/recursos/${b.recurso}/revisiones-bloques`,
      { fecha, revisionEsperada: "r1", bloques: bloquesNocturnos },
    );
    assert.equal(post409.status, 409);

    // Rollback simulado (503) mediante trigger SQLite temporal: no debe emitir evento
    db.exec(`
      CREATE TEMP TRIGGER test_fallo_commit_rt
      BEFORE INSERT ON demo_testigos_configuracion_sinteticos
      BEGIN
        SELECT RAISE(ABORT, 'fallo_rollback_simulado');
      END;
    `);
    const post503 = await http(
      `/api/v1/propietario/establecimientos/${b.establecimiento}/recursos/${b.recurso}/revisiones-bloques`,
      {
        fecha,
        revisionEsperada: rev2,
        bloques: [{ inicio: { fecha, hora: "07:00" }, fin: { fecha, hora: "08:00" } }],
      },
    );
    assert.equal(post503.status, 503);
    db.exec("DROP TRIGGER test_fallo_commit_rt");

    await new Promise(r => setTimeout(r, 80));
    assert.equal(recibidosC1.length, 1);

    // 4. Desconexión limpia y reconexión + recuperación REST
    c1.disconnect();
    const c1Re = await conectarCliente(url);
    clientes.push(c1Re);
    assert.deepEqual(await emitirAck(c1Re, "agenda.suscribir", { recursoId: b.recurso }), { ok: true, recursoId: b.recurso });
    const r3Recuperado = await http(`/api/v1/demo/canchas/${b.recurso}/agenda?fecha=${fecha}`, undefined, "GET");
    assert.equal(r3Recuperado.status, 200);
    assert.equal(r3Recuperado.data.revisionConfiguracion, rev2);
  } finally {
    for (const c of clientes) c.disconnect();
    if (servidor) await servidor.detener();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Adaptador Socket.IO: fallo post-commit no revierte persistencia y perfil deshabilitado preserva REST", async () => {
  const fallos: string[] = [];
  const adaptadorFallo = new AdaptadorSocketAgendaPublica(
    { emitirAgendaCambiada: () => { throw new Error("Fallo simulado de transporte"); } },
    (msg) => fallos.push(msg),
  );
  adaptadorFallo.notificarCambio({ recursoId: "demo-rec-cancha-01-a", fechas: ["2026-12-10"] });
  assert.equal(fallos.length, 1);
  assert.match(fallos[0], /Error al emitir notificación/);

  // Perfil deshabilitado: servidor REST sin Socket.IO responde 200 en R3
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-rt-off-"));
  const ruta = join(dir, "sin-rt.sqlite");
  const { escenarioB: b } = await sembrarEntornoFuncionalDemo(ruta, "2026-12-10");
  const db = new DatabaseSync(ruta);
  let servidor: ServidorDemoSolicitudesHttp | undefined;
  try {
    const autonomas = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorDemoSolicitudesHttp({
      registro: autonomas,
      lecturaIndividual: autonomas,
      agendaCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioAgendaPublicaCanchaSql(db, undefined, true),
        "agenda",
      ),
    });
    const { url } = await servidor.iniciar();
    const res = await fetch(`${url}/api/v1/demo/canchas/${b.recurso}/agenda?fecha=2026-12-10`);
    assert.equal(res.status, 200);
  } finally {
    if (servidor) await servidor.detener();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
