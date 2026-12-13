// Configuración pública para navegador. Restringir clave, API y orígenes en Google Cloud.
const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? "";
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() ?? "";
const habilitado = import.meta.env.VITE_MAPAS_HABILITADOS === "true" && !!apiKey && !!mapId;

export const configuracionMapas = Object.freeze({
  habilitado,
  capturaHabilitada: habilitado && import.meta.env.VITE_MAPAS_CAPTURA_HABILITADA === "true",
  apiKey: habilitado ? apiKey : "",
  mapId: habilitado ? mapId : "",
});
