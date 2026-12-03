import { ApiError, call } from "../../../shared/api/httpClient";
import type {
  M03AltaRecurso,
  M03EdicionRecurso,
  M03ListadoRecursos,
  M03Recurso,
  M03RespuestaActividad,
  M03RespuestaRecurso,
} from "../types/recurso.https";

const TIMEOUT_MS = 12000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export const ownerResourcesEntryHttpsRoute = "/cuenta/recursos";

export function ownerResourcesHttpsRoute(establecimientoId: string): string {
  return `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos`;
}

export function ownerResourceNewHttpsRoute(establecimientoId: string): string {
  return `${ownerResourcesHttpsRoute(establecimientoId)}/nuevo`;
}

export function ownerResourceDetailHttpsRoute(establecimientoId: string, recursoId: string): string {
  return `${ownerResourcesHttpsRoute(establecimientoId)}/${encodeURIComponent(recursoId)}`;
}

export function ownerResourceEditHttpsRoute(establecimientoId: string, recursoId: string): string {
  return `${ownerResourceDetailHttpsRoute(establecimientoId, recursoId)}/editar`;
}

function apiCollectionPath(establecimientoId: string): string {
  return `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/recursos`;
}

function apiDetailPath(establecimientoId: string, recursoId: string): string {
  return `${apiCollectionPath(establecimientoId)}/${encodeURIComponent(recursoId)}`;
}

export function listOwnerResourcesHttps(
  establecimientoId: string,
  query: { limite?: number; desplazamiento?: number },
  signal?: AbortSignal,
): Promise<M03ListadoRecursos> {
  const qs = new URLSearchParams();
  if (query.limite !== undefined) qs.set("limite", String(query.limite));
  if (query.desplazamiento !== undefined) qs.set("desplazamiento", String(query.desplazamiento));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return call<M03ListadoRecursos>(`${apiCollectionPath(establecimientoId)}${suffix}`, 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
}

export async function createOwnerResourceHttps(
  establecimientoId: string,
  body: M03AltaRecurso,
  signal?: AbortSignal,
): Promise<M03Recurso> {
  const res = await call<M03RespuestaRecurso>(apiCollectionPath(establecimientoId), 201, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  return res.recurso;
}

export async function getOwnerResourceHttps(
  establecimientoId: string,
  recursoId: string,
  signal?: AbortSignal,
): Promise<M03Recurso> {
  const res = await call<M03RespuestaRecurso>(apiDetailPath(establecimientoId, recursoId), 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
  return res.recurso;
}

export async function patchOwnerResourceHttps(
  establecimientoId: string,
  recursoId: string,
  body: M03EdicionRecurso,
  signal?: AbortSignal,
): Promise<M03Recurso> {
  const res = await call<M03RespuestaRecurso>(apiDetailPath(establecimientoId, recursoId), 200, {
    method: "PATCH",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  return res.recurso;
}

export function activateOwnerResourceHttps(
  establecimientoId: string,
  recursoId: string,
  signal?: AbortSignal,
): Promise<M03RespuestaActividad> {
  return call<M03RespuestaActividad>(`${apiDetailPath(establecimientoId, recursoId)}/activar`, 200, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
}

export function deactivateOwnerResourceHttps(
  establecimientoId: string,
  recursoId: string,
  signal?: AbortSignal,
): Promise<M03RespuestaActividad> {
  return call<M03RespuestaActividad>(`${apiDetailPath(establecimientoId, recursoId)}/desactivar`, 200, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
}

export function isUncertainMutationError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof TypeError) return true;
  if (err instanceof ApiError && err.status >= 500) return true;
  return false;
}

export function describeM03ApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "compromisos_no_acreditados") {
      return "No es posible desactivar un recurso activo en esta versión del piloto mientras no exista evidencia autoritativa completa de ausencia de compromisos.";
    }
    if (err.code === "establecimiento_retirado") {
      return "El establecimiento está retirado: solo se permite consulta privada, sin altas, ediciones ni cambios de actividad.";
    }
    if (err.code === "modalidad_incompatible") {
      return "La modalidad persistida del recurso es incompatible con la categoría del establecimiento.";
    }
    if (err.status === 400) return "Los datos o parámetros enviados no cumplen con el contrato de recursos.";
    if (err.status === 401) return "Tu sesión expiró o fue revocada. Inicia sesión nuevamente.";
    if (err.status === 403) return "No cuentas con permisos de propietario titular para esta operación.";
    if (err.status === 404) return "No encontramos el establecimiento o recurso solicitado en tu titularidad.";
    if (err.status === 413) return "La solicitud supera el tamaño máximo permitido (64 KiB).";
    if (err.status === 415) return "El servidor requiere contenido JSON UTF-8 válido.";
    if (err.status === 503) return "El servicio no está disponible temporalmente. Intenta nuevamente en unos momentos.";
    return `Error del servidor (HTTP ${err.status}).`;
  }
  if (err instanceof DOMException && err.name === "AbortError") {
    return "La operación tardó más de lo esperado o fue interrumpida.";
  }
  return "No se pudo completar la comunicación con el servidor.";
}
