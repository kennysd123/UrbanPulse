import type { M02Coordenadas } from "../types/establecimiento.https";

import { leerConfiguracionMapas } from "../../../shared/mapas";
export { leerConfiguracionMapas };
export type Ux03ConfiguracionMapas = ReturnType<typeof leerConfiguracionMapas>;

/** Centro referencial de Huamanga (Plaza Mayor de Ayacucho). Nunca se guarda como ubicación confirmada por defecto. */
export const HUAMANGA_DEFAULT_CENTER: Readonly<M02Coordenadas> = Object.freeze({
  latitud: -13.16058,
  longitud: -74.22568,
});

export function esParCoordenadasValido(par: unknown): par is M02Coordenadas {
  if (!par || typeof par !== "object") return false;
  const candidate = par as Record<string, unknown>;
  const lat = candidate.latitud;
  const lng = candidate.longitud;
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function redondearCoordenada(valor: number): number {
  return Math.round(valor * 1_000_000) / 1_000_000;
}

export function coordenadasIguales(a?: M02Coordenadas | null, b?: M02Coordenadas | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return redondearCoordenada(a.latitud) === redondearCoordenada(b.latitud) &&
    redondearCoordenada(a.longitud) === redondearCoordenada(b.longitud);
}

/**
 * Construye la URL externa segura de Google Maps URLs («Cómo llegar») exclusivamente con coordenadas públicas confirmadas.
 * - Host HTTPS fijo `https://www.google.com/maps/dir/?api=1&destination=LAT%2CLON`.
 * - Coma codificada una sola vez, sin origen, sin clave de API y sin solicitar ubicación del visitante.
 */
export function construirUrlComoLlegar(coordenadas?: M02Coordenadas | null): string | null {
  if (!esParCoordenadasValido(coordenadas)) return null;
  const lat = redondearCoordenada(coordenadas.latitud);
  const lng = redondearCoordenada(coordenadas.longitud);
  const destino = `${lat},${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
}

export function esOrigenLocalDesarrollo(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".local") ||
      host.endsWith(".test")
    );
  } catch {
    return true;
  }
}

/**
 * Construye exclusivamente la URL pública limpia del establecimiento:
 * `<origenEfectivo>/establecimientos/<idCodificado>`, sin query string, sin fragmento ni datos de sesión.
 */
export function construirUrlCompartirEstablecimiento(
  establecimientoId: string,
  originOverride?: string,
): { url: string; esOrigenLocal: boolean } | null {
  const cleanId = establecimientoId.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) return null;
  const rawOrigin =
    originOverride ??
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://127.0.0.1:5388");
  let cleanOrigin: string;
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    cleanOrigin = parsed.origin;
  } catch {
    return null;
  }
  return {
    url: `${cleanOrigin}/establecimientos/${encodeURIComponent(cleanId)}`,
    esOrigenLocal: esOrigenLocalDesarrollo(cleanOrigin),
  };
}
