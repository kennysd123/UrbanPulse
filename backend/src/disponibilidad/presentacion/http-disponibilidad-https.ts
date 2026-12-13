import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, ERRORES_USUARIOS, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { ErrorM04, type GestionHorarioM04 } from "../aplicacion/gestion-horario-m04.js";

const BASE = "/api/v1/propietario/establecimientos";
export const RUTA_HORARIO_M04 = BASE + "/{establecimientoId}/horarios-atencion";
export const RUTA_BLOQUES_M04 = BASE + "/{establecimientoId}/recursos/{recursoId}/bloques";
const patron = new RegExp("^" + BASE + "/([^/]+)/(?:horarios-atencion|recursos/([^/]+)/bloques)$");
export const LIMITE_M04 = 64 * 1024;
export const ERRORES_M04 = {
  ...ERRORES_USUARIOS,
  413: { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." },
  415: { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." },
};

export function responder(res: ServerResponse, estado: number, cuerpo: unknown, omitirCuerpo = false): void {
  res.statusCode = estado;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(omitirCuerpo ? undefined : JSON.stringify(cuerpo));
}

export function tieneCuerpo(req: IncomingMessage) {
  return Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
}

export async function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    throw new ErrorM04(415);
  }
  if (Number(req.headers["content-length"]) > LIMITE_M04) throw new ErrorM04(413);
  const partes: Buffer[] = [];
  let total = 0;
  for await (const parte of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    total += parte.length;
    if (total > LIMITE_M04) throw new ErrorM04(413);
    partes.push(parte);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes)));
  } catch {
    throw new ErrorM04(400);
  }
}

export function crearHttpDisponibilidad(gestion: GestionHorarioM04, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...consultas] = (req.url ?? "").split("?");
    const match = patron.exec(ruta);
    if (!match) return false;
    const [, id, recursoId] = match;
    const put = req.method === "PUT" && recursoId === undefined;
    const token = leerToken(req);
    try {
      if (req.method !== "GET" && !put) {
        res.setHeader("Allow", recursoId ? "GET" : "GET, PUT");
        responder(res, 405, ERRORES_M04[405], req.method === "HEAD");
        return true;
      }
      const permiso = put ? "disponibilidad:horarios:escribir" : "disponibilidad:leer";
      const individual = !recursoId && consultas.length === 1
        ? /^recursoId=([a-zA-Z0-9_-]{1,64})$/.exec(consultas[0])?.[1] : undefined;
      gestion.prevalidar(token, permiso, id, recursoId ?? individual, !put || req.headers.origin === origen);
      if (["x-propietario-id", "x-usuario-id", "x-cliente-id", "x-rol", "x-roles", "x-permisos"]
        .some(h => h in req.headersDistinct) || ruta.includes("#")) throw new ErrorM04(400);
      if (!recursoId && consultas.length && !individual) throw new ErrorM04(400);
      if (put) {
        const cuerpo = await leerJson(req);
        const resultado = individual ? gestion.editarLimite(token, id, individual, cuerpo) : gestion.editar(token, id, cuerpo);
        if (resultado.estado === 201) res.setHeader("Location", req.url!);
        responder(res, resultado.estado, resultado.dato);
      } else {
        if (tieneCuerpo(req)) throw new ErrorM04(400);
        if (recursoId) {
          const fecha = consultas.length === 1 ? /^fecha=(\d{4}-\d{2}-\d{2})$/.exec(consultas[0])?.[1] : undefined;
          if (!fecha) throw new ErrorM04(400);
          responder(res, 200, gestion.bloques(token, id, recursoId, fecha));
        } else {
          responder(res, 200, individual ? gestion.limite(token, id, individual) : gestion.horario(token, id));
        }
      }
    } catch (error) {
      const estado = error instanceof ErrorM04 ? error.estado : 503;
      if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      responder(res, estado, estado === 409 && error instanceof ErrorM04
        ? error.codigo === "horario_incompatible"
          ? { error: error.codigo, mensaje: "El horario nuevo deja fuera compromisos ya registrados.", ...error.detalle }
          : { error: error.codigo, mensaje: "La configuración no cumple las precondiciones de la operación." }
        : ERRORES_M04[estado as keyof typeof ERRORES_M04]);
    } finally {
      req.resume();
    }
    return true;
  };
}
