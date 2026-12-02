import type { PaginationMeta, Tariff } from "../../../shared/types/common";

export const categories = {
  cancha: { name: "Canchas", singular: "Cancha", icon: "⚽", caption: "Partidos y deporte" },
  karaoke: { name: "Karaokes", singular: "Karaoke", icon: "♫", caption: "Canta con amigos" },
  salon: { name: "Salones", singular: "Salón", icon: "✦", caption: "Celebra tus eventos" },
  recreo: { name: "Recreos", singular: "Recreo", icon: "☘", caption: "Paseos al aire libre" },
} as const;

export const districts = {
  ayacucho: "Ayacucho",
  san_juan_bautista: "San Juan Bautista",
  carmen_alto: "Carmen Alto",
  jesus_nazareno: "Jesús Nazareno",
  quinua: "Quinua",
  andres_avelino_caceres: "Andrés Avelino Cáceres",
} as const;

export type Category = keyof typeof categories;
export type District = keyof typeof districts;

export type Place = {
  establecimientoId: string;
  nombrePublico: string;
  categoria: Category;
  descripcionPublica?: string;
  ubicacion: {
    distrito: District;
    direccionCivil: string;
    referencia?: string | null;
    coordenadas?: { latitud: number; longitud: number };
  };
  servicios: string[];
  tarifaDesde?: Tariff;
};

export type PlaceResource = {
  recursoId: string;
  nombre: string;
  modalidad: string;
  capacidadReferencial?: number;
  tarifaReferencial?: Tariff;
};

export type PlaceDetail = Omit<Place, "tarifaDesde"> & {
  horariosAtencion: { dias: string; horaApertura: string; horaCierre: string }[];
  tarifasReferenciales: Tariff[];
  condicionesPublicas: string[];
  recursos: PlaceResource[];
};

export type CatalogResponse = {
  estado: "consultada";
  establecimientos: Place[];
  navegacion: PaginationMeta;
};

export type PlaceResponse = { estado: "encontrada"; establecimiento: PlaceDetail };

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

export type DraftList = { establecimientos: Draft[]; navegacion: PaginationMeta };
