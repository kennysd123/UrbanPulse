const EJEMPLO_OPERACION_RETENIDA = {
  procesoId: "proc-ejemplo-01",
  retencionId: "ret-ejemplo-01",
  obligacionId: "obl-ejemplo-01",
  operacionId: "op-ejemplo-01",
  estado: "retenida",
  estadoObligacion: "pendiente",
  adquiridaEn: "2026-12-06T14:00:00.000Z",
  venceEn: "2026-12-06T14:10:00.000Z",
  moneda: "PEN",
  totalCentimos: 8000,
  adelantoCentimos: null,
  modalidadPago: "total",
  opcion: "total",
  requeridoCentimos: 8000,
  condicionesVersion: "a".repeat(64),
  clavesDeBloque: ["g1.recurso-ejemplo.2026-12-06.10"],
  desglose: [
    {
      claveDeBloque: "g1.recurso-ejemplo.2026-12-06.10",
      franja: "diurna",
      tarifaCentimos: 8000,
    },
  ],
} as const;

const EJEMPLO_OPERACION_EXPIRADA = {
  ...EJEMPLO_OPERACION_RETENIDA,
  estado: "expirada",
} as const;

const HEADERS_COMUNES = {
  "Cache-Control": { $ref: "#/components/headers/IncrementoAGrasCacheControl" },
  "X-Content-Type-Options": { $ref: "#/components/headers/IncrementoAGrasXContentTypeOptions" },
} as const;

export const RUTAS_OPENAPI_OPERACIONES_GRAS = {
  "/operaciones-gras": {
    post: {
      summary: "Iniciar operación comercial temporal de gras (retención 600 s + obligación pendiente)",
      operationId: "iniciarOperacionGras",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [
        {
          name: "Idempotency-Key",
          in: "header",
          required: true,
          description: "Clave ASCII única por intento lógico (16 a 128 caracteres).",
          schema: {
            type: "string",
            pattern: "^[A-Za-z0-9_-]{16,128}$",
          },
          example: "inicio-gras-ejemplo-01",
        },
      ],
      requestBody: {
        required: true,
        description:
          "Cuerpo JSON UTF-8 cerrado, máximo 16 384 bytes. Precedencia de validación: (1) transporte/seguridad, (2) estructura base (sin cota comercial incondicional en el esquema POST para no bloquear replay histórico equivalente), (3) autenticación/revalidación M01 antes de idempotencia, (4) resolución idempotente autorizada (200 replay equivalente o 409 CLAVE_IDEMPOTENTE_INCONGRUENTE), y (5) cota comercial de 1 a 24 bloques consecutivos exclusivamente para nuevas adquisiciones (400 ENTRADA_INVALIDA o 409 SELECCION_INCOMPATIBLE en dominio); opcion es obligatoria cuando la modalidad efectiva es eleccion (null rechazado).",
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/IncrementoAGrasIniciarOperacionGrasPost",
            },
            example: {
              establecimientoId: "establecimiento-ejemplo",
              recursoId: "recurso-ejemplo",
              clavesDeBloque: ["g1.recurso-ejemplo.2026-12-06.10"],
              condicionesVersion: "a".repeat(64),
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Retención adquirida y obligación pendiente fijada",
          headers: HEADERS_COMUNES,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/IncrementoAGrasOperacionGrasResponse",
              },
              example: EJEMPLO_OPERACION_RETENIDA,
            },
          },
        },
        "200": {
          description: "Replay idempotente equivalente",
          headers: HEADERS_COMUNES,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/IncrementoAGrasOperacionGrasResponse",
              },
              example: EJEMPLO_OPERACION_RETENIDA,
            },
          },
        },
        "400": { $ref: "#/components/responses/IncrementoAGrasError400" },
        "401": { $ref: "#/components/responses/IncrementoAGrasError401" },
        "403": { $ref: "#/components/responses/IncrementoAGrasError403" },
        "404": { $ref: "#/components/responses/IncrementoAGrasError404" },
        "405": { $ref: "#/components/responses/IncrementoAGrasError405" },
        "409": { $ref: "#/components/responses/IncrementoAGrasError409" },
        "413": { $ref: "#/components/responses/IncrementoAGrasError413" },
        "415": { $ref: "#/components/responses/IncrementoAGrasError415" },
        "429": { $ref: "#/components/responses/IncrementoAGrasError429" },
        "503": { $ref: "#/components/responses/IncrementoAGrasError503" },
      },
    },
  },
  "/operaciones-gras/{procesoId}": {
    get: {
      summary: "Consultar operación comercial propia (proyección mínima autorizada)",
      operationId: "leerOperacionGras",
      security: [{ sesion: [] }],
      "x-urbanpulse-actor": "cliente",
      parameters: [
        {
          name: "procesoId",
          in: "path",
          required: true,
          schema: {
            type: "string",
            pattern: "^[A-Za-z0-9_-]{1,64}$",
          },
        },
      ],
      responses: {
        "200": {
          description: "Proyección actual de la operación del cliente titular",
          headers: HEADERS_COMUNES,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/IncrementoAGrasOperacionGrasResponse",
              },
              examples: {
                retenida: {
                  summary: "Operación vigente dentro de los 600 s",
                  value: EJEMPLO_OPERACION_RETENIDA,
                },
                expirada: {
                  summary: "Operación expirada a partir de ahora >= venceEn",
                  value: EJEMPLO_OPERACION_EXPIRADA,
                },
              },
            },
          },
        },
        "400": {
          description: "Query no admitida, escape inválido o procesoId fuera de patrón",
          headers: HEADERS_COMUNES,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
              example: {
                error: "ENTRADA_INVALIDA",
                mensaje: "La solicitud contiene datos inválidos.",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/IncrementoAGrasError401" },
        "403": { $ref: "#/components/responses/IncrementoAGrasError403" },
        "404": {
          description: "Respuesta neutral indistinguible para proceso inexistente o ajeno",
          headers: HEADERS_COMUNES,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
              example: {
                error: "NO_ENCONTRADO",
                mensaje: "El recurso o la operación solicitada no está disponible.",
              },
            },
          },
        },
        "405": { $ref: "#/components/responses/IncrementoAGrasError405" },
        "503": { $ref: "#/components/responses/IncrementoAGrasError503" },
      },
    },
  },
} as const;

export const ESQUEMAS_OPENAPI_OPERACIONES_GRAS = {
  IncrementoAGrasModalidadPago: {
    type: "string",
    enum: ["total", "adelanto", "eleccion"],
  },
  IncrementoAGrasOpcionPago: {
    type: "string",
    enum: ["total", "adelanto"],
  },
  IncrementoAGrasDesgloseBloque: {
    type: "object",
    additionalProperties: false,
    required: ["claveDeBloque", "franja", "tarifaCentimos"],
    properties: {
      claveDeBloque: { type: "string" },
      franja: { type: "string", enum: ["diurna", "nocturna"] },
      tarifaCentimos: { type: "integer" },
    },
  },
  IncrementoAGrasIniciarOperacionGrasPost: {
    type: "object",
    additionalProperties: false,
    required: ["establecimientoId", "recursoId", "clavesDeBloque", "condicionesVersion"],
    properties: {
      establecimientoId: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
      recursoId: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
      clavesDeBloque: {
        type: "array",
        minItems: 1,
        items: { type: "string" },
        uniqueItems: true,
        description:
          "Claves únicas de bloque. La cota comercial de máximo 24 bloques consecutivos aplica exclusivamente a nuevas adquisiciones tras resolver la idempotencia autorizada (400 ENTRADA_INVALIDA o 409 SELECCION_INCOMPATIBLE en dominio), permitiendo replay histórico.",
      },
      condicionesVersion: { type: "string", minLength: 1 },
      opcion: {
        $ref: "#/components/schemas/IncrementoAGrasOpcionPago",
        description: "Obligatoria cuando la modalidad efectiva es eleccion.",
      },
    },
  },
  IncrementoAGrasOperacionGrasResponse: {
    type: "object",
    additionalProperties: false,
    required: [
      "procesoId",
      "retencionId",
      "estado",
      "adquiridaEn",
      "venceEn",
      "obligacionId",
      "operacionId",
      "estadoObligacion",
      "moneda",
      "totalCentimos",
      "opcion",
      "requeridoCentimos",
      "clavesDeBloque",
      "condicionesVersion",
      "adelantoCentimos",
      "modalidadPago",
      "desglose",
    ],
    properties: {
      procesoId: { type: "string" },
      retencionId: { type: "string" },
      estado: { type: "string", enum: ["retenida", "expirada"] },
      adquiridaEn: { type: "string", format: "date-time" },
      venceEn: { type: "string", format: "date-time" },
      obligacionId: { type: "string" },
      operacionId: { type: "string" },
      estadoObligacion: { type: "string", enum: ["pendiente"] },
      moneda: { type: "string", enum: ["PEN"] },
      totalCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
      opcion: { $ref: "#/components/schemas/IncrementoAGrasOpcionPago" },
      requeridoCentimos: { type: "integer", minimum: 1, maximum: 9007199254740991 },
      clavesDeBloque: { type: "array", items: { type: "string" } },
      condicionesVersion: { type: "string" },
      adelantoCentimos: { type: "integer", nullable: true, minimum: 1 },
      modalidadPago: { $ref: "#/components/schemas/IncrementoAGrasModalidadPago" },
      desglose: {
        type: "array",
        minItems: 1,
        items: { $ref: "#/components/schemas/IncrementoAGrasDesgloseBloque" },
      },
    },
  },
  IncrementoAGrasErrorBody: {
    type: "object",
    additionalProperties: false,
    required: ["error", "mensaje"],
    properties: {
      error: { type: "string" },
      mensaje: { type: "string" },
    },
  },
} as const;

export const RESPUESTAS_OPENAPI_OPERACIONES_GRAS = {
  IncrementoAGrasError400: {
    description:
      "Entrada inválida, query no admitida, identificador fuera de patrón o campos desconocidos",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError401: {
    description: "Sesión ausente, revocada o expirada",
    headers: {
      "WWW-Authenticate": {
        description: "Desafío de sesión requerido.",
        schema: { type: "string", enum: ['Session realm="UrbanPulse"'] },
      },
      ...HEADERS_COMUNES,
    },
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError403: {
    description: "Rol sin permiso",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError404: {
    description: "Recurso o proceso inexistente o ajeno",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError405: {
    description: "Método HTTP no permitido",
    headers: {
      Allow: { schema: { type: "string" } },
      ...HEADERS_COMUNES,
    },
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError409: {
    description:
      "Conflicto distinguible: SELECCION_INCOMPATIBLE, REVISION_COMERCIAL_DESACTUALIZADA, COBERTURA_INSUFICIENTE, CLAVE_IDEMPOTENTE_INCONGRUENTE o RETENCION_ACTIVA_EXISTENTE. " +
      "RETENCION_ACTIVA_EXISTENTE: el cliente ya tiene una operación pendiente, es decir, una retención vigente cuyo proceso no tiene " +
      "Reserva confirmada y persistida por M05 (con pago pendiente, en proceso, incierto o aprobado sin confirmar). Desde UX02 " +
      "FINAL-REMEDIATION-M05-01, la retención de una Reserva ya confirmada no cuenta: el cliente puede iniciar otra reserva " +
      "compatible sin esperar a su vencimiento, y la Reserva conserva su ocupación.",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError413: {
    description: "Cuerpo de solicitud superior al límite permitido (16 384 bytes)",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
        example: {
          error: "solicitud_demasiado_grande",
          mensaje: "El cuerpo supera el límite permitido.",
        },
      },
    },
  },
  IncrementoAGrasError415: {
    description: "Tipo de contenido distinto a application/json UTF-8 (o parámetro no admitido)",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
        example: {
          error: "tipo_contenido_no_admitido",
          mensaje: "Se requiere JSON UTF-8.",
        },
      },
    },
  },
  IncrementoAGrasError429: {
    description: "Cuota excedida (LIMITE_INICIOS_EXCEDIDO)",
    headers: {
      "Retry-After": {
        description: "Segundos enteros positivos de espera antes de reintentar.",
        schema: { type: "integer", minimum: 1 },
        example: 1,
      },
      ...HEADERS_COMUNES,
    },
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
  IncrementoAGrasError503: {
    description:
      "CONTENCION_TEMPORAL o RESULTADO_INCIERTO (replay seguro con la misma Idempotency-Key en POST; lectura repetible en GET)",
    headers: HEADERS_COMUNES,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/IncrementoAGrasErrorBody" },
      },
    },
  },
} as const;
