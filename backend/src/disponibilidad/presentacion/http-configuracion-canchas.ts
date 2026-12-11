// HTTP DH-UX02-01/02 · Configuración de canchas y declaraciones del propietario.
// Mismas fronteras que CF01: sesión M01, Origin exacto en mutaciones, Idempotency-Key, JSON ≤ 64 KiB y no-store.

import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import type { ConfiguracionCanchasCf01 } from "../aplicacion/configuracion-canchas.js";
import { ErrorCf01, type GestionOcupacionCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import { ErrorM04 } from "../aplicacion/gestion-horario-m04.js";
import { ContencionCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import { idCf01 } from "../dominio/validacion-cf01.js";
import { entradaConfiguracionCanchas, entradaDeclaracion, motivoRevocacion } from "./dto-configuracion-canchas.js";
import { ERRORES_M04, leerJson, responder, tieneCuerpo } from "./http-disponibilidad-https.js";

const base = "/api/v1/propietario/establecimientos";
const raiz = base + "/{establecimientoId}";
export const RUTAS_CONFIGURACION_CANCHAS = {
  configuracion: raiz + "/configuracion-canchas",
  declaraciones: raiz + "/declaraciones-compromisos",
  revocacion: raiz + "/declaraciones-compromisos/{declaracionId}/revocacion",
} as const;
const patron = new RegExp("^" + base + "/([^/]+)/(configuracion-canchas|declaraciones-compromisos)(?:/([^/]+)/(revocacion))?$");
const CABECERAS_PROHIBIDAS = ["x-propietario-id", "x-usuario-id", "x-cliente-id", "x-rol", "x-roles", "x-permisos"];

export function crearHttpConfiguracionCanchas(gestion: GestionOcupacionCf01, servicio: ConfiguracionCanchasCf01, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, query = "", ...extra] = (req.url ?? "").split("?");
    const match = patron.exec(ruta);
    if (!match) return false;
    const [, id, coleccion, declaracionId, revocacion] = match;
    const configuracion = coleccion === "configuracion-canchas";
    if (configuracion && declaracionId) return false;
    const metodos = revocacion ? ["POST"] : ["GET", "POST"];
    const metodo = req.method ?? "";
    try {
      if (!metodos.includes(metodo)) {
        res.setHeader("Allow", metodos.join(", "));
        responder(res, 405, ERRORES_M04[405], metodo === "HEAD");
        return true;
      }
      const lectura = metodo === "GET";
      if (!idCf01(id) || (declaracionId !== undefined && !idCf01(declaracionId)) || query || extra.length
        || CABECERAS_PROHIBIDAS.some(h => h in req.headersDistinct)) throw new ErrorCf01(400);
      const token = leerToken(req);
      const origenValido = req.headersDistinct.origin?.length === 1 && req.headers.origin === origen;
      gestion.comprobar(token, id, lectura ? "espacio:leer" : "espacio:escribir", lectura || origenValido);
      if (lectura) {
        if (tieneCuerpo(req)) throw new ErrorCf01(400);
        responder(res, 200, configuracion ? servicio.estado(token, id) : servicio.listarDeclaraciones(token, id));
        return true;
      }
      const claves = req.headersDistinct["idempotency-key"];
      if (claves?.length !== 1 || !idCf01(claves[0])) throw new ErrorCf01(400);
      const json = await leerJson(req);
      const resultado = configuracion ? servicio.configurar(token, id, claves[0], entradaConfiguracionCanchas(json))
        : revocacion ? servicio.revocarDeclaracion(token, id, declaracionId!, claves[0], motivoRevocacion(json))
          : servicio.declarar(token, id, claves[0], entradaDeclaracion(json));
      responder(res, resultado.estado, resultado.dato);
    } catch (error) {
      if (error instanceof ContencionCf01) {
        res.setHeader("Retry-After", "1");
        responder(res, 503, { error: "contencion_temporal", mensaje: "El almacenamiento está ocupado. Reintente con la misma clave." });
        return true;
      }
      const estado = error instanceof ErrorCf01 || error instanceof ErrorM04 ? error.estado : 503;
      if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      responder(res, estado, estado === 409 && error instanceof ErrorCf01
        ? { error: error.codigo, mensaje: "No se cumplen las precondiciones de la operación.", ...error.detalle }
        : ERRORES_M04[estado as keyof typeof ERRORES_M04]);
    } finally {
      req.resume();
    }
    return true;
  };
}
