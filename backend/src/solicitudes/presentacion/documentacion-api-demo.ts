import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { crearOpenApiDemo } from "./openapi-demo.js";

const require = createRequire(import.meta.url);
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>UrbanPulse — Swagger UI</title><link rel="icon" href="data:,">
<link rel="stylesheet" href="/docs/swagger-ui.css"></head>
<body><div id="swagger-ui"></div><script src="/docs/swagger-ui-bundle.js"></script>
<script src="/docs/swagger-initializer.js"></script></body></html>`;
const inicializador = `window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: "/openapi.json", dom_id: "#swagger-ui", deepLinking: true,
    validatorUrl: null, supportedSubmitMethods: ["get", "post"],
    presets: [SwaggerUIBundle.presets.apis], layout: "BaseLayout"
  });
};`;

export function crearDocumentacionDemo(
  conLectura: boolean,
  conColeccion = false,
  conEstablecimientos = false,
) {
  // Lista cerrada: ningún segmento de la petición llega al sistema de archivos.
  const recursos = new Map<string, { tipo: string; contenido: Buffer }>();
  const agregar = (ruta: string, tipo: string, contenido: string | Buffer) =>
    recursos.set(ruta, { tipo, contenido: Buffer.from(contenido) });
  agregar("/docs", "text/html; charset=utf-8", html);
  agregar("/docs/", "text/html; charset=utf-8", html);
  agregar(
    "/openapi.json",
    "application/json; charset=utf-8",
    JSON.stringify(crearOpenApiDemo(conLectura, conColeccion, conEstablecimientos)),
  );
  agregar("/docs/swagger-initializer.js", "text/javascript; charset=utf-8", inicializador);
  for (const [nombre, tipo] of [
    ["swagger-ui.css", "text/css"],
    ["swagger-ui-bundle.js", "text/javascript"],
  ]) {
    agregar(
      `/docs/${nombre}`,
      `${tipo}; charset=utf-8`,
      readFileSync(require.resolve(`swagger-ui-dist/${nombre}`)),
    );
  }
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const recurso = recursos.get(req.url ?? "");
    if (!recurso) return false;
    req.resume();
    if (req.method !== "GET") {
      res.writeHead(405, {
        Allow: "GET",
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(
        JSON.stringify({
          error: "metodo_no_permitido",
          mensaje: "Utilice GET para consultar la documentación.",
        }),
      );
      return true;
    }
    res.writeHead(200, {
      "Content-Type": recurso.tipo,
      "Content-Length": recurso.contenido.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(recurso.contenido);
    return true;
  };
}
