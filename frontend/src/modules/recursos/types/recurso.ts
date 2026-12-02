import type { PaginationMeta, Tariff } from "../../../shared/types/common";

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
  navegacion: PaginationMeta;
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

export function formatModality(modality: string) {
  if (modality === "gras_sintetico") return "Gras sintético (cancha)";
  if (modality === "cancha") return "Cancha";
  if (modality === "karaoke") return "Karaoke";
  if (modality === "salon") return "Salón";
  if (modality === "recreo") return "Recreo";
  return modality;
}
