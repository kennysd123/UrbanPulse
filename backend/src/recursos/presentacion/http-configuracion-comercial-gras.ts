// HTTP M03 · GET/PUT /api/v1/recursos/{recursoId}/configuracion-comercial-gras.
// Adaptador sin montar: A4 lo compone en HTTPS. Sesión por cookie, Origin exacto en PUT.

import type { IncomingMessage, ServerResponse } from "node:http";
import { leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { ErrorComercialGras } from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import {
  declaraCuerpo, decodificarSegmento, ERRORES_COMERCIALES_GRAS, exigirSinIdentidadDeclarada, leerJsonComercial,
  responderError, responderJson,
} from "../../establecimientos/presentacion/http-politica-comercial-gras.js";
import type { GestionConfiguracionComercialGras } from "../aplicacion/configuracion-comercial-gras.js";

export const RUTA_CONFIGURACION_COMERCIAL_GRAS = "/api/v1/recursos/{recursoId}/configuracion-comercial-gras";
const patronRuta = /^\/api\/v1\/recursos\/([^/?#]+)\/configuracion-comercial-gras$/;

/** Controlador HTTP privado de los específicos comerciales del recurso propio (M03). */
export function crearHttpConfiguracionComercialGras(gestion: GestionConfiguracionComercialGras, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const destino = req.url ?? "";
    const [ruta, ...consulta] = destino.split("?");
    const coincidencia = patronRuta.exec(ruta);
    if (!coincidencia) return false;
    const metodo = req.method ?? "";
    try {
      if (metodo !== "GET" && metodo !== "PUT") {
        res.setHeader("Allow", "GET, PUT");
        responderJson(res, 405, ERRORES_COMERCIALES_GRAS[405]);
        return true;
      }
      const token = leerToken(req);
      gestion.autorizar(token, metodo === "GET" ? "comercial-gras:leer" : "comercial-gras:escribir");
      if (metodo === "PUT" && req.headers.origin !== origen) throw new ErrorComercialGras(403);
      if (consulta.length || destino.includes("#")) throw new ErrorComercialGras(400);
      exigirSinIdentidadDeclarada(req);
      const recursoId = decodificarSegmento(coincidencia[1]);
      if (metodo === "GET") {
        if (declaraCuerpo(req)) throw new ErrorComercialGras(400);
        responderJson(res, 200, gestion.leer(token, recursoId));
      } else {
        const resultado = gestion.guardar(token, recursoId, await leerJsonComercial(req));
        responderJson(res, resultado.estado, resultado.cuerpo);
      }
    } catch (error) {
      responderError(res, error);
    } finally {
      req.resume();
    }
    return true;
  };
}
