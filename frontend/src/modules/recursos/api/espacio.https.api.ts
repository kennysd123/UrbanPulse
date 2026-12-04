import { ApiError, callRaw } from "../../../shared/api/httpClient";
import {
  isValidCf01Espacio,
  isValidCf01EspacioGuardado,
  type CF01Espacio,
  type CF01EspacioGuardado,
  type CF01Propuesta,
} from "../types/espacio.https";

const TIMEOUT_MS = 12000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export const spatialEntryHttpsRoute = "/cuenta/espacio";

export function ownerSpatialHttpsRoute(establecimientoId: string): string {
  return `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`;
}

function spatialApiPath(establecimientoId: string, fechaHora?: string): string {
  const base = `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/configuracion-espacial`;
  if (!fechaHora) return base;
  return `${base}?${new URLSearchParams({ fechaHora }).toString()}`;
}

async function parseJsonOrThrowError(response: Response): Promise<unknown> {
  const body = await response.json().catch(() => null);
  const code =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : undefined;
  throw new ApiError(response.status, [], code);
}

export async function getSpatialConfigurationHttps(
  establecimientoId: string,
  fechaHora?: string,
  signal?: AbortSignal,
): Promise<CF01Espacio> {
  const response = await callRaw(spatialApiPath(establecimientoId, fechaHora), {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
  if (response.status !== 200) {
    await parseJsonOrThrowError(response);
  }
  const data = await response.json().catch(() => null);
  if (!isValidCf01Espacio(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return data;
}

export async function putSpatialConfigurationHttps(
  establecimientoId: string,
  body: CF01Propuesta,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<{ status: number; data: CF01EspacioGuardado }> {
  const response = await callRaw(spatialApiPath(establecimientoId), {
    method: "PUT",
    credentials: "include",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 200 && response.status !== 201) {
    await parseJsonOrThrowError(response);
  }
  const data = await response.json().catch(() => null);
  if (!isValidCf01EspacioGuardado(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return { status: response.status, data };
}
