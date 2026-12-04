import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { ErrorCf01, type GestionOcupacionCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import { ErrorM04 } from "../aplicacion/gestion-horario-m04.js";
import { ContencionCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import { idCf01 } from "../dominio/validacion-cf01.js";
import { instanteCivilCf01 } from "../dominio/periodo-operativo-cf01.js";
import { altaCf01, propuestaCf01, queryCf01, revocacionCf01, revisionOcupacionCf01, ventanaCf01 } from "./dto-cf01.js";
import { ERRORES_M04, leerJson, responder, tieneCuerpo } from "./http-disponibilidad-https.js";

const base = "/api/v1/propietario/establecimientos";
const raiz = base + "/{establecimientoId}";
export const rutasCf01 = {
  espacio: raiz + "/configuracion-espacial",
  ocupaciones: raiz + "/ocupaciones",
  ocupacion: raiz + "/ocupaciones/{ocupacionId}",
  revocacion: raiz + "/ocupaciones/{ocupacionId}/revocacion",
};
const patron = new RegExp("^" + base + "/([^/]+)/(configuracion-espacial|ocupaciones)(?:/([^/]+)(/revocacion)?)?$");

export function crearHttpCf01(gestion: GestionOcupacionCf01, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, query = "", ...extra] = (req.url ?? "").split("?");
    const match = patron.exec(ruta);
    if (!match) return false;
    const [, id, coleccion, ocupacionId, revocacion] = match;
    const espacial = coleccion === "configuracion-espacial";
    if (espacial && ocupacionId) return false;
    const metodos = espacial ? ["GET", "PUT"] : !ocupacionId ? ["GET", "POST"] : revocacion ? ["POST"] : ["PATCH"];
    const metodo = req.method ?? "";
    try {
      if (!metodos.includes(metodo)) {
        res.setHeader("Allow", metodos.join(", "));
        responder(res, 405, ERRORES_M04[405], metodo === "HEAD");
        return true;
      }
      const lectura = metodo === "GET";
      if (!idCf01(id) || (ocupacionId !== undefined && !idCf01(ocupacionId)) || extra.length
        || ["x-propietario-id", "x-usuario-id", "x-cliente-id", "x-rol", "x-roles", "x-permisos"]
          .some(h => h in req.headersDistinct)) throw new ErrorCf01(400);
      const token = leerToken(req);
      const permiso = espacial ? lectura ? "espacio:leer" : "espacio:escribir"
        : lectura ? "ocupacion:leer" : "ocupacion:escribir";
      const origenValido = req.headersDistinct.origin?.length === 1 && req.headers.origin === origen;
      gestion.comprobar(token, id, permiso, lectura || origenValido);
      if (lectura) {
        if (tieneCuerpo(req)) throw new ErrorCf01(400);
        if (espacial) {
          const fecha = queryCf01(query, ["fechaHora"]).get("fechaHora");
          const instante = fecha === null ? undefined : instanteCivilCf01(fecha);
          if (fecha !== null && instante === undefined) throw new ErrorCf01(400);
          responder(res, 200, gestion.configuracion(token, id, instante));
        } else {
          const { periodo, filtros } = ventanaCf01(query);
          responder(res, 200, gestion.listar(token, id, periodo, filtros));
        }
      } else {
        const claves = req.headersDistinct["idempotency-key"];
        if (query || claves?.length !== 1 || !idCf01(claves[0])) throw new ErrorCf01(400);
        const clave = claves[0];
        const json = await leerJson(req);
        const resultado = espacial ? gestion.configurar(token, id, clave, propuestaCf01(json))
          : !ocupacionId ? gestion.alta(token, id, clave, altaCf01(json))
            : revocacion ? gestion.revocar(token, id, ocupacionId, clave, revocacionCf01(json))
              : gestion.revisar(token, id, ocupacionId, clave, revisionOcupacionCf01(json));
        responder(res, resultado.estado, resultado.dato);
      }
    } catch (error) {
      const estado = error instanceof ErrorCf01 || error instanceof ErrorM04 ? error.estado : 503;
      if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      if (error instanceof ContencionCf01) {
        responder(res, 503, { error: "contencion_temporal", mensaje: "El almacenamiento está ocupado. Reintente con la misma clave." });
        return true;
      }
      responder(res, estado, estado === 409 && error instanceof ErrorCf01
        ? { error: error.codigo, mensaje: "No se cumplen las precondiciones de la operación." }
        : ERRORES_M04[estado as keyof typeof ERRORES_M04]);
    } finally {
      req.resume();
    }
    return true;
  };
}
