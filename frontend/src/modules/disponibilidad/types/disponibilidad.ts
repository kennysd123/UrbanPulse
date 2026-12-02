import type { CivilInstant, PaginationMeta, Tariff } from "../../../shared/types/common";

export type AvailabilityBlock = {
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

export type OwnerCalendarResource = {
  recursoId: string;
  establecimientoId: string;
  nombre: string;
  modalidad: string;
  activo: boolean;
  capacidadReferencial?: number;
  tarifaReferencial?: Tariff;
};

export type OwnerCalendarResourceList = {
  recursos: OwnerCalendarResource[];
  navegacion: PaginationMeta;
};
