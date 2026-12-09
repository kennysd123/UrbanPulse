import { COOKIE_SESION, DESAFIO_SESION, ERRORES_USUARIOS, LIMITE_JSON, RUTA_REGISTRO, RUTA_SESION }
  from "./http-usuarios.js";

import { LONGITUD_MAXIMA_CONTRASENA, LONGITUD_MINIMA_CONTRASENA } from "../dominio/datos-acceso.js";

const json = "application/json";
const cabeceraNoStore = { "Cache-Control": { schema: { type: "string", const: "no-store" } } };
const referenciaPrincipal = { schema: { $ref: "#/components/schemas/Principal" } };
const cookie = { "Set-Cookie": { description: "Cookie gestionada por el navegador. Su secreto no se devuelve en JSON.",
  schema: { type: "string" } } };

function error(estado: keyof typeof ERRORES_USUARIOS) {
  const headers: Record<string, unknown> = { ...cabeceraNoStore };
  if (estado === 401) headers["WWW-Authenticate"] = { schema: { type: "string", const: DESAFIO_SESION } };
  if (estado === 429) headers["Retry-After"] = { schema: { type: "integer", minimum: 1 } };
  return { description: ERRORES_USUARIOS[estado].mensaje, headers,
    content: { [json]: { schema: { $ref: "#/components/schemas/Error" }, example: ERRORES_USUARIOS[estado] } } };
}

const entradaCredencial = { required: true, description: `Objeto JSON UTF-8 de hasta ${LIMITE_JSON} bytes.`,
  content: { [json]: { schema: { $ref: "#/components/schemas/Credenciales" } } } };
const origen = "El navegador debe enviar el origen HTTPS exacto autorizado.";
const seguridad = [{ sesion: [] }];

export function crearOpenApiUsuarios(registroHabilitado: boolean) {
  return {
    openapi: "3.1.0",
    info: { title: "UrbanPulse — Usuarios", version: "1.0.0",
      description: "Contrato del piloto. Session es un desafío propio, sin esquema estandarizado." },
    paths: {
      ...(registroHabilitado ? { [RUTA_REGISTRO]: {
        post: {
          operationId: "registrarCliente", summary: "Registrar cliente", description: origen,
          requestBody: entradaCredencial,
          responses: { 202: { description: "Procesado, incluso para correo ya registrado.", headers: cabeceraNoStore },
            400: error(400), 403: error(403), 429: error(429), 503: error(503) },
        },
      } } : {}),
      [RUTA_SESION]: {
        post: {
          operationId: "iniciarSesion", summary: "Iniciar sesión y reemplazar la sesión presentada",
          description: origen, requestBody: entradaCredencial,
          responses: { 200: { description: "Sesión iniciada", headers: { ...cabeceraNoStore, ...cookie },
            content: { [json]: referenciaPrincipal } },
          400: error(400), 401: error(401), 403: error(403), 429: error(429), 503: error(503) },
        },
        get: {
          operationId: "consultarSesion", summary: "Consultar principal efectivo", security: seguridad,
          responses: { 200: { description: "Sesión válida", headers: cabeceraNoStore,
            content: { [json]: referenciaPrincipal } }, 401: error(401), 503: error(503) },
        },
        delete: {
          operationId: "cerrarSesion", summary: "Revocar la sesión presentada y borrar la cookie",
          description: origen, security: [...seguridad, {}],
          responses: { 204: { description: "Cierre confirmado, incluso sin sesión válida.",
            headers: { ...cabeceraNoStore, ...cookie } }, 403: error(403), 503: error(503) },
        },
      },
    },
    components: {
      securitySchemes: { sesion: { type: "apiKey", in: "cookie", name: COOKIE_SESION } },
      schemas: {
        Credenciales: { type: "object", additionalProperties: false, required: ["correo", "contrasena"], properties: {
          correo: { type: "string", maxLength: 254, example: "cliente@example.test" },
          contrasena: { type: "string", minLength: LONGITUD_MINIMA_CONTRASENA, maxLength: LONGITUD_MAXIMA_CONTRASENA,
            format: "password", writeOnly: true,
            description: `Entre ${LONGITUD_MINIMA_CONTRASENA} y ${LONGITUD_MAXIMA_CONTRASENA} puntos de código Unicode.` },
        } },
        Principal: { type: "object", additionalProperties: false, required: ["usuarioId", "correo", "roles"], properties: {
          usuarioId: { type: "string", format: "uuid" },
          correo: { type: "string", maxLength: 254, example: "cliente@example.test",
            description: "Correo de la cuenta autenticada por la sesión vigente (DH-UX02-05)." },
          roles: { type: "array", uniqueItems: true,
            items: { type: "string", enum: ["cliente", "propietario", "administrador"] } },
        } },
        Error: { type: "object", additionalProperties: false, required: ["error", "mensaje"], properties: {
          error: { type: "string" }, mensaje: { type: "string" },
        } },
      },
    },
  };
}
