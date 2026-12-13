// Una sola lectura pública. Nunca exponer claves a componentes cuando falta una condición.
export function leerConfiguracionMapas(env: Record<string, unknown> = import.meta.env ?? {}) {
  const texto = (v: unknown) => typeof v === "string" ? v.trim() : "";
  const apiKey = texto(env.VITE_GOOGLE_MAPS_API_KEY);
  const mapId = texto(env.VITE_GOOGLE_MAPS_MAP_ID);
  const habilitado = env.VITE_MAPAS_HABILITADOS === "true" && !!apiKey && !!mapId;
  return Object.freeze({
    habilitado,
    capturaHabilitada: habilitado && env.VITE_MAPAS_CAPTURA_HABILITADA === "true",
    apiKey: habilitado ? apiKey : "",
    mapId: habilitado ? mapId : "",
  });
}

export const configuracionMapas = leerConfiguracionMapas();
