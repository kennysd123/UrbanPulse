import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { IncomingMessage, ServerResponse } from "node:http";
import { crearOpenApiUsuarios } from "./openapi-usuarios.js";

const require = createRequire(import.meta.url);

export function crearSwaggerUsuarios(registro: boolean,
  extension?: { paths: Record<string, unknown>; schemas: Record<string, unknown> }) {
  const usuarios = crearOpenApiUsuarios(registro);
  const documento = extension ? {
    ...usuarios,
    info: { ...usuarios.info, title: "UrbanPulse — API del piloto HTTPS" },
    paths: { ...usuarios.paths, ...extension.paths },
    components: { ...usuarios.components, schemas: { ...usuarios.components.schemas, ...extension.schemas } },
  } : usuarios;
  const recursos = new Map<string, readonly [string, string | Buffer]>([
    ["/openapi.json", ["application/json", JSON.stringify(documento)]],
    ["/docs", ["text/html", `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${extension ? documento.info.title : "UrbanPulse — Usuarios API"}</title>
<link rel="stylesheet" href="/docs/swagger-ui.css"></head><body><main id="swagger-ui"></main>
<script src="/docs/swagger-ui-bundle.js"></script><script src="/docs/iniciar.js"></script></body></html>`]],
    ["/docs/iniciar.js", ["text/javascript", `SwaggerUIBundle({
  url: "/openapi.json", dom_id: "#swagger-ui", validatorUrl: null,
  persistAuthorization: false, withCredentials: true, requestSnippetsEnabled: false,
  plugins: [function () {
    return { wrapComponents: { curl: () => () => null, RequestSnippets: () => () => null } };
  }]
});`]],
    ["/docs/swagger-ui.css", ["text/css", readFileSync(require.resolve("swagger-ui-dist/swagger-ui.css"))]],
    ["/docs/swagger-ui-bundle.js", ["text/javascript", readFileSync(require.resolve("swagger-ui-dist/swagger-ui-bundle.js"))]],
  ]);
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const recurso = recursos.get(req.url ?? "");
    if (!recurso) return false;
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return true;
    }
    const [tipo, contenido] = recurso;
    res.writeHead(200, { "Content-Type": `${tipo}; charset=utf-8`,
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" });
    res.end(contenido);
    return true;
  };
}
