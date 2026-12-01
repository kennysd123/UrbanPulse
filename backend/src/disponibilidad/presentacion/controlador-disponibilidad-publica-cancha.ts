import type { IncomingMessage, ServerResponse } from "node:http";
import { consultarAgendaPublicaCancha } from "../aplicacion/consultar-agenda-publica-cancha.js";
import {
  consultarDisponibilidadPublicaCancha,
  type PuertoLecturaPublicaCancha,
} from "../aplicacion/consultar-disponibilidad-publica-cancha.js";

const PREFIJO = "/api/v1/demo/canchas";
export const RUTA_DISPONIBILIDAD_CANCHA = `${PREFIJO}/{recursoId}/disponibilidad`;
export const RUTA_AGENDA_CANCHA = `${PREFIJO}/{recursoId}/agenda`;

export const ERRORES_DISPONIBILIDAD = {
  peticion_invalida: [400, "La consulta no admite cuerpo ni fragmento."],
  ruta_invalida: [400, "La ruta de disponibilidad no es válida."],
  identificador_invalido: [400, "El identificador de cancha no es válido."],
  parametros_invalidos: [400, "Indique una única fecha civil válida en formato YYYY-MM-DD."],
  modalidad_fuera_de_alcance: [400, "La consulta solo admite recursos de cancha."],
  cancha_no_encontrada: [404, "Cancha no encontrada."],
  metodo_no_permitido: [405, "La consulta de disponibilidad solo admite GET."],
  error_fatal: [500, "Fallo no recuperable al consultar disponibilidad."],
  lectura_no_acreditada: [503, "No se pudo acreditar la lectura de disponibilidad."],
} as const;
type CodigoError = keyof typeof ERRORES_DISPONIBILIDAD;

export function esDestinoDisponibilidadCancha(destino: string): boolean {
  const ruta = destino.replace(/^https?:\/\/[^/?#]+/i, "").split(/[?#]/, 1)[0];
  return ruta === PREFIJO || ruta.startsWith(`${PREFIJO}/`);
}

export function esDestinoAgendaCancha(destino: string): boolean {
  const ruta = destino.replace(/^https?:\/\/[^/?#]+/i, "").split(/[?#]/, 1)[0];
  return ruta.startsWith(`${PREFIJO}/`) && /\/agenda(?:\/|$)/.test(ruta.slice(PREFIJO.length + 1));
}

export class ControladorDisponibilidadPublicaCancha {
  constructor(
    private readonly puerto: PuertoLecturaPublicaCancha,
    private readonly operacion: "disponibilidad" | "agenda" = "disponibilidad",
  ) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const conCuerpo = req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"] ?? 0) > 0;
    const responder = (codigo: number, dato: unknown) => {
      const cuerpo = JSON.stringify(dato);
      if (conCuerpo) {
        res.shouldKeepAlive = false;
        req.resume();
      }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(cuerpo),
        "Cache-Control": "no-store",
        ...(codigo === 405 ? { Allow: "GET" } : {}),
        ...(conCuerpo ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : cuerpo);
    };
    const error = (id: CodigoError) => {
      const [codigo, mensaje] = ERRORES_DISPONIBILIDAD[id];
      responder(codigo, { error: id, mensaje });
    };

    const destino = req.url ?? "";
    if (conCuerpo || destino.includes("#")) return error("peticion_invalida");
    const separador = destino.indexOf("?");
    const ruta = separador < 0 ? destino : destino.slice(0, separador);
    const coincidencia = /^\/api\/v1\/demo\/canchas\/([^/\\]+)\/(disponibilidad|agenda)$/.exec(ruta);
    if (!coincidencia || coincidencia[2] !== this.operacion) return error("ruta_invalida");
    if (req.method !== "GET") return error("metodo_no_permitido");
    let recursoId: string;
    try {
      recursoId = decodeURIComponent(coincidencia[1]);
    } catch {
      return error("ruta_invalida");
    }
    if (recursoId === "." || recursoId === "..") return error("ruta_invalida");

    let fecha: string;
    try {
      const query = separador < 0 ? "" : destino.slice(separador + 1);
      const [nombre, valor, extra] = query.split("=");
      if (valor === undefined || extra !== undefined || query.includes("&") ||
          decodeURIComponent(nombre) !== "fecha") return error("parametros_invalidos");
      fecha = decodeURIComponent(valor);
    } catch {
      return error("parametros_invalidos");
    }

    try {
      const consultar = this.operacion === "agenda" ? consultarAgendaPublicaCancha : consultarDisponibilidadPublicaCancha;
      const resultado = await consultar(recursoId, fecha, this.puerto);
      switch (resultado.tipo) {
        case "consultada": return responder(200, resultado.dato);
        case "cancha-no-publicada": return error("cancha_no_encontrada");
        case "modalidad-fuera-de-alcance": return error("modalidad_fuera_de_alcance");
        case "identificador-invalido": return error("identificador_invalido");
        case "parametros-invalidos": return error("parametros_invalidos");
        case "fallo-tecnico": return error("lectura_no_acreditada");
      }
    } catch {
      return error("error_fatal");
    }
  }
}
