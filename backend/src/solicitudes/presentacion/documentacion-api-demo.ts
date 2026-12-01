import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { crearOpenApiDemo } from "./openapi-demo.js";
import { RUTA_ALTA_CONTEXTUAL, RUTA_BANDEJA_PROPIETARIO } from "./controlador-solicitudes-contextuales-demo.js";
import { RUTA_REGISTRO_ESTABLECIMIENTO } from "../../establecimientos/presentacion/controlador-registro-establecimiento-demo.js";

const require = createRequire(import.meta.url);
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>UrbanPulse — Swagger UI</title><link rel="icon" href="data:,">
<link rel="stylesheet" href="/docs/swagger-ui.css"></head>
<body><div id="swagger-ui"></div><script src="/docs/swagger-ui-bundle.js"></script>
<script src="/docs/swagger-initializer.js"></script></body></html>`;
function crearInicializador(
  conRegistro: boolean, conEdicion: boolean, conContextuales: boolean, conRecursos: boolean, conTemporal: boolean,
): string {
  const contextualesPrivadas = conContextuales ? [RUTA_ALTA_CONTEXTUAL, RUTA_BANDEJA_PROPIETARIO] : [];
  const privacidad = conRegistro || conContextuales || conRecursos || conTemporal ? `
    persistAuthorization: false,
    plugins: [function ocultarSolicitudPrivada() {
      function envolver(Original, sistema) {
        return function (props) {
          const url = props.request && props.request.get("url");
          const rutaPrivada = ${JSON.stringify(RUTA_REGISTRO_ESTABLECIMIENTO)};
          const ruta = url && new URL(url, window.location.origin).pathname;
          const rutasContextuales = ${JSON.stringify(contextualesPrivadas)};
          if (ruta && (ruta === rutaPrivada || ruta.startsWith(rutaPrivada + "/") || rutasContextuales.includes(ruta))) {
            return null;
          }
          return sistema.React.createElement(Original, props);
        };
      }
      return { wrapComponents: { curl: envolver, RequestSnippets: envolver } };
    }],
  ` : "";
  return `window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: "/openapi.json", dom_id: "#swagger-ui", deepLinking: true,
    validatorUrl: null, supportedSubmitMethods: ${JSON.stringify(conEdicion || conRecursos ? ["get", "post", "patch"] : ["get", "post"])},
    ${privacidad}
    presets: [SwaggerUIBundle.presets.apis], layout: "BaseLayout"
  });
};`;
}

export function crearDocumentacionDemo(
  conLectura: boolean,
  conColeccion = false,
  conEstablecimientos = false,
  conRegistroEstablecimiento = false,
  conListadoBorradores = false,
  conEdicionBorrador = false,
  conDisponibilidadCancha = false,
  conSolicitudesContextuales = false,
  conRecursosPropios = false,
  conConfiguracionTemporal = false,
  conAgendaCancha = false,
  conRevisionBloques = false,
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
    JSON.stringify(crearOpenApiDemo(
      conLectura, conColeccion, conEstablecimientos, conRegistroEstablecimiento, conListadoBorradores, conEdicionBorrador,
      conDisponibilidadCancha, conSolicitudesContextuales, conRecursosPropios, conConfiguracionTemporal, conAgendaCancha,
      conRevisionBloques,
    )),
  );
  agregar("/docs/swagger-initializer.js", "text/javascript; charset=utf-8", crearInicializador(
    conRegistroEstablecimiento, conEdicionBorrador, conSolicitudesContextuales, conRecursosPropios,
    conConfiguracionTemporal || conRevisionBloques,
  ));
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
