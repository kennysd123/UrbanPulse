import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { ERRORES_USUARIOS } from "../../usuarios/presentacion/http-usuarios.js";

type Atender = (req: IncomingMessage, res: ServerResponse) => boolean | Promise<boolean>;
export type EventoRuntime = "runtime_listening" | "startup_failed" | "shutdown_started" |
  "shutdown_completed" | "shutdown_failed" | "readiness_lost" | "readiness_restored" | "request_failed";

export interface ObservabilidadDemo {
  atenderSaludRuntime(req: IncomingMessage, res: ServerResponse, disponible: () => boolean): void;
  logRuntime(evento: EventoRuntime): void;
}

interface Opciones {
  webDist: string;
  establecimientos: Atender;
  agenda: Atender;
  observabilidad: ObservabilidadDemo;
  disponibleSqlite(): boolean;
  cerrarSqlite(): void;
}

const catalogo = /^\/api\/v1\/establecimientos(?:\/[^/]+)?$/;
const agenda = /^\/api\/v1\/canchas\/[^/]+\/agenda$/;
const rutaWeb = /^\/(?:establecimientos(?:\/[A-Za-z0-9_-]{1,64}(?:\/recursos\/[A-Za-z0-9_-]{1,64})?)?\/?)?$/;
const rutaAsset = /^\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.[A-Za-z0-9]+$/;
const DRENAJE_MS = 5_000;
const tipos = new Map([
  [".js", "text/javascript; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".ico", "image/x-icon"], [".png", "image/png"], [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"], [".webp", "image/webp"], [".avif", "image/avif"],
  [".svg", "image/svg+xml"], [".woff", "font/woff"], [".woff2", "font/woff2"],
]);

function errorHttp(req: IncomingMessage, res: ServerResponse, estado: 400 | 404 | 405 | 503) {
  res.writeHead(estado, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(req.method === "HEAD" ? undefined : JSON.stringify(ERRORES_USUARIOS[estado]));
}

async function archivoPublico(raiz: string, ruta: string) {
  const archivo = await realpath(join(raiz, ruta));
  const local = relative(raiz, archivo);
  if (!local || local === ".." || local.startsWith(".." + sep) || isAbsolute(local) ||
    local !== ruta.replaceAll("/", sep) || !(await stat(archivo)).isFile()) {
    return undefined;
  }
  return readFile(archivo);
}

export async function crearServidorDemoPublica(opciones: Opciones) {
  if (!isAbsolute(opciones.webDist)) throw new Error("La raíz web requiere una ruta absoluta");
  const raiz = await realpath(opciones.webDist);
  const index = await archivoPublico(raiz, "index.html");
  if (!index?.length) throw new Error("Build web ausente");

  let listo = false;
  let ultimaSalud: boolean | undefined;
  let cerrando: Promise<void> | undefined;
  const { logRuntime, atenderSaludRuntime } = opciones.observabilidad;

  const disponible = () => {
    if (!listo) return false;
    let sano: boolean;
    try {
      sano = opciones.disponibleSqlite() === true;
    } catch {
      sano = false;
    }
    if (sano !== ultimaSalud && (!sano || ultimaSalud === false)) {
      logRuntime(sano ? "readiness_restored" : "readiness_lost");
    }
    ultimaSalud = sano;
    return sano;
  };

  async function atender(req: IncomingMessage, res: ServerResponse) {
    const destino = req.url ?? "";
    const [ruta] = destino.split("?", 1);
    res.setHeader("X-Content-Type-Options", "nosniff");
    const salud = ruta === "/healthz";
    const lectura = catalogo.test(ruta) ? opciones.establecimientos : agenda.test(ruta) ? opciones.agenda : undefined;
    if (salud || lectura) {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        return errorHttp(req, res, 405);
      }
      if (salud) {
        if (destino.includes("?") || req.headers["transfer-encoding"] !== undefined ||
          Number(req.headers["content-length"] ?? 0) > 0) {
          return errorHttp(req, res, 400);
        }
        return atenderSaludRuntime(req, res, disponible);
      }
      if (lectura && await lectura(req, res)) return;
      return errorHttp(req, res, 404);
    }
    if (req.method === "GET" || req.method === "HEAD") {
      const tipo = tipos.get(extname(ruta));
      if (tipo && (ruta === "/favicon.ico" || rutaAsset.test(ruta))) {
        const cuerpo = await archivoPublico(raiz, ruta.slice(1)).catch(() => undefined);
        if (cuerpo) {
          res.writeHead(200, { "Content-Type": tipo, "Content-Length": cuerpo.length });
          return res.end(req.method === "HEAD" ? undefined : cuerpo);
        }
      }
      if (rutaWeb.test(ruta)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(req.method === "HEAD" ? undefined : index);
      }
    }
    return errorHttp(req, res, 404);
  }

  const servidor = createServer((req, res) => {
    void atender(req, res).catch(() => {
      logRuntime("request_failed");
      if (res.headersSent) res.destroy();
      else errorHttp(req, res, 503);
    });
  });
  servidor.on("upgrade", (_req, socket) => socket.destroy());

  return {
    servidor,
    escuchar(puerto: number, host: string): Promise<void> {
      return new Promise((resolve, reject) => {
        servidor.once("error", reject);
        servidor.listen(puerto, host, () => {
          servidor.off("error", reject);
          listo = true;
          logRuntime("runtime_listening");
          resolve();
        });
      });
    },
    cerrar(): Promise<void> {
      if (cerrando) return cerrando;
      listo = false;
      logRuntime("shutdown_started");
      cerrando = new Promise<void>((resolve, reject) => {
        const plazo = setTimeout(() => servidor.closeAllConnections(), DRENAJE_MS);
        servidor.close(error => {
          clearTimeout(plazo);
          try {
            opciones.cerrarSqlite();
            if (error) throw error;
            logRuntime("shutdown_completed");
            resolve();
          } catch (motivo) {
            logRuntime("shutdown_failed");
            reject(motivo);
          }
        });
      });
      return cerrando;
    },
  };
}
