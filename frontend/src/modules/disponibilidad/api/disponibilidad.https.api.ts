import { ApiError, call, callRaw } from "../../../shared/api/httpClient";
import type {
  M04Bloques,
  M04Edicion,
  M04Horario,
  M04HorarioEditado,
} from "../types/disponibilidad.https";

const TIMEOUT_MS = 12000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export const availabilityEntryHttpsRoute = "/cuenta/disponibilidad";

export function ownerScheduleHttpsRoute(establecimientoId: string): string {
  return `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`;
}

export function ownerBlocksPreviewHttpsRoute(establecimientoId: string): string {
  return `${ownerScheduleHttpsRoute(establecimientoId)}/bloques`;
}

function scheduleApiPath(establecimientoId: string): string {
  return `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/horarios-atencion`;
}

function blocksApiPath(establecimientoId: string, recursoId: string, fecha: string): string {
  const qs = new URLSearchParams({ fecha });
  return `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(recursoId)}/bloques?${qs.toString()}`;
}

export function getOwnerScheduleHttps(establecimientoId: string, signal?: AbortSignal): Promise<M04Horario> {
  return call<M04Horario>(scheduleApiPath(establecimientoId), 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
}

export async function putOwnerScheduleHttps(
  establecimientoId: string,
  body: M04Edicion,
  signal?: AbortSignal,
): Promise<{ status: number; data: M04HorarioEditado }> {
  const response = await callRaw(scheduleApiPath(establecimientoId), {
    method: "PUT",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 200 && response.status !== 201) {
    const errBody = await response.json().catch(() => null);
    const code =
      errBody && typeof errBody === "object" && "error" in errBody && typeof errBody.error === "string"
        ? errBody.error
        : undefined;
    throw new ApiError(response.status, [], code);
  }
  const data = (await response.json()) as M04HorarioEditado;
  return { status: response.status, data };
}

export function getOwnerResourceBlocksHttps(
  establecimientoId: string,
  recursoId: string,
  fecha: string,
  signal?: AbortSignal,
): Promise<M04Bloques> {
  return call<M04Bloques>(blocksApiPath(establecimientoId, recursoId, fecha), 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
}

export function isUncertainM04Error(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof TypeError) return true;
  if (err instanceof ApiError && err.status >= 500) return true;
  return false;
}

export function describeM04ApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "establecimiento_retirado") {
      return "El establecimiento está retirado: solo se permite consulta privada, sin cambios en la programación semanal.";
    }
    if (err.code === "modalidad_incompatible") {
      return "Esta operación aplica únicamente a establecimientos de categoría cancha (gras sintético).";
    }
    if (err.code === "revision_desactualizada") {
      return "La programación cambió en otra sesión o revisión. Recarga el horario actual antes de volver a guardar.";
    }
    if (err.code === "configuracion_ya_registrada") {
      return "Ya existe una programación registrada para este establecimiento. Recarga el horario para obtener la revisión actual.";
    }
    if (err.code === "vigencia_invalida") {
      return "La fecha de inicio no es válida: los cambios de un horario ya registrado se aplican desde mañana como pronto, y no antes de una programación futura ya registrada. Elige una fecha posterior.";
    }
    if (err.code === "solapamiento_entre_vigencias") {
      return "La fecha de vigencia entra en conflicto con otra programación registrada.";
    }
    if (err.code === "compromisos_no_acreditados") {
      // C1: la regla vigente impide cambiar el horario mientras haya compromisos futuros (CF01, Reservas o
      // retenciones) o sin la validación técnica del operador; el cambio con compromisos futuros sigue pendiente.
      return "Todavía no puedes cambiar el horario: hay reservas confirmadas, reservas temporales u ocupaciones registradas desde hoy en adelante, o falta la validación técnica del operador. Podrás cambiarlo cuando esos compromisos concluyan. Revísalos en «Reservas» y en «Agenda operativa».";
    }
    if (err.status === 400) return "Revisa los datos de horarios ingresados antes de continuar.";
    if (err.status === 401) return "Tu sesión expiró o fue revocada. Inicia sesión nuevamente.";
    if (err.status === 403) return "No cuentas con permisos de propietario titular para operar la disponibilidad.";
    if (err.status === 404) return "No encontramos el establecimiento o recurso solicitado en tu titularidad.";
    if (err.status === 413) return "La programación supera el tamaño máximo permitido.";
    if (err.status === 415) return "El servidor requiere contenido JSON UTF-8 válido.";
    if (err.status === 503) return "El servicio de disponibilidad no está disponible temporalmente.";
    return `Error del servidor (HTTP ${err.status}).`;
  }
  if (err instanceof DOMException && err.name === "AbortError") {
    return "La operación tardó más de lo esperado o fue interrumpida.";
  }
  return "No se pudo completar la comunicación con el servidor.";
}
