import { compararExtremos } from "./periodo-temporal.js";
import type {
  ExtremoCompleto,
  PeriodoValidado,
} from "./periodo-temporal.js";

export type InterseccionTemporal =
  | Readonly<{ tipo: "sin-cruce" }>
  | Readonly<{
      tipo: "cruce";
      inicio: ExtremoCompleto;
      fin: ExtremoCompleto;
    }>;

/** Calcula el tramo temporal semiabierto común a dos periodos validados. */
export function interseccionTemporal(
  a: PeriodoValidado,
  b: PeriodoValidado,
): InterseccionTemporal {
  const inicio = compararExtremos(a.inicio, b.inicio) >= 0 ? a.inicio : b.inicio;
  const fin = compararExtremos(a.fin, b.fin) <= 0 ? a.fin : b.fin;

  return compararExtremos(inicio, fin) < 0
    ? { tipo: "cruce", inicio, fin }
    : { tipo: "sin-cruce" };
}
