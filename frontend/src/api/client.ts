import type { EventRequest, RequestResponse } from "./contracts";

const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export const catalogPath = "/v1/demo/establecimientos";
export const requestsPath = "/v1/solicitudes-evento";
export const availabilityOperation = "/api/v1/demo/canchas/{recursoId}/disponibilidad";
export const agendaOperation = "/api/v1/demo/canchas/{recursoId}/agenda";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: string[] = [],
    readonly code?: string,
  ) {
    super("HTTP " + status);
  }
}

async function call<T>(path: string, expectedStatus: number | number[], options: RequestInit): Promise<T> {
  const response = await fetch(apiBase + path, { ...options, cache: "no-store" });
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(response.status)) {
    const body = await response.json().catch(() => null);
    const reasons: unknown[] = Array.isArray(body?.motivos) ? body.motivos : [];
    const fields = reasons.flatMap((reason) => (
      reason && typeof reason === "object" && "campo" in reason && typeof reason.campo === "string"
        ? [reason.campo]
        : []
    ));
    const code = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : undefined;
    throw new ApiError(response.status, fields, code);
  }
  return await response.json() as T;
}

export function read<T>(path: string, signal?: AbortSignal, bearer?: string) {
  const timeout = AbortSignal.timeout(12000);
  return call<T>(path, 200, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(bearer && { headers: { Authorization: "Bearer " + bearer }, redirect: "error" }),
  });
}

export function createRequest(body: EventRequest) {
  return call<RequestResponse>(requestsPath, 201, {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function requestPath(id: string) {
  return requestsPath + "/" + encodeURIComponent(id);
}

export function requestRoute(id: string) {
  return "/solicitudes/" + encodeURIComponent(id);
}

export function availabilityPath(resourceId: string, date: string) {
  return "/v1/demo/canchas/" + encodeURIComponent(resourceId) + "/disponibilidad?" +
    new URLSearchParams({ fecha: date }).toString();
}

export function agendaPath(resourceId: string, date: string) {
  return "/v1/demo/canchas/" + encodeURIComponent(resourceId) + "/agenda?" +
    new URLSearchParams({ fecha: date }).toString();
}

export function courtAgendaRoute(establishmentId: string, resourceId: string, date?: string) {
  const base = "/establecimientos/" + encodeURIComponent(establishmentId) + "/recursos/" + encodeURIComponent(resourceId);
  return date ? base + "?" + new URLSearchParams({ fecha: date }).toString() : base;
}

export function writeOwner<T>(
  path: string,
  method: "POST" | "PATCH",
  expectedStatus: number | number[],
  bearer: string,
  signal: AbortSignal,
  body?: object,
) {
  return call<T>(path, expectedStatus, {
    method,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    redirect: "error",
    headers: {
      Authorization: "Bearer " + bearer,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export function writeOwnerDraft<T>(path: string, method: "POST" | "PATCH", bearer: string, body: object, signal: AbortSignal) {
  return writeOwner<T>(path, method, method === "POST" ? 201 : 200, bearer, signal, body);
}
