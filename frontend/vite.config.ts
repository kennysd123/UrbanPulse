import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { URBANPULSE_API_ORIGIN = "http://127.0.0.1:30207" } = loadEnv(mode, process.cwd(), "");
  const route = { target: URBANPULSE_API_ORIGIN, changeOrigin: true };
  const proxy = {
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

  return {
    plugins: [tailwindcss()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  };
});
