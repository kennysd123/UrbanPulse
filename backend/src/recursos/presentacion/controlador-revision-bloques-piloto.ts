import type { IncomingMessage, ServerResponse } from "node:http";
import {
  derivarFechasAgendaPublicaR3, type PuertoNotificacionAgendaPublica,
} from "../../disponibilidad/aplicacion/puerto-notificacion-agenda-publica.js";
import { recibirJson } from "../../solicitudes/presentacion/controlador-solicitudes-contextuales-demo.js";
import type { RevisarBloquesCanchaDemo } from "../aplicacion/revisar-bloques-cancha-demo.js";
import { ERRORES_RECURSOS_PROPIOS, RUTA_RECURSO_PROPIO } from "./controlador-recursos-propios-demo.js";

export const RUTA_REVISION_BLOQUES = `${RUTA_RECURSO_PROPIO}/revisiones-bloques`;
const RUTA = /^\/api\/v1\/propietario\/establecimientos\/([^/]+)\/recursos\/([^/]+)\/revisiones-bloques$/;
export function esDestinoRevisionBloques(url: string): boolean {
  return RUTA.test(url.split(/[?#]/, 1)[0]);
}

export const ERRORES_REVISION_BLOQUES = {
  "entrada-invalida": [400, "entrada_invalida", "La petición no cumple el contrato de revisión de bloques."],
  "sin-credencial": ERRORES_RECURSOS_PROPIOS["sin-credencial"],
  prohibida: ERRORES_RECURSOS_PROPIOS.prohibida,
  "no-encontrado": ERRORES_RECURSOS_PROPIOS["no-encontrado"],
  "metodo-no-permitido": ERRORES_RECURSOS_PROPIOS["metodo-no-permitido"],
  recurso_no_elegible: [409, "recurso_no_elegible", "La cancha propia no es elegible para el piloto."],
  revision_no_determinable: [409, "revision_no_determinable", "La fecha no tiene una revisión vigente única."],
  revision_desactualizada: [409, "revision_desactualizada", "La configuración cambió. Consulte la revisión vigente."],
  solapamiento_configuracion: [409, "solapamiento_configuracion", "La propuesta contiene un solapamiento de bloques."],
  compromiso_pertinente: [409, "compromiso_pertinente", "Un compromiso sintético impide el cambio."],
  cobertura_insuficiente: [409, "cobertura_insuficiente", "El piloto carece de cobertura acreditada para el cambio."],
  fuente_incoherente: [409, "fuente_incoherente", "La fuente sintética no forma una vista coherente."],
  lectura_no_acreditada: [503, "lectura_no_acreditada", "No se pudo acreditar la lectura."],
  escritura_no_confirmada: [503, "escritura_no_confirmada", "No se pudo confirmar el registro."],
} as const;

export class ControladorRevisionBloquesPiloto {
  constructor(
    private readonly caso: RevisarBloquesCanchaDemo,
    private readonly notificador?: PuertoNotificacionAgendaPublica,
  ) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    function responder(status: number, dato: unknown): void {
      const json = JSON.stringify(dato);
      const cuerpoPendiente = !req.readableEnded && (req.headers["transfer-encoding"] !== undefined ||
        Number(req.headers["content-length"] ?? 0) > 0);
      if (cuerpoPendiente) {
        req.resume();
        res.shouldKeepAlive = false;
      }
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(json),
        "Cache-Control": "no-store",
        ...(status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
        ...(status === 405 ? { Allow: "POST" } : {}),
        ...(cuerpoPendiente ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : json);
    }
    function error(estado: keyof typeof ERRORES_REVISION_BLOQUES): void {
      const [status, codigo, mensaje] = ERRORES_REVISION_BLOQUES[estado];
      responder(status, { error: codigo, mensaje });
    }
    const ruta = RUTA.exec(req.url ?? "");
    if (!ruta || ruta.some(p => /[?#]/.test(p))) return error("entrada-invalida");
    if (req.method !== "POST") return error("metodo-no-permitido");
    let establecimientoId: string;
    let recursoId: string;
    try {
      establecimientoId = decodeURIComponent(ruta[1]);
      recursoId = decodeURIComponent(ruta[2]);
    } catch {
      return error("entrada-invalida");
    }
    const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? "")?.[1];
    const resultado = this.caso.ejecutar(bearer, establecimientoId, recursoId, await recibirJson(req));
    if (resultado.estado !== "guardada") return error(resultado.estado);
    responder(resultado.dato.cambioAplicado ? 201 : 200, resultado.dato);
    if (resultado.dato.cambioAplicado && this.notificador) {
      this.notificador.notificarCambio({
        recursoId: resultado.dato.recursoId,
        fechas: derivarFechasAgendaPublicaR3(resultado.dato.fecha),
      });
    }
  }
}
