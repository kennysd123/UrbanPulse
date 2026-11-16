import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { isAbsolute, resolve, dirname, basename, sep } from "node:path";
import {
  existsSync,
  statSync,
  lstatSync,
  realpathSync,
} from "node:fs";
import { RepositorioSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { ServidorSolicitudesHttp } from "./solicitudes/presentacion/servidor-solicitudes-http.js";

const PUERTO_DEFAULT = 3000;

export function resolverRutaCanonica(ruta: string): string {
  return resolverRutaCanonicaSegura(ruta);
}

function errorDeRuta(contexto: string, ruta: string, causa: unknown): Error {
  const code = (causa as NodeJS.ErrnoException).code ?? "UNKNOWN";
  return Object.assign(new Error(`${contexto} (${code}): ${ruta}`, { cause: causa }), { code });
}

export function resolverRutaCanonicaExistente(ruta: string): string {
  const rutaResuelta = resolve(ruta);
  try {
    return typeof realpathSync.native === "function"
      ? realpathSync.native(rutaResuelta)
      : realpathSync(rutaResuelta);
  } catch (err: unknown) {
    throw errorDeRuta("No se pudo resolver la ruta canonica", rutaResuelta, err);
  }
}

export function resolverRutaCanonicaSegura(ruta: string): string {
  let actual = resolve(ruta);
  const segmentosFaltantes: string[] = [];
  while (true) {
    try {
      lstatSync(actual);
    } catch (err: unknown) {
      // Solo una entrada ausente permite ascender. Un enlace roto existe para
      // lstat y debe fallar en realpath, sin intentar reconstruir su destino.
      const padre = dirname(actual);
      if ((err as NodeJS.ErrnoException).code !== "ENOENT" || padre === actual) {
        throw errorDeRuta("Error al inspeccionar la ruta", actual, err);
      }
      segmentosFaltantes.unshift(basename(actual));
      actual = padre;
      continue;
    }
    const canonica = resolverRutaCanonicaExistente(actual);
    if (segmentosFaltantes.length > 0 && !statSync(canonica).isDirectory()) {
      throw errorDeRuta("El ancestro no es un directorio", actual, { code: "ENOTDIR" });
    }
    return resolve(canonica, ...segmentosFaltantes);
  }
}

export function esDirectorioInsensibleAMayusculas(dirReferencia: string): boolean {
  const dirNorm = resolverRutaCanonicaSegura(dirReferencia);
  let existente = dirNorm;
  while (!existsSync(existente) && dirname(existente) !== existente) {
    existente = dirname(existente);
  }
  const nombre = basename(existente);
  const invertido = nombre.replace(/[a-zA-Z]/g, (letra) =>
    letra === letra.toLowerCase() ? letra.toUpperCase() : letra.toLowerCase());
  if (invertido === nombre) return false;
  const original = statSync(existente);
  try {
    const alternativo = statSync(resolve(dirname(existente), invertido));
    return original.ino === alternativo.ino && original.dev === alternativo.dev;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw errorDeRuta("No se pudo verificar la sensibilidad a mayusculas", existente, err);
  }
}

export function rutaEstaDentroDeDirectorio(
  rutaHijo: string,
  rutaPadreRaiz: string,
): boolean {
  const hijoNorm = resolve(rutaHijo);
  const padreNorm = resolve(rutaPadreRaiz);
  const insensible =
    esDirectorioInsensibleAMayusculas(padreNorm) ||
    esDirectorioInsensibleAMayusculas(hijoNorm);

  const h = insensible ? hijoNorm.toLowerCase() : hijoNorm;
  const p = insensible ? padreNorm.toLowerCase() : padreNorm;

  if (h === p) {
    return true;
  }

  const prefijoConSeparador = p.endsWith(sep) ? p : p + sep;
  return h.startsWith(prefijoConSeparador);
}

export function encontrarRaizRepositorio(desdeDirectorio?: string): string {
  let actual = resolve(desdeDirectorio ?? dirname(fileURLToPath(import.meta.url)));
  while (true) {
    if (existsSync(resolve(actual, ".git"))) {
      return resolverRutaCanonicaExistente(actual);
    }
    const padre = dirname(actual);
    if (padre === actual) {
      return resolve(actual);
    }
    actual = padre;
  }
}

export function validarRutaSqlite(
  rutaCruda: string | undefined,
  raizRepoPersonalizada?: string,
): string {
  if (!rutaCruda || rutaCruda.trim().length === 0) {
    throw new Error(
      "La variable de entorno URBANPULSE_SQLITE_PATH es obligatoria.\n" +
        "Debe indicar la ruta absoluta de un archivo SQLite fuera del checkout.\n" +
        "Ejemplo: URBANPULSE_SQLITE_PATH=/tmp/urbanpulse-demo.db node dist/src/app-demo.js",
    );
  }

  const ruta = rutaCruda.trim();
  if (!isAbsolute(ruta)) {
    throw new Error(
      `URBANPULSE_SQLITE_PATH debe ser una ruta absoluta. Recibido: ${ruta}`,
    );
  }

  const raizRepo = raizRepoPersonalizada ?? encontrarRaizRepositorio();
  let raizRepoReal: string;
  try {
    raizRepoReal = resolverRutaCanonicaExistente(raizRepo);
  } catch (err: unknown) {
    throw errorDeRuta("No se pudo verificar la raiz del repositorio", raizRepo, err);
  }

  const rutaNormalizada = resolve(ruta);
  const dirPadre = dirname(rutaNormalizada);

  let statsPadre: ReturnType<typeof statSync>;
  let dirPadreReal: string;
  try {
    statsPadre = statSync(dirPadre);
    dirPadreReal = resolverRutaCanonicaExistente(dirPadre);
  } catch (err: unknown) {
    const contexto = (err as NodeJS.ErrnoException).code === "ENOENT"
      ? "El directorio padre para la base de datos no existe o su enlace no se puede resolver"
      : "No se pudo verificar el directorio padre";
    throw errorDeRuta(contexto, dirPadre, err);
  }
  if (!statsPadre.isDirectory()) {
    throw errorDeRuta("La ruta padre de la base de datos no es un directorio", dirPadre, { code: "ENOTDIR" });
  }

  if (rutaEstaDentroDeDirectorio(dirPadreReal, raizRepoReal)) {
    throw new Error(
      "URBANPULSE_SQLITE_PATH debe residir fuera de TODO el repositorio UrbanPulse.\n" +
        `Repositorio: ${raizRepoReal}\nRuta recibida: ${rutaNormalizada}`,
    );
  }

  // Inspección de archivo o enlace simbólico si existe la ruta destino
  let lstatsDestino: ReturnType<typeof lstatSync> | undefined;
  try {
    lstatsDestino = lstatSync(rutaNormalizada);
  } catch (err: unknown) {
    const errorObj = err as { code?: string };
    if (errorObj.code === "ENOENT") {
      // El archivo todavía no existe; el directorio padre ya fue canónicamente validado fuera del repo
      return rutaNormalizada;
    }
    throw errorDeRuta("No se pudo verificar la ruta de la base de datos", rutaNormalizada, err);
  }

  if (lstatsDestino.isSymbolicLink()) {
    let destinoEnlaceReal: string;
    try {
      destinoEnlaceReal = resolverRutaCanonicaExistente(rutaNormalizada);
    } catch (err: unknown) {
      throw errorDeRuta("No se pudo verificar el destino del enlace simbolico", rutaNormalizada, err);
    }

    if (rutaEstaDentroDeDirectorio(destinoEnlaceReal, raizRepoReal)) {
      throw new Error(
        "URBANPULSE_SQLITE_PATH se resuelve mediante enlace simbolico dentro del repositorio.\n" +
          `Repositorio: ${raizRepoReal}\nRuta real: ${destinoEnlaceReal}`,
      );
    }
  } else {
    let archivoReal: string;
    try {
      archivoReal = resolverRutaCanonicaExistente(rutaNormalizada);
    } catch (err: unknown) {
      throw errorDeRuta("No se pudo verificar el archivo existente", rutaNormalizada, err);
    }

    if (rutaEstaDentroDeDirectorio(archivoReal, raizRepoReal)) {
      throw new Error(
        "URBANPULSE_SQLITE_PATH debe residir fuera de TODO el repositorio UrbanPulse.\n" +
          `Repositorio: ${raizRepoReal}\nRuta real: ${archivoReal}`,
      );
    }
  }

  return rutaNormalizada;
}

function obtenerRutaSqlite(): string {
  try {
    return validarRutaSqlite(process.env["URBANPULSE_SQLITE_PATH"]);
  } catch (err) {
    if (err instanceof Error) {
      console.error(`ERROR: ${err.message}`);
    } else {
      console.error("ERROR inesperado al validar URBANPULSE_SQLITE_PATH:", err);
    }
    process.exit(1);
  }
}

async function iniciar(): Promise<void> {
  const rutaSqlite = obtenerRutaSqlite();
  const puertoDeseado = Number(process.env["URBANPULSE_PUERTO"]) || PUERTO_DEFAULT;

  console.log(`[app-demo] Base de datos SQLite validada: ${rutaSqlite}`);
  const db = new DatabaseSync(rutaSqlite);
  const repositorio = new RepositorioSolicitudesEventoSql(db);
  const servidor = new ServidorSolicitudesHttp(repositorio, repositorio);

  const info = await servidor.iniciar(puertoDeseado);
  console.log(
    `[app-demo] Servidor de demostración escuchando en ${info.url}\n` +
      `[app-demo] Endpoint: POST ${info.url}/api/v1/solicitudes-evento\n` +
      `[app-demo] Swagger UI: ${info.url}/docs\n` +
      `[app-demo] Presione Ctrl+C para finalizar de forma ordenada.`,
  );

  async function cerrar(): Promise<void> {
    console.log("\n[app-demo] Cerrando servidor y base de datos SQLite...");
    await servidor.detener();
    repositorio.cerrar();
    console.log("[app-demo] Cierre ordenado completo.");
    process.exit(0);
  }

  process.on("SIGINT", () => { void cerrar(); });
  process.on("SIGTERM", () => { void cerrar(); });
}

// Iniciar solo si es ejecutado directamente como script principal
const esEjecucionDirecta =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (esEjecucionDirecta) {
  void iniciar();
}
