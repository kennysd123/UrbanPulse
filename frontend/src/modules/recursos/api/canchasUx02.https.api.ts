import { ApiError, call, callRaw } from "../../../shared/api/httpClient";
import { extraerDetalleConflictos } from "../components/ConflictosCompromisosPanel";
import type {
  ADM01DetalleConflictos,
  UX02ConfiguracionCanchasRequest,
  UX02Declaracion,
  UX02DeclaracionesLista,
  UX02EstadoCanchas,
  UX02NuevaDeclaracionRequest,
  UX02ResultadoConfiguracion,
} from "../types/canchasUx02.https";

export class UX02ConfiguracionConflictError extends ApiError {
  readonly mensaje?: string;
  readonly detalleConflictos?: ADM01DetalleConflictos;

  constructor(
    status: number,
    code?: string,
    mensaje?: string,
    detalleConflictos?: ADM01DetalleConflictos,
  ) {
    super(status, [], code);
    this.name = "UX02ConfiguracionConflictError";
    this.mensaje = mensaje;
    this.detalleConflictos = detalleConflictos;
  }
}

export function isUncertainOwnerCanchasError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof DOMException) {
    return err.name === "TimeoutError" || err.name === "AbortError";
  }
  if (err instanceof Error) {
    return err.name === "TimeoutError" || err.name === "TypeError";
  }
  return false;
}

/**
 * Mensajes de configuración de canchas en lenguaje natural para el propietario (ADM01 §6).
 * Nunca menciona OBS01, revisiones internas, huellas, versiones SQLite ni al operador.
 */
export function describeOwnerCanchasError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      switch (err.code) {
        case "compromisos_no_acreditados":
          return "No podemos confirmar este cambio en este momento. Inténtalo más tarde.";
        case "ocupacion_incompatible":
          return "Existen reservas o compromisos posteriores que impiden aplicar el cambio en la fecha indicada.";
        case "nombre_duplicado":
          return "Ya existe una cancha con ese nombre en este establecimiento. Elige un nombre distinto.";
        case "division_invalida":
          return "La combinación, separación o retiro solicitado no corresponde a la distribución actual. Para retirar una división, separa primero su cancha completa.";
        case "vigencia_invalida":
          return "La fecha y hora de entrada en vigor deben ser posteriores al momento actual y a la última programación.";
        case "revision_desactualizada":
          return "La configuración de tus canchas cambió recientemente. Actualizamos la vista para que revises y vuelvas a confirmar.";
        case "declaracion_incompleta":
          return "Si eliges que tus compromisos externos ya están registrados, primero regístralos en «Agenda operativa».";
        case "declaracion_inactiva":
          return "La manifestación seleccionada ya no se encuentra activa.";
        case "establecimiento_retirado":
          return "Este establecimiento se encuentra retirado y no admite cambios en sus canchas.";
        case "modalidad_incompatible":
          return "Esta configuración aplica únicamente a establecimientos de categoría cancha.";
        case "clave_idempotencia_reutilizada":
          return "Esta acción ya se había enviado con datos distintos. Actualiza la vista e inténtalo nuevamente.";
        default:
          return "No se pudo completar el cambio porque el estado de las canchas cambió. Actualiza la vista e inténtalo de nuevo.";
      }
    }
    if (err.status === 400 || err.status === 413 || err.status === 415) {
      return "Revisa que los nombres y fechas ingresados tengan un formato válido.";
    }
    if (err.status === 401) {
      return "Tu sesión expiró. Inicia sesión nuevamente para continuar.";
    }
    if (err.status === 403) {
      return "No cuentas con autorización de propietario titular sobre este establecimiento.";
    }
    if (err.status === 404) {
      return "No encontramos el establecimiento solicitado en tu cuenta.";
    }
    if (err.status === 503) {
      return "No pudimos confirmar el resultado en este momento. Vuelve a consultar tus canchas antes de repetir la acción.";
    }
  }
  return "No pudimos confirmar el resultado por un problema temporal de conexión. Consulta el estado actual antes de repetir el cambio.";
}

export async function getConfiguracionCanchasHttps(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<UX02EstadoCanchas> {
  return call<UX02EstadoCanchas>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/configuracion-canchas`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postConfiguracionCanchasHttps(
  establecimientoId: string,
  body: UX02ConfiguracionCanchasRequest,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02ResultadoConfiguracion> {
  const response = await callRaw(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/configuracion-canchas`,
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    },
  );
  if (response.status !== 200 && response.status !== 201) {
    const errBody = await response.json().catch(() => null);
    const bodyObj =
      errBody && typeof errBody === "object" && !Array.isArray(errBody)
        ? (errBody as Record<string, unknown>)
        : {};
    // Precisión ADM01: interpretar respuestas por el campo `error`, nunca `codigo`.
    const code = typeof bodyObj.error === "string" ? bodyObj.error : undefined;
    const mensaje = typeof bodyObj.mensaje === "string" ? bodyObj.mensaje : undefined;
    const detalleConflictos =
      response.status === 409 && code === "ocupacion_incompatible"
        ? extraerDetalleConflictos(bodyObj)
        : undefined;
    throw new UX02ConfiguracionConflictError(response.status, code, mensaje, detalleConflictos);
  }
  const text = await response.text();
  return JSON.parse(text) as UX02ResultadoConfiguracion;
}

export async function getDeclaracionesCompromisosHttps(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<UX02DeclaracionesLista> {
  return call<UX02DeclaracionesLista>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postDeclaracionCompromisosHttps(
  establecimientoId: string,
  body: UX02NuevaDeclaracionRequest,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02Declaracion> {
  return call<UX02Declaracion>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos`,
    [200, 201],
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postRevocarDeclaracionHttps(
  establecimientoId: string,
  declaracionId: string,
  motivo: string,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02Declaracion> {
  return call<UX02Declaracion>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos/${encodeURIComponent(declaracionId)}/revocacion`,
    200,
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ motivo }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}
