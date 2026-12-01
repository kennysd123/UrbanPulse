import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { Worker } from "node:worker_threads";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { RepositorioAgendaPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { SembradorDatosSinteticos } from "../../src/establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { sembrarRevisionBloquesPiloto, type EscenarioRF09D } from "../../src/recursos/infraestructura/sembrar-revision-bloques-piloto-demo.js";
import { RUTA_REVISION_BLOQUES } from "../../src/recursos/presentacion/controlador-revision-bloques-piloto.js";
import { operacionRevisionBloquesPiloto } from "../../src/recursos/presentacion/openapi-revision-bloques-piloto.js";
import { ServidorDemoSolicitudesHttp } from "../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { ServicioIdentidadDemo } from "../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioIdentidadDemoSql } from "../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

const fecha = "2026-12-10";
const recurso = "demo-rec-cancha-01-a";
const ficha = "demo-est-cancha-01";
const privada = `/api/v1/propietario/establecimientos/${ficha}/recursos/${recurso}`;
const publica = `/api/v1/demo/canchas/${recurso}`;
const post = `${privada}/revisiones-bloques`;
const get = `${privada}/bloques?fecha=${fecha}`;
const agenda = `${publica}/agenda?fecha=${fecha}`;
const cuerpo = operacionRevisionBloquesPiloto.requestBody.content["application/json"].example;

function sembrar(t: TestContext, escenario: EscenarioRF09D = "ausencia") {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-rf09d-test-"));
  const ruta = join(dir, "piloto.sqlite");
  new SembradorDatosSinteticos().sembrarRutaNueva(ruta);
  const db = new DatabaseSync(ruta);
  db.exec("PRAGMA journal_mode = WAL");
  sembrarRevisionBloquesPiloto(db, fecha, escenario);
  const perfil = componerRegistroPrivadoDemo(db, true);
  const emitida = perfil.emitir("propietario");
  assert.equal(emitida.estado, "emitida");
  return { db, ruta, perfil, credencial: emitida.credencial, cerrar: () => {
    perfil.revocar(emitida.credencialId);
    db.close();
    rmSync(dir, { recursive: true });
  } };
}

async function montar(t: TestContext, escenario: EscenarioRF09D = "ausencia") {
  const datos = sembrar(t, escenario);
  const { db, perfil, credencial } = datos;
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { throw new Error("Escritura ajena al piloto"); } },
    recursosPropios: perfil.recursosPropios(), configuracionTemporal: perfil.configuracionTemporal(),
    revisionBloques: perfil.revisionBloques(),
    disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(db, undefined, undefined, true)),
    agendaCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioAgendaPublicaCanchaSql(db, undefined, true), "agenda"),
  });
  const { url } = await servidor.iniciar();
  t.after(async () => { await servidor.detener(); datos.cerrar(); });
  const peticion = (ruta: string, metodo = "GET", dato?: unknown, token: string | null = credencial) => fetch(url + ruta, {
    method: metodo,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(dato ? { "Content-Type": "application/json" } : {}) },
    ...(dato ? { body: JSON.stringify(dato) } : {}),
  });
  return { ...datos, peticion };
}

async function respuesta(res: Response, status: number) {
  const cuerpo = await res.json();
  assert.equal(res.status, status, JSON.stringify(cuerpo));
  if (res.headers.has("cache-control")) assert.equal(res.headers.get("cache-control"), "no-store");
  return cuerpo as {
    revisionConfiguracion: string; cambioAplicado: boolean; estadoConfiguracion: string; resumen?: unknown;
    bloques: { inicio: unknown; fin: { fecha: { dia: number } }; estado: string }[];
    error: string; paths: Record<string, { post: unknown }>;
  };
}

function estadoPersistido(db: DatabaseSync) {
  return JSON.stringify([
    "demo_configuraciones_cancha", "demo_bloques_configurados_cancha", "demo_rf09d_revision_vigente",
    "demo_testigos_configuracion_sinteticos", "demo_concesiones_sinteticas_cancha", "demo_versiones_corte_sintetico_cancha",
    "demo_coberturas_ocupacion_sinteticas_cancha", "demo_agenda_espacial_sintetica_r3",
  ].map(tabla => db.prepare(`SELECT * FROM ${tabla} ORDER BY rowid`).all()));
}

test("RF09-D: GET → POST → RF09-C, R2 y R3, con historial y testigo exacto", async t => {
  const { db, peticion } = await montar(t);
  const inicial = await respuesta(await peticion(get), 200);
  assert.equal(inicial.revisionConfiguracion, "r1");
  const versionAnterior = db.prepare(`
    SELECT * FROM demo_versiones_corte_sintetico_cancha WHERE fuente_id NOT LIKE 'configuracion-rf09d:%' ORDER BY fuente_id
  `);
  const independientes = versionAnterior.all();
  const mutacion = await respuesta(await peticion(post, "POST", cuerpo), 201);
  assert.equal(mutacion.cambioAplicado, true);
  assert.notEqual(mutacion.revisionConfiguracion, "r1");
  const privadaNueva = await respuesta(await peticion(get), 200);
  assert.equal(privadaNueva.revisionConfiguracion, mutacion.revisionConfiguracion);
  assert.deepEqual(privadaNueva.bloques.map((b: { inicio: unknown; fin: unknown }) => ({ inicio: b.inicio, fin: b.fin })), cuerpo.bloques);
  const publicaNueva = await respuesta(await peticion(agenda, "GET", undefined, null), 200);
  assert.equal(publicaNueva.estadoConfiguracion, "acreditada");
  assert.equal(publicaNueva.revisionConfiguracion, mutacion.revisionConfiguracion);
  assert.deepEqual(publicaNueva.bloques.map((b: { estado: string }) => b.estado), Array(3).fill("indeterminado"));
  assert.equal(publicaNueva.bloques[2].fin.fecha.dia, 11);
  const r2 = await respuesta(await peticion(`${publica}/disponibilidad?fecha=${fecha}`), 200);
  assert.equal(r2.revisionConfiguracion, mutacion.revisionConfiguracion);
  assert.ok(r2.resumen);
  assert.equal("consultadaEn" in r2, false);
  const testigo = db.prepare(`
    SELECT t.revision, t.fuente_id, t.emisor_id, c.habilita_identidad, c.habilita_configuracion, c.habilita_inventario_bloques
    FROM demo_testigos_configuracion_sinteticos t JOIN demo_concesiones_sinteticas_cancha c USING (concesion_id)
    WHERE t.revision = ?
  `).get(mutacion.revisionConfiguracion);
  assert.equal(testigo?.emisor_id, "backend-sintetico-rf09d");
  assert.deepEqual([testigo?.habilita_identidad, testigo?.habilita_configuracion, testigo?.habilita_inventario_bloques], [0, 1, 1]);
  assert.deepEqual(versionAnterior.all(), independientes);
  assert.equal(db.prepare("SELECT count(*) AS n FROM demo_configuraciones_cancha WHERE fecha_inicio = ?").get(fecha)?.n, 2);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  const estable = estadoPersistido(db);
  assert.equal((await respuesta(await peticion(post, "POST", cuerpo), 409)).error, "revision_desactualizada");
  assert.equal((await respuesta(await peticion(post, "POST", { ...cuerpo, revisionEsperada: mutacion.revisionConfiguracion }), 200)).cambioAplicado, false);
  assert.equal(estadoPersistido(db), estable);

  const openapi = await respuesta(await peticion("/openapi.json"), 200);
  assert.deepEqual(openapi.paths[RUTA_REVISION_BLOQUES].post, operacionRevisionBloquesPiloto);
  assert.match(await (await peticion("/docs")).text(), /swagger-ui/);
  assert.match(await (await peticion("/docs/swagger-initializer.js")).text(), /persistAuthorization: false/);
});

for (const [escenario, status, error] of [
  ["temporal", 409, "compromiso_pertinente"], ["referencia", 409, "compromiso_pertinente"],
  ["espacial", 409, "compromiso_pertinente"], ["insuficiente", 409, "cobertura_insuficiente"],
  ["incoherente", 409, "fuente_incoherente"], ["fallo", 503, "escritura_no_confirmada"],
] as const) {
  test(`RF09-D: ${escenario} preserva el estado completo`, async t => {
    const { db, peticion } = await montar(t, escenario);
    const previo = estadoPersistido(db);
    assert.equal((await respuesta(await peticion(post, "POST", cuerpo), status)).error, error);
    assert.equal(estadoPersistido(db), previo);
    assert.equal((await respuesta(await peticion(get), 200)).revisionConfiguracion, "r1");
  });
}

test("RF09-D: titularidad, roles, credenciales, recurso elegible y validación civil", async t => {
  const { db, peticion, perfil } = await montar(t);
  db.exec(`INSERT INTO demo_usuarios VALUES ('segundo-propietario', 1);
    INSERT INTO demo_usuarios_roles VALUES ('segundo-propietario', 'propietario');
    INSERT INTO demo_establecimientos_titularidad VALUES ('demo-est-karaoke-01','segundo-propietario','fixture','fixture','fixture',0);`);
  const local = Symbol("operador");
  const identidad = new ServicioIdentidadDemo(new RepositorioIdentidadDemoSql(db), local);
  const ajena = identidad.emitir(local, "segundo-propietario");
  const cliente = perfil.emitir("cliente");
  const revocada = perfil.emitir("propietario");
  const expirada = new ServicioIdentidadDemo(new RepositorioIdentidadDemoSql(db), local, () => 1, 100).emitir(local, "segundo-propietario");
  assert.equal(ajena.estado, "emitida");
  assert.equal(cliente.estado, "emitida");
  assert.equal(revocada.estado, "emitida");
  assert.equal(expirada.estado, "emitida");
  assert.equal(perfil.revocar(revocada.credencialId), "revocada");
  for (const token of [null, "invalida", revocada.credencial, expirada.credencial]) {
    await respuesta(await peticion(post, "POST", cuerpo, token), 401);
  }
  await respuesta(await peticion(post, "POST", cuerpo, cliente.credencial), 403);
  await respuesta(await peticion(post, "POST", cuerpo, ajena.credencial), 404);
  assert.equal((await peticion(post)).headers.get("allow"), "POST");
  const anterior = estadoPersistido(db);
  for (const invalido of [{ ...cuerpo, bloques: [] }, { ...cuerpo, titularId: "cliente" }, { ...cuerpo, fecha: "2026-02-29" },
    { ...cuerpo, bloques: [cuerpo.bloques[2], cuerpo.bloques[2]] },
    { ...cuerpo, bloques: [{ ...cuerpo.bloques[2], fin: { fecha, hora: "01:00" } }] }]) {
    await respuesta(await peticion(post, "POST", invalido), 400);
  }
  await respuesta(await peticion(post + "?x=1", "POST", cuerpo), 400);
  db.prepare("UPDATE demo_recursos_establecimiento SET activo=0 WHERE recurso_id=?").run(recurso);
  await respuesta(await peticion(post, "POST", cuerpo), 409);
  db.prepare("UPDATE demo_recursos_establecimiento SET activo=1 WHERE recurso_id=?").run(recurso);
  db.prepare("UPDATE demo_establecimientos SET estado_publicacion='retirado' WHERE establecimiento_id=?").run(ficha);
  await respuesta(await peticion(post, "POST", cuerpo), 409);
  assert.equal(estadoPersistido(db), anterior);
});

test("RF09-D: rechaza arrastres y admite adyacencia real", async t => {
  const { db, peticion } = await montar(t);
  const dia = "2026-12-09";
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, 'anterior')").run(recurso, dia);
  db.prepare("INSERT INTO demo_rf09d_revision_vigente VALUES (?, ?, 'anterior')").run(recurso, dia);
  db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, 'anterior', 'arrastre', 1380, ?, 5)").run(recurso, dia, fecha);
  assert.equal((await respuesta(await peticion(post, "POST", cuerpo), 409)).error, "solapamiento_configuracion");
  const adyacente = { ...cuerpo, bloques: [
    { inicio: { fecha, hora: "00:05" }, fin: { fecha, hora: "00:30" } },
    { inicio: { fecha, hora: "00:30" }, fin: { fecha, hora: "00:55" } },
    ...cuerpo.bloques.slice(1),
  ] };
  await respuesta(await peticion(post, "POST", adyacente), 201);
});

test("RF09-D: un inventario espacial incompleto o un manifiesto vencido impiden escribir", async t => {
  const { db, peticion } = await montar(t);
  const antes = estadoPersistido(db);
  db.exec("DELETE FROM demo_rf09d_espacio WHERE relacion = 'independiente'");
  assert.equal((await respuesta(await peticion(post, "POST", cuerpo), 409)).error, "fuente_incoherente");
  db.exec("UPDATE demo_rf09d_manifiesto SET vigente_desde = 0, vigente_hasta = 1");
  assert.equal((await respuesta(await peticion(post, "POST", cuerpo), 409)).error, "cobertura_insuficiente");
  assert.equal(estadoPersistido(db), antes);
});

test("RF09-D: testigo ausente o anterior, fuente ajena, concesión y corte incompatibles degradan R3", async t => {
  const alteraciones = [
    ["testigo ausente y anterior conservado", "DELETE FROM demo_testigos_configuracion_sinteticos WHERE revision = ?"],
    ["fuente no autorizada", "UPDATE demo_testigos_configuracion_sinteticos SET fuente_id = 'no-autorizada' WHERE revision = ?"],
    ["concesión fuera del ámbito", "UPDATE demo_concesiones_sinteticas_cancha SET ambito_fecha_fin='2026-12-10', ambito_fin_minuto=1 WHERE revision=?"],
    ["testigo sin vigencia", "UPDATE demo_testigos_configuracion_sinteticos SET vigencia_estado='retirado' WHERE revision=?"],
    ["corte incompatible", "UPDATE demo_versiones_corte_sintetico_cancha SET revision='incompatible' WHERE revision=?"],
  ] as const;
  for (const [nombre, sql] of alteraciones) {
    await t.test(nombre, async sub => {
      const { db, peticion } = await montar(sub);
      const { revisionConfiguracion: revision } = await respuesta(await peticion(post, "POST", cuerpo), 201);
      db.prepare(sql).run(revision);
      assert.equal((await respuesta(await peticion(agenda), 200)).estadoConfiguracion, "no-determinable");
      assert.equal((await respuesta(await peticion(get), 200)).revisionConfiguracion, revision);
    });
  }
});

test("RF09-D: dos conexiones concurren y el lector conserva una instantánea previa", async t => {
  const { db, ruta, credencial, cerrar } = sembrar(t);
  t.after(cerrar);
  const writer = `
    const { parentPort, workerData } = require('node:worker_threads');
    const { DatabaseSync } = require('node:sqlite');
    (async () => {
      const [{RevisarBloquesCanchaDemo}, {RepositorioRecursosPropiosDemoSql}, {RepositorioRevisionBloquesPilotoSql},
        {ServicioIdentidadDemo}, {RepositorioIdentidadDemoSql}] = await Promise.all(workerData.modulos.map(x=>import(x)));
      const db = new DatabaseSync(workerData.ruta);
      db.exec('PRAGMA busy_timeout=3000');
      const i = new ServicioIdentidadDemo(new RepositorioIdentidadDemoSql(db), Symbol());
      const caso = new RevisarBloquesCanchaDemo(new RepositorioRecursosPropiosDemoSql(db, () => i, true), new RepositorioRevisionBloquesPilotoSql(db));
      const marca = new Int32Array(workerData.barrera);
      Atomics.add(marca, 0, 1); Atomics.notify(marca, 0);
      Atomics.wait(marca, 1, 0, 5000);
      const r = caso.ejecutar(workerData.credencial, workerData.ficha, workerData.recurso, workerData.cuerpo);
      db.close(); Atomics.add(marca, 2, 1); Atomics.notify(marca, 2); parentPort.postMessage(r);
    })().catch(e=>{throw e});
  `;
  const barrera = new SharedArrayBuffer(12);
  const marca = new Int32Array(barrera);
  const modulos = [
    "recursos/aplicacion/revisar-bloques-cancha-demo.js", "recursos/infraestructura/repositorio-recursos-propios-demo-sql.js",
    "recursos/infraestructura/repositorio-revision-bloques-piloto-sql.js", "usuarios/aplicacion/servicio-identidad-demo.js",
    "usuarios/infraestructura/repositorio-identidad-demo-sql.js",
  ].map(p => new URL(`../../src/${p}`, import.meta.url).href);
  const resultados = [0, 1].map(() => new Promise<{ estado: string; dato?: { revisionConfiguracion: string } }>((resolve, reject) => {
    const w = new Worker(writer, { eval: true, workerData: { ruta, credencial, ficha, recurso, cuerpo, barrera, modulos } });
    w.once("message", resolve);
    w.once("error", reject);
  }));
  for (let n = 0; Atomics.load(marca, 0) < 2 && n < 250; n++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(Atomics.load(marca, 0), 2);
  const consulta = { anio: 2026, mes: 12, dia: 10 };
  const lector = new RepositorioAgendaPublicaCanchaSql(db, () => {
    Atomics.store(marca, 1, 1);
    Atomics.notify(marca, 1);
    // El segundo SELECT se ejecutará después de que al menos un escritor haya cerrado su transacción.
    Atomics.wait(marca, 2, 0, 3500);
    assert.ok(Atomics.load(marca, 2) >= 1);
  }, true);
  const antes = await lector.leer(recurso, consulta);
  assert.equal(antes.tipo, "cancha-publicada");
  assert.equal(antes.configuracion.tipo, "configuracion-registrada");
  assert.equal(antes.configuracion.revision, "r1");
  const final = await Promise.all(resultados);
  assert.deepEqual(final.map(r => r.estado).sort(), ["guardada", "revision_desactualizada"]);
  const despues = await new RepositorioAgendaPublicaCanchaSql(db, undefined, true).leer(recurso, consulta);
  assert.equal(despues.tipo, "cancha-publicada");
  assert.equal(despues.configuracion.tipo, "configuracion-registrada");
  assert.equal(despues.configuracion.revision, final.find(r => r.dato)?.dato?.revisionConfiguracion);
});
