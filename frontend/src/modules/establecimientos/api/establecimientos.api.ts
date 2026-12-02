import { writeOwner } from "../../../shared/api/httpClient";

export const catalogPath = "/v1/demo/establecimientos";
export const ownerPath = "/v1/propietario/establecimientos";
export const ownerRoute = "/propietario/establecimientos";

export function draftApiPath(id: string) {
  return ownerPath + "/" + encodeURIComponent(id);
}

export function draftRoute(id: string) {
  return ownerRoute + "/" + encodeURIComponent(id);
}

export function establishmentResourcesRoute(establishmentId: string) {
  return draftRoute(establishmentId) + "/recursos";
}

export function writeOwnerDraft<T>(
  path: string,
  method: "POST" | "PATCH",
  bearer: string,
  body: object,
  signal: AbortSignal,
) {
  return writeOwner<T>(path, method, method === "POST" ? 201 : 200, bearer, signal, body);
}
