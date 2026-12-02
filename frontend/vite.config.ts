import fs from "node:fs";
import https from "node:https";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const {
    URBANPULSE_API_ORIGIN = "http://127.0.0.1:30207",
    URBANPULSE_USUARIOS_ORIGIN,
    URBANPULSE_WEB_TLS_CLAVE,
    URBANPULSE_WEB_TLS_CERT,
    URBANPULSE_API_TLS_CA,
  } = env;

  const route: ProxyOptions = { target: URBANPULSE_API_ORIGIN, changeOrigin: true };
  const proxy: Record<string, ProxyOptions> = {
    "^/api/v1/demo/establecimientos(?:/[^/?]+)?(?:\\?.*)?$": route,
    "^/api/v1/demo/canchas/[^/?]+/disponibilidad(?:\\?.*)?$": route,
    "^/api/v1/demo/canchas/[^/?]+/agenda(?:\\?.*)?$": route,
    "^/api/v1/solicitudes-evento(?:/[^/?]+)?$": route,
    "^/api/v1/propietario/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$": route,
    "^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos(?:/[A-Za-z0-9_-]{1,64}(?:/activar)?)?(?:\\?.*)?$": route,
    "^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/horarios-atencion(?:\\?.*)?$": route,
    "^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/bloques(?:\\?.*)?$": route,
    "^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/revisiones-bloques$": route,
    "^/api/v1/propietario/solicitudes-evento(?:\\?.*)?$": route,
    "^/api/openapi\\.json$": { ...route, rewrite: () => "/openapi.json" },
    "^/socket\\.io(?:/|\\?|$)": { ...route, ws: true },
  };

  if (URBANPULSE_USUARIOS_ORIGIN) {
    const usuariosAgent = URBANPULSE_API_TLS_CA
      ? new https.Agent({ ca: fs.readFileSync(URBANPULSE_API_TLS_CA) })
      : undefined;
    proxy["^/api/v1/usuarios/(?:registro|sesion)$"] = {
      target: URBANPULSE_USUARIOS_ORIGIN,
      changeOrigin: false,
      secure: true,
      ...(usuariosAgent ? { agent: usuariosAgent } : {}),
    };
  }

  const httpsConfig = URBANPULSE_WEB_TLS_CLAVE && URBANPULSE_WEB_TLS_CERT
    ? {
        key: fs.readFileSync(URBANPULSE_WEB_TLS_CLAVE),
        cert: fs.readFileSync(URBANPULSE_WEB_TLS_CERT),
      }
    : undefined;

  return {
    plugins: [tailwindcss()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, ...(httpsConfig ? { https: httpsConfig } : {}), proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, ...(httpsConfig ? { https: httpsConfig } : {}), proxy },
  };
});
