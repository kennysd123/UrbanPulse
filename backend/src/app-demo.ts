import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { isAbsolute, resolve, dirname, sep } from "node:path";
import { existsSync, statSync, realpathSync } from "node:fs";
import { RepositorioSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { ServidorSolicitudesHttp } from "./solicitudes/presentacion/servidor-solicitudes-http.js";

const PUERTO_DEFAULT = 3000;

export function encontrarRaizRepositorio(desdeDirectorio?: string): string {
  let actual = resolve(desdeDirectorio ?? dirname(fileURLToPath(import.meta.url)));
  while (true) {
    if (existsSync(resolve(actual, ".git"))) {
      try {
        return realpathSync(actual);
      } catch {
        return actual;
      }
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
    raizRepoReal = realpathSync(raizRepo);
  } catch {
    raizRepoReal = resolve(raizRepo);
  }

  const rutaNormalizada = resolve(ruta);
  const dirPadre = dirname(rutaNormalizada);

  if (!existsSync(dirPadre)) {
    throw new Error(
      `El directorio padre para la base de datos no existe: ${dirPadre}`,
    );
  }

  let dirPadreReal: string;
  try {
    const statsPadre = statSync(dirPadre);
    if (!statsPadre.isDirectory()) {
      throw new Error(
        `La ruta padre de la base de datos no es un directorio: ${dirPadre}`,
      );
    }
    dirPadreReal = realpathSync(dirPadre);
  } catch (err) {
    if (err instanceof Error && err.message.includes("no es un directorio")) {
      throw err;
    }
    throw new Error(`No se pudo verificar el directorio padre: ${dirPadre}`);
  }

  if (
    dirPadreReal === raizRepoReal ||
    dirPadreReal.startsWith(raizRepoReal + sep)
  ) {
    throw new Error(
      "URBANPULSE_SQLITE_PATH debe residir fuera de TODO el repositorio UrbanPulse.\n" +
        `Repositorio: ${raizRepoReal}\nRuta recibida: ${rutaNormalizada}`,
    );
  }

  if (existsSync(rutaNormalizada)) {
    try {
      const archivoReal = realpathSync(rutaNormalizada);
      if (
        archivoReal === raizRepoReal ||
        archivoReal.startsWith(raizRepoReal + sep)
      ) {
        throw new Error(
          "URBANPULSE_SQLITE_PATH se resuelve mediante enlace simbolico dentro del repositorio.\n" +
            `Repositorio: ${raizRepoReal}\nRuta real: ${archivoReal}`,
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("dentro del repositorio")) {
        throw err;
      }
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
  const servidor = new ServidorSolicitudesHttp(repositorio);

  const info = await servidor.iniciar(puertoDeseado);
  console.log(
    `[app-demo] Servidor de demostración escuchando en ${info.url}\n` +
      `[app-demo] Endpoint: POST ${info.url}/api/v1/solicitudes-evento\n` +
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
