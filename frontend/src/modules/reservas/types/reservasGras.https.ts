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

export type ReservaGrasCliente = ReservaGrasBase & {
  procesoId: string;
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
