import type { IdentificacionReservaGras } from "../types/reservasGras.https";

/** UX02 R3: nombre visible de la cancha; sin datos legibles, un genérico que no inventa un nombre. */
export function nombreCanchaReserva(ident: IdentificacionReservaGras | null | undefined): string {
  return ident?.recurso?.nombre ?? "Cancha reservada";
}

/** Formateador del distrito (lo aporta quien compone, p. ej. `formatM02Distrito` del módulo de establecimientos). */
export type FormatoDistrito = (distrito: string) => string;

/** Distrito legible y provincia (Huamanga) cuando el establecimiento es legible. */
export function localidadReserva(ident: IdentificacionReservaGras | null | undefined, formatoDistrito: FormatoDistrito): string | null {
  const est = ident?.establecimiento;
  if (!est) return null;
  return `Distrito de ${formatoDistrito(est.distrito)}, Huamanga`;
}

/** Duración legible entre dos instantes ISO: «1 hora», «2 horas», «1 h 30 min», «45 min». */
export function formatDuracionReserva(inicioIso: string, finIso: string): string {
  const minutos = Math.round((Date.parse(finIso) - Date.parse(inicioIso)) / 60_000);
  if (!Number.isFinite(minutos) || minutos <= 0) return "";
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  if (resto === 0) return horas === 1 ? "1 hora" : `${horas} horas`;
  return `${horas} h ${resto} min`;
}

/** Referencia abreviada para listados (8 primeros caracteres en mayúsculas); el detalle conserva la completa. */
export function referenciaCortaReserva(reservaId: string): string {
  return reservaId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** Texto de coordenadas válido, o null si faltan o están fuera de rango. */
export function coordenadasReserva(ident: IdentificacionReservaGras | null | undefined): string | null {
  const c = ident?.establecimiento?.coordenadas;
  if (!c || !Number.isFinite(c.latitud) || !Number.isFinite(c.longitud)
    || Math.abs(c.latitud) > 90 || Math.abs(c.longitud) > 180) return null;
  return `${c.latitud.toFixed(6)}, ${c.longitud.toFixed(6)}`;
}
