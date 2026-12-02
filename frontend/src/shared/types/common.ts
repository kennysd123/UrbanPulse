export type CivilDate = { anio: number; mes: number; dia: number };
export type CivilTime = { hora: number; minuto: number };
export type CivilInstant = { fecha: CivilDate; hora: CivilTime };

export type Tariff = {
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: "por_hora" | "por_evento" | "por_persona";
};

export type PaginationMeta = {
  limite: number;
  desplazamiento: number;
  hayMas: boolean;
  siguienteDesplazamiento: number | null;
  limiteNavegacionAlcanzado: boolean;
};
