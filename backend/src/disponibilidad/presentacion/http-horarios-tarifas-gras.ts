// HTTP DH-UX02-03 · GET /api/v1/canchas/{recursoId}/horarios-tarifas?fecha=YYYY-MM-DD (público, sin efectos).

import type { IncomingMessage, ServerResponse } from "node:http";
import { ERRORES_USUARIOS } from "../../usuarios/presentacion/http-usuarios.js";
import { ErrorHorariosTarifas, type ConsultarHorariosTarifasGras } from "../aplicacion/consultar-horarios-tarifas-gras.js";

export const RUTA_HORARIOS_TARIFAS_GRAS = "/api/v1/canchas/{recursoId}/horarios-tarifas";
const ruta = /^\/api\/v1\/canchas\/([^/]+)\/horarios-tarifas$/;

export const ERRORES_HORARIOS_TARIFAS = {
  400: ERRORES_USUARIOS[400],
  404: { error: "cancha_no_encontrada", mensaje: "Cancha no encontrada." },
  405: ERRORES_USUARIOS[405],
  503: ERRORES_USUARIOS[503],
} as const;

export function crearHttpHorariosTarifasGras(consulta: ConsultarHorariosTarifasGras) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const [camino, ...consultas] = (req.url ?? "").split("?");
    const coincidencia = ruta.exec(camino);
    if (!coincidencia) return false;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.setHeader("Allow", "GET");
        res.end(req.method === "HEAD" ? undefined : JSON.stringify(ERRORES_HORARIOS_TARIFAS[405]));
        return true;
      }
      const fecha = consultas.length === 1 ? /^fecha=(\d{4}-\d{2}-\d{2})$/.exec(consultas[0])?.[1] : undefined;
      if (!fecha || camino.includes("#") || Number(req.headers["content-length"] ?? 0) > 0
        || req.headers["transfer-encoding"] !== undefined) throw new ErrorHorariosTarifas(400);
      let recursoId: string;
      try {
        recursoId = decodeURIComponent(coincidencia[1]);
      } catch {
        throw new ErrorHorariosTarifas(400);
      }
      const cuerpo = consulta.consultar(recursoId, fecha);
      res.statusCode = 200;
      res.end(JSON.stringify(cuerpo));
    } catch (error) {
      const estado = error instanceof ErrorHorariosTarifas ? error.estado : 503;
      res.statusCode = estado;
      res.end(JSON.stringify(ERRORES_HORARIOS_TARIFAS[estado]));
    } finally {
      req.resume();
    }
    return true;
  };
}
