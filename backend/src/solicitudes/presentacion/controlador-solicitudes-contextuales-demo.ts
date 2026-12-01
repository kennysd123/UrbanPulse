import type { IncomingMessage, ServerResponse } from "node:http";
import type { SolicitudesContextualesDemo } from "../aplicacion/solicitudes-contextuales-demo.js";
import { LIMITE_BYTES_CUERPO } from "./controlador-solicitud-evento.js";
import { leerPaginacionSolicitudes } from "./controlador-coleccion-solicitudes-evento.js";

export const RUTA_ALTA_CONTEXTUAL = "/api/v1/demo/solicitudes-evento/contextuales";
export const RUTA_BANDEJA_PROPIETARIO = "/api/v1/propietario/solicitudes-evento";

export const ERRORES_SOLICITUDES_CONTEXTUALES = {
  "entrada-invalida": [400, "entrada_invalida", "La petición no cumple el contrato de la operación."],
  "sin-credencial": [401, "credencial_invalida", "Se requiere una credencial válida."],
  prohibida: [403, "operacion_denegada", "El principal no tiene el rol requerido."],
  "unidad-no-encontrada": [404, "unidad_no_encontrada", "No se encontró una unidad de evento elegible."],
  "metodo-no-permitido": [405, "metodo_no_permitido", "El método no está admitido en esta ruta."],
  "id-duplicado": [409, "id_duplicado", "El identificador contextual ya está registrado."],
  "error-interno": [500, "error_fatal", "Ocurrió un error al procesar la petición."],
  "fallo-tecnico": [503, "servicio_no_disponible", "No se pudo completar la operación."],
} as const;

function rutaContextual(destino: string): string {
  return destino.replace(/^https?:\/\/[^/?#]+/i, "").split(/[?#]/, 1)[0];
}

export function esDestinoSolicitudesContextuales(destino: string): boolean {
  const ruta = rutaContextual(destino);
  return ruta === RUTA_ALTA_CONTEXTUAL || ruta === RUTA_BANDEJA_PROPIETARIO;
}

export async function recibirJson(req: IncomingMessage): Promise<unknown> {
  if (!/^application\/json(\s*;.*)?$/i.test(req.headers["content-type"]?.trim() ?? "") ||
      Number(req.headers["content-length"] ?? 0) > LIMITE_BYTES_CUERPO) return undefined;
  const trozos: Buffer[] = [];
  let bytes = 0;
  for await (const trozo of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(trozo) ? trozo : Buffer.from(trozo);
    bytes += buffer.length;
    if (bytes > LIMITE_BYTES_CUERPO) return undefined;
    trozos.push(buffer);
  }
  try { return JSON.parse(Buffer.concat(trozos).toString("utf8")) as unknown; }
  catch { return undefined; }
}

export class ControladorSolicitudesContextualesDemo {
  constructor(private readonly casos: SolicitudesContextualesDemo) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const destino = req.url ?? "";
    const ruta = rutaContextual(destino);
    const esAlta = ruta === RUTA_ALTA_CONTEXTUAL;
    const metodo = esAlta ? "POST" : "GET";
    const cuerpoDeclarado = req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"] ?? 0) > 0;
    const responder = (codigo: number, dato: unknown) => {
      const contenido = JSON.stringify(dato);
      if (cuerpoDeclarado && !req.readableEnded) {
        res.shouldKeepAlive = false;
        req.resume();
      }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(contenido),
        "Cache-Control": "no-store",
        ...(codigo === 405 ? { Allow: metodo } : {}),
        ...(codigo === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
        ...(!res.shouldKeepAlive ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : contenido);
    };
    const error = (estado: keyof typeof ERRORES_SOLICITUDES_CONTEXTUALES) => {
      const [codigo, id, mensaje] = ERRORES_SOLICITUDES_CONTEXTUALES[estado];
      responder(codigo, { error: id, mensaje });
    };

    try {
      if (req.method !== metodo) return error("metodo-no-permitido");
      if (!destino.startsWith("/") || destino.includes("#")) return error("entrada-invalida");
      const credencial = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? "")?.[1];
      if (esAlta) {
        if (destino !== RUTA_ALTA_CONTEXTUAL) return error("entrada-invalida");
        const resultado = this.casos.registrar(credencial, await recibirJson(req));
        if (resultado.estado === "registrada") return responder(201, resultado);
        return error(resultado.estado);
      }

      if (cuerpoDeclarado) return error("entrada-invalida");
      const separador = destino.indexOf("?");
      const pagina = leerPaginacionSolicitudes(separador < 0 ? "" : destino.slice(separador + 1));
      const resultado = this.casos.bandeja(credencial, pagina);
      if (resultado.estado !== "consultada") return error(resultado.estado);
      responder(200, { solicitudes: resultado.solicitudes, navegacion: resultado.navegacion });
    } catch {
      if (!res.headersSent) error("error-interno");
      else res.destroy();
    }
  }
}
