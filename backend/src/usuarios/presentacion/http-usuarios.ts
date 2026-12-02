import type { IncomingMessage, ServerResponse } from "node:http";
import type { AccesoUsuarios } from "../aplicacion/acceso-usuarios.js";
import type { LimitadorAcceso } from "../aplicacion/limites-acceso.js";
import { validarDatosAcceso } from "../dominio/datos-acceso.js";

export const RUTA_REGISTRO = "/api/v1/usuarios/registro";
export const RUTA_SESION = "/api/v1/usuarios/sesion";
export const COOKIE_SESION = "__Host-urbanpulse_sesion";
export const LIMITE_JSON = 4096;

export const ERRORES_USUARIOS = {
  400: { error: "solicitud_invalida", mensaje: "La solicitud no es válida." },
  401: { error: "no_autenticado", mensaje: "No se pudo autenticar la solicitud." },
  403: { error: "acceso_denegado", mensaje: "Acceso denegado." },
  404: { error: "no_encontrado", mensaje: "Recurso no disponible." },
  405: { error: "metodo_no_permitido", mensaje: "Método no permitido." },
  429: { error: "limite_intentos", mensaje: "Demasiados intentos. Intente nuevamente." },
  503: { error: "servicio_no_disponible", mensaje: "Servicio temporalmente no disponible." },
} as const;

export const DESAFIO_SESION = 'Session realm="UrbanPulse"';

function errorHttp(res: ServerResponse, estado: keyof typeof ERRORES_USUARIOS): void {
  if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
  res.statusCode = estado;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(ERRORES_USUARIOS[estado]));
}

export function leerToken(req: IncomingMessage): string | undefined {
  const prefijo = COOKIE_SESION + "=";
  const coincidencias = (req.headers.cookie ?? "").split(";").map(par => par.trim())
    .filter(par => par.startsWith(prefijo));
  if (coincidencias.length === 1) return coincidencias[0].slice(prefijo.length);
}

function emitirCookie(res: ServerResponse, token: string, expiracion: string): void {
  res.setHeader("Set-Cookie", `${COOKIE_SESION}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; ${expiracion}`);
}

function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headers["content-type"] ?? "";
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo)
    || Number(req.headers["content-length"]) > LIMITE_JSON) {
    return Promise.resolve(undefined);
  }
  return new Promise(resolve => {
    const partes: Buffer[] = [];
    let longitud = 0;
    const finalizar = (resultado: unknown) => {
      req.off("data", recibir);
      partes.length = 0;
      resolve(resultado);
    };
    const recibir = (parte: Buffer) => {
      longitud += parte.length;
      if (longitud > LIMITE_JSON) finalizar(undefined);
      else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => finalizar(undefined));
    req.once("close", () => finalizar(undefined));
    req.once("end", () => {
      try {
        finalizar(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes))));
      } catch {
        finalizar(undefined);
      }
    });
  });
}

export function crearHttpUsuarios(acceso: AccesoUsuarios, limitador: LimitadorAcceso, origen: string,
  registroHabilitado: boolean, documentacion?: (req: IncomingMessage, res: ServerResponse) => boolean) {
  const url = new URL(origen);
  if (url.protocol !== "https:" || url.origin !== origen) throw new Error("Origen HTTPS exacto requerido");

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (documentacion?.(req, res)) return;
      const registro = req.url === RUTA_REGISTRO && registroHabilitado;
      if (!registro && req.url !== RUTA_SESION) return errorHttp(res, 404);
      const metodo = req.method;
      if (metodo !== "POST" && (registro || (metodo !== "GET" && metodo !== "DELETE"))) {
        res.setHeader("Allow", registro ? "POST" : "GET, POST, DELETE");
        return errorHttp(res, 405);
      }
      if (metodo !== "GET" && req.headers.origin !== origen) return errorHttp(res, 403);
      const token = leerToken(req);
      if (metodo === "DELETE") {
        acceso.cerrar(token);
        emitirCookie(res, "", "Max-Age=0");
        res.statusCode = 204;
        res.end();
        return;
      }
      if (metodo === "GET") {
        const resultado = acceso.resolverPrincipal(token);
        if (resultado.estado === "credencial-invalida") return errorHttp(res, 401);
        if (resultado.estado === "fallo-tecnico") return errorHttp(res, 503);
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(resultado.principal));
        return;
      }
      const datos = validarDatosAcceso(await leerJson(req));
      if (!datos) return errorHttp(res, 400);
      // La dirección directa de la conexión es la única fuente para el límite por red.
      const cupo = limitador.admitir(req.socket.remoteAddress ?? "desconocida", datos.correo);
      if ("reintentarEn" in cupo) {
        res.setHeader("Retry-After", cupo.reintentarEn);
        return errorHttp(res, 429);
      }
      try {
        if (registro) {
          await acceso.registrar(datos);
          res.statusCode = 202;
          res.end();
          return;
        }
        const sesion = await acceso.iniciar(datos, token);
        if (!sesion) return errorHttp(res, 401);
        emitirCookie(res, sesion.token, `Expires=${new Date(sesion.venceEn).toUTCString()}`);
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(sesion.principal));
      } finally {
        cupo.liberar();
      }
    } catch {
      if (!res.headersSent) {
        res.removeHeader("Set-Cookie");
        errorHttp(res, 503);
      } else {
        res.destroy();
      }
    } finally {
      req.resume();
    }
  };
}
