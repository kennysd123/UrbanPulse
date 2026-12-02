export const availabilityOperation = "/api/v1/demo/canchas/{recursoId}/disponibilidad";
export const agendaOperation = "/api/v1/demo/canchas/{recursoId}/agenda";
export const ownerCalendarRoute = "/propietario/calendario";

const ownerEstablishmentsBase = "/v1/propietario/establecimientos";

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

export function hoursApiPath(establishmentId: string) {
  return ownerEstablishmentsBase + "/" + encodeURIComponent(establishmentId) + "/horarios-atencion";
}

export function calendarResourcesApiPath(establishmentId: string) {
  return ownerEstablishmentsBase + "/" + encodeURIComponent(establishmentId) + "/recursos";
}

export function blocksApiPath(establishmentId: string, resourceId: string, date: string) {
  return calendarResourcesApiPath(establishmentId) + "/" + encodeURIComponent(resourceId) +
    "/bloques?" + new URLSearchParams({ fecha: date }).toString();
}

export function revisionBlocksApiPath(establishmentId: string, resourceId: string) {
  return calendarResourcesApiPath(establishmentId) + "/" + encodeURIComponent(resourceId) + "/revisiones-bloques";
}
