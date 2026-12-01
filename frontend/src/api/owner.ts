import type { CatalogResponse, Category, CivilDate, District } from "./contracts";

export const ownerPath = "/v1/propietario/establecimientos";
export const inboxPath = "/v1/propietario/solicitudes-evento";
export const ownerRoute = "/propietario/establecimientos";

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
export type OwnerInbox = { solicitudes: {
  solicitudId: string;
  establecimientoId: string;
  modalidad: "salon" | "recreo";
  fechaEvento: CivilDate;
  cantidadPersonas: number;
  estado: "registrada";
}[] };

export function draftApiPath(id: string) {
  return ownerPath + "/" + encodeURIComponent(id);
}

export function draftRoute(id: string) {
  return ownerRoute + "/" + encodeURIComponent(id);
}
