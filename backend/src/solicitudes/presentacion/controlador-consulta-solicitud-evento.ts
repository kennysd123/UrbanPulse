import type { IncomingMessage, ServerResponse } from "node:http";
import { consultarSolicitudEvento, type PuertoLecturaSolicitudEvento } from "../aplicacion/consultar-solicitud-evento.js";
import { RUTA_SOLICITUDES_EVENTO } from "./controlador-solicitud-evento.js";

const PREFIJO = `${RUTA_SOLICITUDES_EVENTO}/`;

/** Clasifica sin normalizar: las formas absolutas candidatas se rechazan después. */
export function esDestinoConsultaSolicitudEvento(destino: string): boolean {
  return destino.startsWith(PREFIJO) ||
    /^https?:\/\/[^/?#]+\/api\/v1\/solicitudes-evento\//i.test(destino);
}

export class ControladorConsultaSolicitudEvento {
  constructor(private readonly lectura: PuertoLecturaSolicitudEvento) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const cuerpoDeclarado = req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"] ?? 0) > 0;
    const responder = (codigo: number, cuerpo: unknown): void => {
      const contenido = JSON.stringify(cuerpo);
      // No esperar a que un cliente termine de enviar un cuerpo rechazado.
      if (cuerpoDeclarado) { res.shouldKeepAlive = false; req.resume(); }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(contenido, "utf-8"),
        "Cache-Control": "no-store",
        ...(cuerpoDeclarado ? { Connection: "close" } : {}),
      });
      res.end(contenido);
    };
    const rutaInvalida = (): void => responder(400, {
      error: "ruta_invalida",
      mensaje: "La ruta debe contener un único identificador correctamente codificado.",
    });
    const destino = req.url ?? "";
    const ruta = destino.split("?", 1)[0];
    if (!destino.startsWith(PREFIJO) || destino.includes("#")) return rutaInvalida();
    const segmento = ruta.slice(PREFIJO.length);
    if (!segmento || segmento.includes("/") || segmento.includes("\\")) return rutaInvalida();
    let solicitudId: string;
    try { solicitudId = decodeURIComponent(segmento); }
    catch { return rutaInvalida(); }
    if (solicitudId === "." || solicitudId === "..") return rutaInvalida();
    if (destino.includes("?") || cuerpoDeclarado) {
      responder(400, {
        error: "peticion_invalida",
        mensaje: "La consulta por identificador no admite parámetros de consulta ni cuerpo.",
      });
      return;
    }
    const resultado = await consultarSolicitudEvento({ solicitudId }, this.lectura);
    switch (resultado.estado) {
      case "encontrada": responder(200, resultado); return;
      case "identificador-invalido": responder(400, {
        error: "identificador_invalido",
        mensaje: "El identificador de solicitud no puede estar vacío ni contener solo espacios.",
      }); return;
      case "inexistente": responder(404, {
        error: "solicitud_no_encontrada",
        mensaje: "No existe una solicitud con el identificador indicado.",
      }); return;
      case "lectura-no-acreditada": responder(503, {
        error: "lectura_no_acreditada",
        mensaje: "No se pudo completar la lectura de la solicitud en el almacenamiento local.",
      }); return;
    }
  }
}
