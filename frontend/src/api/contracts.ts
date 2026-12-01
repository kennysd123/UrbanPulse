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
export type EventMode = "salon" | "recreo";

export type Tariff = {
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: "por_hora" | "por_evento" | "por_persona";
};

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

export type PlaceDetail = Omit<Place, "tarifaDesde"> & {
  horariosAtencion: { dias: string; horaApertura: string; horaCierre: string }[];
  tarifasReferenciales: Tariff[];
  condicionesPublicas: string[];
  recursos: {
    recursoId: string;
    nombre: string;
    modalidad: string;
    capacidadReferencial?: number;
    tarifaReferencial?: Tariff;
  }[];
};

export type CatalogResponse = {
  estado: "consultada";
  establecimientos: Place[];
  navegacion: {
    limite: number;
    desplazamiento: number;
    hayMas: boolean;
    siguienteDesplazamiento: number | null;
    limiteNavegacionAlcanzado: boolean;
  };
};

export type PlaceResponse = { estado: "encontrada"; establecimiento: PlaceDetail };

export type CivilDate = { anio: number; mes: number; dia: number };
export type CivilTime = { hora: number; minuto: number };

export type CivilInstant = { fecha: CivilDate; hora: CivilTime };

type AvailabilityBlock = {
  inicio: CivilInstant;
  fin: CivilInstant;
} & (
  | { resultado: "compatible-segun-evidencia" }
  | { resultado: "impedido"; motivo: "uso-incompatible" }
  | { resultado: "no-determinable"; motivos: string[] }
);

export type CourtAvailability = (
  | { estadoConfiguracion: "acreditada"; bloques: AvailabilityBlock[] }
  | { estadoConfiguracion: "no-determinable"; motivosNoDeterminable: string[] }
);

export type AgendaBlockState = "libre" | "reservado" | "bloqueado" | "impedido" | "indeterminado";

export type CourtAgendaBlock = {
  inicio: CivilInstant;
  fin: CivilInstant;
} & (
  | { estado: "libre" | "reservado" | "bloqueado" }
  | { estado: "impedido"; motivo: string }
  | { estado: "indeterminado"; motivos: string[] }
);

export type CourtAgendaResponse = {
  estado: "consultada";
  naturalezaEvidencia: "sintetica";
  recursoId: string;
  establecimientoId: string;
  fecha: string;
  referenciaTemporal: "America/Lima";
  garantiaReserva: false;
  retencionCreada: false;
  consultadaEn: string;
} & (
  | {
      estadoConfiguracion: "acreditada";
      revisionConfiguracion: string;
      bloques: CourtAgendaBlock[];
    }
  | {
      estadoConfiguracion: "no-determinable";
      motivosNoDeterminable: string[];
      bloques: [];
    }
);

export type EventRequest = {
  solicitudId: string;
  clienteId: string;
  unidadId: string;
  modalidad: EventMode;
  fechaEvento: CivilDate;
  cantidadPersonas: number;
  serviciosSolicitados: string[];
  horaInicio?: CivilTime;
  horaFin?: CivilTime;
  fechaFin?: CivilDate;
};

export type RequestResponse = { estado: "registrada" | "encontrada"; solicitud: EventRequest };

export const eventDemo = { clienteId: "cliente-demo", unidadId: "ambiente-demo" } as const;
