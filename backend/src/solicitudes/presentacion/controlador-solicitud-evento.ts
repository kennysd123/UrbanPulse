import type { IncomingMessage, ServerResponse } from "node:http";
import type { PuertoRegistroSolicitudEvento } from "../aplicacion/registrar-solicitud-evento.js";
import { registrarSolicitudEvento } from "../aplicacion/registrar-solicitud-evento.js";
import { parsearCuerpoJson } from "./dto-solicitud-evento.js";

export const RUTA_SOLICITUDES_EVENTO = "/api/v1/solicitudes-evento";
export const LIMITE_BYTES_CUERPO = 64 * 1024; // 64 KB

function responderJson(
  res: ServerResponse,
  codigoHttp: number,
  cuerpo: unknown,
  cabecerasAdicionales: Record<string, string> = {},
): void {
  const contenido = JSON.stringify(cuerpo);
  res.writeHead(codigoHttp, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(contenido, "utf-8"),
    ...cabecerasAdicionales,
  });
  res.end(contenido);
}

export class ControladorSolicitudEvento {
  private readonly puertoRegistro: PuertoRegistroSolicitudEvento;

  constructor(puertoRegistro: PuertoRegistroSolicitudEvento) {
    this.puertoRegistro = puertoRegistro;
  }

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (url.pathname !== RUTA_SOLICITUDES_EVENTO) {
      responderJson(res, 404, {
        error: "ruta_no_encontrada",
        mensaje: `La ruta solicitada no existe. Use ${RUTA_SOLICITUDES_EVENTO}`,
      });
      return;
    }

    if (req.method !== "POST") {
      responderJson(
        res,
        405,
        {
          error: "metodo_no_permitido",
          mensaje: `El método ${req.method} no está admitido. Utilice POST.`,
        },
        { Allow: "POST" },
      );
      return;
    }

    const contentType = req.headers["content-type"] ?? "";
    if (!/^application\/json(\s*;.*)?$/i.test(contentType.trim())) {
      responderJson(res, 415, {
        error: "tipo_contenido_no_soportado",
        mensaje: "El encabezado Content-Type debe ser application/json.",
      });
      return;
    }

    const trozos: Buffer[] = [];
    let bytesLeidos = 0;
    let limiteExcedido = false;

    for await (const trozo of req) {
      const buffer = Buffer.isBuffer(trozo) ? trozo : Buffer.from(trozo);
      bytesLeidos += buffer.length;

      if (bytesLeidos > LIMITE_BYTES_CUERPO) {
        limiteExcedido = true;
        req.resume();
        break;
      }
      trozos.push(buffer);
    }

    if (limiteExcedido) {
      responderJson(
        res,
        413,
        {
          error: "peticion_demasiado_grande",
          mensaje: `El cuerpo de la petición excede el límite máximo de ${LIMITE_BYTES_CUERPO} bytes.`,
        },
        { Connection: "close" },
      );
      return;
    }

    const cuerpoTexto = Buffer.concat(trozos).toString("utf-8");

    const resultadoDto = parsearCuerpoJson(cuerpoTexto);
    if (!resultadoDto.exito) {
      responderJson(res, 400, {
        error: resultadoDto.error,
        mensaje: resultadoDto.mensaje,
      });
      return;
    }

    try {
      const resultadoCasoUso = await registrarSolicitudEvento(
        resultadoDto.datos,
        this.puertoRegistro,
      );

      switch (resultadoCasoUso.estado) {
        case "registrada":
          responderJson(
            res,
            201,
            {
              estado: "registrada",
              solicitud: resultadoCasoUso.solicitud,
            },
            {
              Location: `${RUTA_SOLICITUDES_EVENTO}/${encodeURIComponent(resultadoCasoUso.solicitud.solicitudId)}`,
            },
          );
          return;

        case "rechazada":
          responderJson(res, 400, {
            error: "solicitud_invalida",
            motivos: resultadoCasoUso.motivos,
          });
          return;

        case "id-duplicado":
          responderJson(res, 409, {
            error: "id_duplicado",
            mensaje:
              "Ya existe una solicitud registrada con el identificador proporcionado.",
          });
          return;

        case "persistencia-no-acreditada":
          responderJson(res, 503, {
            error: "persistencia_no_acreditada",
            mensaje:
              "No se pudo garantizar el registro persistente de la solicitud en el almacenamiento local.",
          });
          return;
      }
    } catch {
      responderJson(res, 500, {
        error: "error_interno",
        mensaje: "Ocurrió un error inesperado al procesar la solicitud.",
      });
    }
  }
}
