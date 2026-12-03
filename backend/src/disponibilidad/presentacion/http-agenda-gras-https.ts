import type { IncomingMessage, ServerResponse } from "node:http";
import { ErrorAgendaGras, type ConsultarAgendaGrasHttps } from "../aplicacion/consultar-agenda-gras-https.js";
import { ERRORES_USUARIOS } from "../../usuarios/presentacion/http-usuarios.js";

const BASE = "/api/v1/canchas";
const rutaAgenda = new RegExp("^" + BASE + "/([^/]+)/agenda$");
export const RUTA_AGENDA_GRAS = BASE + "/{recursoId}/agenda";
export const ERRORES_AGENDA_GRAS = {
  400: ERRORES_USUARIOS[400],
  404: { error: "cancha_no_encontrada", mensaje: "Cancha no encontrada." },
  405: ERRORES_USUARIOS[405],
  503: ERRORES_USUARIOS[503],
} as const;

export function crearHttpAgendaGras(agenda: ConsultarAgendaGrasHttps) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const [ruta, ...consultas] = (req.url ?? "").split("?");
    const match = rutaAgenda.exec(ruta);
    if (!match) return false;

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.setHeader("Allow", "GET");
        res.end(req.method === "HEAD" ? undefined : JSON.stringify(ERRORES_AGENDA_GRAS[405]));
        return true;
      }
      const fecha = consultas.length === 1 ? /^fecha=(\d{4}-\d{2}-\d{2})$/.exec(consultas[0])?.[1] : undefined;
      if (!fecha || Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined) {
        throw new ErrorAgendaGras(400);
      }
      const cuerpo = agenda.consultar(match[1], fecha);
      res.statusCode = 200;
      res.end(JSON.stringify(cuerpo));
    } catch (error) {
      const estado = error instanceof ErrorAgendaGras ? error.estado : 503;
      res.statusCode = estado;
      res.end(JSON.stringify(ERRORES_AGENDA_GRAS[estado]));
    } finally {
      req.resume();
    }

    return true;
  };
}
