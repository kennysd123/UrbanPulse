import { call } from "../../../shared/api/httpClient";
import type { EventRequest, RequestResponse } from "../types/solicitud";

export const requestsPath = "/v1/solicitudes-evento";
export const inboxPath = "/v1/propietario/solicitudes-evento";
export const ownerRequestsRoute = "/propietario/solicitudes";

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

export function ownerRequestDetailRoute(solicitudId: string) {
  return ownerRequestsRoute + "/" + encodeURIComponent(solicitudId);
}
