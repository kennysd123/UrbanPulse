import type { CatalogResponse, Category, CivilDate, District, Tariff } from "./contracts";

export const ownerPath = "/v1/propietario/establecimientos";
export const inboxPath = "/v1/propietario/solicitudes-evento";
export const ownerRoute = "/propietario/establecimientos";
export const ownerResourcesRoute = "/propietario/recursos";
export const ownerRequestsRoute = "/propietario/solicitudes";
export const ownerCalendarRoute = "/propietario/calendario";

type Coordinates = { latitud: number; longitud: number };
type Location = { distrito: District; direccionCivil: string; referencia?: string; coordenadas?: Coordinates };

export type DraftInput = {
  nombrePublico: string;
  categoria: Category;
  descripcionPublica?: string;
  ubicacion: Location;
};

export type Draft = DraftInput & { establecimientoId: string; estadoPublicacion: "borrador" };

export type DraftChanges = {
  nombrePublico?: string;
  descripcionPublica?: string | null;
  ubicacion?: Omit<Partial<Location>, "referencia" | "coordenadas"> & {
    referencia?: string | null;
    coordenadas?: Coordinates | null;
  };
};

export type DraftList = { establecimientos: Draft[]; navegacion: CatalogResponse["navegacion"] };

export type OwnerResource = {
  recursoId: string;
  establecimientoId: string;
  nombre: string;
  modalidad: string;
  activo: boolean;
  capacidadReferencial?: number;
  tarifaReferencial?: Tariff;
};

export type OwnerResourceList = {
  recursos: OwnerResource[];
  navegacion: CatalogResponse["navegacion"];
};

export type OwnerResourceEnvelope = {
  recurso: OwnerResource;
};

export type OwnerResourceInput = {
  nombre: string;
  capacidadReferencial?: number;
  tarifaReferencial?: Tariff;
};

export type OwnerResourceChanges = {
  nombre?: string;
  capacidadReferencial?: number | null;
  tarifaReferencial?: Tariff | null;
};

export type ResourceActivationResult = {
  recurso: OwnerResource;
  cambioAplicado: boolean;
};

export type OwnerRequestSummary = {
  solicitudId: string;
  establecimientoId: string;
  unidadId: string;
  fechaEvento: CivilDate;
  cantidadPersonas: number;
  serviciosSolicitados: string[];
  modalidad: "salon" | "recreo";
  estado: "registrada";
};

export type OwnerInbox = {
  solicitudes: OwnerRequestSummary[];
  navegacion: CatalogResponse["navegacion"];
};

export type OwnerBusinessHours = {
  establecimientoId: string;
  horariosAtencion: { dias: string; horaApertura: string; horaCierre: string }[];
};

export type OwnerBlock = {
  bloqueId: string;
  inicio: { fecha: string; hora: string };
  fin: { fecha: string; hora: string };
};

export type OwnerBlockDraft = {
  inicio: { fecha: string; hora: string };
  fin: { fecha: string; hora: string };
};

export type OwnerBlocksRevisionInput = {
  fecha: string;
  revisionEsperada: string;
  bloques: OwnerBlockDraft[];
};

export type OwnerBlocksRevisionResponse = {
  establecimientoId: string;
  recursoId: string;
  fecha: string;
  revisionConfiguracion: string;
  referenciaTemporal: "America/Lima";
  cambioAplicado: boolean;
};

export type OwnerBlocksResponse =
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      estadoConfiguracion: "registrada";
      revisionConfiguracion: string;
      bloques: OwnerBlock[];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      estadoConfiguracion: "indeterminada";
      motivo: "configuracion_ausente" | "revisiones_multiples";
      bloques: [];
    };

export function draftApiPath(id: string) {
  return ownerPath + "/" + encodeURIComponent(id);
}

export function draftRoute(id: string) {
  return ownerRoute + "/" + encodeURIComponent(id);
}

export function resourcesApiPath(establishmentId: string) {
  return draftApiPath(establishmentId) + "/recursos";
}

export function resourceApiPath(establishmentId: string, resourceId: string) {
  return resourcesApiPath(establishmentId) + "/" + encodeURIComponent(resourceId);
}

export function resourceActivateApiPath(establishmentId: string, resourceId: string) {
  return resourceApiPath(establishmentId, resourceId) + "/activar";
}

export function hoursApiPath(establishmentId: string) {
  return draftApiPath(establishmentId) + "/horarios-atencion";
}

export function blocksApiPath(establishmentId: string, resourceId: string, date: string) {
  return resourceApiPath(establishmentId, resourceId) + "/bloques?" + new URLSearchParams({ fecha: date }).toString();
}

export function revisionBlocksApiPath(establishmentId: string, resourceId: string) {
  return resourceApiPath(establishmentId, resourceId) + "/revisiones-bloques";
}

export function resourcesRoute(establishmentId: string) {
  return draftRoute(establishmentId) + "/recursos";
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

export function ownerRequestDetailRoute(solicitudId: string) {
  return ownerRequestsRoute + "/" + encodeURIComponent(solicitudId);
}

const criteriaLabels: Record<Tariff["criterio"], string> = {
  por_hora: "por hora",
  por_evento: "por evento",
  por_persona: "por persona",
};

export function formatTariff(tariff: Tariff) {
  return `S/ ${(tariff.montoCentimos / 100).toFixed(2)} (${criteriaLabels[tariff.criterio]}) · ${tariff.concepto}`;
}

export function formatModality(modality: string) {
  if (modality === "gras_sintetico") return "Gras sintético (cancha)";
  if (modality === "cancha") return "Cancha";
  if (modality === "karaoke") return "Karaoke";
  if (modality === "salon") return "Salón";
  if (modality === "recreo") return "Recreo";
  return modality;
}
