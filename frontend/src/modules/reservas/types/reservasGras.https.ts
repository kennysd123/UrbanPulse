import type { ModalidadPagoGras } from "../../establecimientos";

export type ResumenFinancieroVerificado = {
  estado: "verificado";
  aplicadoCentimos: number | null;
  pendienteCentimos: number | null;
  recepcionPosterior: null;
};

export type ResumenFinancieroNoVerificable = {
  estado: "no_verificable";
};

export type ResumenFinancieroGras =
  | ResumenFinancieroVerificado
  | ResumenFinancieroNoVerificable;

export type DesgloseBloqueReservaGras = {
  claveDeBloque: string;
  franja: "diurna" | "nocturna";
  tarifaCentimos: number;
};

export type ReservaGrasBase = {
  reservaId: string;
  estado: "confirmada";
  establecimientoId: string;
  recursoId: string;
  clavesDeBloque: string[];
  inicioUso: string;
  finUso: string;
  confirmadaEn: string;
  moneda: "PEN";
  totalCentimos: number;
  requeridoCentimos: number;
  opcion: "total" | "adelanto";
  modalidadPago: ModalidadPagoGras;
  desglose: DesgloseBloqueReservaGras[];
  resumenFinanciero: ResumenFinancieroGras;
};

/**
 * UX02 R3 (OBS-VP-09): cancha y establecimiento de la Reserva con los datos actuales del backend
 * (no es una instantánea histórica). `null` cuando no son legibles.
 */
export type IdentificacionReservaGras = {
  fuente: "datos_actuales";
  recurso: { nombre: string; activo: boolean } | null;
  establecimiento: {
    nombre: string;
    distrito: string;
    direccion: string;
    referencia: string | null;
    coordenadas: { latitud: number; longitud: number } | null;
  } | null;
};

export type ReservaGrasCliente = ReservaGrasBase & {
  procesoId: string;
  identificacion?: IdentificacionReservaGras | null;
};

export type ReservaGrasPropietario = ReservaGrasBase & {
  clienteRef: string;
};

export type PaginaReservasCliente = {
  reservas: ReservaGrasCliente[];
  siguienteCursor: string | null;
};

export type PaginaReservasPropietario = {
  reservas: ReservaGrasPropietario[];
  siguienteCursor: string | null;
};
