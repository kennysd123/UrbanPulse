import type { CivilDate, CivilTime, PaginationMeta } from "../../../shared/types/common";

export type EventMode = "salon" | "recreo";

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

export type RequestResponse = {
  estado: "registrada" | "encontrada";
  solicitud: EventRequest;
};

export const eventDemo = {
  clienteId: "cliente-demo",
  unidadId: "ambiente-demo",
} as const;

export type OwnerRequestSummary = {
  solicitudId: string;
  establecimientoId: string;
  unidadId: string;
  fechaEvento: CivilDate;
  cantidadPersonas: number;
  serviciosSolicitados: string[];
  modalidad: EventMode;
  estado: "registrada";
};

export type OwnerInbox = {
  solicitudes: OwnerRequestSummary[];
  navegacion: PaginationMeta;
};
