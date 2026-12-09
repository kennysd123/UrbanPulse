import type { PeriodoOperativo } from "../dominio/periodo-operativo-cf01.js";

export type ClaseOcupacion = "restriccion" | "compromiso_externo";
export type OcupacionCf01 = Readonly<{
  id: string;
  revision: number;
  revisionEspacial: number;
  recursoId: string;
  tipo: ClaseOcupacion;
  categoria?: string;
  canal?: string;
  periodo: PeriodoOperativo;
  motivo?: string;
  estado: "vigente" | "revocada";
  efectivaEn: number;
}>;

export type ClaveCf01 = Readonly<{ actor: string; establecimientoId: string; comando: string; clave: string }>;
export type ResultadoCf01 = Readonly<{ estado: 200 | 201; dato: unknown }>;
export type AlcanceCf01 = Readonly<{ inicio: number; fin: number; revision: number; huellaPropuesta?: string }>;
export type FiltrosOcupacionCf01 = Readonly<{ recursoId?: string; tipo?: ClaseOcupacion; cursor: number; limite: number }>;
export class ContencionCf01 extends Error {}

export interface PuertoOcupacionCf01 {
  leer<T>(efecto: () => T): T;
  escribir<T>(efecto: () => T): T;
  anterior(clave: ClaveCf01): { peticion: string; respuesta: ResultadoCf01 } | undefined;
  registrarResultado(clave: ClaveCf01, peticion: string, resultado: ResultadoCf01): void;
  listar(id: string, inicio: number, fin: number, filtros: FiltrosOcupacionCf01): { ocupacion: OcupacionCf01; actual: boolean }[];
  actual(id: string, ocupacionId: string): OcupacionCf01 | undefined;
  interfiere(id: string, unidades: readonly string[], inicio: number, fin: number, excepto?: string): boolean;
  compromete(id: string, desde: number): boolean;
  /** Fin máximo de las ocupaciones vigentes (revisión actual) que abarcan el instante (inicio < instante < fin). */
  abarcaHasta(id: string, instante: number): number | undefined;
  guardar(id: string, ocupacion: OcupacionCf01, unidades: readonly string[], actor: string): void;
}
