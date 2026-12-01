import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { URBANPULSE_API_ORIGIN = "http://127.0.0.1:3000" } = loadEnv(mode, process.cwd(), "");
  const proxy = {
    "^/api/v1/(?:demo/establecimientos|demo/canchas/[^/?]+/disponibilidad|solicitudes-evento)(?:/|\\?|$)": {
      target: URBANPULSE_API_ORIGIN,
      changeOrigin: true,
    },
    "^/api/openapi\\.json$": {
      target: URBANPULSE_API_ORIGIN,
      changeOrigin: true,
      rewrite: () => "/openapi.json",
    },
  };

  return {
    plugins: [tailwindcss()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  };
});
