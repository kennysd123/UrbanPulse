import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { RepositorioAgendaPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { operacionRevisionBloquesPiloto } from "../../src/recursos/presentacion/openapi-revision-bloques-piloto.js";
import { sembrarEntornoFuncionalDemo } from "../../src/sembrar-entorno-funcional-demo.js";
import { RepositorioSolicitudesEventoSql } from "../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { ServicioIdentidadDemo } from "../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioIdentidadDemoSql } from "../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

test("Entorno integrado: corte único, titulares separados y revisión RF09-D sin interferir con A", async t => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-integrado-test-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const ruta = join(dir, "verificacion.sqlite");
  const fecha = "2026-12-10";
  const { escenarioA: a, escenarioB: b, fechas, unidades } = await sembrarEntornoFuncionalDemo(ruta, fecha);
  const huella = () => createHash("sha256").update(readFileSync(ruta)).digest("hex");
  const previa = huella();
  await assert.rejects(sembrarEntornoFuncionalDemo(ruta, fecha), /ya existe/);
  assert.equal(huella(), previa);
  const db = new DatabaseSync(ruta);
  db.exec("PRAGMA foreign_keys = ON");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("SELECT count(*) AS n FROM demo_cortes_sinteticos_cancha WHERE activo = 1").get()?.n, 1);
  assert.equal(db.prepare("SELECT count(DISTINCT categoria) AS n FROM demo_establecimientos WHERE estado_publicacion = 'publicado'").get()?.n, 4);
  assert.equal(db.prepare("SELECT count(*) AS n FROM demo_rf09d_revision_vigente").get()?.n, 4);
  const perfil = componerRegistroPrivadoDemo(db, true);
  const operador = Symbol("operador de prueba");
  const identidad = new ServicioIdentidadDemo(new RepositorioIdentidadDemoSql(db), operador);
  const primero = perfil.emitir("propietario");
  const segundo = identidad.emitir(operador, a.propietarioId);
  const cliente = perfil.emitir("cliente");
  assert.equal(primero.estado, "emitida");
  assert.equal(segundo.estado, "emitida");
  assert.equal(cliente.estado, "emitida");
  const autonomas = new RepositorioSolicitudesEventoSql(db);
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: autonomas, lecturaIndividual: autonomas,
    registroEstablecimiento: perfil.controlador,
    recursosPropios: perfil.recursosPropios(), configuracionTemporal: perfil.configuracionTemporal(),
    revisionBloques: perfil.revisionBloques(), solicitudesContextuales: perfil.solicitudesContextuales(),
    disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(db, undefined, undefined, true)),
    agendaCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioAgendaPublicaCanchaSql(db, undefined, true), "agenda"),
  });
  const { url } = await servidor.iniciar();
  try {
    const http = async (
      path: string, status = 200, token?: string, body?: unknown, method = body ? "POST" : "GET",
    ) => {
      const headers = new Headers();
      if (token) headers.set("Authorization", `Bearer ${token}`);
      if (body) headers.set("Content-Type", "application/json");
      const res = await fetch(url + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      assert.equal(res.status, status, path);
      return await res.json() as {
        bloques: { estado: string; fin: { fecha: { dia: number } } }[];
        estadoConfiguracion: string; revisionConfiguracion: string; cambioAplicado: boolean;
        resumen: { totalBloquesConfigurados: number }; error: string;
        establecimientoId: string; estadoPublicacion: string;
        recurso: { recursoId: string }; solicitudes: { solicitudId: string }[];
      };
    };

    const publicaA = `/api/v1/demo/canchas/${a.recursoId}`;
    const publicaB = `/api/v1/demo/canchas/${b.recurso}`;
    const establecimientos = "/api/v1/propietario/establecimientos";
    const recursosB = `${establecimientos}/${b.establecimiento}/recursos`;
    const privadaB = `${recursosB}/${b.recurso}`;
    const bloquesB = `${privadaB}/bloques?fecha=${fecha}`;
    const escrituraB = `${privadaB}/revisiones-bloques`;
    const agendaA = (dia = fecha) => http(`${publicaA}/agenda?fecha=${dia}`);
    const agendaB = () => http(`${publicaB}/agenda?fecha=${fecha}`);
    const sinReloj = ({ consultadaEn, ...configuracion }: Record<string, unknown>) => configuracion;
    const antes = await agendaA();
    assert.deepEqual(antes.bloques.map((bloque: { estado: string }) => bloque.estado),
      ["impedido", "libre", "reservado", "bloqueado", "impedido", "indeterminado"]);
    assert.equal(antes.bloques.at(-1)?.fin.fecha.dia, 11);
    const vacia = await agendaA(fechas.sinBloques);
    assert.equal(vacia.estadoConfiguracion, "acreditada");
    assert.deepEqual(vacia.bloques, []);
    assert.equal((await agendaA(fechas.sinRevision)).estadoConfiguracion, "no-determinable");
    const r2 = await http(`${publicaA}/disponibilidad?fecha=${fecha}`);
    assert.equal(r2.resumen.totalBloquesConfigurados, 6);
    assert.equal("consultadaEn" in r2, false);

    await http(establecimientos, 401);
    await http(establecimientos, 200, primero.credencial);
    const nuevoBorrador = await http(establecimientos, 201, primero.credencial, {
      nombrePublico: "Cancha de verificación integrada", categoria: "cancha",
      ubicacion: { distrito: "ayacucho", direccionCivil: "Dirección sintética de verificación" },
    });
    assert.equal(nuevoBorrador.estadoPublicacion, "borrador");
    await http(`${establecimientos}/${nuevoBorrador.establecimientoId}`, 200, primero.credencial);
    const borrador = `${establecimientos}/demo-est-borrador-01`;
    await http(borrador, 200, primero.credencial);
    await http(borrador, 404, segundo.credencial);
    await http(borrador, 200, primero.credencial, { nombrePublico: "Borrador de verificación integrada" }, "PATCH");
    await http(recursosB, 200, primero.credencial);
    await http(recursosB, 404, segundo.credencial);
    await http(`${establecimientos}/${a.establecimientoId}/recursos`, 200, segundo.credencial);
    await http(`${establecimientos}/${b.establecimiento}/horarios-atencion`, 200, primero.credencial);
    const alta = await http(recursosB, 201, primero.credencial, { nombre: "Cancha auxiliar de verificación" });
    const nuevo = `${recursosB}/${alta.recurso.recursoId}`;
    await http(nuevo, 200, primero.credencial);
    await http(nuevo, 200, primero.credencial, { nombre: "Auxiliar verificada" }, "PATCH");
    await http(`${nuevo}/activar`, 200, primero.credencial, undefined, "POST");

    const bandeja = "/api/v1/propietario/solicitudes-evento";
    assert.deepEqual((await http(bandeja, 200, primero.credencial)).solicitudes.map(
      (s: { solicitudId: string }) => s.solicitudId), ["demo-integracion-contextual-salon"]);
    assert.deepEqual((await http(bandeja, 200, segundo.credencial)).solicitudes.map(
      (s: { solicitudId: string }) => s.solicitudId), ["demo-integracion-contextual-recreo"]);
    await http("/api/v1/solicitudes-evento/demo-integracion-autonoma-salon");
    const unidad = unidades[0];
    await http("/api/v1/demo/solicitudes-evento/contextuales", 201, cliente.credencial, {
      solicitudId: "verificacion-contextual-integrada", establecimientoId: unidad.establecimientoId,
      unidadId: unidad.unidadId, fechaEvento: fechas.fecha, cantidadPersonas: 15, serviciosSolicitados: [],
    });
    assert.equal((await http(bandeja, 200, primero.credencial)).solicitudes.length, 2);
    assert.equal((await http(bandeja, 200, segundo.credencial)).solicitudes.length, 1);

    const ejemplo = operacionRevisionBloquesPiloto.requestBody.content["application/json"].example;
    assert.equal((await http(bloquesB, 200, primero.credencial)).revisionConfiguracion, "r1");
    const escrita = await http(escrituraB, 201, primero.credencial, ejemplo);
    assert.equal(escrita.cambioAplicado, true);
    assert.equal((await http(bloquesB, 200, primero.credencial)).revisionConfiguracion, escrita.revisionConfiguracion);
    const nueva = await agendaB();
    assert.equal(nueva.estadoConfiguracion, "acreditada");
    assert.equal(nueva.revisionConfiguracion, escrita.revisionConfiguracion);
    assert.deepEqual(nueva.bloques.map((bloque: { estado: string }) => bloque.estado), Array(3).fill("indeterminado"));
    assert.equal((await http(escrituraB, 409, primero.credencial, ejemplo)).error, "revision_desactualizada");
    assert.deepEqual(sinReloj(await agendaA()), sinReloj(antes));
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    await servidor.detener();
    assert.equal(perfil.revocar(primero.credencialId), "revocada");
    assert.equal(identidad.revocar(operador, segundo.credencialId), "revocada");
    assert.equal(perfil.revocar(cliente.credencialId), "revocada");
    db.close();
  }
});
