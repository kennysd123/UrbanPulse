import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { abrirBaseHttps, MIGRACION_CF01, MIGRACIONES_HTTPS_V4 } from "../../src/piloto/infraestructura/base-https.js";
import { ErrorCf01 } from "../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { altaPrueba, componerCf01, hoy, operador, prepararCf01, propuesta } from "./fixtures/cf01.js";
import { canonizarPropuestaEspacial } from "../../src/recursos/aplicacion/configuracion-cf01.js";
import { huellaJson } from "../../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-cf01-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { ruta: join(dir, "piloto.sqlite"), dir };
}

const conflicto = (codigo: string) => (e: unknown) => e instanceof ErrorCf01 && e.estado === 409 && e.codigo === codigo;

test("CF01 v4→v5: conserva respaldo, restaura, rechaza esquema ajeno y no reutiliza OBS01", async t => {
  const { ruta, dir } = temporal(t);
  const respaldo = join(dir, "respaldo-v4.sqlite");
  const restaurada = join(dir, "restaurada.sqlite");
  let db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V4);
  const v4 = await prepararCf01(db);
  const antigua = v4.m04.emitir(operador, { instancia: v4.m04.identidad().instancia, entorno: "temporal-cf01",
    establecimientoId: v4.id, incluirNuevosRecursos: false, venceEn: hoy + 5000, alcanceTemporal: "todo-el-ambito-afectado",
    alcanceEspacial: "aislada", aislamiento: "fixture", evidenciaImportaciones: "ausentes", inventarioFuentes: "fixture", fuentesExternas: [] });
  await backup(db, respaldo);
  db.close();
  assert.throws(() => abrirBaseHttps(ruta, [...MIGRACIONES_HTTPS_V4, MIGRACION_CF01 + "SELECT * FROM no_existe;"]));
  db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V4);
  assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='cf01_espacio'").get(), undefined);
  db.close();
  db = abrirBaseHttps(ruta);
  try {
    const v5 = componerCf01(db);
    assert.equal(v5.m04.identidad().version, 5);
    assert.ok(v5.m04.identidad().escritores.some(escritor => escritor === "m04-ocupaciones"));
    assert.equal(v5.m04.permite(v4.id, hoy), false);
    assert.equal((v5.m04.consultar(operador, antigua) as { estado: string }).estado, "invalidada");
    assert.equal(v5.acceso.resolverPrincipal(v4.token).estado, "autenticado");
    assert.equal(v5.gestion.configuracion(v4.token, v4.id).cobertura, "indeterminada");
    assert.throws(() => v5.gestion.configurar(v4.token, v4.id, "sin-cobertura", propuesta), conflicto("compromisos_no_acreditados"));
    assert.equal(v5.espacio.revisiones(v4.id).length, 0);
    assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
  const repetida = abrirBaseHttps(ruta);
  assert.equal(repetida.prepare("PRAGMA user_version").get()?.user_version, 5);
  repetida.close();
  copyFileSync(respaldo, restaurada);
  db = abrirBaseHttps(restaurada, MIGRACIONES_HTTPS_V4);
  assert.equal(componerCf01(db).m04.permite(v4.id, hoy), true);
  db.exec("CREATE TABLE ajena(x)");
  db.close();
  assert.throws(() => abrirBaseHttps(restaurada), /Esquema v4/);
  const ajena = join(dir, "ajena.sqlite");
  new DatabaseSync(ajena).close();
  assert.throws(() => abrirBaseHttps(ajena), /ajena/);
});

test("CF01: acreditación, revisión espacial, ocupaciones, revocación, rollback y recuperación tras reinicio", async t => {
  const { ruta } = temporal(t);
  let db = abrirBaseHttps(ruta);
  let instante = hoy;
  const f = await prepararCf01(db, () => instante);
  assert.throws(() => f.autoridad.emitir("titular", f.evidencia), /autorizado/);
  assert.throws(() => f.autoridad.emitir(operador, { ...f.evidencia, fuentes: [] }), /inválida/);
  const permiso = f.autoridad.emitir(operador, f.evidencia);
  assert.throws(() => f.gestion.configurar(f.token, f.id, "otro-plano", { ...propuesta, asignaciones: propuesta.asignaciones.map(a =>
    a.recursoId === "A" ? { ...a, unidades: ["b"] } : a) }), conflicto("compromisos_no_acreditados"));
  const configurada = f.gestion.configurar(f.token, f.id, "plano-1", propuesta);
  assert.equal(configurada.estado, 201);
  assert.deepEqual(f.gestion.configurar(f.token, f.id, "plano-1", propuesta), configurada);
  assert.throws(() => f.gestion.configurar(f.token, f.id, "plano-otro", propuesta), conflicto("revision_desactualizada"));
  assert.throws(() => f.gestion.configuracion(undefined, f.id), (e: unknown) => e instanceof ErrorCf01 && e.estado === 401);
  db.exec(`CREATE TEMP TRIGGER fallo_ocupacion BEFORE INSERT ON cf01_idempotencia WHEN NEW.clave='fallo'
    BEGIN SELECT RAISE(ABORT,'fallo inducido'); END`);
  assert.throws(() => f.gestion.alta(f.token, f.id, "fallo", altaPrueba("D")), /fallo inducido/);
  for (const tabla of ["cf01_ocupaciones", "cf01_ocupacion_unidades"]) {
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM " + tabla).get()?.n, 0);
  }
  const alta = f.gestion.alta(f.token, f.id, "alta-1", altaPrueba("A"));
  assert.equal(alta.estado, 201);
  const { ocupacionId } = alta.dato as { ocupacionId: string };
  assert.throws(() => f.gestion.alta(f.token, f.id, "alta-1", altaPrueba("B")), conflicto("clave_idempotencia_reutilizada"));
  assert.throws(() => f.gestion.alta(f.token, f.id, "alta-2", altaPrueba("C")), conflicto("ocupacion_incompatible"));
  const externa = f.gestion.alta(f.token, f.id, "externa", { ...altaPrueba("B"), tipo: "compromiso_externo", categoria: undefined, canal: "telefono" });
  assert.equal((externa.dato as { tipo: string }).tipo, "compromiso_externo");
  assert.equal(f.gestion.revisar(f.token, f.id, ocupacionId, "revisa", { ...altaPrueba("A"),
    revisionEsperada: 1, motivo: "Corrección operativa" }).estado, 200);
  assert.equal(f.gestion.revocar(f.token, f.id, ocupacionId, "revoca", { revisionEsperada: 2, motivo: "Revisión de pruebas" }).estado, 200);
  f.autoridad.revocar(operador, permiso, "Fin del ensayo");
  assert.throws(() => f.gestion.alta(f.token, f.id, "sin-fuente", altaPrueba("D")), conflicto("compromisos_no_acreditados"));
  const lista = f.gestion.listar(f.token, f.id, altaPrueba("D").periodo, { cursor: 0, limite: 10 });
  assert.equal(lista.cobertura, "indeterminada");
  assert.equal(lista.ocupaciones.length, 4);
  db.close();

  db = abrirBaseHttps(ruta);
  try {
    const reinicio = componerCf01(db, () => instante);
    assert.deepEqual(reinicio.gestion.alta(f.token, f.id, "alta-1", altaPrueba("A")), alta);
    const segundo = { correo: "titular-nuevo-cf01@example.test", contrasena: randomBytes(24).toString("base64url") };
    await reinicio.acceso.aprovisionar(segundo, "propietario", "ensayo");
    const sesion = (await reinicio.acceso.iniciar(segundo))!;
    assert.throws(() => reinicio.gestion.alta(sesion.token, f.id, "alta-1", altaPrueba("D")),
      (e: unknown) => e instanceof ErrorCf01 && e.estado === 404);
    // Cambio de autoridad simulado únicamente en el fixture temporal.
    db.prepare("UPDATE establecimientos_titularidad SET titular_id=? WHERE establecimiento_id=?")
      .run(sesion.principal.usuarioId, f.id);
    assert.throws(() => reinicio.gestion.alta(f.token, f.id, "alta-1", altaPrueba("A")),
      (e: unknown) => e instanceof ErrorCf01 && e.estado === 404);
    reinicio.autoridad.emitir(operador, { ...f.evidencia, huellaPropuesta: undefined });
    assert.equal(reinicio.gestion.alta(sesion.token, f.id, "alta-1", altaPrueba("D")).estado, 201);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cf01_idempotencia WHERE clave='alta-1'").get()?.n, 2);
    instante += 3_600_001;
    assert.throws(() => reinicio.gestion.alta(f.token, f.id, "alta-1", altaPrueba("A")),
      (e: unknown) => e instanceof ErrorCf01 && e.estado === 401);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
});

type Intento = { recurso: string; clave: string; desde?: string; hasta?: string };
test("CF01: protege el corte espacial, conserva medianoche y vuelve a exigir la autoridad vigente", async t => {
  const { ruta } = temporal(t);
  const db = abrirBaseHttps(ruta);
  t.after(() => { if (db.isOpen) db.close(); });
  let instante = hoy;
  const f = await prepararCf01(db, () => instante);
  const autorizacion = f.autoridad.emitir(operador, f.evidencia);
  f.gestion.configurar(f.token, f.id, "plano-1", propuesta);
  const cruce = altaPrueba("A", "2033-01-02T23:40:00", "2033-01-03T00:20:00");
  const inicial = f.gestion.alta(f.token, f.id, "cruce", cruce);
  assert.equal(inicial.estado, 201);
  const guardada = inicial.dato as { ocupacionId: string };
  const plan2 = { revisionEsperada: 1, vigenciaDesde: "2033-01-03T00:00:00", altasUnidades: [],
    asignaciones: f.espacio.revisiones(f.id)[0].asignaciones };
  f.autoridad.emitir(operador, { ...f.evidencia, revisionEspacial: 2,
    huellaPropuesta: huellaJson(canonizarPropuestaEspacial(plan2)) });
  assert.throws(() => f.gestion.configurar(f.token, f.id, "plano-2", plan2), conflicto("ocupacion_incompatible"));
  f.gestion.revocar(f.token, f.id, guardada.ocupacionId, "revocacion", { revisionEsperada: 1, motivo: "Corrección de agenda" });
  assert.equal(f.gestion.configurar(f.token, f.id, "plano-2", plan2).estado, 200);
  assert.equal(f.espacio.revisiones(f.id).length, 2);
  assert.deepEqual(f.gestion.alta(f.token, f.id, "cruce", cruce), inicial);
  assert.throws(() => f.gestion.alta(f.token, f.id, "cruce-nuevo", cruce), conflicto("compromisos_no_acreditados"));
  const posterior = { ...altaPrueba("B", "2033-01-03T00:00:00", "2033-01-03T01:00:00"), revisionEspacialEsperada: 2 };
  instante = hoy + 700_001;
  assert.throws(() => f.gestion.alta(f.token, f.id, "reintento", posterior), conflicto("compromisos_no_acreditados"));
  f.autoridad.emitir(operador, { ...f.evidencia, huellaPropuesta: undefined, revisionEspacial: 2, venceEn: instante + 5000 });
  assert.equal(f.gestion.alta(f.token, f.id, "reintento", posterior).estado, 201);
  f.autoridad.revocar(operador, autorizacion, "cierre de cobertura histórica");
  assert.equal(f.gestion.listar(f.token, f.id, cruce.periodo, { cursor: 0, limite: 1 }).cursorSiguiente, "1");
  db.close();
});

type Respuesta = { estado: number; codigo?: string; dato?: unknown };
async function competidores(ruta: string, contexto: { id: string; token: string }, intentos: Intento[], espera = 2000) {
  const rutaProceso = fileURLToPath(new URL("./fixtures/proceso-cf01.js", import.meta.url));
  const procesos = intentos.map(() => fork(rutaProceso, [ruta, String(espera)], { stdio: ["ignore", "ignore", "ignore", "ipc"] }));
  const cierre = procesos.map(p => once(p, "exit"));
  try {
    const listos = await Promise.all(procesos.map(p => once(p, "message", { signal: AbortSignal.timeout(8000) })));
    assert.ok(listos.every(([m]) => m === "preparado"));
    assert.equal(new Set(procesos.map(p => p.pid)).size, intentos.length);
    const respuestas = procesos.map(p => once(p, "message", { signal: AbortSignal.timeout(8000) }));
    procesos.forEach((p, i) => p.send({ ...contexto, ...intentos[i] }));
    return (await Promise.all(respuestas)).map(([r]) => r as Respuesta);
  } finally {
    await Promise.all(procesos.map(async (p, i) => {
      if (p.connected) p.kill();
      await cierre[i];
    }));
  }
}

test("CF01 multiproceso: A/A, A/C, B/C, A/B, C/D, adyacencia, replay y contención", async t => {
  for (const [a, b, modo, esperado] of [
    ["A", "A", "total", [201, 409]], ["A", "C", "parcial", [201, 409]], ["B", "C", "contenido", [201, 409]],
    ["A", "B", "total", [201, 201]], ["C", "D", "total", [201, 201]], ["C", "C", "adyacente", [201, 201]],
    ["A", "A", "replay", [201, 201]], ["A", "B", "clave-colision", [201, 409]], ["D", "D", "bloqueo", [503, 503]],
  ] as const) {
    const { ruta } = temporal(t);
    const db = abrirBaseHttps(ruta);
    const f = await prepararCf01(db);
    f.autoridad.emitir(operador, f.evidencia);
    f.gestion.configurar(f.token, f.id, "plano", propuesta);
    const contexto = { id: f.id, token: f.token };
    if (modo === "bloqueo") db.exec("BEGIN IMMEDIATE");
    let resultados: Respuesta[];
    try {
      resultados = await competidores(ruta, contexto, [
        { recurso: a, clave: "primera", desde: "2033-01-02T09:00:00", hasta: "2033-01-02T10:00:00" },
        { recurso: b, clave: modo === "replay" || modo === "clave-colision" ? "primera" : "segunda",
          desde: modo === "adyacente" ? "2033-01-02T10:00:00" : modo === "total" || modo === "replay" ? "2033-01-02T09:00:00" : "2033-01-02T09:30:00",
          hasta: modo === "contenido" ? "2033-01-02T09:45:00" : modo === "total" || modo === "replay" ? "2033-01-02T10:00:00" : "2033-01-02T11:00:00" },
      ], modo === "bloqueo" ? 50 : 2000);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
      db.close();
    }
    const lector = new DatabaseSync(ruta, { readOnly: true });
    try {
      const registros = Number(lector.prepare("SELECT COUNT(*) AS n FROM cf01_ocupaciones").get()?.n);
      const miembros = Number(lector.prepare("SELECT COUNT(*) AS n FROM cf01_ocupacion_unidades").get()?.n);
      assert.deepEqual(resultados.map(r => r.estado).sort(), esperado, modo);
      const persistidas = modo === "bloqueo" ? 0 : esperado[1] === 409 || modo === "replay" ? 1 : 2;
      assert.equal(registros, persistidas, modo);
      assert.ok(miembros >= registros && miembros <= registros * 2, modo);
      assert.equal(lector.prepare("SELECT COUNT(*) AS n FROM cf01_idempotencia WHERE comando='alta'").get()?.n, registros);
      if (modo === "replay") assert.deepEqual(resultados[0].dato, resultados[1].dato);
      if (modo === "clave-colision") assert.ok(resultados.some(r => r.codigo === "clave_idempotencia_reutilizada"));
      if (modo === "bloqueo") assert.ok(resultados.every(r => r.codigo === "contencion_temporal"));
      if (esperado[1] === 409 && modo !== "clave-colision") assert.ok(resultados.some(r => r.codigo === "ocupacion_incompatible"));
      assert.deepEqual(lector.prepare("PRAGMA foreign_key_check").all(), []);
      t.diagnostic(`${a}/${b} ${modo}: ${resultados.map(r => r.estado).join("/")}, ${registros} ocupaciones, ${miembros} unidades`);
    } finally { lector.close(); }
  }
});
