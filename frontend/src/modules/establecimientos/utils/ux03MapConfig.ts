import type { M02Coordenadas } from "../types/establecimiento.https";

export interface Ux03ConfiguracionMapas {
  habilitado: boolean;
  capturaHabilitada: boolean;
  apiKey: string;
  mapId: string;
}

/** Centro referencial de Huamanga (Plaza Mayor de Ayacucho). Nunca se guarda como ubicación confirmada por defecto. */
export const HUAMANGA_DEFAULT_CENTER: Readonly<M02Coordenadas> = Object.freeze({
  latitud: -13.16058,
  longitud: -74.22568,
});

function parseEnvBool(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw !== "string") return false;
  return raw.trim().toLowerCase() === "true" || raw.trim() === "1";
}

/**
 * Lee la configuración pública de mapas compatible con `frontend/src/shared/mapas.ts` de R1.1.
 * En pruebas aisladas permanece deshabilitada por defecto para garantizar cero tráfico externo.
 */
export function leerConfiguracionMapas(
  envOverride?: Record<string, unknown>,
): Ux03ConfiguracionMapas {
  const env: Record<string, unknown> =
    envOverride ?? ((import.meta as unknown as { env?: Record<string, unknown> }).env ?? {});
  const apiKey = typeof env.VITE_GOOGLE_MAPS_API_KEY === "string" ? env.VITE_GOOGLE_MAPS_API_KEY.trim() : "";
  const mapId = typeof env.VITE_GOOGLE_MAPS_MAP_ID === "string" ? env.VITE_GOOGLE_MAPS_MAP_ID.trim() : "";
  const habilitadoFlag = parseEnvBool(env.VITE_MAPAS_HABILITADOS);
  const capturaFlag = parseEnvBool(env.VITE_MAPAS_CAPTURA_HABILITADA);
  const habilitado = Boolean(habilitadoFlag && apiKey.length > 0);
  // R1.1: la captura sobre cartografía real de Google permanece desactivada salvo habilitación explícita tras aclaración normativa.
  const capturaHabilitada = Boolean(habilitado && capturaFlag);
  return {
    habilitado,
    capturaHabilitada,
    apiKey,
    mapId,
  };
}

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
