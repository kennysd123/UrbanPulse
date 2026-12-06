// Fragmento OpenAPI M02 (contrato ratificado openapi-incremento-a-v1.yaml, componentes IncrementoAGras*).
// Normalizado para el agregador 3.1 existente: rutas absolutas /api/v1, nulabilidad con "null" y
// parámetros/respuestas en línea. Respuestas, cabeceras y ejemplos según la revisión R4 (AdminError*,
// Cf02Error*, Error405/413/415). Sin montar ni publicar: A4/5.1 lo agrega y prueba la paridad.
// Este fragmento es dueño de los componentes comunes ModalidadPago, AdelantoConfig, FranjaTarifa y ErrorBody.

import { RUTA_POLITICA_COMERCIAL_GRAS } from "./http-politica-comercial-gras.js";

export const PREFIJO_COMPONENTES = "IncrementoAGras";
export const refGras = (nombre: string) => ({ $ref: `#/components/schemas/${PREFIJO_COMPONENTES}${nombre}` });
export const anulable = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
export const idPublico = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
export const seguridadSesion = [{ sesion: [] }];

/** Cabeceras comunes R4 de todas las respuestas del alcance (Cache-Control y X-Content-Type-Options). */
export const cabecerasComunes = {
  "Cache-Control": {
    description: "Política de no almacenamiento en caché para respuestas del Incremento A.",
    schema: { type: "string", enum: ["no-store"] },
  },
  "X-Content-Type-Options": { description: "Protección contra MIME sniffing.", schema: { type: "string", enum: ["nosniff"] } },
};

type Ejemplo = Readonly<{ error: string; mensaje: string }>;

/** Respuesta de error con cuerpo ErrorBody, cabeceras comunes y ejemplo(s) del contrato R4. */
function error(description: string, ejemplos: Ejemplo | Readonly<Record<string, Readonly<{ summary: string; value: Ejemplo }>>>,
  cabeceras: Readonly<Record<string, object>> = {}) {
  const ejemplo = "error" in ejemplos ? { example: ejemplos } : { examples: ejemplos };
  return {
    description, headers: { ...cabeceras, ...cabecerasComunes },
    content: { "application/json": { schema: refGras("ErrorBody"), ...ejemplo } },
  };
}

const desafioSesion = {
  "WWW-Authenticate": {
    description: "Desafío de autenticación de sesión.", schema: { type: "string", enum: ['Session realm="UrbanPulse"'] },
  },
};

/** Respuestas de transporte compartidas (405 con Allow, 413 y 415 de los PUT M02/M03). */
const RESPUESTAS_TRANSPORTE: Readonly<Record<string, object>> = {
  "405": error("Método HTTP no admitido para el recurso", { error: "metodo_no_permitido", mensaje: "Método no permitido." },
    { Allow: { description: "Métodos HTTP permitidos en la ruta.", schema: { type: "string" } } }),
  "413": error("Cuerpo de solicitud superior al límite permitido (16 384 bytes)",
    { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." }),
  "415": error("Tipo de contenido distinto a application/json UTF-8 (o parámetro no admitido)",
    { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." }),
};

/** Familia M02/M03 (AdminError* del contrato R4). */
const RESPUESTAS_ADMIN: Readonly<Record<string, object>> = {
  "400": error("Identificador fuera de patrón, entrada inválida, query no admitida o campos desconocidos (M02/M03)",
    { error: "solicitud_invalida", mensaje: "La solicitud contiene datos o identificadores inválidos." }),
  "401": error("Sesión ausente, revocada o expirada (M02/M03)",
    { error: "no_autenticado", mensaje: "Se requiere una sesión vigente." }, desafioSesion),
  "403": error("Actor sin titularidad o permiso vigente (M02/M03)",
    { error: "acceso_denegado", mensaje: "El actor no tiene titularidad o permiso vigente." }),
  "404": error("Establecimiento, recurso o política no registrada (M02/M03)", {
    politicaNoRegistrada: { summary: "Política comercial aún no registrada en el establecimiento",
      value: { error: "politica_no_registrada", mensaje: "No existe política comercial registrada para el establecimiento." } },
    noEncontrado: { summary: "Establecimiento o recurso inexistente",
      value: { error: "no_encontrado", mensaje: "El establecimiento o recurso solicitado no existe." } },
  }),
  "409": error("Conflicto de revisión, vigencia, restricción, modalidad o política ausente en M02/M03", {
    revisionDesactualizada: { summary: "Revisión esperada distinta de la última registrada",
      value: { error: "revision_desactualizada", mensaje: "La revisión esperada no coincide con la vigente." } },
    politicaNoRegistrada: { summary: "Intento de configurar recurso M03 sin política M02 registrada",
      value: { error: "politica_no_registrada", mensaje: "El establecimiento no tiene política comercial registrada." } },
  }),
  "503": error("Servicio temporalmente no disponible (M02/M03)",
    { error: "servicio_no_disponible", mensaje: "Servicio temporalmente no disponible." }),
  ...RESPUESTAS_TRANSPORTE,
};

/** Familia CF02 (Cf02Error* del contrato R4). */
const RESPUESTAS_CF02: Readonly<Record<string, object>> = {
  "400": error("Entrada inválida o selección comercial incompatible en CF02", {
    entradaInvalida: { summary: "Parámetros query o formato de bloque inválidos (incluye DTO con más de 24 claves)",
      value: { error: "ENTRADA_INVALIDA", mensaje: "La solicitud contiene datos inválidos." } },
    seleccionIncompatible: { summary: "Selección pasada, fuera de horizonte, >24 bloques o modalidad incompatible",
      value: { error: "SELECCION_INCOMPATIBLE", mensaje: "La selección de bloques no es compatible." } },
  }),
  "404": error("Recurso inexistente en CF02", { error: "NO_ENCONTRADO", mensaje: "El recurso solicitado no está disponible." }),
  "503": error("Servicio temporalmente no disponible en CF02",
    { error: "servicio_no_disponible", mensaje: "Servicio temporalmente no disponible." }),
  "405": RESPUESTAS_TRANSPORTE["405"],
};

function seleccionar(catalogo: Readonly<Record<string, object>>, codigos: readonly string[]) {
  return Object.fromEntries(codigos.map(codigo => {
    if (!catalogo[codigo]) throw new Error("Respuesta no catalogada " + codigo);
    return [codigo, catalogo[codigo]];
  }));
}

/** Respuestas de error M02/M03 por código (R4: 400/401/403/404/405/409/413/415/503). */
export const respuestasAdmin = (codigos: readonly string[]) => seleccionar(RESPUESTAS_ADMIN, codigos);
/** Respuestas de error CF02 por código (R4: 400/404/405/503). */
export const respuestasCf02 = (codigos: readonly string[]) => seleccionar(RESPUESTAS_CF02, codigos);

/** Respuesta 2xx JSON con las cabeceras comunes. */
export const respuestaJson = (description: string, schema: object) =>
  ({ description, headers: cabecerasComunes, content: { "application/json": { schema } } });

/** Cuerpo PUT M02/M03: JSON UTF-8 cerrado de hasta 16 384 bytes (D9). */
export const cuerpoPutGras = (schema: object) => ({
  required: true, description: "Cuerpo JSON UTF-8 cerrado, máximo 16 384 bytes.", content: { "application/json": { schema } },
});

export const RESPUESTAS_GET_ADMIN = ["400", "401", "403", "404", "405", "503"] as const;
export const RESPUESTAS_PUT_ADMIN = ["400", "401", "403", "404", "405", "409", "413", "415", "503"] as const;

const parametroEstablecimiento = { name: "establecimientoId", in: "path", required: true, schema: idPublico };
const vigencia = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}$" };
const respuesta = (description: string) => respuestaJson(description, refGras("PoliticaComercialGrasResponse"));

export const esquemasComunesGras = {
  [`${PREFIJO_COMPONENTES}ModalidadPago`]: { type: "string", enum: ["total", "adelanto", "eleccion"] },
  [`${PREFIJO_COMPONENTES}AdelantoConfig`]: {
    type: "object", additionalProperties: false, required: ["tipo", "valor"],
    properties: { tipo: { type: "string", enum: ["fijo", "porcentaje_pb"] }, valor: { type: "integer", minimum: 1 } },
    description: "Importe fijo en centimos PEN o porcentaje en puntos basicos (1 a 10000); validacion DF-M08 obligatoria.",
  },
  [`${PREFIJO_COMPONENTES}FranjaTarifa`]: {
    type: "object", additionalProperties: false,
    required: ["tipo", "inicioHora", "finHora", "cruceMedianoche", "tarifaCentimos"],
    properties: {
      tipo: { type: "string", enum: ["diurna", "nocturna"] },
      inicioHora: { type: "string", pattern: "^([01]\\d|2[0-3]):00$" },
      finHora: { type: "string", pattern: "^([01]\\d|2[0-3]):00$" },
      cruceMedianoche: { type: "boolean" },
      tarifaCentimos: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
    },
  },
  [`${PREFIJO_COMPONENTES}ErrorBody`]: {
    type: "object", additionalProperties: false, required: ["error", "mensaje"],
    properties: { error: { type: "string" }, mensaje: { type: "string" } },
  },
};

export function openapiPoliticaComercialGras() {
  return {
    paths: {
      [RUTA_POLITICA_COMERCIAL_GRAS]: {
        get: {
          operationId: "leerPoliticaComercialGras",
          summary: "Leer política comercial general del establecimiento (titular)",
          tags: ["Comercial gras"], security: seguridadSesion, "x-urbanpulse-actor": "propietario-titular",
          parameters: [parametroEstablecimiento],
          responses: { "200": respuesta("Política comercial vigente o configurada"), ...respuestasAdmin(RESPUESTAS_GET_ADMIN) },
        },
        put: {
          operationId: "guardarPoliticaComercialGras",
          summary: "Registrar o actualizar política comercial general (titular)",
          tags: ["Comercial gras"], security: seguridadSesion, "x-urbanpulse-actor": "propietario-titular",
          parameters: [parametroEstablecimiento],
          requestBody: cuerpoPutGras(refGras("PoliticaComercialGrasPut")),
          responses: {
            "200": respuesta("Actualización aplicada"),
            "201": respuesta("Política inicial creada"),
            ...respuestasAdmin(RESPUESTAS_PUT_ADMIN),
          },
        },
      },
    },
    schemas: {
      ...esquemasComunesGras,
      [`${PREFIJO_COMPONENTES}PoliticaComercialGrasPut`]: {
        type: "object", additionalProperties: false,
        required: ["revisionEsperada", "vigenteDesde", "modalidadPago", "adelanto", "franjas"],
        properties: {
          revisionEsperada: { type: ["integer", "null"], minimum: 1 },
          vigenteDesde: vigencia,
          modalidadPago: refGras("ModalidadPago"),
          adelanto: anulable(refGras("AdelantoConfig")),
          franjas: { type: "array", minItems: 1, items: refGras("FranjaTarifa") },
        },
      },
      [`${PREFIJO_COMPONENTES}PoliticaComercialGrasResponse`]: {
        type: "object", additionalProperties: false,
        required: ["establecimientoId", "revision", "vigenteDesde", "modalidadPago", "adelanto", "franjas"],
        properties: {
          establecimientoId: { type: "string" },
          revision: { type: ["integer", "null"] },
          vigenteDesde: { type: ["string", "null"] },
          modalidadPago: refGras("ModalidadPago"),
          adelanto: anulable(refGras("AdelantoConfig")),
          franjas: { type: "array", items: refGras("FranjaTarifa") },
        },
      },
    },
  };
}
