import type { IncomingMessage, ServerResponse } from "node:http";
import type { GestionarRecursosPropiosDemo } from "../aplicacion/gestionar-recursos-propios-demo.js";
import { leerPaginacionSolicitudes } from "../../solicitudes/presentacion/controlador-coleccion-solicitudes-evento.js";
import { recibirJson } from "../../solicitudes/presentacion/controlador-solicitudes-contextuales-demo.js";

const BASE = "/api/v1/propietario/establecimientos";
export const RUTA_RECURSOS_PROPIOS = `${BASE}/{establecimientoId}/recursos`;
export const RUTA_RECURSO_PROPIO = `${RUTA_RECURSOS_PROPIOS}/{recursoId}`;
export const RUTA_ACTIVAR_RECURSO_PROPIO = `${RUTA_RECURSO_PROPIO}/activar`;
export const RUTA_DESACTIVAR_RECURSO_PROPIO = `${RUTA_RECURSO_PROPIO}/desactivar`;

export const ERRORES_RECURSOS_PROPIOS = {
  "entrada-invalida": [400, "entrada_invalida", "La petición no cumple el contrato de recursos."],
  "sin-credencial": [401, "credencial_invalida", "Se requiere una credencial válida."],
  prohibida: [403, "operacion_denegada", "La operación requiere rol propietario."],
  "no-encontrado": [404, "recurso_no_encontrado", "No se encontró la ficha o el recurso solicitado."],
  "metodo-no-permitido": [405, "metodo_no_permitido", "El método no se admite en esta ruta."],
  "establecimiento-retirado": [409, "establecimiento_retirado", "El establecimiento retirado solo admite consulta."],
  "modalidad-incompatible": [409, "modalidad_incompatible", "El recurso tiene una modalidad incompatible con la categoría."],
  "compromisos-no-acreditados": [409, "compromisos_no_acreditados", "La demo carece de evidencia completa de compromisos para desactivar el recurso."],
  "error-interno": [500, "error_fatal", "Error inesperado al procesar la petición."],
  "fallo-tecnico": [503, "servicio_no_disponible", "No se pudo completar la operación."],
} as const;

export function esDestinoRecursosPropios(destino: string): boolean {
  const ruta = destino.replace(/^https?:\/\/[^/?#]+/i, "").split(/[?#]/, 1)[0];
  return /^\/api\/v1\/propietario\/establecimientos\/[^/]*\/recursos(?:\/|$)/.test(ruta);
}

export class ControladorRecursosPropiosDemo {
  constructor(private readonly casos: GestionarRecursosPropiosDemo) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const destino = req.url ?? "";
    const separador = destino.indexOf("?");
    const ruta = separador < 0 ? destino : destino.slice(0, separador);
    const coincidencia = /^\/api\/v1\/propietario\/establecimientos\/([^/]+)\/recursos(?:\/([^/]+)(?:\/(activar|desactivar))?)?$/.exec(ruta);
    const detalle = coincidencia?.[2] !== undefined;
    const accion = coincidencia?.[3];
    const allow = accion ? "POST" : detalle ? "GET, PATCH" : "GET, POST";
    const cuerpoDeclarado = req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"] ?? 0) > 0;

    const responder = (codigo: number, dato: unknown, location?: string) => {
      const contenido = JSON.stringify(dato);
      if (cuerpoDeclarado && !req.readableEnded) {
        res.shouldKeepAlive = false;
        req.resume();
      }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(contenido),
        "Cache-Control": "no-store",
        ...(codigo === 405 ? { Allow: allow } : {}),
        ...(codigo === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
        ...(location ? { Location: location } : {}),
        ...(!res.shouldKeepAlive ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : contenido);
    };
    const error = (estado: keyof typeof ERRORES_RECURSOS_PROPIOS) => {
      const [codigo, id, mensaje] = ERRORES_RECURSOS_PROPIOS[estado];
      responder(codigo, { error: id, mensaje });
    };

    if (!coincidencia || destino.includes("#")) return error("entrada-invalida");
    if (accion ? req.method !== "POST" : req.method !== "GET" && req.method !== (detalle ? "PATCH" : "POST")) {
      return error("metodo-no-permitido");
    }
    const listar = req.method === "GET" && !detalle;
    if ((separador >= 0 && !listar) || ((accion || req.method === "GET") && cuerpoDeclarado)) return error("entrada-invalida");
    let establecimientoId: string;
    let recursoId: string | undefined;
    try {
      establecimientoId = decodeURIComponent(coincidencia[1]);
      recursoId = detalle ? decodeURIComponent(coincidencia[2]) : undefined;
    } catch {
      return error("entrada-invalida");
    }

    try {
      const credencial = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? "")?.[1];
      const resultado = this.casos.ejecutar(credencial, establecimientoId,
        recursoId !== undefined && (accion === "activar" || accion === "desactivar")
          ? { tipo: accion, recursoId }
          : req.method === "GET"
          ? recursoId === undefined
            ? { tipo: "listar", pagina: leerPaginacionSolicitudes(separador < 0 ? "" : destino.slice(separador + 1)) }
            : { tipo: "consultar", recursoId }
          : recursoId === undefined
            ? { tipo: "registrar", cuerpo: await recibirJson(req) }
            : { tipo: "editar", recursoId, cuerpo: await recibirJson(req) });
      if (resultado.estado === "listada") {
        return responder(200, { recursos: resultado.recursos, navegacion: resultado.navegacion });
      }
      if (resultado.estado === "registrado") {
        const location = `${BASE}/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(resultado.recurso.recursoId)}`;
        return responder(201, { recurso: resultado.recurso }, location);
      }
      if (resultado.estado === "consultado" || resultado.estado === "editado") {
        return responder(200, { recurso: resultado.recurso });
      }
      if (resultado.estado === "actividad") {
        return responder(200, { recurso: resultado.recurso, cambioAplicado: resultado.cambioAplicado });
      }
      return error(resultado.estado);
    } catch {
      if (!res.headersSent) error("error-interno");
      else res.destroy();
    }
  }
}
