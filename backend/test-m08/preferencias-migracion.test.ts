import assert from "node:assert/strict";
import { copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { huellaEsquema } from "../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import type { ReferenciaProveedor } from "../src/pagos/aplicacion/puertos.js";
import { DISPARADORES_PREFERENCIAS_MP, INDICES_PREFERENCIAS_MP,
  TABLAS_PREFERENCIAS_MP } from "../src/pagos/infraestructura/migracion-preferencias.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V7 } from "../src/piloto/infraestructura/base-https.js";
import { aplicarDelta, entorno, HUELLA, identidad, sujeto } from "./arnes-preferencias.js";

const esquema = (db: DatabaseSync) => db.prepare("SELECT type, name, sql FROM sqlite_schema ORDER BY type, name").all()
  .map(f => `${f.type}:${f.name}:${f.sql}`);
const objetos = (db: DatabaseSync, tipo: string) => db.prepare(
  "SELECT name FROM sqlite_schema WHERE type=? AND name GLOB '*mp_*' AND name NOT GLOB 'sqlite_autoindex_*' ORDER BY name").all(tipo).map(f => String(f.name));
const conteos = (db: DatabaseSync) => Object.fromEntries(["m08_a_obligaciones", "m08_a_operaciones", "m08_c_intentos",
  "m08_c_referencias", "m08_c_evidencias", "m08_c_aplicaciones", "m08_c_comandos", "m08_c_historial",
  "m05_a_retenciones_gras"].map(t => [t, Number(db.prepare(`SELECT count(*) n FROM ${t}`).get()?.n)]));
const aprobacion = (ref: ReferenciaProveedor) => ({ tipo: "acreditado" as const, evidencia: {
  proveedor: "doble", entorno: "experimental-m08-r2a", eventoId: "evento-" + ref.intentoId, pagoId: "pago-" + ref.intentoId,
  correlacion: ref.correlacion, estado: "aprobado_verificado" as const, operacionId: ref.operacionId,
  receptorId: ref.receptorId, importeCentimos: ref.importeCentimos, moneda: ref.moneda } });

test("R2B-MIG-01 delta modular sobre copia v7: rollback, aplicación, reapertura, compatibilidad y restauración", async t => {
  const e = entorno(t, { delta: false });
  // Historia R2A sobre v7: intento doble aprobado y aplicado antes del delta.
  e.estado.legado.consultar = async ref => aprobacion(ref);
  const historico = await e.continuidad.despachar("cliente", identidad(2), "k");
  await e.continuidad.recuperar("cliente", identidad(2), historico);
  const aplicada = e.ambito.enEscritura(s => e.continuidad.aplicarParaConfirmar(s, { identidad: identidad(2),
    intentoId: historico, destino: sujeto(2), huellaInstantanea: HUELLA, requeridoCentimos: 2501,
    receptorId: "receptor-hist", moneda: "PEN" }));
  assert.ok(aplicada.ok);
  const v7 = esquema(e.db);
  const datos = conteos(e.db);
  const huellaV7 = e.db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get()?.huella_esquema;
  assert.equal(huellaV7, huellaEsquema(e.db));
  const respaldo = join(dirname(e.ruta), "respaldo-v7.sqlite");
  e.db.exec(`VACUUM INTO '${respaldo.replace(/'/g, "''")}'`);

  assert.throws(() => aplicarDelta(e.db, true), /fallo inyectado/);
  assert.deepEqual(esquema(e.db), v7, "rollback sin restos parciales");
  aplicarDelta(e.db);
  assert.throws(() => aplicarDelta(e.db), /already exists/);
  assert.deepEqual(objetos(e.db, "table"), [...TABLAS_PREFERENCIAS_MP].sort());
  assert.deepEqual(objetos(e.db, "index"), [...INDICES_PREFERENCIAS_MP].sort());
  assert.deepEqual(objetos(e.db, "trigger"), [...DISPARADORES_PREFERENCIAS_MP].sort());
  for (const tabla of TABLAS_PREFERENCIAS_MP) {
    assert.match(String(e.db.prepare("SELECT sql FROM sqlite_schema WHERE name=?").get(tabla)?.sql), /\) STRICT$/);
  }
  assert.deepEqual(esquema(e.db).filter(x => v7.includes(x)), v7, "objetos v7 intactos");
  assert.equal(e.db.prepare("PRAGMA user_version").get()?.user_version, 7, "sin v8 ni registro global");
  assert.equal(e.db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
  assert.deepEqual(e.db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.deepEqual(conteos(e.db), datos);
  const huellaDelta = huellaEsquema(e.db);
  assert.notEqual(huellaDelta, huellaV7, "la huella cambia: reacreditación OBS01 pendiente del custodio");
  assert.equal(e.db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get()?.huella_esquema,
    huellaV7, "el delta aislado no reescribe la identidad global");

  // Compatibilidad histórica: lecturas R2A, replay de aplicación y despacho doble en otro proceso.
  assert.equal(e.ambito.enLectura(c => e.continuidad.situacion(c, sujeto(2)))?.tipo, "aplicado");
  const replay = e.ambito.enEscritura(s => e.continuidad.aplicarParaConfirmar(s, { identidad: identidad(2),
    intentoId: historico, destino: sujeto(2), huellaInstantanea: HUELLA, requeridoCentimos: 2501,
    receptorId: "receptor-hist", moneda: "PEN" }));
  assert.ok(replay.ok && replay.replay);
  await e.continuidad.despachar("cliente", identidad(3), "k");
  assert.equal(e.estado.legado.emisiones, 2);
  await assert.rejects(e.checkout.recuperar("cliente", identidad(2), historico), { message: "conflicto" },
    "una fila histórica sin contexto de checkout no se despacha ni recupera por Preferencias");

  // Reapertura con el coordinador v7 vigente: no migra ni rechaza las tablas modulares.
  e.db.close();
  const reabierta = abrirBaseHttps(e.ruta, MIGRACIONES_HTTPS_V7);
  try {
    assert.equal(reabierta.prepare("PRAGMA user_version").get()?.user_version, 7);
    assert.deepEqual(objetos(reabierta, "table"), [...TABLAS_PREFERENCIAS_MP].sort());
    assert.equal(huellaEsquema(reabierta), huellaDelta);
  } finally { reabierta.close(); }

  // Restauración desde el respaldo v7: vuelve al esquema y datos previos.
  const restaurada = join(dirname(e.ruta), "restaurada.sqlite");
  copyFileSync(respaldo, restaurada);
  const r = abrirBaseHttps(restaurada, MIGRACIONES_HTTPS_V7);
  try {
    assert.deepEqual(esquema(r), v7);
    assert.deepEqual(conteos(r), datos);
    assert.equal(r.prepare("PRAGMA user_version").get()?.user_version, 7);
    assert.equal(huellaEsquema(r), huellaV7);
  } finally { r.close(); }
});

test("R2B-MIG-02 restricciones: FK, CHECK, unicidad de vínculo vigente e inmutabilidad histórica", async t => {
  const e = entorno(t);
  const v = e.vincular(e);
  const intento = await e.checkout.iniciar("cliente", identidad(), "k");
  const legado = await e.continuidad.despachar("cliente", identidad(), "k-legado").catch(() => null);
  assert.equal(legado, null, "la operación con intento MP no admite otro intento");
  const historico = await e.continuidad.despachar("cliente", identidad(3), "k");
  const rechazos: [string, RegExp][] = [
    [`INSERT INTO m08_mp_vinculos (receptor_id,propietario_id,version,app,vendedor,ambiente,alcances,secreto_ref,vence,creado_en,estado)
      VALUES ('receptor-hist','nuevo',9,'a','v','sandbox_explicito','',  'r9',2,1,'revocado')`, /FOREIGN KEY/],
    [`INSERT INTO m08_mp_vinculos (receptor_id,propietario_id,version,app,entorno,vendedor,ambiente,alcances,secreto_ref,vence,creado_en,estado)
      VALUES ('receptor-hist','hist',9,'a','produccion','v','sandbox_explicito','','r9',2,1,'revocado')`, /CHECK/],
    [`INSERT INTO m08_mp_vinculos (receptor_id,propietario_id,version,app,vendedor,ambiente,alcances,secreto_ref,vence,creado_en,estado)
      VALUES ('receptor-hist','hist',9,'a','v','ausente','','r9',2,1,'revocado')`, /CHECK/],
    [`INSERT INTO m08_mp_vinculos (receptor_id,propietario_id,version,app,vendedor,ambiente,alcances,secreto_ref,vence,creado_en,estado)
      VALUES ('receptor-hist','hist',9,'a','v','sandbox_explicito','','r9',2,1,'suspendido')`, /UNIQUE/],
    [`INSERT INTO m08_mp_checkout (intento_id,receptor_id,version,desde,vence,politica) VALUES ('inexistente','receptor-hist',1,1,2,'p')`, /FOREIGN KEY/],
    [`INSERT INTO m08_mp_checkout (intento_id,receptor_id,version,desde,vence,politica) VALUES ('${historico}','receptor-b',1,1,2,'p')`, /FOREIGN KEY/],
    [`INSERT INTO m08_mp_checkout (intento_id,receptor_id,version,desde,vence,politica,comision) VALUES ('x','receptor-hist',1,1,2,'p',-1)`, /CHECK/],
    [`INSERT INTO m08_mp_recursos VALUES ('pago','1','inexistente',1)`, /FOREIGN KEY/],
    [`INSERT INTO m08_mp_recursos VALUES ('orden','1','${intento}',1)`, /CHECK/],
    [`INSERT INTO m08_mp_avisos (app,entrega,huella,pago,recibido) VALUES ('a','e','corta','1',1)`, /CHECK/],
    [`INSERT INTO m08_mp_avisos (app,entrega,huella,pago,intento_id,recibido) VALUES ('a','e','${"a".repeat(64)}','1','inexistente',1)`, /FOREIGN KEY/],
    [`UPDATE m08_mp_vinculos SET vendedor='otro' WHERE version=${v.version}`, /inmutable/],
    [`UPDATE m08_mp_checkout SET politica='otra'`, /inmutable/],
    [`DELETE FROM m08_mp_checkout`, /inmutable/],
    [`UPDATE m08_mp_recursos SET intento_id=intento_id`, /inmutable/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,nonce,cifrado,creado) VALUES ('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr','otra',1,zeroblob(12),zeroblob(17),1)`, /CHECK/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,nonce,cifrado,creado) VALUES ('corta','credencial',1,zeroblob(12),zeroblob(17),1)`, /CHECK/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,creado) VALUES ('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr','credencial',1,1)`, /CHECK/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,nonce,cifrado,creado,estado_hash) VALUES ('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr','credencial',1,zeroblob(12),zeroblob(17),1,'${"a".repeat(64)}')`, /CHECK/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,nonce,cifrado,creado,estado_hash,actor_id,receptor_id,propietario_id,app,redirect_uri,vence) VALUES ('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr','verificador',1,zeroblob(12),zeroblob(17),1,'${"a".repeat(64)}','hist','receptor-hist','nuevo','a','https://x',2)`, /FOREIGN KEY/],
    [`INSERT INTO m08_mp_custodia (ref,clase,clave_version,nonce,cifrado,creado,estado_hash,actor_id,receptor_id,propietario_id,app,redirect_uri,vence) VALUES ('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr','verificador',1,zeroblob(12),zeroblob(17),1,'${"a".repeat(64)}','hist','receptor-hist','hist','a','http://x',2)`, /CHECK/],
  ];
  e.db.prepare("INSERT INTO m08_mp_recursos VALUES ('pago','701',?,1)").run(intento);
  for (const [sql, error] of rechazos) assert.throws(() => e.db.exec(sql), error, sql);
  assert.deepEqual(e.db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(e.db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
});
