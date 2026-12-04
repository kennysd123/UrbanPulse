import assert from "node:assert/strict";
import { copyFileSync, readFileSync, renameSync, rmSync, writeFileSync, constants } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { adquirirConjuntoEnsayo } from "../../src/reservas/aplicacion/adquirir-conjunto-ensayo.js";
import type { PeticionEnsayo } from "../../src/reservas/dominio/seleccion-gras-ensayo.js";
import { procesoEnsayo } from "./fixtures/control-procesos-ensayo.js";
import { autoridad, peticion, type Cancha } from "./fixtures/datos-ensayo-gras.js";
import { abrirArchivoEnsayo, crearArchivoEnsayo, publicarFixture, unidadSQLiteEnsayo, type ArchivoEnsayo } from "./fixtures/sqlite-ensayo-gras.js";

function nuevoEnsayo() {
  const archivo = crearArchivoEnsayo();
  const db = abrirArchivoEnsayo(archivo);
  try { for (const cancha of ["A", "B", "C", "D"] as const) publicarFixture(db, autoridad(cancha)); }
  finally { db.close(); }
  return archivo;
}
function limpiar({ directorio }: ArchivoEnsayo) {
  rmSync(directorio, { recursive: true, force: true, maxRetries: 5, retryDelay: 30 });
}
function leerEstado(archivo: ArchivoEnsayo) {
  const db = abrirArchivoEnsayo(archivo, true);
  try {
    const adquisiciones = db.prepare("SELECT id,actor,clave,inicio,fin,espacio FROM adquisicion ORDER BY id").all();
    const ocupaciones = db.prepare("SELECT adquisicion,unidad,inicio,fin FROM ocupacion ORDER BY adquisicion,unidad").all();
    let parciales = 0;
    let huerfanas = 0;
    for (const a of adquisiciones) {
      const esperadas: string[] = JSON.parse(String(a.espacio)).unidades;
      const filas = ocupaciones.filter(o => o.adquisicion === a.id);
      if (JSON.stringify(filas.map(f => f.unidad)) !== JSON.stringify(esperadas)
        || filas.some(f => f.inicio !== a.inicio || f.fin !== a.fin)) parciales++;
    }
    for (const o of ocupaciones) if (!adquisiciones.some(a => a.id === o.adquisicion)) huerfanas++;
    return { adquisiciones, ocupaciones, parciales, huerfanas };
  } finally { db.close(); }
}

async function competir(t: TestContext, caso: string, repeticion: number, primera: PeticionEnsayo, segunda: PeticionEnsayo,
  esperado: "incompatible" | "adquirida" | "indisponible" | "recuperada" | "colision") {
  const archivo = nuevoEnsayo();
  const agotado = esperado === "indisponible";
  const liderazgo = repeticion % 2 === 0 && !agotado ? 1 : 0;
  const p = [primera, segunda].map((solicitud, i) => procesoEnsayo({
    archivo, peticion: solicitud, controlarVentana: i === liderazgo, presupuestoMs: agotado ? 100 : 2000,
  }));
  try {
    await Promise.all(p.map(h => h.esperar("listo")));
    p.forEach(h => h.enviar("barrera"));
    await Promise.all(p.map(h => h.esperar("barrera")));
    const ganador = p[liderazgo];
    const competidor = p[1 - liderazgo];
    ganador.enviar("intentar");
    await ganador.esperar("escritura");
    competidor.enviar("intentar");
    const contencion = await competidor.esperar("contencion");
    if (agotado) await competidor.esperar("resultado");
    ganador.enviar("liberar");
    const resultados = await Promise.all(p.map(h => h.esperar("resultado")));
    const salidas = await Promise.all(p.map(h => h.salida));
    assert.deepEqual(salidas, [[0, null], [0, null]]);
    const persistido = leerEstado(archivo);
    const exitosFalsos = resultados.filter(({ resultado: r }) => (r.estado === "adquirida" || r.estado === "recuperada")
      && !persistido.adquisiciones.some(a => a.id === r.adquisicion.id)).length;
    t.diagnostic(JSON.stringify({
      caso, repeticion, liderazgo, verificador: { pid: process.pid, conexion: "tercera" }, contencion,
      ipc: p.map(h => h.trazas.map(m => m.tipo)), resultados, persistido, exitosFalsos,
    }));
    assert.notEqual(resultados[0].pid, resultados[1].pid);
    assert.deepEqual(resultados.map(r => r.resultado.estado).sort(), ["adquirida", esperado].sort());
    assert.ok(resultados[1 - liderazgo].bloqueos >= 1);
    if (agotado) {
      assert.equal(resultados[1 - liderazgo].resultado.estado, "indisponible");
      assert.match(resultados[1 - liderazgo].errorTecnico ?? "", /locked|busy/i);
    } else {
      assert.ok(resultados[1 - liderazgo].intentos >= 2);
    }
    assert.equal(persistido.adquisiciones.length, esperado === "adquirida" ? 2 : 1);
    assert.deepEqual([persistido.parciales, persistido.huerfanas, exitosFalsos], [0, 0, 0]);
  } finally {
    await Promise.all(p.map(h => h.cerrar()));
    limpiar(archivo);
  }
}

const competirCancha = (t: TestContext, nombre: string, a: Cancha, b: Cancha, inicio: number, longitud: number,
  esperado: "incompatible" | "adquirida", repeticion: number) =>
  competir(t, nombre, repeticion, peticion(a, 1, 3), peticion(b, inicio, longitud, "actor-2", "clave-2"), esperado);

test("calibración IPC y contención controlada con presupuesto normal de 2000 ms", { timeout: 30_000 },
  t => competirCancha(t, "calibracion", "A", "C", 1, 3, "incompatible", 1));

for (const [a, b] of [["A", "A"], ["A", "C"], ["B", "C"]] as const) {
  for (const [tipo, inicio, longitud] of [["parcial", 3, 3], ["contenida", 2, 1], ["total", 1, 3]] as const) {
    test(`${a}/${b} intersección ${tipo} · diez repeticiones`, async t => {
      for (let rep = 1; rep <= 10; rep++) {
        await competirCancha(t, a + "/" + b + "-" + tipo, a, b, inicio, longitud, "incompatible", rep);
      }
    });
  }
}

for (const [nombre, a, b, inicio] of [["A/B", "A", "B", 1], ["C/D", "C", "D", 1], ["adyacencia C/C", "C", "C", 4]] as const) {
  test(`${nombre} compatible · diez repeticiones`, async t => {
    for (let rep = 1; rep <= 10; rep++) {
      await competirCancha(t, nombre, a, b, inicio, 3, "adquirida", rep);
    }
  });
}

test("contención agotada es indisponibilidad técnica", { timeout: 30_000 },
  t => competir(t, "agotamiento", 1, peticion("C"), peticion("C", 0, 2, "actor-2"), "indisponible"));
test("dos procesos y misma clave equivalente", { timeout: 30_000 }, t => {
  const p = peticion("C");
  return competir(t, "misma-clave", 1, p, { ...p, bloques: [...p.bloques].reverse() }, "recuperada");
});
test("actores distintos con misma clave y recursos compatibles", { timeout: 30_000 },
  t => competir(t, "misma-clave-actores-distintos", 1, peticion("A"), peticion("B", 0, 2, "actor-2"), "adquirida"));

test("fallo anterior a adquirir, rollback de la primera unidad y rechazo de fixture inválido", async t => {
  const archivo = nuevoEnsayo();
  t.after(() => limpiar(archivo));
  const db = abrirArchivoEnsayo(archivo);
  try {
    const p = peticion("C");
    const error = () => { throw Error("Fallo inducido"); };
    for (const control of [{ antesDeAdquirir: error }, { alInsertarUnidad: error }]) {
      assert.equal((await adquirirConjuntoEnsayo(p, unidadSQLiteEnsayo(db, control))).estado, "indisponible");
      assert.deepEqual(leerEstado(archivo), { adquisiciones: [], ocupaciones: [], parciales: 0, huerfanas: 0 });
    }
    const a = autoridad("C");
    publicarFixture(db, { ...a, cobertura: undefined });
    assert.equal((await adquirirConjuntoEnsayo(p, unidadSQLiteEnsayo(db))).estado, "sin-acreditacion");
    assert.equal((await adquirirConjuntoEnsayo(peticion("desconocido"), unidadSQLiteEnsayo(db))).estado, "sin-acreditacion");
    assert.deepEqual(leerEstado(archivo), { adquisiciones: [], ocupaciones: [], parciales: 0, huerfanas: 0 });
    t.diagnostic("INYECCION_FALLOS: cero adquisiciones, ocupaciones, parciales y éxitos después de ambos abortos");
  } finally { db.close(); }
});

async function iniciarProceso(trabajo: Parameters<typeof procesoEnsayo>[0]) {
  const h = procesoEnsayo(trabajo);
  try {
    await h.esperar("listo");
    h.enviar("barrera");
    await h.esperar("barrera");
    h.enviar("intentar");
    const respuesta = trabajo.perderRespuesta ? undefined : await h.esperar("resultado");
    const salida = await h.salida;
    return { salida, respuesta, trazas: h.trazas };
  } finally { await h.cerrar(); }
}

test("respuesta perdida, cambio de fixture, reinicio real, replay, colisión y restauración aislada", { timeout: 30_000 }, async t => {
  const archivo = nuevoEnsayo();
  t.after(() => limpiar(archivo));
  const p = peticion("C");
  const primero = await iniciarProceso({ archivo, peticion: p, perderRespuesta: true });
  assert.deepEqual(primero.salida, [74, null]);
  const comprometido = leerEstado(archivo);
  assert.equal(comprometido.adquisiciones.length, 1);
  assert.equal(comprometido.ocupaciones.length, 2);
  const copia = join(archivo.directorio, "respaldo");
  copyFileSync(archivo.ruta, copia, constants.COPYFILE_EXCL);
  const db = abrirArchivoEnsayo(archivo);
  try {
    const anterior = autoridad("C");
    publicarFixture(db, { ...anterior, cobertura: undefined,
      composiciones: anterior.composiciones.map(v => ({ ...v, revision: "espacio-2" })) });
  } finally { db.close(); }
  const segundo = await iniciarProceso({ archivo, peticion: p });
  assert.deepEqual(segundo.salida, [0, null]);
  assert.notEqual(primero.trazas[0].pid, segundo.trazas[0].pid);
  assert.equal(segundo.respuesta?.resultado.estado, "recuperada");
  assert.equal((await iniciarProceso({ archivo, peticion: peticion("C", 0, 3) })).respuesta?.resultado.estado, "colision");
  assert.equal((await iniciarProceso({ archivo, peticion: { ...p, clave: "otra" } })).respuesta?.resultado.estado, "sin-acreditacion");
  assert.deepEqual(leerEstado(archivo), comprometido);
  renameSync(archivo.ruta, join(archivo.directorio, "posterior"));
  copyFileSync(copia, archivo.ruta, constants.COPYFILE_EXCL);
  assert.deepEqual(leerEstado(archivo), comprometido);
  assert.equal((await iniciarProceso({ archivo, peticion: p })).respuesta?.resultado.estado, "recuperada");
  t.diagnostic(JSON.stringify({ clase: "recuperacion", primero, segundo, comprometido, respaldada: true }));
});

test("relectura dentro de la transacción y replay falla cerrado ante ocupación inconsistente", async t => {
  const archivo = nuevoEnsayo();
  t.after(() => limpiar(archivo));
  const db = abrirArchivoEnsayo(archivo);
  try {
    const p = peticion("C");
    const fixture = autoridad("C");
    const resultado = await adquirirConjuntoEnsayo(p, unidadSQLiteEnsayo(db, {
      conEscritura: async () => {
        assert.equal(db.isTransaction, true);
        publicarFixture(db, { ...fixture, cobertura: undefined });
      },
    }));
    assert.equal(resultado.estado, "sin-acreditacion");
    assert.equal(leerEstado(archivo).adquisiciones.length, 0);
    publicarFixture(db, fixture);
    assert.equal((await adquirirConjuntoEnsayo(p, unidadSQLiteEnsayo(db))).estado, "adquirida");
    db.exec("DELETE FROM ocupacion WHERE unidad='a'");
    assert.equal((await adquirirConjuntoEnsayo(p, unidadSQLiteEnsayo(db))).estado, "indisponible");
    assert.equal((await adquirirConjuntoEnsayo(peticion("A", 0, 1, "actor-2"), unidadSQLiteEnsayo(db))).estado, "indisponible");
    assert.equal(leerEstado(archivo).adquisiciones.length, 1);
    t.diagnostic("Cobertura releída bajo transacción; inconsistencia inducida no devuelve éxito ni duplica");
  } finally { db.close(); }
});

test("apertura experimental rechaza identidad ajena, esquema alterado, archivos ordinarios y familias operativas", async t => {
  const archivo = crearArchivoEnsayo();
  t.after(() => limpiar(archivo));
  assert.throws(() => abrirArchivoEnsayo({ ...archivo, id: "ajeno" }));
  const externo = join(archivo.directorio, "ajeno.sqlite");
  writeFileSync(externo, "archivo ordinario");
  assert.throws(() => abrirArchivoEnsayo({ ...archivo, ruta: externo }), /ajeno/);
  assert.equal(readFileSync(externo, "utf8"), "archivo ordinario");
  renameSync(archivo.ruta, join(archivo.directorio, "original.sqlite"));
  for (const [tipo, sql] of [
    ["https", "PRAGMA application_id=1431326001; PRAGMA user_version=4; CREATE TABLE usuarios_cuenta(id TEXT)"],
    ["demo", "CREATE TABLE establecimientos(id TEXT)"],
    ["desconocida", "PRAGMA application_id=123; CREATE TABLE otro(id TEXT)"],
  ]) {
    const db = new DatabaseSync(archivo.ruta);
    db.exec(sql);
    db.close();
    const antes = readFileSync(archivo.ruta);
    assert.throws(() => abrirArchivoEnsayo(archivo), /no acreditada/, tipo);
    assert.deepEqual(readFileSync(archivo.ruta), antes, tipo);
    rmSync(archivo.ruta);
  }
  renameSync(join(archivo.directorio, "original.sqlite"), archivo.ruta);
  const db = abrirArchivoEnsayo(archivo);
  try { db.exec("CREATE TABLE ajena(id INTEGER)"); }
  finally { db.close(); }
  const antes = readFileSync(archivo.ruta);
  assert.throws(() => abrirArchivoEnsayo(archivo), /no acreditada/);
  assert.deepEqual(readFileSync(archivo.ruta), antes);
  rmSync(archivo.ruta);
  assert.throws(() => abrirArchivoEnsayo(archivo));
  t.diagnostic("Aperturas rechazadas con archivos desechables, sin cambiar sus bytes");
});
