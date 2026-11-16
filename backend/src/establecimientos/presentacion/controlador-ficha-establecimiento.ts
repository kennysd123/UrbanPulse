import type { IncomingMessage, ServerResponse } from "node:http";
import {
  consultarFichaEstablecimiento,
  type PuertoCoordinacionLectura,
  type PuertoLecturaFichaEstablecimiento,
} from "../aplicacion/consultar-ficha-establecimiento.js";
import type { PuertoLecturaRecursosPublicos } from "../aplicacion/puerto-lectura-recursos-publicos.js";

export const PREFIJO_FICHA_DEMO = "/api/v1/demo/establecimientos/";

export function esDestinoFichaDemo(destino: string): boolean {
  return (
    destino.startsWith(PREFIJO_FICHA_DEMO) ||
    /^https?:\/\/[^/?#]+\/api\/v1\/demo\/establecimientos\//i.test(destino)
  );
}

export class ControladorFichaEstablecimiento {
  constructor(
    private readonly puertoFicha: PuertoLecturaFichaEstablecimiento,
    private readonly puertoRecursos: PuertoLecturaRecursosPublicos,
    private readonly coordinadorLectura?: PuertoCoordinacionLectura,
  ) {}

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

    const responderRutaInvalida = (): void =>
      responder(400, {
        error: "ruta_invalida",
        mensaje: "La ruta debe contener un único identificador correctamente codificado.",
      });

    try {
      const destino = req.url ?? "";
      const ruta = destino.split("?", 1)[0];

      if (!destino.startsWith(PREFIJO_FICHA_DEMO) || destino.includes("#")) {
        responderRutaInvalida();
        return;
      }

      if (req.method !== "GET") {
        responder(405, {
          error: "metodo_no_permitido",
          mensaje: "La consulta de ficha de establecimiento solo admite GET.",
        });
        return;
      }

      const segmento = ruta.slice(PREFIJO_FICHA_DEMO.length);
      if (!segmento || segmento.includes("/") || segmento.includes("\\")) {
        responderRutaInvalida();
        return;
      }

      let establecimientoId: string;
      try {
        establecimientoId = decodeURIComponent(segmento);
      } catch {
        responderRutaInvalida();
        return;
      }

      if (establecimientoId === "." || establecimientoId === "..") {
        responderRutaInvalida();
        return;
      }

      if (destino.includes("?") || cuerpoDeclarado) {
        responder(400, {
          error: "peticion_invalida",
          mensaje:
            "La consulta de ficha por identificador no admite parámetros de consulta ni cuerpo.",
        });
        return;
      }

      const resultado = await consultarFichaEstablecimiento(
        { establecimientoId },
        this.puertoFicha,
        this.puertoRecursos,
        this.coordinadorLectura,
      );

      switch (resultado.estado) {
        case "encontrada":
          responder(200, {
            estado: "encontrada",
            establecimiento: resultado.establecimiento,
          });
          return;

        case "identificador-invalido":
          responder(400, {
            error: "identificador_invalido",
            mensaje:
              "El identificador de establecimiento debe tener entre 1 y 64 caracteres alfanuméricos, guiones o guiones bajos.",
          });
          return;

        case "inexistente":
          responder(404, {
            error: "establecimiento_no_encontrado",
            mensaje: "El establecimiento solicitado no existe o no se encuentra publicado.",
          });
          return;

        case "lectura-no-acreditada":
          responder(503, {
            error: "lectura_no_acreditada",
            mensaje:
              "No se pudo completar la lectura del establecimiento en el almacenamiento local.",
          });
          return;
      }
    } catch {
      if (!res.headersSent) {
        responder(500, {
          error: "error_interno",
          mensaje: "Ocurrió un error inesperado al procesar la consulta de la ficha.",
        });
      } else {
        res.destroy();
      }
    }
  }
}
