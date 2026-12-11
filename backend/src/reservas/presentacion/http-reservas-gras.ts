import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import type { Actor } from "../aplicacion/puertos-inicio-gras.js";
import type { ConfirmacionReservasGras, ErrorConfirmacion } from "../aplicacion/confirmar-reserva-gras.js";
import type { ConsultasReservasGras, ErrorConsultaReservas, ResultadoConsulta } from "../aplicacion/consultar-reservas-gras.js";
import type { MotivoNoConfirmacion } from "../dominio/confirmacion-gras.js";
import type { AutenticadorSesionGras } from "./http-operaciones-gras.js";

/**
 * Adaptadores HTTP del Incremento B M05 (E1–E5). Módulo propio: no se monta en el agregador HTTPS
 * compartido hasta la composición conjunta autorizada. No expone rutas de cancelación ni devolución.
 */
export const RUTA_CONFIRMACION_GRAS = "/api/v1/operaciones-gras/{procesoId}/confirmacion";
export const RUTA_RESERVAS_GRAS = "/api/v1/reservas-gras";
export const RUTA_RESERVA_GRAS = "/api/v1/reservas-gras/{reservaId}";
export const RUTA_RESERVAS_ESTABLECIMIENTO_GRAS = "/api/v1/establecimientos/{establecimientoId}/reservas-gras";

type ErrorHttpB = ErrorConfirmacion | ErrorConsultaReservas;

const MENSAJES: Readonly<Record<ErrorHttpB, string>> = {
  ENTRADA_INVALIDA: "La solicitud contiene datos inválidos.",
  SESION_REQUERIDA: "Se requiere una sesión vigente.",
  ROL_NO_PERMITIDO: "El rol autenticado no tiene permiso para operar.",
  NO_ENCONTRADO: "El recurso o la operación solicitada no está disponible.",
  CONFIRMACION_NO_PROCEDENTE: "La operación no puede confirmarse en su estado actual.",
  CONTENCION_TEMPORAL: "Contención temporal al procesar la solicitud. Reintente.",
  RESULTADO_INCIERTO: "No se pudo determinar el resultado de la operación. Reintente.",
};

function estadoHttp(error: ErrorHttpB): number {
  switch (error) {
    case "ENTRADA_INVALIDA":
      return 400;
    case "SESION_REQUERIDA":
      return 401;
    case "ROL_NO_PERMITIDO":
      return 403;
    case "NO_ENCONTRADO":
      return 404;
    case "CONFIRMACION_NO_PROCEDENTE":
      return 409;
    case "CONTENCION_TEMPORAL":
    case "RESULTADO_INCIERTO":
      return 503;
  }
}

function responderJson(res: ServerResponse, status: number, datos: unknown): void {
  res.statusCode = status;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

function responderError(res: ServerResponse, error: ErrorHttpB, motivo?: MotivoNoConfirmacion): void {
  const status = estadoHttp(error);
  if (status === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
  if (status === 503) res.setHeader("Retry-After", "1");
  responderJson(res, status, motivo ? { error, mensaje: MENSAJES[error], motivo } : { error, mensaje: MENSAJES[error] });
}

function metodoNoPermitido(res: ServerResponse, permitido: "GET" | "POST"): void {
  res.setHeader("Allow", permitido);
  responderJson(res, 405, { error: "metodo_no_permitido", mensaje: "Método no permitido." });
}

function decodificarSegmento(segmento: string): string | null {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return null;
  }
}

function tieneCuerpo(req: IncomingMessage): boolean {
  const longitud = req.headers["content-length"];
  if (req.headers["transfer-encoding"] !== undefined) return true;
  return longitud !== undefined && longitud !== "0";
}

type Paginacion = Readonly<{
  limite?: number;
  cursor?: string;
  desde?: string;
  hasta?: string;
  recursoId?: string;
}> | null;

const PARAMETROS_PAGINACION = ["limite", "cursor"] as const;
/** DH-UX02-04: el listado del propietario admite además `desde`, `hasta` y `recursoId`. */
const PARAMETROS_PROPIETARIO = [...PARAMETROS_PAGINACION, "desde", "hasta", "recursoId"] as const;

/** E3: únicamente `limite` (1–50) y `cursor`; E5 admite además los filtros DH-UX02-04. Cada uno a lo sumo una vez. */
function leerPaginacion(consulta: string, permitidos: readonly string[] = PARAMETROS_PAGINACION): Paginacion {
  if (consulta.length === 0) return {};
  const params = new URLSearchParams(consulta);
  const claves = [...params.keys()];
  if (claves.some((k) => !permitidos.includes(k))) return null;
  if (permitidos.some((k) => params.getAll(k).length > 1)) return null;
  const filtros: { desde?: string; hasta?: string; recursoId?: string } = {};
  for (const clave of ["desde", "hasta", "recursoId"] as const) {
    const valor = params.get(clave);
    if (valor === null) continue;
    if (valor.length === 0 || (clave !== "recursoId" && !/^\d{4}-\d{2}-\d{2}$/.test(valor))) return null;
    filtros[clave] = valor;
  }
  const limiteTxt = params.get("limite");
  if (limiteTxt !== null && !/^[1-9][0-9]{0,2}$/.test(limiteTxt)) return null;
  const cursor = params.get("cursor");
  if (cursor !== null && cursor.length === 0) return null;
  return {
    ...(limiteTxt !== null ? { limite: Number(limiteTxt) } : {}),
    ...(cursor !== null ? { cursor } : {}),
    ...filtros,
  };
}

async function autenticar(
  req: IncomingMessage,
  res: ServerResponse,
  autenticarSesion: AutenticadorSesionGras,
  rol: Actor["rol"],
): Promise<Actor | null> {
  const token = leerToken(req);
  const actor = token ? await autenticarSesion(token, rol) : null;
  if (!actor) {
    responderError(res, "SESION_REQUERIDA");
    return null;
  }
  if (actor.rol !== rol) {
    responderError(res, "ROL_NO_PERMITIDO");
    return null;
  }
  return actor;
}

function responderConsulta<T>(res: ServerResponse, resultado: ResultadoConsulta<T>): void {
  if (!resultado.ok) responderError(res, resultado.error);
  else responderJson(res, 200, resultado.valor);
}

/** E1, E3, E4 y E5. */
export function crearHttpReservasGras(
  servicios: Readonly<{ confirmacion: ConfirmacionReservasGras; consultas: ConsultasReservasGras }>,
  autenticarSesion: AutenticadorSesionGras,
) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...resto] = (req.url ?? "").split("?");
    const consulta = resto.join("?");
    const metodo = req.method ?? "";

    const mConfirmacion = /^\/api\/v1\/operaciones-gras\/([^/]+)\/confirmacion$/.exec(ruta);
    const esColeccion = ruta === "/api/v1/reservas-gras";
    const mDetalle = /^\/api\/v1\/reservas-gras\/([^/]+)$/.exec(ruta);
    const mEstablecimiento = /^\/api\/v1\/establecimientos\/([^/]+)\/reservas-gras$/.exec(ruta);
    if (!mConfirmacion && !esColeccion && !mDetalle && !mEstablecimiento) return false;

    // E1 — confirmación sin cuerpo, idempotente por proceso.
    if (mConfirmacion) {
      if (consulta.length > 0) return responderError(res, "ENTRADA_INVALIDA"), true;
      if (metodo !== "POST") return metodoNoPermitido(res, "POST"), true;
      const actor = await autenticar(req, res, autenticarSesion, "cliente");
      if (!actor) return true;
      const procesoId = decodificarSegmento(mConfirmacion[1]);
      if (procesoId === null || tieneCuerpo(req)) return responderError(res, "ENTRADA_INVALIDA"), true;
      const resultado = servicios.confirmacion.confirmarComoCliente(actor, procesoId);
      if (!resultado.ok) return responderError(res, resultado.error, resultado.motivo), true;
      if (!resultado.replay) res.setHeader("Location", `/api/v1/reservas-gras/${encodeURIComponent(resultado.reserva.reservaId)}`);
      responderJson(res, resultado.replay ? 200 : 201, resultado.reserva);
      return true;
    }

    if (mDetalle) {
      if (consulta.length > 0) return responderError(res, "ENTRADA_INVALIDA"), true;
      if (metodo !== "GET") return metodoNoPermitido(res, "GET"), true;
      const actor = await autenticar(req, res, autenticarSesion, "cliente");
      if (!actor) return true;
      const reservaId = decodificarSegmento(mDetalle[1]);
      if (reservaId === null) return responderError(res, "ENTRADA_INVALIDA"), true;
      responderConsulta(res, servicios.consultas.detallePropia(actor, reservaId));
      return true;
    }

    const paginacion = leerPaginacion(consulta, mEstablecimiento ? PARAMETROS_PROPIETARIO : PARAMETROS_PAGINACION);
    if (paginacion === null) return responderError(res, "ENTRADA_INVALIDA"), true;
    if (metodo !== "GET") return metodoNoPermitido(res, "GET"), true;

    if (esColeccion) {
      const actor = await autenticar(req, res, autenticarSesion, "cliente");
      if (!actor) return true;
      responderConsulta(res, servicios.consultas.listarPropias(actor, paginacion.limite, paginacion.cursor));
      return true;
    }

    const actor = await autenticar(req, res, autenticarSesion, "propietario");
    if (!actor) return true;
    const establecimientoId = decodificarSegmento(mEstablecimiento![1]);
    if (establecimientoId === null) return responderError(res, "ENTRADA_INVALIDA"), true;
    responderConsulta(
      res,
      servicios.consultas.listarDeEstablecimiento(actor, establecimientoId, paginacion.limite, paginacion.cursor, {
        ...(paginacion.desde !== undefined ? { desde: paginacion.desde } : {}),
        ...(paginacion.hasta !== undefined ? { hasta: paginacion.hasta } : {}),
        ...(paginacion.recursoId !== undefined ? { recursoId: paginacion.recursoId } : {}),
      }),
    );
    return true;
  };
}

/**
 * E2-B — GET de operación ampliado (`confirmada`, `reservaId`). En la composición sustituye a la
 * rama GET del adaptador A; mientras no se componga, el adaptador A permanece vigente sin cambios.
 */
export function crearHttpOperacionGrasB(consultas: ConsultasReservasGras, autenticarSesion: AutenticadorSesionGras) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...resto] = (req.url ?? "").split("?");
    const m = /^\/api\/v1\/operaciones-gras\/([^/]+)$/.exec(ruta);
    if (!m) return false;
    if (resto.join("?").length > 0) return responderError(res, "ENTRADA_INVALIDA"), true;
    if ((req.method ?? "") !== "GET") return metodoNoPermitido(res, "GET"), true;
    const actor = await autenticar(req, res, autenticarSesion, "cliente");
    if (!actor) return true;
    const procesoId = decodificarSegmento(m[1]);
    if (procesoId === null) return responderError(res, "ENTRADA_INVALIDA"), true;
    responderConsulta(res, consultas.consultarOperacion(actor, procesoId));
    return true;
  };
}
