import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import type {
  Actor,
  ErrorInicio,
  InicioHttp,
  OperacionesM05,
} from "../aplicacion/puertos-inicio-gras.js";
import { esClaveHttpValida, esIdPublicoValido } from "../dominio/seleccion-gras.js";

export const RUTA_OPERACIONES_GRAS = "/api/v1/operaciones-gras";
export const RUTA_OPERACION_GRAS = "/api/v1/operaciones-gras/{procesoId}";
export const LIMITE_CUERPO_OPERACION_GRAS = 16_384;

const MENSAJES_ERROR_INICIO: Readonly<Record<ErrorInicio, string>> = {
  ENTRADA_INVALIDA: "La solicitud contiene datos inválidos.",
  SESION_REQUERIDA: "Se requiere una sesión de cliente vigente.",
  ROL_NO_PERMITIDO: "El rol autenticado no tiene permiso para operar.",
  NO_ENCONTRADO: "El recurso o la operación solicitada no está disponible.",
  SELECCION_INCOMPATIBLE: "La selección de bloques o modalidad es incompatible.",
  REVISION_COMERCIAL_DESACTUALIZADA:
    "Las condiciones comerciales o la titularidad han cambiado.",
  COBERTURA_INSUFICIENTE: "La disponibilidad del recurso no está acreditada o fue ocupada.",
  CLAVE_IDEMPOTENTE_INCONGRUENTE:
    "La clave Idempotency-Key ya fue utilizada con una solicitud distinta.",
  RETENCION_ACTIVA_EXISTENTE: "Ya existe una operación pendiente para este cliente (retención vigente sin Reserva confirmada).",
  LIMITE_INICIOS_EXCEDIDO: "Se excedió el límite de inicios permitidos en la ventana.",
  CONTENCION_TEMPORAL: "Contención temporal al procesar la solicitud. Reintente.",
  RESULTADO_INCIERTO: "No se pudo confirmar el resultado de la operación. Reintente.",
};

function estadoHttpPorError(error: ErrorInicio): number {
  switch (error) {
    case "ENTRADA_INVALIDA":
      return 400;
    case "SESION_REQUERIDA":
      return 401;
    case "ROL_NO_PERMITIDO":
      return 403;
    case "NO_ENCONTRADO":
      return 404;
    case "SELECCION_INCOMPATIBLE":
    case "REVISION_COMERCIAL_DESACTUALIZADA":
    case "COBERTURA_INSUFICIENTE":
    case "CLAVE_IDEMPOTENTE_INCONGRUENTE":
    case "RETENCION_ACTIVA_EXISTENTE":
      return 409;
    case "LIMITE_INICIOS_EXCEDIDO":
      return 429;
    case "CONTENCION_TEMPORAL":
    case "RESULTADO_INCIERTO":
      return 503;
  }
}

class ErrorTransporteHttp extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    readonly detalle: string,
  ) {
    super(detalle);
  }
}

function responderJson(res: ServerResponse, status: number, datos: unknown): void {
  res.statusCode = status;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

function responderErrorInicio(
  res: ServerResponse,
  error: ErrorInicio,
  retryAfterSegundos?: number,
): void {
  const status = estadoHttpPorError(error);
  if (status === 401) {
    res.setHeader("WWW-Authenticate", DESAFIO_SESION);
  }
  if (status === 429 && retryAfterSegundos !== undefined) {
    res.setHeader("Retry-After", String(retryAfterSegundos));
  }
  responderJson(res, status, {
    error,
    mensaje: MENSAJES_ERROR_INICIO[error],
  });
}

async function leerJsonEstricto(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (
    tipo?.length !== 1 ||
    !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])
  ) {
    throw new ErrorTransporteHttp(
      415,
      "tipo_contenido_no_admitido",
      "Se requiere JSON UTF-8.",
    );
  }
  const contentLength = Number(req.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > LIMITE_CUERPO_OPERACION_GRAS) {
    throw new ErrorTransporteHttp(
      413,
      "solicitud_demasiado_grande",
      "El cuerpo supera el límite permitido.",
    );
  }

  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    const finalizar = (err?: ErrorTransporteHttp, valor?: unknown) => {
      req.off("data", recibir);
      partes.length = 0;
      if (err) reject(err);
      else resolve(valor);
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CUERPO_OPERACION_GRAS) {
        finalizar(
          new ErrorTransporteHttp(
            413,
            "solicitud_demasiado_grande",
            "El cuerpo supera el límite permitido.",
          ),
        );
      } else {
        partes.push(parte);
      }
    };
    req.on("data", recibir);
    req.once("error", () =>
      finalizar(new ErrorTransporteHttp(400, "ENTRADA_INVALIDA", "Cuerpo inválido.")),
    );
    req.once("close", () =>
      finalizar(new ErrorTransporteHttp(400, "ENTRADA_INVALIDA", "Cuerpo incompleto.")),
    );
    req.once("end", () => {
      try {
        const texto = new TextDecoder("utf-8", { fatal: true }).decode(
          Buffer.concat(partes),
        );
        finalizar(undefined, JSON.parse(texto));
      } catch {
        finalizar(
          new ErrorTransporteHttp(400, "ENTRADA_INVALIDA", "JSON UTF-8 inválido."),
        );
      }
    });
  });
}

/**
 * D-11 (ADM01): `rolExigido` es el rol que exige el contrato de la operación. Una cuenta con varios roles se
 * autentica con ese rol si lo tiene; la titularidad y el rol se revalidan después en el corte transaccional.
 */
export type AutenticadorSesionGras = (
  token: string,
  rolExigido?: Actor["rol"],
) => Actor | null | Promise<Actor | null>;

export function crearHttpOperacionesGras(
  operaciones: OperacionesM05,
  autenticarSesion: AutenticadorSesionGras,
) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const destino = req.url ?? "";
    const [ruta, ...consultaPartes] = destino.split("?");
    const consulta = consultaPartes.join("?");

    const esColeccion = ruta === RUTA_OPERACIONES_GRAS;
    const matchDetalle = /^\/api\/v1\/operaciones-gras\/([^/]+)$/.exec(ruta);
    if (!esColeccion && !matchDetalle) {
      return false;
    }

    if (consulta.length > 0) {
      responderErrorInicio(res, "ENTRADA_INVALIDA");
      return true;
    }

    const metodo = req.method ?? "";
    if (esColeccion && metodo !== "POST") {
      res.setHeader("Allow", "POST");
      responderJson(res, 405, {
        error: "metodo_no_permitido",
        mensaje: "Método no permitido.",
      });
      return true;
    }
    if (matchDetalle && metodo !== "GET") {
      res.setHeader("Allow", "GET");
      responderJson(res, 405, {
        error: "metodo_no_permitido",
        mensaje: "Método no permitido.",
      });
      return true;
    }

    const token = leerToken(req);
    if (!token) {
      responderErrorInicio(res, "SESION_REQUERIDA");
      return true;
    }
    const actor = await autenticarSesion(token, "cliente");
    if (!actor) {
      responderErrorInicio(res, "SESION_REQUERIDA");
      return true;
    }
    if (actor.rol !== "cliente") {
      responderErrorInicio(res, "ROL_NO_PERMITIDO");
      return true;
    }

    if (esColeccion) {
      const clavesHeader = req.headersDistinct["idempotency-key"];
      if (!clavesHeader || clavesHeader.length !== 1 || !esClaveHttpValida(clavesHeader[0])) {
        responderErrorInicio(res, "ENTRADA_INVALIDA");
        return true;
      }

      let cuerpo: unknown;
      try {
        cuerpo = await leerJsonEstricto(req);
      } catch (err) {
        if (err instanceof ErrorTransporteHttp) {
          responderJson(res, err.status, { error: err.codigo, mensaje: err.detalle });
          return true;
        }
        responderErrorInicio(res, "ENTRADA_INVALIDA");
        return true;
      }

      const resultado = operaciones.iniciar(
        actor,
        clavesHeader[0],
        cuerpo as InicioHttp,
      );
      if (!resultado.ok) {
        responderErrorInicio(res, resultado.error, resultado.retryAfterSegundos);
        return true;
      }
      responderJson(
        res,
        resultado.valor.replay ? 200 : 201,
        resultado.valor.operacion,
      );
      return true;
    }

    let procesoId: string;
    try {
      procesoId = decodeURIComponent(matchDetalle![1]);
    } catch {
      responderErrorInicio(res, "ENTRADA_INVALIDA");
      return true;
    }
    if (!esIdPublicoValido(procesoId)) {
      responderErrorInicio(res, "ENTRADA_INVALIDA");
      return true;
    }

    const resultado = operaciones.consultar(actor, procesoId);
    if (!resultado.ok) {
      responderErrorInicio(res, resultado.error, resultado.retryAfterSegundos);
      return true;
    }
    responderJson(res, 200, resultado.valor);
    return true;
  };
}
