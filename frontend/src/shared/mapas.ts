/** Contrato público. Nunca pasar credenciales privadas al cliente. */
export function leerConfiguracionMapas(env: Record<string, unknown> = import.meta.env ?? {}) {
  const clave = typeof env.VITE_GEOAPIFY_API_KEY === "string" ? env.VITE_GEOAPIFY_API_KEY.trim() : "";
  const real = env.VITE_MAPAS_MODO === "real" && /^[A-Za-z0-9_-]{16,128}$/.test(clave);
  const simulado = env.VITE_MAPAS_MODO === "simulado" && env.MODE === "test" && env.PROD !== true;
  const modo = real ? "real" : simulado ? "simulado" : "deshabilitado";
  return Object.freeze({
    modo,
    habilitado: real || simulado,
    capturaHabilitada: (real || simulado) && env.VITE_MAPAS_CAPTURA_HABILITADA === "true",
    apiKey: real ? clave : "",
  });
}

export const configuracionMapas = leerConfiguracionMapas();
