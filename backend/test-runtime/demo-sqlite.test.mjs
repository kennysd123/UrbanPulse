import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { abrirSqliteDemo, crearPersistenciaDemo, verificarMontajeDemo } from '../scripts/demo-sqlite.mjs';
import { sembrarSqliteDemo } from '../scripts/demo-sqlite-seed.mjs';

const modulo = process.env.URBANPULSE_F05_COORDINADOR;
const { abrirBaseHttps, MIGRACIONES_HTTPS_V4 } = await import(modulo
  ? pathToFileURL(modulo).href
  : new URL('../dist-demo-publica/src/piloto/infraestructura/base-https.js', import.meta.url));
const ARCHIVO = 'urbanpulse.sqlite';
const MANIFIESTO = 'urbanpulse.demo.json';
const FILA = "INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES ('f05-posterior', 'f05@example.test', 1)";
const CONSULTA = "SELECT id FROM usuarios_cuenta WHERE id = 'f05-posterior'";
const noAbrir = () => assert.fail('El coordinador no debe recibir un volumen o base inválidos');

function preparar(t, montar = () => {}, permisos = () => {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'urbanpulse-f05-prueba-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  function volumen(nombre) {
    const dir = join(raiz, nombre);
    mkdirSync(dir);
    const api = crearPersistenciaDemo({
      directorio: dir, validarMontaje: montar, validarPermisos: permisos,
    });
    return { dir, db: join(dir, ARCHIVO), marca: join(dir, MANIFIESTO), api };
  }
  return { raiz, volumen, ...volumen('data') };
}

test('montaje Linux exacto y escribible; se rechazan montaje padre, duplicado y solo lectura', () => {
  const montado = '22 12 0:44 / /data rw,nosuid - ext4 /dev/sda rw';
  verificarMontajeDemo(montado);
  assert.throws(() => verificarMontajeDemo(montado.replace('/data', '/')), { code: 'VOLUMEN_AUSENTE' });
  assert.throws(() => verificarMontajeDemo(montado + '\n' + montado), { code: 'VOLUMEN_AUSENTE' });
  assert.throws(() => verificarMontajeDemo(montado.replace('rw,nosuid', 'ro,nosuid')),
    { code: 'VOLUMEN_SOLO_LECTURA' });
  assert.throws(() => verificarMontajeDemo(montado.replace('/dev/sda rw', '/dev/sda ro')),
    { code: 'VOLUMEN_SOLO_LECTURA' });
});

test('ruta incorrecta, volumen ausente, permisos inválidos y volumen vacío no crean SQLite', t => {
  assert.throws(() => abrirSqliteDemo('ruta-equivocada.sqlite', noAbrir), { code: 'RUTA_SQLITE_INVALIDA' });
  const sinMontaje = preparar(t, () => verificarMontajeDemo(''));
  assert.throws(() => sinMontaje.api.abrir(sinMontaje.db, noAbrir), { code: 'VOLUMEN_AUSENTE' });
  const permisos = preparar(t, () => {}, () => { throw Object.assign(new Error(), { code: 'PERMISOS_SQLITE' }); });
  assert.throws(() => permisos.api.abrir(permisos.db, noAbrir), { code: 'PERMISOS_SQLITE' });
  const vacio = preparar(t);
  assert.throws(() => vacio.api.abrir(vacio.db, noAbrir), { code: 'BASE_AUSENTE' });
  for (const entorno of [sinMontaje, permisos, vacio]) assert.equal(existsSync(entorno.db), false);
});

test('siembra explícita v5 sin M08 y reapertura sin nueva siembra', t => {
  const { api, db: ruta, marca } = preparar(t);
  api.inicializar(abrirBaseHttps);
  const original = readFileSync(marca, 'utf8');
  const operador = new DatabaseSync(ruta);
  operador.exec(FILA);
  operador.close();
  assert.throws(() => api.inicializar(abrirBaseHttps), { code: 'VOLUMEN_YA_PROVISIONADO' });
  const servicio = api.abrir(ruta, abrirBaseHttps);
  try {
    assert.equal(servicio.db.prepare('PRAGMA user_version').get().user_version, 5);
    assert.equal(servicio.db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.equal(servicio.db.prepare("SELECT estado FROM establecimientos WHERE id='demo-cancha-ayacucho'").get().estado, 'publicado');
    assert.equal(servicio.db.prepare("SELECT activo FROM recursos WHERE id='demo-gras-01'").get().activo, 1);
    assert.equal(servicio.db.prepare("SELECT name FROM sqlite_schema WHERE name GLOB 'm08_*'").get(), undefined);
    assert.equal(servicio.db.prepare(CONSULTA).get().id, 'f05-posterior');
    assert.equal(readFileSync(marca, 'utf8'), original);
    assert.throws(() => servicio.db.exec('DELETE FROM recursos'), /readonly/i);
    assert.equal(servicio.disponible(), true);
  } finally {
    servicio.cerrar();
  }
  servicio.cerrar();
  assert.equal(servicio.disponible(), false);
});

test('v5 privada, v4, archivo no regular y DDL ajeno se rechazan antes del coordinador', t => {
  const { api, db, marca, volumen } = preparar(t);
  const privada = volumen('privada');
  abrirBaseHttps(privada.db).close();
  assert.throws(() => privada.api.abrir(privada.db, noAbrir), { code: 'BASE_AJENA' });
  api.inicializar(abrirBaseHttps);
  writeFileSync(privada.marca, readFileSync(marca));
  assert.throws(() => privada.api.abrir(privada.db, noAbrir), { code: 'BASE_AJENA' });
  const anterior = volumen('anterior');
  abrirBaseHttps(anterior.db, MIGRACIONES_HTTPS_V4).close();
  writeFileSync(anterior.marca, readFileSync(marca));
  assert.throws(() => anterior.api.abrir(anterior.db, noAbrir), { code: 'BASE_INCOMPATIBLE' });
  const directorio = volumen('directorio');
  mkdirSync(directorio.db);
  assert.throws(() => directorio.api.abrir(directorio.db, noAbrir), { code: 'BASE_INCOMPATIBLE' });
  if (process.platform === 'linux') {
    const redirigida = volumen('redirigida');
    symlinkSync(db, redirigida.db);
    assert.throws(() => redirigida.api.abrir(redirigida.db, noAbrir), { code: 'BASE_INCOMPATIBLE' });
  }
  const modificador = new DatabaseSync(db);
  modificador.exec('CREATE TABLE m08_prueba (id INTEGER)');
  modificador.close();
  assert.throws(() => api.abrir(db, noAbrir), { code: 'BASE_INCOMPATIBLE' });
});

test('fallo de siembra sin publicación y rechazo del estado incompleto', t => {
  const { api, db, marca } = preparar(t);
  assert.throws(() => api.inicializar(ruta => {
    const conexion = abrirBaseHttps(ruta);
    conexion.exec('PRAGMA query_only = ON');
    return conexion;
  }), /readonly/i);
  assert.equal(existsSync(db), false);
  assert.equal(existsSync(marca), false);
  api.inicializar(abrirBaseHttps);
  rmSync(marca);
  assert.throws(() => api.abrir(db, noAbrir), { code: 'BASE_AJENA' });
  assert.throws(() => api.inicializar(abrirBaseHttps), { code: 'VOLUMEN_YA_PROVISIONADO' });
  assert.equal(existsSync(db), true);
});

test('el fallo de la segunda inserción revierte la primera inserción de la siembra', t => {
  const { db: ruta } = preparar(t);
  const db = abrirBaseHttps(ruta);
  try {
    db.exec("INSERT INTO establecimientos (id,nombre,categoria,distrito,direccion,estado,autoriza) " +
      "VALUES ('control','Control','cancha','ayacucho','DEMO','borrador',0)");
    db.exec("INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo) " +
      "VALUES ('demo-gras-01','control','Control','gras_sintetico',0)");
    assert.throws(() => sembrarSqliteDemo(db), /UNIQUE/);
    assert.equal(db.prepare("SELECT 1 FROM establecimientos WHERE id='demo-cancha-ayacucho'").get(), undefined);
    assert.equal(db.prepare("SELECT establecimiento_id FROM recursos WHERE id='demo-gras-01'").get().establecimiento_id,
      'control');
    assert.equal(db.isTransaction, false);
  } finally {
    db.close();
  }
});

test('salud usa la conexión activa y se recupera tras un bloqueo real de SQLite', t => {
  const { api, db } = preparar(t);
  api.inicializar(abrirBaseHttps);
  const servicio = api.abrir(db, abrirBaseHttps);
  const bloqueador = new DatabaseSync(db);
  try {
    assert.equal(servicio.db.prepare('PRAGMA busy_timeout').get().timeout, 200);
    assert.equal(servicio.disponible(), true);
    bloqueador.exec('BEGIN EXCLUSIVE');
    const inicio = performance.now();
    assert.equal(servicio.disponible(), false);
    const espera = performance.now() - inicio;
    t.diagnostic('Lectura bloqueada: ' + espera.toFixed(1) + ' ms; busy_timeout=200 ms');
    // El reloj de pared incluye planificación e invocación, además de la espera SQLite.
    if (process.platform === 'linux') {
      assert.ok(espera >= 150 && espera < 350, 'La espera observada debe corresponder al presupuesto configurado');
    }
    bloqueador.exec('ROLLBACK');
    assert.equal(servicio.disponible(), true);
    bloqueador.exec("UPDATE disponibilidad_instancia SET instancia='otra' WHERE unica=1");
    assert.equal(servicio.disponible(), false);
  } finally {
    bloqueador.close();
    servicio.cerrar();
  }
});

test('respaldo externo desde WAL y restauración local conservan identidad, v5 y fila posterior', async t => {
  const { api, db, marca, raiz, dir, volumen } = preparar(t);
  api.inicializar(abrirBaseHttps);
  await assert.rejects(api.respaldar(join(dir, 'copia')), { code: 'RUTA_RESPALDO_INVALIDA' });
  const origen = new DatabaseSync(db);
  const paquete = join(raiz, 'externo');
  try {
    assert.equal(origen.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal');
    origen.exec('PRAGMA wal_autocheckpoint=0');
    origen.exec(FILA);
    assert.ok(existsSync(db + '-wal'));
    await api.respaldar(paquete);
  } finally {
    origen.close();
  }
  assert.equal(existsSync(join(paquete, ARCHIVO + '-wal')), false);
  await assert.rejects(api.respaldar(paquete), { code: 'EEXIST' });
  const otra = volumen('destino');
  await otra.api.restaurar(paquete);
  const restaurada = otra.api.abrir(otra.db, abrirBaseHttps);
  try {
    assert.equal(restaurada.disponible(), true);
    assert.equal(restaurada.db.prepare(CONSULTA).get().id, 'f05-posterior');
    assert.equal(restaurada.db.prepare('PRAGMA user_version').get().user_version, 5);
    assert.equal(readFileSync(otra.marca, 'utf8'), readFileSync(marca, 'utf8'));
  } finally {
    restaurada.cerrar();
  }
  await assert.rejects(otra.api.restaurar(paquete), { code: 'VOLUMEN_YA_PROVISIONADO' });
});

test('paquetes alterados o ajenos dejan intactos el volumen activo y el destino vacío', async t => {
  const { api, db, raiz, volumen } = preparar(t);
  api.inicializar(abrirBaseHttps);
  const antes = readFileSync(db);
  const destino = volumen('destino');
  const paquete = join(raiz, 'externo');
  await api.respaldar(paquete);
  const copia = join(paquete, ARCHIVO);
  const manifiesto = join(paquete, MANIFIESTO);
  const bytes = readFileSync(copia);
  writeFileSync(copia, Buffer.concat([bytes, Buffer.from('alteracion')]));
  await assert.rejects(destino.api.restaurar(paquete), { code: 'RESPALDO_INVALIDO' });

  writeFileSync(copia, bytes);
  const marca = JSON.parse(readFileSync(manifiesto, 'utf8'));
  marca.instancia = 'otra-instancia';
  writeFileSync(manifiesto, JSON.stringify(marca));
  await assert.rejects(destino.api.restaurar(paquete), { code: 'BASE_AJENA' });
  assert.equal(existsSync(destino.db), false);
  assert.equal(existsSync(destino.marca), false);
  assert.deepEqual(readFileSync(db), antes);
});
