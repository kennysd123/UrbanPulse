import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { copyFile, constants, open } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { backup, DatabaseSync } from 'node:sqlite';
import { sembrarSqliteDemo } from './demo-sqlite-seed.mjs';

const ARCHIVO = 'urbanpulse.sqlite';
const MANIFIESTO = 'urbanpulse.demo.json';
const VERSION = 5;
const APLICACION = 0x55504d31;
const FORMATO = 'urbanpulse-demo';
// Reserva margen dentro del presupuesto de la señal para preparar el resultado y planificar E/S.
const ESPERA_SQLITE_MS = 200;
const PRESUPUESTO_SALUD_MS = 250;
const IDENTIDAD_SQL = 'SELECT instancia, huella_esquema FROM disponibilidad_instancia WHERE unica = 1';
const SHA256 = /^[0-9a-f]{64}$/;

function errorDemo(code) {
  return Object.assign(new Error(code), { code });
}

function metadatos(ruta) {
  return lstatSync(ruta, { throwIfNoEntry: false });
}

function archivoRegular(ruta, codigo) {
  if (!metadatos(ruta)?.isFile() || realpathSync(ruta) !== ruta) throw errorDemo(codigo);
}

function validarMontajeLinux(directorio) {
  if (process.platform !== 'linux' || !metadatos(directorio)?.isDirectory()
    || realpathSync(directorio) !== directorio) throw errorDemo('VOLUMEN_AUSENTE');
  verificarMontajeDemo(readFileSync('/proc/self/mountinfo', 'utf8'), directorio);
}

export function verificarMontajeDemo(indice, directorio = '/data') {
  // El destino de producción es literal, sin caracteres escapados por mountinfo.
  const montajes = indice.split('\n').map(linea => linea.split(' - '))
    .map(([entrada, fs]) => ({ campos: entrada.split(' '), fs: fs?.split(' ') }))
    .filter(({ campos }) => campos[4] === directorio);
  if (montajes.length !== 1 || !montajes[0].fs?.[2]) throw errorDemo('VOLUMEN_AUSENTE');
  const [{ campos, fs }] = montajes;
  if (!campos[5]?.split(',').includes('rw') || !fs[2].split(',').includes('rw')) {
    throw errorDemo('VOLUMEN_SOLO_LECTURA');
  }
}

function validarPermisosLinux(ruta, modo) {
  const info = metadatos(ruta);
  if (process.geteuid() !== 1000 || process.getegid() !== 1000 ||
    info.uid !== 1000 || info.gid !== 1000 || (info.mode & 0o777) !== modo) {
    throw errorDemo('PERMISOS_SQLITE');
  }
}

function identidad(db) {
  const aplicacion = db.prepare('PRAGMA application_id').get().application_id;
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (aplicacion !== APLICACION || version !== VERSION ||
    db.prepare("SELECT 1 FROM sqlite_schema WHERE name GLOB 'm08_*' OR tbl_name GLOB 'm08_*'").get()) {
    throw errorDemo('BASE_INCOMPATIBLE');
  }
  const fila = db.prepare(IDENTIDAD_SQL).get();
  const esquema = db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name').all();
  const huella = createHash('sha256').update(JSON.stringify(esquema)).digest('hex');
  if (typeof fila?.instancia !== 'string' || !fila.instancia || fila.huella_esquema !== huella) {
    throw errorDemo('BASE_INCOMPATIBLE');
  }
  return { formato: FORMATO, version, instancia: fila.instancia, huella };
}

function coincidencia(real, esperado) {
  if (real.instancia !== esperado.instancia || real.huella !== esperado.huella) {
    throw errorDemo('BASE_AJENA');
  }
}

function verificarIntegridad(db) {
  const integridad = db.prepare('PRAGMA integrity_check').all();
  if (integridad.length !== 1 || integridad[0].integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()) throw errorDemo('BASE_INCOMPATIBLE');
}

function leerManifiesto(ruta, respaldo = false) {
  const codigo = respaldo ? 'RESPALDO_INVALIDO' : 'BASE_AJENA';
  archivoRegular(ruta, codigo);
  if (metadatos(ruta).size > 4096) throw errorDemo(codigo);
  let dato;
  try {
    dato = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    throw errorDemo(codigo);
  }
  if (!dato || dato.formato !== FORMATO || dato.version !== VERSION ||
    typeof dato.instancia !== 'string' || !dato.instancia ||
    typeof dato.huella !== 'string' || !SHA256.test(dato.huella) ||
    (respaldo && (typeof dato.sha256 !== 'string' || !SHA256.test(dato.sha256)))) throw errorDemo(codigo);
  return dato;
}

function escribirManifiesto(ruta, dato) {
  writeFileSync(ruta, JSON.stringify(dato) + '\n', { mode: 0o600, flag: 'wx' });
}

function inspeccionar(ruta, inspeccion) {
  const db = new DatabaseSync(ruta, { readOnly: true, timeout: ESPERA_SQLITE_MS });
  try {
    return inspeccion(db);
  } finally {
    db.close();
  }
}

function verificarCopiaAutonoma(ruta, marca) {
  const db = new DatabaseSync(ruta, { timeout: ESPERA_SQLITE_MS });
  try {
    if (db.prepare('PRAGMA journal_mode = DELETE').get().journal_mode !== 'delete') {
      throw errorDemo('RESPALDO_INVALIDO');
    }
    coincidencia(identidad(db), marca);
    verificarIntegridad(db);
  } finally {
    db.close();
  }
}

async function sha256(ruta) {
  const archivo = await open(ruta, 'r');
  const hash = createHash('sha256');
  for await (const bloque of archivo.createReadStream()) hash.update(bloque);
  return hash.digest('hex');
}

function limpiarTemporal(directorio, nombres) {
  for (const nombre of nombres) {
    const ruta = join(directorio, nombre);
    if (metadatos(ruta)) unlinkSync(ruta);
  }
  rmdirSync(directorio);
}

/** Fábrica con frontera de montaje inyectable para pruebas fuera de Linux. */
export function crearPersistenciaDemo({ directorio, validarMontaje, validarPermisos }) {
  const rutaBase = join(directorio, ARCHIVO);
  const manifiesto = join(directorio, MANIFIESTO);

  function validarVolumen() {
    validarMontaje(directorio);
    validarPermisos(directorio, 0o700);
    const prueba = join(directorio, '.demo-permisos-' + randomUUID());
    try {
      writeFileSync(prueba, '', { mode: 0o600, flag: 'wx' });
      unlinkSync(prueba);
    } catch {
      throw errorDemo('PERMISOS_SQLITE');
    }
  }

  function auxiliares(ruta) {
    for (const sufijo of ['-journal', '-wal', '-shm']) {
      const auxiliar = ruta + sufijo;
      if (metadatos(auxiliar)) {
        archivoRegular(auxiliar, 'BASE_INCOMPATIBLE');
        validarPermisos(auxiliar, 0o600);
      }
    }
  }

  function procedencia() {
    archivoRegular(rutaBase, metadatos(rutaBase) ? 'BASE_INCOMPATIBLE' : 'BASE_AUSENTE');
    validarPermisos(rutaBase, 0o600);
    const marca = leerManifiesto(manifiesto);
    validarPermisos(manifiesto, 0o600);
    auxiliares(rutaBase);
    inspeccionar(rutaBase, db => coincidencia(identidad(db), marca));
    return marca;
  }

  function exigirVacio() {
    if ([rutaBase, manifiesto, ...['-journal', '-wal', '-shm'].map(sufijo => rutaBase + sufijo)]
      .some(ruta => metadatos(ruta))) throw errorDemo('VOLUMEN_YA_PROVISIONADO');
  }

  function publicar(staging, marca) {
    const marcaTemporal = join(staging, MANIFIESTO);
    escribirManifiesto(marcaTemporal, marca);
    linkSync(join(staging, ARCHIVO), rutaBase);
    // Si se interrumpe aquí, la base sin manifiesto se rechaza en el arranque.
    linkSync(marcaTemporal, manifiesto);
  }

  function abrir(ruta, abrirBaseHttps) {
    if (ruta !== rutaBase) throw errorDemo('RUTA_SQLITE_INVALIDA');
    validarVolumen();
    const marca = procedencia();
    const db = abrirBaseHttps(rutaBase);
    try {
      coincidencia(identidad(db), marca);
      db.exec('PRAGMA busy_timeout = ' + ESPERA_SQLITE_MS);
      if (db.prepare('PRAGMA busy_timeout').get().timeout !== ESPERA_SQLITE_MS) {
        throw errorDemo('BASE_INCOMPATIBLE');
      }
      db.exec('PRAGMA query_only = ON');
      const consultarIdentidad = db.prepare(IDENTIDAD_SQL);
      return {
        db,
        disponible() {
          if (!db.isOpen) return false;
          const inicio = performance.now();
          try {
            const fila = consultarIdentidad.get();
            return fila?.instancia === marca.instancia && fila.huella_esquema === marca.huella &&
              performance.now() - inicio <= PRESUPUESTO_SALUD_MS;
          } catch {
            return false;
          }
        },
        cerrar() {
          if (db.isOpen) db.close();
        },
      };
    } catch (error) {
      if (db.isOpen) db.close();
      throw error;
    }
  }

  function inicializar(abrirBaseHttps) {
    validarVolumen();
    exigirVacio();
    const staging = mkdtempSync(join(directorio, '.demo-init-'));
    const temporal = join(staging, ARCHIVO);
    try {
      const db = abrirBaseHttps(temporal);
      let marca;
      try {
        identidad(db);
        sembrarSqliteDemo(db);
        verificarIntegridad(db);
        marca = identidad(db);
      } finally {
        db.close();
      }
      publicar(staging, marca);
    } finally {
      limpiarTemporal(staging, [ARCHIVO, MANIFIESTO, ARCHIVO + '-journal', ARCHIVO + '-wal', ARCHIVO + '-shm']);
    }
  }

  function rutaExterna(ruta) {
    if (!isAbsolute(ruta) || resolve(ruta) !== ruta || ruta === directorio) {
      throw errorDemo('RUTA_RESPALDO_INVALIDA');
    }
    const padre = dirname(ruta);
    if (realpathSync(padre) !== padre) throw errorDemo('RUTA_RESPALDO_INVALIDA');
    const volumen = metadatos(directorio);
    for (let actual = padre; ; actual = dirname(actual)) {
      const info = lstatSync(actual);
      if ((info.dev === volumen.dev && info.ino === volumen.ino) || actual === directorio) {
        throw errorDemo('RUTA_RESPALDO_INVALIDA');
      }
      if (dirname(actual) === actual) break;
    }
    return ruta;
  }

  async function respaldar(destino) {
    validarVolumen();
    const marca = procedencia();
    const paquete = rutaExterna(destino);
    mkdirSync(paquete, { mode: 0o700 });
    const copia = join(paquete, ARCHIVO);
    const temporal = copia + '.tmp';
    try {
      const origen = new DatabaseSync(rutaBase, { readOnly: true, timeout: ESPERA_SQLITE_MS });
      try {
        coincidencia(identidad(origen), marca);
        writeFileSync(temporal, '', { mode: 0o600, flag: 'wx' });
        await backup(origen, temporal);
      } finally {
        origen.close();
      }
      verificarCopiaAutonoma(temporal, marca);
      const sha = await sha256(temporal);
      linkSync(temporal, copia);
      unlinkSync(temporal);
      escribirManifiesto(join(paquete, MANIFIESTO), { ...marca, sha256: sha });
    } catch (error) {
      limpiarTemporal(paquete, [ARCHIVO, ARCHIVO + '.tmp', MANIFIESTO, ARCHIVO + '.tmp-journal',
        ARCHIVO + '.tmp-wal', ARCHIVO + '.tmp-shm']);
      throw error;
    }
  }

  async function restaurar(origen) {
    validarVolumen();
    exigirVacio();
    const paquete = rutaExterna(origen);
    if (!metadatos(paquete)?.isDirectory() || realpathSync(paquete) !== paquete) {
      throw errorDemo('RESPALDO_INVALIDO');
    }
    const marca = leerManifiesto(join(paquete, MANIFIESTO), true);
    const copia = join(paquete, ARCHIVO);
    archivoRegular(copia, 'RESPALDO_INVALIDO');
    const staging = mkdtempSync(join(directorio, '.demo-restore-'));
    const temporal = join(staging, ARCHIVO);
    try {
      await copyFile(copia, temporal, constants.COPYFILE_EXCL);
      chmodSync(temporal, 0o600);
      if (await sha256(temporal) !== marca.sha256) throw errorDemo('RESPALDO_INVALIDO');
      const verificada = inspeccionar(temporal, db => {
        const real = identidad(db);
        coincidencia(real, marca);
        verificarIntegridad(db);
        return real;
      });
      publicar(staging, verificada);
    } finally {
      limpiarTemporal(staging, [ARCHIVO, MANIFIESTO, ARCHIVO + '-wal', ARCHIVO + '-shm']);
    }
  }

  return { abrir, inicializar, respaldar, restaurar };
}

const persistencia = crearPersistenciaDemo({
  directorio: '/data', validarMontaje: validarMontajeLinux, validarPermisos: validarPermisosLinux,
});

export function abrirSqliteDemo(ruta, abrirBaseHttps) {
  process.umask(0o077);
  return persistencia.abrir(ruta, abrirBaseHttps);
}

async function ejecutar([orden, destino, ...extra]) {
  process.umask(0o077);
  if (extra.length) throw errorDemo('OPERACION_SQLITE_INVALIDA');
  if (orden === 'inicializar' && destino === undefined) {
    const { abrirBaseHttps } = await import('../dist-demo-publica/src/piloto/infraestructura/base-https.js');
    persistencia.inicializar(abrirBaseHttps);
  } else if (orden === 'respaldar' && destino) {
    await persistencia.respaldar(destino);
  } else if (orden === 'restaurar' && destino) {
    await persistencia.restaurar(destino);
  } else {
    throw errorDemo('OPERACION_SQLITE_INVALIDA');
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await ejecutar(process.argv.slice(2));
  } catch {
    console.error('No se pudo completar la operación SQLite DEMO.');
    process.exitCode = 1;
  }
}
