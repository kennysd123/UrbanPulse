import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { abrirBaseHttps, APLICACION_HTTPS, MIGRACIONES_HTTPS_V4, enEscritura } from "../src/piloto/infraestructura/base-https.js";
import { ESQUEMA_PAGOS, prepararEsquemaPagos } from "../src/pagos/infraestructura/esquema-pagos.js";
import { AutoridadCf01 } from "../src/disponibilidad/infraestructura/autoridad-cf01.js";
import { AutoridadPilotoM04 } from "../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaComposicionPiloto } from "../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { GestionOcupacionCf01, ErrorCf01 } from "../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { altaPrueba, hoy, operador, politica, prepararCf01, propuesta } from "../test/disponibilidad/fixtures/cf01.js";
import { baseTemporal } from "./fixture.js";
import { arnesR2A } from "./arnes-r2a.js";
import { randomUUID } from "node:crypto";

test("v5 real y migración v4: DDL M08 ensayado solo en copia, con integridad y sin activación global", async t => {
  const { ruta } = baseTemporal(t, false);
  const dir = dirname(ruta);
  const respaldo = join(dir, "v4-respaldo.sqlite");
  const copia = join(dir, "v5-aislada.sqlite");
  const v4 = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V4);
  try {
    v4.prepare("INSERT INTO usuarios_cuenta (id,correo,creada_en) VALUES ('origen','sintetico@example.test',1)").run();
    await backup(v4, respaldo);
  } finally { v4.close(); }
  const original = abrirBaseHttps(ruta);
  const esquema = "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'm08_*' AND tbl_name NOT GLOB 'm08_*' ORDER BY name";
  try {
    assert.equal(original.prepare("PRAGMA user_version").get()?.user_version, 5);
    assert.equal(original.prepare("PRAGMA application_id").get()?.application_id, APLICACION_HTTPS);
    assert.equal(original.prepare("SELECT id FROM usuarios_cuenta").get()?.id, "origen");
    assert.equal(original.prepare("SELECT name FROM sqlite_schema WHERE name GLOB 'm08_*'").get(), undefined);
    await backup(original, copia);
    const db = new DatabaseSync(copia, { enableForeignKeyConstraints: true });
    try {
      const antes = db.prepare(esquema).all();
      const marca = db.prepare("SELECT * FROM disponibilidad_instancia").get();
      assert.throws(() => prepararEsquemaPagos(db), "El activador M08-R1 sigue sin adoptar v5");
      for (let i = 0; i < 2; i++) enEscritura(db, () => db.exec(ESQUEMA_PAGOS));
      arnesR2A(db);
      assert.deepEqual(db.prepare(esquema).all(), antes);
      assert.deepEqual(db.prepare("SELECT * FROM disponibilidad_instancia").get(), marca);
      assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 5);
      assert.equal(db.prepare("PRAGMA application_id").get()?.application_id, APLICACION_HTTPS);
      assert.equal(db.prepare("SELECT id FROM usuarios_cuenta").get()?.id, "origen");
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
      assert.ok(db.prepare("SELECT name FROM sqlite_schema WHERE type='index' AND name='m08_evidencias_evento'").get());
      assert.ok(db.prepare("SELECT name FROM sqlite_schema WHERE type='trigger' AND name='m08_aplicacion_acreditada'").get());
      assert.ok(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='m08_r2a_despachos'").get());
      assert.equal(original.prepare("SELECT name FROM sqlite_schema WHERE name GLOB 'm08_*'").get(), undefined);
    } finally { db.close(); }
  } finally { original.close(); }
  const restaurada = abrirBaseHttps(respaldo, MIGRACIONES_HTTPS_V4);
  try {
    assert.equal(restaurada.prepare("PRAGMA user_version").get()?.user_version, 4);
    assert.equal(restaurada.prepare("SELECT id FROM usuarios_cuenta").get()?.id, "origen");
  } finally { restaurada.close(); }
});

test("OBS01 cambia con la composición real: rechazo, reacreditación, revocación y vencimiento", async t => {
  const previa = process.env.URBANPULSE_CF01_HUELLA_PREVIA;
  const integrada = huellaComposicionPiloto();
  assert.match(previa ?? "", /^[a-f0-9]{64}$/, "Ejecutar el runner integrado que obtiene la composición CF01 antes de compilar M08");
  assert.notEqual(previa, integrada);
  t.diagnostic("Composición CF01 " + previa + " → integrada " + integrada);
  const { ruta } = baseTemporal(t, false);
  const db = abrirBaseHttps(ruta);
  try {
    let instante = hoy;
    const reloj = () => instante;
    const f = await prepararCf01(db, reloj);
    const m04Previa = new AutoridadPilotoM04(db, previa!, politica, reloj);
    const m04 = new AutoridadPilotoM04(db, integrada, politica, reloj);
    const anterior = new AutoridadCf01(db, m04Previa, politica, reloj);
    const autoridad = new AutoridadCf01(db, m04, politica, reloj);
    const gestion = new GestionOcupacionCf01(f.acceso, f.establecimientos, f.espacio, f.ocupaciones,
      (id, alcance, actual) => autoridad.autoriza(id, alcance, actual), randomUUID, reloj);
    assert.equal(m04.identidad().version, 5);
    assert.equal(m04.identidad().composicion, integrada);
    assert.ok(m04.identidad().escritores.some(e => e === "m04-ocupaciones"));
    assert.ok(m04.identidad().escritores.every(e => !e.startsWith("m08")));
    t.diagnostic(JSON.stringify(m04.identidad()));
    const denegada = (e: unknown) => e instanceof ErrorCf01 && e.codigo === "compromisos_no_acreditados";
    anterior.emitir(operador, f.evidencia);
    assert.throws(() => gestion.configurar(f.token, f.id, "plano", propuesta), denegada);
    const permiso = autoridad.emitir(operador, f.evidencia);
    assert.equal(gestion.configurar(f.token, f.id, "plano", propuesta).estado, 201);
    assert.equal(gestion.alta(f.token, f.id, "limpieza", altaPrueba("A")).estado, 201);
    autoridad.revocar(operador, permiso, "Rotación controlada");
    assert.throws(() => gestion.alta(f.token, f.id, "limpieza-b", altaPrueba("B")), denegada);
    autoridad.emitir(operador, { ...f.evidencia, huellaPropuesta: undefined, venceEn: hoy + 10 });
    instante += 11;
    assert.throws(() => gestion.alta(f.token, f.id, "limpieza-b", altaPrueba("B")), denegada);
  } finally { db.close(); }
});
