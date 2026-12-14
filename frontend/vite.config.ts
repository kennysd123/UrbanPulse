import fs from "node:fs";
import https from "node:https";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from "vite";

function apiNotEnabledGuard(isEnabledApiPath: (url: string) => boolean): Plugin {
  const attach = (middlewares: { use: (fn: (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void }, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      const url = req.url ?? "";
      if (url.startsWith("/api/") && !isEnabledApiPath(url)) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ error: "no_encontrado", mensaje: "Ruta de API no habilitada en el perfil activo." }));
        return;
      }
      next();
    });
  };
  return {
    name: "urbanpulse-api-profile-guard",
    configureServer(server) { attach(server.middlewares); },
    configurePreviewServer(server) { attach(server.middlewares); },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  if (env.URBANPULSE_WEB_BUILD === "demo-publica") {
    if (command !== "build") throw new Error("La DEMO pública se sirve desde el backend compilado.");
    const entradaPublica: Plugin = {
      name: "urbanpulse-demo-publica",
      transformIndexHtml: {
        order: "pre",
        handler: html => html.replace("/src/app/main.tsx", "/src/app/demo-publica.tsx"),
      },
    };
    return {
      define: { __URBANPULSE_PROFILE__: JSON.stringify("https"), __URBANPULSE_PUBLIC_BUILD__: "true" },
      plugins: [tailwindcss(), entradaPublica],
    };
  }
  const {
    URBANPULSE_API_ORIGIN = "http://127.0.0.1:30207",
    URBANPULSE_USUARIOS_ORIGIN,
    URBANPULSE_API_HTTPS_TARGET,
    URBANPULSE_WEB_TLS_CLAVE,
    URBANPULSE_WEB_TLS_CERT,
    URBANPULSE_API_TLS_CA,
    URBANPULSE_PROPIETARIO_PERFIL,
  } = env;

  const profile = URBANPULSE_PROPIETARIO_PERFIL ?? (URBANPULSE_USUARIOS_ORIGIN ? "https" : "demo");
  if (profile !== "https" && profile !== "demo") {
    throw new Error(`URBANPULSE_PROPIETARIO_PERFIL inválido: "${profile}". Use "https" o "demo".`);
  }
  if (command === "serve" && profile === "https" && !URBANPULSE_USUARIOS_ORIGIN) {
    throw new Error('URBANPULSE_PROPIETARIO_PERFIL="https" requiere definir URBANPULSE_USUARIOS_ORIGIN.');
  }

  const proxy: Record<string, ProxyOptions> = {};

  if (profile === "https" && URBANPULSE_USUARIOS_ORIGIN) {
    const usuariosAgent = URBANPULSE_API_TLS_CA
      ? new https.Agent({ ca: fs.readFileSync(URBANPULSE_API_TLS_CA) })
      : undefined;
    const httpsProxy: ProxyOptions = {
      target: URBANPULSE_API_HTTPS_TARGET ?? URBANPULSE_USUARIOS_ORIGIN,
      changeOrigin: false,
      secure: true,
      ...(usuariosAgent ? { agent: usuariosAgent } : {}),
    };
    proxy["^/api/v1/usuarios/(?:registro|sesion)$"] = httpsProxy;
    proxy["^/api/v1/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\\?.*)?$"] = httpsProxy;
    // UX02 (B1/B2): horarios-tarifas pública, estado y operación compuesta de canchas, declaraciones del titular.
    proxy["^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/horarios-tarifas(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/configuracion-canchas(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/declaraciones-compromisos(?:/[A-Za-z0-9_-]{1,64}/revocacion)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos(?:/[A-Za-z0-9_-]{1,64}(?:/(?:activar|desactivar))?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/horarios-atencion(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/bloques(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/configuracion-espacial(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/ocupaciones(?:/[A-Za-z0-9_-]{1,64}(?:/revocacion)?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/agenda-operativa(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/establecimientos/[A-Za-z0-9_-]{1,64}/politica-comercial-gras(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/recursos/[A-Za-z0-9_-]{1,64}/configuracion-comercial-gras(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/recursos/[A-Za-z0-9_-]{1,64}/condiciones-gras(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/operaciones-gras(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/operaciones-gras/[A-Za-z0-9_-]{1,64}/(?:estado-financiero|configuracion-pago|confirmacion|intentos-pago(?:/[A-Za-z0-9_-]{1,64}/recuperacion)?)(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/reservas-gras(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/establecimientos/[A-Za-z0-9_-]{1,64}/reservas-gras(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/propietarios/me/vinculo-mercado-pago(?:/autorizaciones)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/admin/establecimientos(?:/[A-Za-z0-9_-]{1,64}(?:/(?:estado-publicacion|estado-administrativo|observaciones))?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/admin/establecimientos/[A-Za-z0-9_-]{1,64}/correcciones-ubicacion/[A-Za-z0-9_-]{1,64}$"] = httpsProxy;
    // ADM01 (HU15/HU16, RF21/RF22): solicitudes del rol propietario, administración de cuentas y resumen.
    proxy["^/api/v1/usuarios/solicitudes-propietario(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/admin/solicitudes-propietario(?:/[A-Za-z0-9_-]{1,64}(?:/estado)?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/admin/usuarios(?:/[A-Za-z0-9_-]{1,64}(?:/estado)?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/admin/resumen(?:\\?.*)?$"] = httpsProxy;
    // ADM01-E: galerías del propietario (multipart) y contenido de fotografías entregado por el backend.
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}(?:/recursos/[A-Za-z0-9_-]{1,64})?/fotografias(?:/[A-Za-z0-9_-]{1,64}(?:/reemplazo)?)?(?:\\?.*)?$"] = httpsProxy;
    proxy["^/api/v1/establecimientos/[A-Za-z0-9_-]{1,64}(?:/recursos/[A-Za-z0-9_-]{1,64})?/fotografias/[A-Za-z0-9_-]{1,64}/[A-Za-z0-9_-]{1,64}(?:\\?.*)?$"] = httpsProxy;
  } else {
    const route: ProxyOptions = { target: URBANPULSE_API_ORIGIN, changeOrigin: true };
    proxy["^/api/v1/demo/establecimientos(?:/[^/?]+)?(?:\\?.*)?$"] = route;
    proxy["^/api/v1/demo/canchas/[^/?]+/disponibilidad(?:\\?.*)?$"] = route;
    proxy["^/api/v1/demo/canchas/[^/?]+/agenda(?:\\?.*)?$"] = route;
    proxy["^/api/v1/solicitudes-evento(?:/[^/?]+)?$"] = route;
    proxy["^/api/v1/propietario/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\\?.*)?$"] = route;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos(?:/[A-Za-z0-9_-]{1,64}(?:/(?:activar|desactivar))?)?(?:\\?.*)?$"] = route;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/horarios-atencion(?:\\?.*)?$"] = route;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/bloques(?:\\?.*)?$"] = route;
    proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/revisiones-bloques$"] = route;
    proxy["^/api/v1/propietario/solicitudes-evento(?:\\?.*)?$"] = route;
    proxy["^/api/openapi\\.json$"] = { ...route, rewrite: () => "/openapi.json" };
    proxy["^/socket\\.io(?:/|\\?|$)"] = { ...route, ws: true };
  }

  // Las fotografías se sirven por el backend propio. Solo el mapa real requiere imágenes externas.
  const teselas = env.VITE_MAPAS_MODO === "real" ? " https://maps.geoapify.com" : "";
  const headers = {
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": `img-src 'self' data: blob:${teselas}`,
  };

  const allowedPatterns = Object.keys(proxy).map((p) => new RegExp(p));
  const isEnabledApiPath = (url: string) => allowedPatterns.some((re) => re.test(url));

  const httpsConfig = URBANPULSE_WEB_TLS_CLAVE && URBANPULSE_WEB_TLS_CERT
    ? {
        key: fs.readFileSync(URBANPULSE_WEB_TLS_CLAVE),
        cert: fs.readFileSync(URBANPULSE_WEB_TLS_CERT),
      }
    : undefined;

  return {
    define: { __URBANPULSE_PROFILE__: JSON.stringify(profile) },
    plugins: [tailwindcss(), apiNotEnabledGuard(isEnabledApiPath)],
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id) {
            const normalized = id.replace(/\\/g, "/");
            if (
              normalized.includes("/node_modules/react/") ||
              normalized.includes("/node_modules/react-dom/") ||
              normalized.includes("/node_modules/scheduler/")
            ) {
              return "vendor-react";
            }
            if (
              normalized.includes("/node_modules/socket.io-client/") ||
              normalized.includes("/node_modules/engine.io-client/") ||
              normalized.includes("/node_modules/socket.io-parser/") ||
              normalized.includes("/node_modules/engine.io-parser/")
            ) {
              return "vendor-realtime";
            }
            return undefined;
          },
        },
      },
    },
    server: { host: "127.0.0.1", port: 5173, strictPort: true, headers, ...(httpsConfig ? { https: httpsConfig } : {}), proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, headers, ...(httpsConfig ? { https: httpsConfig } : {}), proxy },
  };
});
