import type { IncomingMessage, ServerResponse } from "node:http";
import { consultarColeccionSolicitudesEvento, type PuertoLecturaColeccionSolicitudesEvento } from "../aplicacion/consultar-coleccion-solicitudes-evento.js";
export const RUTA_COLECCION_DEMO = "/api/v1/demo/solicitudes-evento";
export function esDestinoColeccionDemo(destino: string): boolean {
  return destino.split(/[?#]/, 1)[0] === RUTA_COLECCION_DEMO ||
    /^https?:\/\/[^/?#]+\/api\/v1\/demo\/solicitudes-evento(?:[?#]|$)/i.test(destino);
}
export function leerPaginacionSolicitudes(consulta: string): { limite?: number; desplazamiento?: number } | undefined {
  const entrada: { limite?: number; desplazamiento?: number } = {};
  for (const parte of consulta ? consulta.split("&") : []) {
    const coincidencia = /^(limite|desplazamiento)=(0|[1-9][0-9]*)$/.exec(parte);
    if (!coincidencia) return undefined;
    const clave = coincidencia[1] as keyof typeof entrada;
    if (clave in entrada) return undefined;
    entrada[clave] = Number(coincidencia[2]);
  }
  return entrada;
}
export class ControladorColeccionSolicitudesEvento {
  constructor(private readonly lectura: PuertoLecturaColeccionSolicitudesEvento) {}
  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const cuerpo = req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0;
    const responder = (codigo: number, dato: unknown): void => {
      const json = JSON.stringify(dato);
      if (cuerpo) { res.shouldKeepAlive = false; req.resume(); }
      res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(json),
        "Cache-Control": "no-store", ...(codigo === 405 ? { Allow: "GET" } : {}), ...(cuerpo ? { Connection: "close" } : {}) });
      res.end(req.method === "HEAD" ? undefined : json);
    };
    try {
      const destino = req.url ?? "";
      if (destino.split("?", 1)[0] !== RUTA_COLECCION_DEMO || destino.includes("#") || cuerpo) {
        responder(400, { error: "peticion_invalida", mensaje: "La consulta de colección no admite cuerpo ni fragmento y requiere una ruta de origen válida." }); return;
      }
      if (req.method !== "GET") {
        responder(405, { error: "metodo_no_permitido", mensaje: "La consulta de colección solo admite GET." }); return;
      }
      const consulta = destino.includes("?") ? destino.slice(destino.indexOf("?") + 1) : "";
      const entrada = leerPaginacionSolicitudes(consulta);
      const resultado = entrada ? await consultarColeccionSolicitudesEvento(entrada, this.lectura) : { estado: "parametros-invalidos" as const };
      if (resultado.estado === "parametros-invalidos") responder(400, { error: "parametros_invalidos", mensaje: "Solo se admiten limite entre 1 y 50 y desplazamiento entre 0 y 10000, sin repeticiones." });
      else if (resultado.estado === "lectura-no-acreditada") responder(503, { error: "lectura_no_acreditada", mensaje: "No se pudo completar la lectura de la colección en el almacenamiento local." });
      else responder(200, resultado);
    } catch {
      if (!res.headersSent) responder(500, { error: "error_interno", mensaje: "Ocurrió un error inesperado al procesar la consulta de colección." });
      else res.destroy();
    }
  }
}
