import type { IncomingMessage, ServerResponse } from "node:http";
import {
  consultarCatalogoEstablecimientos,
  type EntradaConsultaCatalogoEstablecimientos,
  type PuertoLecturaCatalogoEstablecimientos,
} from "../aplicacion/consultar-catalogo-establecimientos.js";

export const RUTA_CATALOGO_DEMO = "/api/v1/demo/establecimientos";

export function esDestinoCatalogoDemo(destino: string): boolean {
  return (
    destino.split(/[?#]/, 1)[0] === RUTA_CATALOGO_DEMO ||
    /^https?:\/\/[^/?#]+\/api\/v1\/demo\/establecimientos(?:[?#]|$)/i.test(destino)
  );
}

export class ControladorCatalogoEstablecimientos {
  constructor(private readonly lectura: PuertoLecturaCatalogoEstablecimientos) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const cuerpoDeclarado =
      req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"] ?? 0) > 0;

    const responder = (codigo: number, dato: unknown): void => {
      const json = JSON.stringify(dato);
      if (cuerpoDeclarado) {
        res.shouldKeepAlive = false;
        req.resume();
      }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(json, "utf-8"),
        "Cache-Control": "no-store",
        ...(codigo === 405 ? { Allow: "GET" } : {}),
        ...(cuerpoDeclarado ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : json);
    };

    try {
      const destino = req.url ?? "";
      const rutaBase = destino.split("?", 1)[0];

      if (rutaBase !== RUTA_CATALOGO_DEMO || destino.includes("#") || cuerpoDeclarado) {
        responder(400, {
          error: "peticion_invalida",
          mensaje:
            "La consulta de catálogo no admite cuerpo ni fragmento y requiere una ruta de origen válida.",
        });
        return;
      }

      if (req.method !== "GET") {
        responder(405, {
          error: "metodo_no_permitido",
          mensaje: "La consulta de catálogo solo admite GET.",
        });
        return;
      }

      const entrada: EntradaConsultaCatalogoEstablecimientos = {};
      const vistos = new Set<string>();
      const consulta = destino.includes("?") ? destino.slice(destino.indexOf("?") + 1) : "";
      let parametrosInvalidos = false;

      if (consulta.length > 0) {
        for (const parte of consulta.split("&")) {
          const match = /^([a-zA-Z0-9_-]+)=(.*)$/.exec(parte);
          if (!match) {
            parametrosInvalidos = true;
            break;
          }
          const [, clave, valor] = match;
          if (vistos.has(clave)) {
            parametrosInvalidos = true;
            break;
          }
          vistos.add(clave);

          if (clave === "limite" || clave === "desplazamiento") {
            if (!/^(0|[1-9][0-9]*)$/.test(valor)) {
              parametrosInvalidos = true;
              break;
            }
            (entrada as Record<string, unknown>)[clave] = Number(valor);
          } else if (clave === "q" || clave === "servicio" || clave === "ubicacion") {
            // El parser anterior conserva el valor crudo: decodificar solo aquí.
            try {
              (entrada as Record<string, unknown>)[clave] = decodeURIComponent(valor.replace(/\+/g, " "));
            } catch {
              parametrosInvalidos = true;
              break;
            }
          } else if (clave === "categoria" || clave === "distrito") {
            if (!/^[a-zA-Z0-9_-]+$/.test(valor)) {
              parametrosInvalidos = true;
              break;
            }
            (entrada as Record<string, unknown>)[clave] = valor;
          } else {
            // Parámetro desconocido
            parametrosInvalidos = true;
            break;
          }
        }
      }

      if (parametrosInvalidos) {
        responder(400, {
          error: "parametros_invalidos",
          mensaje:
            "Solo se admiten limite (1 a 50), desplazamiento (0 a 10000), categoria, distrito, q, servicio y ubicacion opcionales válidos, sin repeticiones.",
        });
        return;
      }

      const resultado = await consultarCatalogoEstablecimientos(entrada, this.lectura);

      if (resultado.estado === "parametros-invalidos") {
        responder(400, {
          error: "parametros_invalidos",
          mensaje:
            "Solo se admiten limite (1 a 50), desplazamiento (0 a 10000), categoria, distrito, q, servicio y ubicacion opcionales válidos, sin repeticiones.",
        });
      } else if (resultado.estado === "lectura-no-acreditada") {
        responder(503, {
          error: "lectura_no_acreditada",
          mensaje: "No se pudo completar la lectura del catálogo en el almacenamiento local.",
        });
      } else {
        responder(200, resultado.coleccion);
      }
    } catch {
      if (!res.headersSent) {
        responder(500, {
          error: "error_interno",
          mensaje: "Ocurrió un error inesperado al procesar la consulta del catálogo.",
        });
      } else {
        res.destroy();
      }
    }
  }
}
