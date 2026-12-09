// DH-UX02-04 · Rango civil de Lima para filtrar Reservas por fecha de uso (regla pura, sin E/S).
// Una Reserva pertenece al rango cuando su intervalo de uso [inicio, fin) intersecta
// [desde 00:00, hasta + 1 día 00:00) en America/Lima; así, una Reserva que cruza medianoche
// figura en las consultas de ambas fechas civiles.

import { civilLimaAMs, fechaCivilValida } from "../../establecimientos/dominio/politica-comercial-gras.js";

export const MAX_FECHAS_RANGO_RESERVAS = 31;

export type FiltrosReservasPropietario = Readonly<{ desde?: string; hasta?: string; recursoId?: string }>;
export type RangoCivilReservas = Readonly<{ desde: string; hasta: string; inicioMs: number; finMs: number }>;

function desplazarFecha(fecha: string, dias: number): string | undefined {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(0);
  d.setUTCFullYear(anio, mes - 1, dia + dias);
  const salida = [String(d.getUTCFullYear()).padStart(4, "0"), String(d.getUTCMonth() + 1).padStart(2, "0"),
    String(d.getUTCDate()).padStart(2, "0")].join("-");
  return fechaCivilValida(salida) ? salida : undefined;
}

function diferenciaDias(desde: string, hasta: string): number {
  const dia = (f: string) => {
    const [a, m, d] = f.split("-").map(Number);
    const x = new Date(0);
    x.setUTCFullYear(a, m - 1, d);
    return Math.round(x.getTime() / 86_400_000);
  };
  return dia(hasta) - dia(desde);
}

/**
 * `hasta` sin `desde` es inválido; `desde` sin `hasta` equivale a 31 fechas civiles; el rango admite
 * entre 1 y 31 fechas civiles. Devuelve `null` si no hay filtro temporal y `undefined` si es inválido.
 */
export function rangoCivilReservas(desde: string | undefined, hasta: string | undefined): RangoCivilReservas | null | undefined {
  if (desde === undefined) return hasta === undefined ? null : undefined;
  if (!fechaCivilValida(desde) || (hasta !== undefined && !fechaCivilValida(hasta))) return;
  const fin = hasta ?? desplazarFecha(desde, MAX_FECHAS_RANGO_RESERVAS - 1);
  if (fin === undefined) return;
  const dias = diferenciaDias(desde, fin);
  if (dias < 0 || dias > MAX_FECHAS_RANGO_RESERVAS - 1) return;
  const siguiente = desplazarFecha(fin, 1);
  const inicioMs = civilLimaAMs(desde, 0);
  const finMs = siguiente === undefined ? undefined : civilLimaAMs(siguiente, 0);
  if (inicioMs === undefined || finMs === undefined || finMs <= inicioMs) return;
  return { desde, hasta: fin, inicioMs, finMs };
}
