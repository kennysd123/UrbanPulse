import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V10, MIGRACIONES_HTTPS_V11, respaldarAntesDeMigrar } from "../../src/piloto/infraestructura/base-https.js";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { crearLecturaCompromisosOperativos } from "../../src/reservas/infraestructura/lectura-compromisos-operativos.js";

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "ux03-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "sintetica.sqlite");
}
const ahora = Date.UTC(2026, 11, 13, 15);
const politica = () => ({ entorno: "prueba-ux03", revisionOperativa: "r1", operadores: [{ principal: "operador", referencia: "prueba" }] });

test("UX03 v10 a v11 preserva datos, sin presumir confirmación. OBS01 exige nueva emisión", t => {
  const ruta = temporal(t);
  const base = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V10);
  base.exec(`INSERT INTO establecimientos(id,nombre,categoria,distrito,direccion,latitud,longitud,estado,autoriza)
    VALUES('e1','Prueba','cancha','ayacucho','Prueba 123',-13,-74,'publicado',0),
    ('e2','Sala','karaoke','ayacucho','Prueba 124',NULL,NULL,'borrador',0)`);
  const anterior = new AutoridadPilotoM04(base, "composicion", politica, () => ahora);
  const manifiesto = { ambito: "instancia", instancia: anterior.identidad().instancia, entorno: politica().entorno,
    venceEn: ahora + 3600000, alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades",
    aislamiento: "sqlite-test", evidenciaImportaciones: "sin-importacion", inventarioFuentes: "cf01,m04,m05,m08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta", evidencia: "prueba" }] };
  anterior.emitirInstancia("operador", manifiesto);
  assert.equal(anterior.estadoInstancia(ahora).estado, "vigente");
  base.close();
  const copia = respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_V11, ahora);
  assert.ok(copia);
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V11);
  try {
    const autoridad = new AutoridadPilotoM04(db, "composicion", politica, () => ahora);
    assert.equal(autoridad.identidad().version, 11);
    assert.notEqual(autoridad.estadoInstancia(ahora).estado, "vigente");
    autoridad.emitirInstancia("operador", manifiesto);
    assert.equal(autoridad.estadoInstancia(ahora).estado, "vigente");
    assert.deepEqual(db.prepare("SELECT latitud,longitud,ubicacion_confirmada,version_edicion FROM establecimientos ORDER BY id")
      .all().map(x => Object.values(x)), [[-13,-74,0,0],[null,null,0,0]]);
    assert.throws(() => db.exec("UPDATE establecimientos SET ubicacion_confirmada=1 WHERE id='e2'"));
    assert.throws(() => db.exec("UPDATE establecimientos SET atencion_informativa='[]' WHERE id='e1'"));
    assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
  assert.equal(respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_V11, ahora + 1), undefined);
  const reabierta = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V11);
  assert.equal(reabierta.prepare("SELECT count(*) n FROM establecimientos").get()?.n, 2);
  reabierta.close();
});

test("UX03 rechazo de base ajena, huella adulterada y rollback tras fallo posterior al DDL", t => {
  const ruta = temporal(t);
  new DatabaseSync(ruta).close();
  assert.throws(() => abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V11), /ajena/);
  const otra = temporal(t);
  abrirBaseHttps(otra, MIGRACIONES_HTTPS_V10).close();
  assert.throws(() => abrirBaseHttps(otra, [...MIGRACIONES_HTTPS_V11, "SELECT * FROM tabla_inexistente"]), /tabla_inexistente/);
  const db = abrirBaseHttps(otra, MIGRACIONES_HTTPS_V10);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 10);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='establecimientos_correcciones'").get(), undefined);
  db.exec("CREATE TABLE tabla_ajena (id TEXT)");
  db.close();
  assert.throws(() => abrirBaseHttps(otra, MIGRACIONES_HTTPS_V11), /v10 no acreditado/);
});

test("UX03 v11 limpia, claves de recurso y serialización entre dos conexiones", t => {
  const ruta = temporal(t);
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V11);
  const otra = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V11);
  try {
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 11);
    db.exec("BEGIN IMMEDIATE");
    otra.exec("PRAGMA busy_timeout=50");
    assert.throws(() => otra.exec("BEGIN IMMEDIATE"), /locked|busy/);
    db.exec("ROLLBACK");
    assert.throws(() => otra.exec("INSERT INTO disponibilidad_limites_recurso VALUES ('a','b','c','2026-12-13',NULL,'d',1,NULL)"), /FOREIGN KEY/);
    assert.equal(otra.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
  } finally { db.close(); otra.close(); }
});

test("UX03 un intento incierto protege el horario aun con retención vencida, sin duplicar ni prolongar la retención", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE recursos(id TEXT, nombre TEXT);
      CREATE TABLE m05_a_retenciones_gras(proceso_id TEXT, inicio_uso_ms INTEGER, fin_uso_ms INTEGER, vence_en_ms INTEGER);
      CREATE TABLE m05_a_inicios_gras(proceso_id TEXT, recurso_id TEXT, establecimiento_id TEXT);
      CREATE TABLE m08_c_intentos(proceso_id TEXT, estado TEXT);
      INSERT INTO m05_a_inicios_gras VALUES('p','r','e');
      INSERT INTO m05_a_retenciones_gras VALUES('p',100,200,20);
      INSERT INTO m08_c_intentos VALUES('p','incierto')`);
    const lectura = crearLecturaCompromisosOperativos(db);
    assert.equal(lectura.listar("e", 50, 50).length, 1);
    assert.equal(lectura.listar("e", 0, 10).length, 1);
    db.exec("UPDATE m08_c_intentos SET estado='rechazado_verificado'");
    assert.deepEqual(lectura.listar("e", 50, 50), []);
    assert.equal(db.prepare("SELECT vence_en_ms FROM m05_a_retenciones_gras").get()?.vence_en_ms, 20);
  } finally { db.close(); }
});
