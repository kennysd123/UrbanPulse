export const ownerResourcesRoute = "/propietario/recursos";

const ownerEstablishmentsBase = "/v1/propietario/establecimientos";
const ownerEstablishmentsRouteBase = "/propietario/establecimientos";

export function resourcesApiPath(establishmentId: string) {
  return ownerEstablishmentsBase + "/" + encodeURIComponent(establishmentId) + "/recursos";
}

export function resourceApiPath(establishmentId: string, resourceId: string) {
  return resourcesApiPath(establishmentId) + "/" + encodeURIComponent(resourceId);
}

export function resourceActivateApiPath(establishmentId: string, resourceId: string) {
  return resourceApiPath(establishmentId, resourceId) + "/activar";
}

export function resourcesRoute(establishmentId: string) {
  return ownerEstablishmentsRouteBase + "/" + encodeURIComponent(establishmentId) + "/recursos";
}

export function resourceNewRoute(establishmentId: string) {
  return resourcesRoute(establishmentId) + "/nuevo";
}

export function resourceDetailRoute(establishmentId: string, resourceId: string) {
  return resourcesRoute(establishmentId) + "/" + encodeURIComponent(resourceId);
}

export function resourceEditRoute(establishmentId: string, resourceId: string) {
  return resourceDetailRoute(establishmentId, resourceId) + "/editar";
}
