import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { IncomingMessage, ServerResponse } from "node:http";
import { crearOpenApiUsuarios } from "./openapi-usuarios.js";

const require = createRequire(import.meta.url);

export interface ExtensionOpenApiPiloto {
  readonly basePath?: string;
  readonly paths?: Record<string, unknown>;
  readonly schemas?: Record<string, unknown>;
  readonly responses?: Record<string, unknown>;
  readonly parameters?: Record<string, unknown>;
  readonly headers?: Record<string, unknown>;
  readonly securitySchemes?: Record<string, unknown>;
  /**
   * ADM01: ampliaciones descritas sobre operaciones ya documentadas por otra extensión, bajo una clave de extensión
   * `x-…` propia. No modifica la forma histórica de la operación (su retirada reconstruye exactamente la anterior).
   */
  readonly ampliaciones?: Readonly<{ clave: `x-${string}`; operaciones: Readonly<Record<string, Readonly<Record<string, unknown>>>> }>;
}

const METODOS_HTTP = new Set(["get", "put", "post", "delete", "patch", "options", "head", "trace"]);

function normalizarPlantillaRuta(ruta: string): string {
  return ruta.replace(/\{[^}]+\}/g, "{}");
}

function adaptarNullable310(valor: unknown): unknown {
  if (Array.isArray(valor)) {
    return valor.map(adaptarNullable310);
  }
  if (!valor || typeof valor !== "object") return valor;
  const obj = valor as Record<string, unknown>;
  const copia: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === "nullable") continue;
    copia[k] = adaptarNullable310(v);
  }
  if (obj.nullable === true) {
    if (typeof copia.type === "string") {
      copia.type = [copia.type, "null"];
      if (Array.isArray(copia.enum) && !copia.enum.includes(null)) {
        copia.enum = [...copia.enum, null];
      }
    } else if (Array.isArray(copia.type) && !copia.type.includes("null")) {
      copia.type = [...copia.type, "null"];
    } else if ("$ref" in copia || "oneOf" in copia || "anyOf" in copia || "allOf" in copia) {
      const refObj = { ...copia };
      return { anyOf: [refObj, { type: "null" }] };
    }
  }
  return copia;
}

function sonIguales(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function mezclarSeccionComponentes(
  destino: Record<string, unknown>,
  origen: Record<string, unknown> | undefined,
  etiqueta: string,
): void {
  if (!origen) return;
  for (const [nombre, valor] of Object.entries(origen)) {
    const adaptado = adaptarNullable310(valor);
    if (nombre in destino) {
      if (!sonIguales(destino[nombre], adaptado)) {
        throw new Error(`Colisión en components.${etiqueta}.${nombre}`);
      }
      continue;
    }
    destino[nombre] = adaptado;
  }
}

function validarReferencias(documento: Record<string, unknown>): void {
  const faltantes: string[] = [];
  const visitar = (nodo: unknown): void => {
    if (Array.isArray(nodo)) {
      for (const item of nodo) visitar(item);
      return;
    }
    if (!nodo || typeof nodo !== "object") return;
    const obj = nodo as Record<string, unknown>;
    if (typeof obj.$ref === "string") {
      const ref = obj.$ref;
      if (!ref.startsWith("#/")) {
        faltantes.push(ref);
      } else {
        const partes = ref.slice(2).split("/").map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
        let actual: unknown = documento;
        for (const p of partes) {
          if (actual && typeof actual === "object" && p in (actual as Record<string, unknown>)) {
            actual = (actual as Record<string, unknown>)[p];
          } else {
            actual = undefined;
            break;
          }
        }
        if (actual === undefined) faltantes.push(ref);
      }
    }
    for (const v of Object.values(obj)) visitar(v);
  };
  visitar(documento);
  if (faltantes.length > 0) {
    throw new Error(`Referencias OpenAPI sin resolver: ${faltantes.join(", ")}`);
  }
}

export function construirDocumentoOpenApiPiloto(
  registro: boolean,
  ...extensiones: ExtensionOpenApiPiloto[]
) {
  const usuarios = crearOpenApiUsuarios(registro);
  if (!extensiones.length) return usuarios;

  const paths: Record<string, Record<string, unknown>> = {};
  const plantillasVistas = new Map<string, string>();
  const operationIdsVistos = new Set<string>();

  const agregarRuta = (rutaRaw: string, itemRaw: unknown) => {
    const item = adaptarNullable310(itemRaw) as Record<string, unknown>;
    const plantilla = normalizarPlantillaRuta(rutaRaw);
    const existente = plantillasVistas.get(plantilla);
    if (existente && existente !== rutaRaw) {
      throw new Error(`Plantillas de ruta equivalentes en conflicto: ${existente} y ${rutaRaw}`);
    }
    plantillasVistas.set(plantilla, rutaRaw);
    const destinoRuta = (paths[rutaRaw] ??= {});
    for (const [metodo, op] of Object.entries(item)) {
      if (METODOS_HTTP.has(metodo.toLowerCase())) {
        if (metodo in destinoRuta) {
          throw new Error(`Ruta y método duplicados en OpenAPI: ${metodo.toUpperCase()} ${rutaRaw}`);
        }
        const opObj = op as Record<string, unknown>;
        if (typeof opObj.operationId === "string") {
          if (operationIdsVistos.has(opObj.operationId)) {
            throw new Error(`operationId duplicado en OpenAPI: ${opObj.operationId}`);
          }
          operationIdsVistos.add(opObj.operationId);
        }
      }
      destinoRuta[metodo] = op;
    }
  };

  for (const [ruta, item] of Object.entries(usuarios.paths)) {
    agregarRuta(ruta, item);
  }

  const schemas: Record<string, unknown> = { ...usuarios.components.schemas };
  const responses: Record<string, unknown> = {};
  const parameters: Record<string, unknown> = {};
  const headers: Record<string, unknown> = {};
  const securitySchemes: Record<string, unknown> = { ...usuarios.components.securitySchemes };

  for (const ext of extensiones) {
    if (ext.paths) {
      for (const [ruta, item] of Object.entries(ext.paths)) {
        const rutaFinal =
          ext.basePath && !ruta.startsWith(ext.basePath)
            ? `${ext.basePath.replace(/\/$/, "")}${ruta.startsWith("/") ? ruta : `/${ruta}`}`
            : ruta;
        agregarRuta(rutaFinal, item);
      }
    }
    mezclarSeccionComponentes(schemas, ext.schemas, "schemas");
    mezclarSeccionComponentes(responses, ext.responses, "responses");
    mezclarSeccionComponentes(parameters, ext.parameters, "parameters");
    mezclarSeccionComponentes(headers, ext.headers, "headers");
    mezclarSeccionComponentes(securitySchemes, ext.securitySchemes, "securitySchemes");
  }
  for (const ext of extensiones) {
    if (!ext.ampliaciones) continue;
    for (const [ruta, metodos] of Object.entries(ext.ampliaciones.operaciones)) {
      for (const [metodo, ampliacion] of Object.entries(metodos)) {
        const op = paths[ruta]?.[metodo] as Record<string, unknown> | undefined;
        if (!op || ext.ampliaciones.clave in op) throw new Error(`Ampliación OpenAPI sin operación única: ${metodo.toUpperCase()} ${ruta}`);
        op[ext.ampliaciones.clave] = ampliacion;
      }
    }
  }

  const components: Record<string, unknown> = {
    securitySchemes,
    schemas,
  };
  if (Object.keys(responses).length) components.responses = responses;
  if (Object.keys(parameters).length) components.parameters = parameters;
  if (Object.keys(headers).length) components.headers = headers;

  const documento = {
    ...usuarios,
    info: { ...usuarios.info, title: "UrbanPulse — API del piloto HTTPS" },
    paths,
    components,
  };
  validarReferencias(documento);
  return documento;
}

export function crearSwaggerUsuarios(registro: boolean, ...extensiones: ExtensionOpenApiPiloto[]) {
  const documento = construirDocumentoOpenApiPiloto(registro, ...extensiones);
  const recursos = new Map<string, readonly [string, string | Buffer]>([
    ["/openapi.json", ["application/json", JSON.stringify(documento)]],
    ["/docs", ["text/html", `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${extensiones.length ? documento.info.title : "UrbanPulse — Usuarios API"}</title>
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
