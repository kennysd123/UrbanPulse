// HTTP UX02 R3 · Agenda operativa centralizada del propietario (solo lectura).
// Mismas fronteras que CF01: sesión M01 del titular, permiso `ocupacion:leer`, consulta estricta y no-store.

import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import type { ConsultarAgendaOperativa } from "../aplicacion/consultar-agenda-operativa.js";
import { ErrorCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import { ContencionCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import { periodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import { idCf01 } from "../dominio/validacion-cf01.js";
import { queryCf01 } from "./dto-cf01.js";
import { ERRORES_M04, responder, tieneCuerpo } from "./http-disponibilidad-https.js";

const base = "/api/v1/propietario/establecimientos";
export const RUTA_AGENDA_OPERATIVA = base + "/{establecimientoId}/agenda-operativa";
const patron = new RegExp("^" + base + "/([^/]+)/agenda-operativa$");
const CABECERAS_PROHIBIDAS = ["x-propietario-id", "x-usuario-id", "x-cliente-id", "x-rol", "x-roles", "x-permisos"];

export function crearHttpAgendaOperativa(consulta: ConsultarAgendaOperativa) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const [ruta, query = "", ...extra] = (req.url ?? "").split("?");
    const match = patron.exec(ruta);
    if (!match) return false;
    const id = match[1];
    const metodo = req.method ?? "";
    try {
      if (metodo !== "GET") {
        res.setHeader("Allow", "GET");
        responder(res, 405, ERRORES_M04[405], metodo === "HEAD");
        return true;
      }
      if (!idCf01(id) || extra.length || tieneCuerpo(req) || CABECERAS_PROHIBIDAS.some(h => h in req.headersDistinct)) {
        throw new ErrorCf01(400);
      }
      const p = queryCf01(query, ["desde", "hasta", "zona"]);
      const periodo = periodoOperativo(p.get("desde"), p.get("hasta"), p.get("zona") ?? "America/Lima");
      if (!periodo) throw new ErrorCf01(400);
      responder(res, 200, consulta.consultar(leerToken(req), id, periodo));
    } catch (error) {
      if (error instanceof ContencionCf01) {
        res.setHeader("Retry-After", "1");
        responder(res, 503, { error: "contencion_temporal", mensaje: "El almacenamiento está ocupado. Reintente." });
        return true;
      }
      const estado = error instanceof ErrorCf01 ? error.estado : 503;
      if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      responder(res, estado, estado === 409 && error instanceof ErrorCf01
        ? { error: error.codigo, mensaje: "No se cumplen las precondiciones de la operación." }
        : ERRORES_M04[estado as keyof typeof ERRORES_M04]);
    } finally {
      req.resume();
    }
    return true;
  };
}
