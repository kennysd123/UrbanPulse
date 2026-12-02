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

function conectar(url: string, extraHeaders?: Record<string, string>): Promise<ClienteSocket> {
  return new Promise((resolve, reject) => {
    const cliente = crearClienteSocket(url, {
      path: "/socket.io",
      transports: ["websocket"],
      reconnection: false,
      timeout: 3000,
      ...(extraHeaders ? { extraHeaders } : {}),
    });
    cliente.once("connect", () => resolve(cliente));
    cliente.once("connect_error", (err) => {
      cliente.close();
      reject(err);
    });
  });
}

function emitirAck(cliente: ClienteSocket, evento: string, payload: unknown): Promise<RespuestaAckAgenda> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout ACK ${evento}`)), 3000);
    cliente.emit(evento, payload, (res: RespuestaAckAgenda) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

test("POST RF09-D real con fallo del emisor post-commit preserva HTTP 201, persistencia y lectura GET R3", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-rt-postcommit-"));
  const ruta = join(dir, "postcommit.sqlite");
  const fecha = "2026-12-10";
  const { escenarioB: b } = await sembrarEntornoFuncionalDemo(ruta, fecha);
  const db = new DatabaseSync(ruta);
  let servidor: ServidorDemoSolicitudesHttp | undefined;

  try {
    db.exec("PRAGMA foreign_keys = ON");
    const fallos: string[] = [];
    const adaptadorConFallo = new AdaptadorSocketAgendaPublica(
      { emitirAgendaCambiada: () => { throw new Error("Fallo simulado de transporte post-commit"); } },
      (msg) => fallos.push(msg),
    );
    const perfil = componerRegistroPrivadoDemo(db, true, adaptadorConFallo);
    const prop = perfil.emitir("propietario");
    assert.equal(prop.estado, "emitida");

    const autonomas = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorDemoSolicitudesHttp({
      registro: autonomas,
      lecturaIndividual: autonomas,
      registroEstablecimiento: perfil.controlador,
      recursosPropios: perfil.recursosPropios(),
      configuracionTemporal: perfil.configuracionTemporal(),
      revisionBloques: perfil.revisionBloques(),
      solicitudesContextuales: perfil.solicitudesContextuales(),
      disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioDisponibilidadPublicaCanchaSql(db, undefined, undefined, true),
      ),
      agendaCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioAgendaPublicaCanchaSql(db, undefined, true),
        "agenda",
      ),
    });

    const { url } = await servidor.iniciar(0);
    const postRes = await fetch(
      `${url}/api/v1/propietario/establecimientos/${b.establecimiento}/recursos/${b.recurso}/revisiones-bloques`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${prop.credencial}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          fecha,
          revisionEsperada: "r1",
          bloques: [{ inicio: { fecha, hora: "08:00" }, fin: { fecha, hora: "09:30" } }],
        }),
      },
    );
    const postJson = await postRes.json() as Record<string, unknown>;
    assert.equal(postRes.status, 201);
    assert.equal(postJson.cambioAplicado, true);
    assert.equal(fallos.length, 1);

    const getRes = await fetch(`${url}/api/v1/demo/canchas/${b.recurso}/agenda?fecha=${fecha}`);
    const getJson = await getRes.json() as Record<string, unknown>;
    assert.equal(getRes.status, 200);
    assert.equal(getJson.revisionConfiguracion, postJson.revisionConfiguracion);
  } finally {
    if (servidor) await servidor.detener();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Límites operativos Socket.IO: origen, frecuencia, tamaño, conexiones máximas y limpieza", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-rt-limites-"));
  const ruta = join(dir, "limites.sqlite");
  const fecha = "2026-12-10";
  const { escenarioB: b } = await sembrarEntornoFuncionalDemo(ruta, fecha);
  const db = new DatabaseSync(ruta);
  let servidor: ServidorDemoSolicitudesHttp | undefined;
  let socketAgenda: ServidorSocketAgendaPublica | undefined;
  const clientes: ClienteSocket[] = [];
  const origenPermitido = "http://127.0.0.1:5187";

  try {
    db.exec("PRAGMA foreign_keys = ON");
    const autonomas = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorDemoSolicitudesHttp({
      registro: autonomas,
      lecturaIndividual: autonomas,
      alDetener: async () => { await socketAgenda?.cerrar(); },
    });
    socketAgenda = new ServidorSocketAgendaPublica(servidor.obtenerServidorHttp(), db, {
      origenesPermitidos: [origenPermitido],
    });
    const { url } = await servidor.iniciar(0);

    // 1. Origen no autorizado
    await assert.rejects(
      conectar(url, { origin: "http://origen-no-autorizado.local" }),
    );

    // 2. Límite de frecuencia (30 solicitudes / 10 s)
    const cFreq = await conectar(url, { origin: origenPermitido });
    clientes.push(cFreq);
    for (let i = 0; i < 30; i += 1) {
      const ack = await emitirAck(cFreq, "agenda.desuscribir", { recursoId: b.recurso });
      assert.equal(ack.ok, true);
    }
    const ack31 = await emitirAck(cFreq, "agenda.desuscribir", { recursoId: b.recurso });
    assert.deepEqual(ack31, { ok: false, codigo: "frecuencia_excedida" });

    // 3. Tamaño máximo de mensaje (4096 bytes)
    const cBig = await conectar(url, { origin: origenPermitido });
    clientes.push(cBig);
    const desconectadoPorTamano = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 1500);
      cBig.once("disconnect", () => { clearTimeout(timer); resolve(true); });
      cBig.emit("agenda.suscribir", { recursoId: "a".repeat(5000) });
    });
    assert.equal(desconectadoPorTamano, true);

    // 4. Límite de 100 conexiones simultáneas (cFreq ocupa 1 -> 99 más = 100; 101ª rechazada)
    const lote = Array.from({ length: 99 }, () => conectar(url, { origin: origenPermitido }));
    const conectadas = await Promise.all(lote);
    clientes.push(...conectadas);
    await assert.rejects(conectar(url, { origin: origenPermitido }));

    // 5. Limpieza de conexiones y salas tras desconectar
    for (const c of clientes) c.disconnect();
    clientes.length = 0;
    await new Promise(r => setTimeout(r, 150));

    const cPost = await conectar(url, { origin: origenPermitido });
    clientes.push(cPost);
    const ackPost = await emitirAck(cPost, "agenda.suscribir", { recursoId: b.recurso });
    assert.deepEqual(ackPost, { ok: true, recursoId: b.recurso });
  } finally {
    for (const c of clientes) c.disconnect();
    if (servidor) await servidor.detener();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
