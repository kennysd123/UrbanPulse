import type { M02Coordenadas } from "../types/establecimiento.https";

import { configuracionMapas, leerConfiguracionMapas } from "../../../shared/mapas";
export { configuracionMapas, leerConfiguracionMapas };
export type Ux03ConfiguracionMapas = ReturnType<typeof leerConfiguracionMapas>;
export type Ux03ModoMapa = Ux03ConfiguracionMapas["modo"];

/** Centro referencial de Huamanga (Plaza Mayor de Ayacucho). Nunca se guarda como ubicación confirmada por defecto. */
export const HUAMANGA_DEFAULT_CENTER: Readonly<M02Coordenadas> = Object.freeze({
  latitud: -13.16058,
  longitud: -74.22568,
});

/** Plantilla única autorizada de teselas estándar (256 px, sin retina @2x y sin subdominios) para Geoapify osm-bright. */
export const GEOAPIFY_OSM_BRIGHT_TILE_URL_TEMPLATE =
  "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey={apiKey}" as const;

export const GEOAPIFY_ATTRIBUTION_LINKS = Object.freeze([
  {
    prefijo: "Powered by ",
    etiqueta: "Geoapify",
    href: "https://www.geoapify.com/",
    sufijo: " | ",
  },
  {
    prefijo: "© ",
    etiqueta: "OpenMapTiles",
    href: "https://openmaptiles.org/",
    sufijo: " ",
  },
  {
    prefijo: "© ",
    etiqueta: "OpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
    sufijo: " contributors",
  },
] as const);

/** Atribución legal obligatoria visible y enlazada conforme a la documentación oficial de Geoapify Map Tiles. */
export const GEOAPIFY_ATTRIBUTION_HTML =
  'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | ' +
  '© <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> ' +
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export interface OpcionesCapaGeoapifyLeaflet {
  urlTemplate: typeof GEOAPIFY_OSM_BRIGHT_TILE_URL_TEMPLATE;
  apiKey: string;
  tileSize: 256;
  detectRetina: false;
  subdomains: string[];
  crossOrigin: "anonymous";
  referrerPolicy: "strict-origin-when-cross-origin";
  updateWhenIdle: true;
  updateWhenZooming: false;
  keepBuffer: 1;
  minZoom: 11;
  maxZoom: 19;
  attribution: string;
}

/**
 * Construye las opciones estrictas de `L.TileLayer` para el modo `real` de Geoapify:
 * - Solo `osm-bright` a `256` px, sin `@2x` (`detectRetina: false`) y sin subdominios (`subdomains: []`).
 * - `crossOrigin: "anonymous"` y `referrerPolicy: "strict-origin-when-cross-origin"`.
 * - Reducción de solicitudes durante zoom y desplazamiento (`updateWhenIdle`, ` !updateWhenZooming`, `keepBuffer: 1`).
 */
export function construirOpcionesCapaGeoapify(
  config: Ux03ConfiguracionMapas,
): OpcionesCapaGeoapifyLeaflet | null {
  if (config.modo !== "real" || !config.habilitado || !config.apiKey) {
    return null;
  }
  return {
    urlTemplate: GEOAPIFY_OSM_BRIGHT_TILE_URL_TEMPLATE,
    apiKey: config.apiKey,
    tileSize: 256,
    detectRetina: false,
    subdomains: [],
    crossOrigin: "anonymous",
    referrerPolicy: "strict-origin-when-cross-origin",
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 1,
    minZoom: 11,
    maxZoom: 19,
    attribution: GEOAPIFY_ATTRIBUTION_HTML,
  };
}

/**
 * Redacta cualquier posible aparición de `apiKey` o URLs firmadas de teselas antes de exponer un mensaje en UI, DOM o registros.
 */
export function sanitizarMensajeCartografico(
  detalle: unknown,
  apiKey?: string,
): string {
  const base =
    typeof detalle === "string"
      ? detalle
      : detalle instanceof Error && typeof detalle.message === "string"
        ? detalle.message
        : "No se pudieron cargar las teselas del mapa.";
  let limpio = base
    .replace(/([?&]apiKey=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/https?:\/\/maps\.geoapify\.com[^\s"']*/gi, "[servicio-cartografico]");
  const clave = typeof apiKey === "string" ? apiKey.trim() : "";
  if (clave.length >= 4) {
    limpio = limpio.split(clave).join("[REDACTED]");
  }
  return limpio;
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
