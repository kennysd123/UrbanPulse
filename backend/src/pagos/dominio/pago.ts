import type { Opcion } from "./dinero.js";

export type Sujeto = { autoridad: "M05" | "M06"; procesoId: string };
export type Modalidad = "gras" | "karaoke" | "salon" | "recreo";
export type Obligacion = {
  id: string;
  sujeto: Sujeto;
  modalidad: Modalidad;
  clienteId: string;
  propietarioId: string;
  receptorId: string;
  recursoId: string;
  version: string;
  moneda: "PEN";
  totalCentimos: number;
  adelantoCentimos: number | null;
  opcion: Opcion;
  requeridoCentimos: number;
};
export type Operacion = { id: string; obligacionId: string };
export type EstadoVerificado = "pendiente" | "aprobado_verificado" | "rechazado_verificado";
export type EstadoIntento = "preparado" | "incierto" | EstadoVerificado;
export type Intento = {
  id: string;
  operacionId: string;
  correlacion: string;
  estado: EstadoIntento;
};

export type Evidencia = {
  proveedor: string;
  entorno: string;
  eventoId: string | null;
  pagoId: string;
  correlacion: string;
  estado: EstadoVerificado;
  operacionId: string;
  receptorId: string;
  importeCentimos: number;
  moneda: string;
};

export type Aplicacion = {
  id: string;
  obligacionId: string;
  operacionId: string;
  intentoId: string;
  destinoId: string;
  importeCentimos: number;
};

export function terminal(estado: EstadoIntento): boolean {
  return estado === "aprobado_verificado" || estado === "rechazado_verificado";
}

export function decidirTransicion(actual: EstadoIntento,
  observado: EstadoIntento): "actualizar" | "conservar" | "incidencia" {
  if (actual === observado) return "conservar";
  if (terminal(actual)) return terminal(observado) ? "incidencia" : "conservar";
  if (actual === "incierto" && observado === "pendiente") return "conservar";
  return "actualizar";
}
