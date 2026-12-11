import type { ExtensionOpenApiPiloto } from "../../usuarios/presentacion/swagger-usuarios.js";
import { MOTIVOS_NO_CONFIRMACION } from "../dominio/confirmacion-gras.js";

/**
 * Fragmentos OpenAPI del Incremento B M05 (E1, E3–E5 y delta E2-B).
 * Se agregan al documento del piloto solo en la composición conjunta autorizada; aquí únicamente se
 * declaran y se validan semánticamente en pruebas modulares. Sin rutas de cancelación ni devolución.
 */
const HEADERS = {
  "Cache-Control": { $ref: "#/components/headers/IncrementoBGrasCacheControl" },
  "X-Content-Type-Options": { $ref: "#/components/headers/IncrementoBGrasXContentTypeOptions" },
} as const;

const ID = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" } as const;

const error = (ref: string) => ({ $ref: `#/components/responses/IncrementoBGras${ref}` });

const PARAM_LIMITE = {
  name: "limite",
  in: "query",
  required: false,
  description: "Tamaño de página (1–50; por defecto 20).",
  schema: { type: "integer", minimum: 1, maximum: 50, default: 20 },
} as const;

const PARAM_CURSOR = {
  name: "cursor",
  in: "query",
  required: false,
  description:
    "Cursor opaco devuelto en `siguienteCursor`; ligado al ámbito autorizado. Orden determinista por inicio de uso y `reservaId` como desempate.",
  schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,512}$" },
} as const;

const FECHA_CIVIL = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", format: "date" } as const;

/** DH-UX02-04: filtros del propietario aplicados antes de paginar. */
const PARAM_DESDE = {
  name: "desde",
  in: "query",
  required: false,
  description:
    "Fecha civil de inicio (America/Lima). Sin `hasta` equivale a 31 fechas civiles. Incluye las reservas cuyo uso intersecta el rango, por lo que una reserva que cruza medianoche figura en ambas fechas.",
  schema: { ...FECHA_CIVIL, example: "2026-12-10" },
} as const;

const PARAM_HASTA = {
  name: "hasta",
  in: "query",
  required: false,
  description: "Fecha civil final inclusiva (America/Lima). Requiere `desde`; el rango admite como máximo 31 fechas civiles.",
  schema: { ...FECHA_CIVIL, example: "2026-12-10" },
} as const;

const PARAM_RECURSO = {
  name: "recursoId",
  in: "query",
  required: false,
  description: "Restringe a las reservas de una cancha del establecimiento; un recurso ajeno produce una página vacía.",
  schema: ID,
} as const;

const EJEMPLO_CONFIRMADA = {
  reservaId: "res-ejemplo-01",
  procesoId: "proc-ejemplo-01",
  estado: "confirmada",
  confirmadaEn: "2026-12-06T14:05:00.000Z",
} as const;

const EJEMPLO_RESERVA_CLIENTE = {
  reservaId: "res-ejemplo-01",
  procesoId: "proc-ejemplo-01",
  estado: "confirmada",
  establecimientoId: "establecimiento-ejemplo",
  recursoId: "recurso-ejemplo",
  clavesDeBloque: ["g1.recurso-ejemplo.2026-12-06.10"],
  inicioUso: "2026-12-06T15:00:00.000Z",
  finUso: "2026-12-06T16:00:00.000Z",
  confirmadaEn: "2026-12-06T14:05:00.000Z",
  moneda: "PEN",
  totalCentimos: 8000,
  requeridoCentimos: 3000,
  opcion: "adelanto",
  modalidadPago: "adelanto",
  desglose: [{ claveDeBloque: "g1.recurso-ejemplo.2026-12-06.10", franja: "diurna", tarifaCentimos: 8000 }],
  resumenFinanciero: { estado: "verificado", aplicadoCentimos: 3000, pendienteCentimos: 5000, recepcionPosterior: null },
} as const;

export const RUTAS_OPENAPI_RESERVAS_GRAS = {
  "/operaciones-gras/{procesoId}/confirmacion": {
    post: {
      summary: "Confirmar la reserva de gras de una operación propia (sin cuerpo, idempotente por proceso)",
      operationId: "confirmarReservaGras",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [{ name: "procesoId", in: "path", required: true, schema: ID }],
      description:
        "Confirma solo con retención vigente (`ahora < venceEn`), titularidad sin cambios, disponibilidad física acreditada y aprobación verificada concordante, aplicada por M08 en la misma transacción. No crea cobros, no renueva la retención, no cancela ni devuelve. Cuerpo no admitido.",
      responses: {
        "201": {
          description: "Reserva confirmada por esta solicitud",
          headers: {
            Location: { description: "Ruta del detalle E4 de la Reserva creada.", schema: { type: "string" } },
            ...HEADERS,
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoBGrasReservaConfirmada" },
              example: EJEMPLO_CONFIRMADA,
            },
          },
        },
        "200": {
          description: "Replay: la reserva ya estaba confirmada (sin nuevos efectos)",
          headers: HEADERS,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoBGrasReservaConfirmada" },
              example: EJEMPLO_CONFIRMADA,
            },
          },
        },
        "400": error("Error400"),
        "401": error("Error401"),
        "403": error("Error403"),
        "404": error("Error404"),
        "405": error("Error405"),
        "409": error("Error409Confirmacion"),
        "503": error("Error503"),
      },
    },
  },
  "/reservas-gras": {
    get: {
      summary: "Listar reservas de gras propias del cliente",
      operationId: "listarReservasGrasPropias",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [PARAM_LIMITE, PARAM_CURSOR],
      responses: {
        "200": {
          description: "Página de reservas propias",
          headers: HEADERS,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoBGrasPaginaReservasCliente" },
              example: { reservas: [EJEMPLO_RESERVA_CLIENTE], siguienteCursor: null },
            },
          },
        },
        "400": error("Error400"),
        "401": error("Error401"),
        "403": error("Error403"),
        "405": error("Error405"),
        "503": error("Error503"),
      },
    },
  },
  "/reservas-gras/{reservaId}": {
    get: {
      summary: "Detalle de una reserva de gras propia",
      operationId: "detalleReservaGrasPropia",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [{ name: "reservaId", in: "path", required: true, schema: ID }],
      responses: {
        "200": {
          description: "Reserva propia",
          headers: HEADERS,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoBGrasReservaCliente" },
              example: EJEMPLO_RESERVA_CLIENTE,
            },
          },
        },
        "400": error("Error400"),
        "401": error("Error401"),
        "403": error("Error403"),
        "404": error("Error404"),
        "405": error("Error405"),
        "503": error("Error503"),
      },
    },
  },
  "/establecimientos/{establecimientoId}/reservas-gras": {
    get: {
      summary: "Listar reservas de gras de un establecimiento del propietario titular",
      operationId: "listarReservasGrasEstablecimiento",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "propietario",
      description:
        "Orden por inicio de uso y `reservaId`. Los filtros `desde`, `hasta` y `recursoId` (DH-UX02-04) se aplican antes de paginar y el cursor queda ligado al conjunto exacto de filtros: un cursor emitido con otros filtros responde 400.",
      parameters: [
        { name: "establecimientoId", in: "path", required: true, schema: ID },
        PARAM_LIMITE,
        PARAM_CURSOR,
        PARAM_DESDE,
        PARAM_HASTA,
        PARAM_RECURSO,
      ],
      responses: {
        "200": {
          description: "Página de reservas del establecimiento con referencia opaca del cliente",
          headers: HEADERS,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoBGrasPaginaReservasPropietario" },
            },
          },
        },
        "400": error("Error400"),
        "401": error("Error401"),
        "403": error("Error403"),
        "404": error("Error404"),
        "405": error("Error405"),
        "503": error("Error503"),
      },
    },
  },
} as const;

/** Delta E2-B: sustituye la operación GET A en la composición (misma ruta y operationId histórico). */
export const RUTA_OPENAPI_OPERACION_GRAS_B = {
  "/operaciones-gras/{procesoId}": {
    get: {
      summary: "Consultar operación comercial de gras propia (incluye `confirmada` y `reservaId`)",
      operationId: "consultarOperacionGras",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [{ name: "procesoId", in: "path", required: true, schema: ID }],
      responses: {
        "200": {
          description: "Operación propia; `estado` = confirmada si existe Reserva, si no retenida/expirada por reloj backend",
          headers: HEADERS,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/IncrementoBGrasOperacionGrasResponse" } },
          },
        },
        "400": error("Error400"),
        "401": error("Error401"),
        "403": error("Error403"),
        "404": error("Error404"),
        "405": error("Error405"),
        "503": error("Error503"),
      },
    },
  },
} as const;

const RESUMEN_FINANCIERO = {
  oneOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["estado", "aplicadoCentimos", "pendienteCentimos", "recepcionPosterior"],
      properties: {
        estado: { type: "string", enum: ["verificado"] },
        aplicadoCentimos: { type: "integer", minimum: 0, nullable: true },
        pendienteCentimos: { type: "integer", minimum: 0, nullable: true },
        recepcionPosterior: { type: "string", nullable: true, enum: [null], description: "Sin registrar en este incremento (RF20 fuera de alcance)." },
      },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["estado"],
      properties: { estado: { type: "string", enum: ["no_verificable"] } },
    },
  ],
} as const;

const PROPIEDADES_RESERVA = {
  reservaId: ID,
  estado: { type: "string", enum: ["confirmada"] },
  establecimientoId: ID,
  recursoId: ID,
  clavesDeBloque: { type: "array", minItems: 1, items: { type: "string" } },
  inicioUso: { type: "string", format: "date-time" },
  finUso: { type: "string", format: "date-time" },
  confirmadaEn: { type: "string", format: "date-time" },
  moneda: { type: "string", enum: ["PEN"] },
  totalCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
  requeridoCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
  opcion: { type: "string", enum: ["total", "adelanto"] },
  modalidadPago: { type: "string", enum: ["total", "adelanto", "eleccion"] },
  desglose: {
    type: "array",
    minItems: 1,
    items: {
      type: "object",
      additionalProperties: false,
      required: ["claveDeBloque", "franja", "tarifaCentimos"],
      properties: {
        claveDeBloque: { type: "string" },
        franja: { type: "string", enum: ["diurna", "nocturna"] },
        tarifaCentimos: { type: "integer", minimum: 0 },
      },
    },
  },
  resumenFinanciero: { $ref: "#/components/schemas/IncrementoBGrasResumenFinanciero" },
} as const;

const REQUERIDOS_RESERVA = Object.keys(PROPIEDADES_RESERVA);

export const ESQUEMAS_OPENAPI_RESERVAS_GRAS = {
  IncrementoBGrasReservaConfirmada: {
    type: "object",
    additionalProperties: false,
    required: ["reservaId", "procesoId", "estado", "confirmadaEn"],
    properties: {
      reservaId: ID,
      procesoId: ID,
      estado: { type: "string", enum: ["confirmada"] },
      confirmadaEn: { type: "string", format: "date-time" },
    },
  },
  IncrementoBGrasResumenFinanciero: RESUMEN_FINANCIERO,
  IncrementoBGrasReservaCliente: {
    type: "object",
    additionalProperties: false,
    required: [...REQUERIDOS_RESERVA, "procesoId", "identificacion"],
    properties: {
      ...PROPIEDADES_RESERVA,
      procesoId: ID,
      identificacion: {
        description:
          "UX02 R3: cancha y establecimiento de la Reserva con los datos actuales de M03/M02 (no es una instantánea histórica). " +
          "`null` cuando no son legibles; la Reserva y sus importes no dependen de ellos.",
        anyOf: [{ $ref: "#/components/schemas/UX02IdentificacionReserva" }, { type: "null" }],
      },
    },
  },
  UX02IdentificacionReserva: {
    type: "object",
    additionalProperties: false,
    required: ["fuente", "recurso", "establecimiento"],
    properties: {
      fuente: { type: "string", enum: ["datos_actuales"] },
      recurso: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["nombre", "activo"],
            properties: { nombre: { type: "string", minLength: 1 }, activo: { type: "boolean" } },
          },
          { type: "null" },
        ],
      },
      establecimiento: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["nombre", "distrito", "direccion", "referencia", "coordenadas"],
            properties: {
              nombre: { type: "string", minLength: 1 },
              distrito: {
                type: "string",
                enum: ["ayacucho", "san_juan_bautista", "carmen_alto", "jesus_nazareno", "quinua", "andres_avelino_caceres"],
              },
              direccion: { type: "string", minLength: 1 },
              referencia: { type: ["string", "null"] },
              coordenadas: {
                anyOf: [
                  {
                    type: "object",
                    additionalProperties: false,
                    required: ["latitud", "longitud"],
                    properties: { latitud: { type: "number" }, longitud: { type: "number" } },
                  },
                  { type: "null" },
                ],
              },
            },
          },
          { type: "null" },
        ],
      },
    },
    example: {
      fuente: "datos_actuales",
      recurso: { nombre: "Cancha Principal", activo: true },
      establecimiento: {
        nombre: "Complejo Deportivo Huamanga",
        distrito: "ayacucho",
        direccion: "Jr. Lima 123",
        referencia: "Frente a la plaza",
        coordenadas: null,
      },
    },
  },
  IncrementoBGrasReservaPropietario: {
    type: "object",
    additionalProperties: false,
    required: [...REQUERIDOS_RESERVA, "clienteRef"],
    properties: {
      ...PROPIEDADES_RESERVA,
      clienteRef: { type: "string", pattern: "^cli_[A-Za-z0-9_-]{22}$", description: "Referencia opaca por establecimiento (DH-B09)." },
    },
  },
  IncrementoBGrasPaginaReservasCliente: {
    type: "object",
    additionalProperties: false,
    required: ["reservas", "siguienteCursor"],
    properties: {
      reservas: { type: "array", items: { $ref: "#/components/schemas/IncrementoBGrasReservaCliente" } },
      siguienteCursor: { type: "string", nullable: true },
    },
  },
  IncrementoBGrasPaginaReservasPropietario: {
    type: "object",
    additionalProperties: false,
    required: ["reservas", "siguienteCursor"],
    properties: {
      reservas: { type: "array", items: { $ref: "#/components/schemas/IncrementoBGrasReservaPropietario" } },
      siguienteCursor: { type: "string", nullable: true },
    },
  },
  IncrementoBGrasOperacionGrasResponse: {
    type: "object",
    additionalProperties: false,
    required: [
      "procesoId", "retencionId", "estado", "reservaId", "adquiridaEn", "venceEn", "obligacionId", "operacionId",
      "estadoObligacion", "moneda", "totalCentimos", "opcion", "requeridoCentimos", "clavesDeBloque",
      "condicionesVersion", "adelantoCentimos", "modalidadPago", "desglose",
    ],
    properties: {
      procesoId: { type: "string" },
      retencionId: { type: "string" },
      estado: { type: "string", enum: ["retenida", "expirada", "confirmada"] },
      reservaId: { type: "string", nullable: true },
      adquiridaEn: { type: "string", format: "date-time" },
      venceEn: { type: "string", format: "date-time" },
      obligacionId: { type: "string" },
      operacionId: { type: "string" },
      estadoObligacion: { type: "string", enum: ["pendiente"], description: "Campo histórico A sin semántica financiera vigente (ver delta E2)." },
      moneda: { type: "string", enum: ["PEN"] },
      totalCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
      opcion: { type: "string", enum: ["total", "adelanto"] },
      requeridoCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
      clavesDeBloque: { type: "array", items: { type: "string" } },
      condicionesVersion: { type: "string" },
      adelantoCentimos: { type: "integer", nullable: true, minimum: 1 },
      modalidadPago: { type: "string", enum: ["total", "adelanto", "eleccion"] },
      desglose: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["claveDeBloque", "franja", "tarifaCentimos"],
          properties: {
            claveDeBloque: { type: "string" },
            franja: { type: "string", enum: ["diurna", "nocturna"] },
            tarifaCentimos: { type: "integer" },
          },
        },
      },
    },
  },
  IncrementoBGrasErrorBody: {
    type: "object",
    additionalProperties: false,
    required: ["error", "mensaje"],
    properties: { error: { type: "string" }, mensaje: { type: "string" } },
  },
  IncrementoBGrasErrorConfirmacionBody: {
    type: "object",
    additionalProperties: false,
    required: ["error", "mensaje", "motivo"],
    properties: {
      error: { type: "string", enum: ["CONFIRMACION_NO_PROCEDENTE"] },
      mensaje: { type: "string" },
      motivo: { type: "string", enum: [...MOTIVOS_NO_CONFIRMACION] },
    },
  },
} as const;

const respuestaError = (description: string, extraHeaders: Record<string, unknown> = {}, schema = "IncrementoBGrasErrorBody") => ({
  description,
  headers: { ...extraHeaders, ...HEADERS },
  content: { "application/json": { schema: { $ref: `#/components/schemas/${schema}` } } },
});

export const RESPUESTAS_OPENAPI_RESERVAS_GRAS = {
  IncrementoBGrasError400: respuestaError("Entrada inválida: identificador fuera de patrón, query no admitida, cursor inválido o ajeno, o cuerpo presente en confirmación"),
  IncrementoBGrasError401: respuestaError("Sesión ausente, revocada o expirada", {
    "WWW-Authenticate": { description: "Desafío de sesión requerido.", schema: { type: "string" } },
  }),
  IncrementoBGrasError403: respuestaError("Rol sin permiso"),
  IncrementoBGrasError404: respuestaError("Neutral: recurso inexistente, ajeno o fuera del ámbito del titular"),
  IncrementoBGrasError405: respuestaError("Método HTTP no permitido", { Allow: { schema: { type: "string" } } }),
  IncrementoBGrasError409Confirmacion: respuestaError(
    "CONFIRMACION_NO_PROCEDENTE con `motivo` de negocio; sin efectos financieros nuevos",
    {},
    "IncrementoBGrasErrorConfirmacionBody",
  ),
  IncrementoBGrasError503: respuestaError("CONTENCION_TEMPORAL o RESULTADO_INCIERTO; reintento seguro sin efectos parciales", {
    "Retry-After": { schema: { type: "integer", minimum: 1 }, example: 1 },
  }),
} as const;

export const HEADERS_OPENAPI_RESERVAS_GRAS = {
  IncrementoBGrasCacheControl: { schema: { type: "string", enum: ["no-store"] } },
  IncrementoBGrasXContentTypeOptions: { schema: { type: "string", enum: ["nosniff"] } },
} as const;

/** Extensión E1, E3–E5 para el agregador del piloto (montaje solo en composición conjunta). */
export function openapiReservasGras(): ExtensionOpenApiPiloto {
  return {
    basePath: "/api/v1",
    paths: RUTAS_OPENAPI_RESERVAS_GRAS,
    schemas: ESQUEMAS_OPENAPI_RESERVAS_GRAS,
    responses: RESPUESTAS_OPENAPI_RESERVAS_GRAS,
    headers: HEADERS_OPENAPI_RESERVAS_GRAS,
  };
}

/** Extensión E2-B (sustituye la operación GET A; no combinable con la extensión A sin retirarla). */
export function openapiOperacionGrasB(): ExtensionOpenApiPiloto {
  return {
    basePath: "/api/v1",
    paths: RUTA_OPENAPI_OPERACION_GRAS_B,
    schemas: ESQUEMAS_OPENAPI_RESERVAS_GRAS,
    responses: RESPUESTAS_OPENAPI_RESERVAS_GRAS,
    headers: HEADERS_OPENAPI_RESERVAS_GRAS,
  };
}
