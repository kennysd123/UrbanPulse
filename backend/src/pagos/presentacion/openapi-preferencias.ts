// Contrato OpenAPI 3 de los adaptadores R2B sin montar. Forma compatible con ExtensionOpenApiPiloto
// para que la integración conjunta lo agregue a /openapi.json sin cambiar su estructura.
const H = {
  "Cache-Control": { $ref: "#/components/headers/R2BMpCacheControl" },
  "X-Content-Type-Options": { $ref: "#/components/headers/R2BMpXContentTypeOptions" },
};
const JSON_DE = (ref: string) => ({ "application/json": { schema: { $ref: `#/components/schemas/${ref}` } } });
const ERR = (descripcion: string, extra: Record<string, unknown> = {}) => ({ description: descripcion,
  headers: { ...H, ...extra }, content: JSON_DE("R2BMpError") });
const R = (nombre: string) => ({ $ref: `#/components/responses/${nombre}` });
const PROCESO = { name: "procesoId", in: "path", required: true, schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" } };
const INTENTO = { name: "intentoId", in: "path", required: true, schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" } };
const ORIGEN = { name: "Origin", in: "header", required: true, schema: { type: "string" },
  description: "Origen exacto de la aplicación web. Obligatorio en comandos con cookie." };

// Ejemplos saneados: identificadores y claves sintéticos, sin datos de tarjeta ni del pagador.
const EJ_INTENTO = "6f1c2d3e-0000-4000-8000-000000000001";
const EJ_CONFIG = { publicKey: "TEST-00000000-0000-4000-8000-000000001001", importeCentimos: 2501, moneda: "PEN",
  locale: "es-PE", maxCuotas: 1, venceEnMs: 1796558400000 };
const EJ_PAGO = { token: "ff8080814c11e237014c1ff593b57b4d", medioPago: "visa", emisorId: "1",
  identificacion: { tipo: "DNI", numero: "12345678" } };
const JSON_RESULTADO = (ejemplos: Record<string, unknown>) => ({ "application/json": {
  schema: { $ref: "#/components/schemas/R2BMpResultadoTarjeta" },
  examples: Object.fromEntries(Object.entries(ejemplos).map(([k, value]) => [k, { value }])) } });

export const RUTAS_OPENAPI_PREFERENCIAS_MP: Record<string, unknown> = {
  "/propietarios/me/vinculo-mercado-pago": {
    get: {
      tags: ["Pagos electrónicos"], operationId: "consultarVinculoMercadoPago", security: [{ sesion: [] }],
      summary: "Estado del vínculo Mercado Pago del propietario autenticado",
      responses: { 200: { description: "Estado del vínculo", headers: H, content: JSON_DE("R2BMpEstadoVinculo") },
        401: R("R2BMp401"), 404: R("R2BMp404"), 503: R("R2BMp503") },
    },
    delete: {
      tags: ["Pagos electrónicos"], operationId: "revocarVinculoMercadoPago", security: [{ sesion: [] }],
      summary: "Revoca localmente el vínculo vigente y descarta su credencial delegada. Idempotente.",
      parameters: [ORIGEN],
      responses: { 204: { description: "Revocado o sin vínculo vigente", headers: H }, 400: R("R2BMp400"),
        401: R("R2BMp401"), 403: R("R2BMp403"), 404: R("R2BMp404"), 503: R("R2BMp503") },
    },
  },
  "/propietarios/me/vinculo-mercado-pago/autorizaciones": {
    post: {
      tags: ["Pagos electrónicos"], operationId: "iniciarVinculoMercadoPago", security: [{ sesion: [] }],
      summary: "Emite una autorización OAuth PKCE S256 de un solo uso y devuelve la URL de consentimiento",
      parameters: [ORIGEN],
      responses: { 201: { description: "Autorización emitida", headers: H, content: JSON_DE("R2BMpAutorizacion") },
        400: R("R2BMp400"), 401: R("R2BMp401"), 403: R("R2BMp403"), 404: R("R2BMp404"),
        409: R("R2BMp409"), 503: R("R2BMp503") },
    },
  },
  "/operaciones-gras/{procesoId}/estado-financiero": {
    get: {
      tags: ["Pagos electrónicos"], operationId: "consultarEstadoFinancieroGras", security: [{ sesion: [] }],
      summary: "Retención, intento electrónico, incidencia y aplicación del pago de la operación propia",
      parameters: [PROCESO],
      responses: { 200: { description: "Estado financiero", headers: H, content: JSON_DE("R2BMpEstadoFinanciero") },
        401: R("R2BMp401"), 404: R("R2BMp404"), 503: R("R2BMp503") },
    },
  },
  "/operaciones-gras/{procesoId}/configuracion-pago": {
    get: {
      tags: ["Pagos electrónicos"], operationId: "configuracionPagoTarjeta", security: [{ sesion: [] }],
      summary: "Configuración de pago de la operación propia con retención vigente",
      description: "Solo el cliente titular. Revalida retención M05 vigente sin reserva, ausencia de intento con posible " +
        "efecto financiero, vínculo activo del propietario receptor histórico, ambiente de prueba, política de comisión " +
        "y public_key del mismo vínculo. En demostración devuelve el importe y vencimiento sin credenciales ni tarjeta. " +
        "Nunca devuelve credenciales OAuth ni datos de terceros.",
      parameters: [PROCESO],
      responses: { 200: { description: "Configuración del Brick", headers: H, content: { "application/json": {
        schema: { oneOf: [{ $ref: "#/components/schemas/R2BMpConfiguracionPago" },
          { $ref: "#/components/schemas/R2BConfiguracionDemostracion" }] },
        examples: { vigente: { value: EJ_CONFIG }, demostracion: { value: {
          modalidad: "demostracion", importeCentimos: EJ_CONFIG.importeCentimos, moneda: "PEN", locale: "es-PE",
          maxCuotas: 1, venceEnMs: EJ_CONFIG.venceEnMs,
        } } } } } },
      401: R("R2BMp401"), 404: R("R2BMp404"),
      409: { description: "retencion_vencida | intento_en_curso | vendedor_discordante", headers: H,
        content: { "application/json": { schema: { $ref: "#/components/schemas/R2BMpError" },
          examples: { vencida: { value: { error: "retencion_vencida",
            mensaje: "La retención venció o la reserva ya existe; no se admite el pago." } } } } } },
      503: { description: "pagos_electronicos_no_habilitados | vinculo_no_disponible | clave_publica_no_disponible | " +
        "politica_no_disponible", headers: { ...H, "Retry-After": { $ref: "#/components/headers/R2BMpRetryAfter" } },
      content: JSON_DE("R2BMpError") } },
    },
  },
  "/operaciones-gras/{procesoId}/intentos-pago": {
    post: {
      tags: ["Pagos electrónicos"], operationId: "iniciarPagoTarjeta", security: [{ sesion: [] }],
      summary: "Inicia un único pago para la operación propia",
      description: "Importe, comisión (application_fee), propietario receptor, referencia y pagador los fija el backend; " +
        "cualquier otro campo del cuerpo es 400. Un único POST /v1/payments por intento con X-Idempotency-Key = intentoId. " +
        "La misma Idempotency-Key devuelve 200 con motivo `repeticion` sin reenviar el token. Mientras exista un intento " +
        "pendiente, en desafío o incierto, otro intento es 409. Si el pago con tarjeta no está compuesto, la ruta conserva " +
        "el contrato inactivo de Preferencias (sin cuerpo, 201 R2BMpIntento). " +
        "El entorno de demostración se selecciona en servidor y exige omitir el cuerpo.",
      parameters: [PROCESO, ORIGEN, { name: "Idempotency-Key", in: "header", required: true,
        schema: { type: "string", pattern: "^[\\x21-\\x7E]{1,128}$" } }],
      requestBody: { required: false, description: "Obligatorio para el Brick. Omitir en demostración.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/R2BMpPagoTarjeta" },
        examples: { brick: { value: EJ_PAGO } } } } },
      responses: {
        200: { description: "Repetición de la misma Idempotency-Key: sin nuevo POST; consultar recuperación",
          headers: H, content: JSON_RESULTADO({ repeticion: { intentoId: EJ_INTENTO, estado: "incierto", motivo: "repeticion" } }) },
        201: { description: "Intento creado. estado: verificado, rechazado, pendiente, desafio, incierto o incidencia",
          headers: { ...H, Location: { schema: { type: "string" } },
            "Retry-After": { $ref: "#/components/headers/R2BMpRetryAfter" } },
          content: JSON_RESULTADO({
            verificado: { intentoId: EJ_INTENTO, estado: "verificado", aplicable: true },
            desafio: { intentoId: EJ_INTENTO, estado: "desafio", desafio: { url: "https://acs.example.test/challenge", creq: "eyJtZXNzYWdlVHlwZSI6IkNSZXEifQ" } },
            incierto: { intentoId: EJ_INTENTO, estado: "incierto" },
            rechazoPorConfirmar: { intentoId: EJ_INTENTO, estado: "incierto", motivo: "rechazo_por_confirmar", reintentarTrasMs: 30000 } }) },
        400: R("R2BMp400"), 401: R("R2BMp401"), 403: R("R2BMp403"), 404: R("R2BMp404"),
        409: R("R2BMp409"), 413: R("R2BMp413"), 415: R("R2BMp415"), 503: R("R2BMp503") },
    },
  },
  "/operaciones-gras/{procesoId}/intentos-pago/{intentoId}/recuperacion": {
    post: {
      tags: ["Pagos electrónicos"], operationId: "recuperarCheckoutMercadoPago", security: [{ sesion: [] }],
      summary: "Reconsulta al proveedor y devuelve el estado consolidado del intento (sin cuerpo)",
      description: "Intento con tarjeta: R2BMpResultadoTarjeta. `desafio` solo si la URL 3DS es HTTPS hacia un host " +
        "autorizado; si no, `pendiente` con motivo `desafio_no_validado`. `aplicable=false`: aprobado tardío conservado " +
        "para conciliación, sin confirmación. Intento de Preferencias (inactivo): R2BMpRecuperacion.",
      parameters: [PROCESO, INTENTO, ORIGEN],
      responses: { 200: { description: "Estado consolidado",
        headers: { ...H, "Retry-After": { $ref: "#/components/headers/R2BMpRetryAfter" } },
        content: { "application/json": { schema: { oneOf: [{ $ref: "#/components/schemas/R2BMpResultadoTarjeta" },
          { $ref: "#/components/schemas/R2BMpRecuperacion" }] }, examples: {
          verificado: { value: { estado: "verificado", aplicable: true } },
          tardio: { value: { estado: "verificado", aplicable: false } },
          pendiente: { value: { estado: "pendiente" } },
          rechazado: { value: { estado: "rechazado" } },
          limitado: { value: { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: 7000 } },
          incidencia: { value: { estado: "incidencia" } } } } } },
        400: R("R2BMp400"), 401: R("R2BMp401"), 403: R("R2BMp403"), 404: R("R2BMp404"),
        409: R("R2BMp409"), 503: R("R2BMp503") },
    },
  },
};

// Rutas fuera de /api/v1: callback OAuth (navegación) y avisos firmados del proveedor.
export const RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ: Record<string, unknown> = {
  "/oauth/mercadopago/callback": {
    get: {
      tags: ["Pagos electrónicos"], operationId: "callbackOAuthMercadoPago", security: [{ sesion: [] }],
      summary: "Consume el state, canjea el código con el verifier custodiado y redirige a la aplicación web",
      parameters: [{ name: "state", in: "query", required: true, schema: { type: "string", maxLength: 256 } },
        { name: "code", in: "query", required: false, schema: { type: "string", maxLength: 512 } }],
      responses: { 303: { description: "Redirección a la aplicación web con ?vinculo=<resultado>&motivo=<motivo>",
        headers: { ...H, Location: { schema: { type: "string" } } } } },
    },
  },
  "/notificaciones/mercado-pago": {
    post: {
      tags: ["Pagos electrónicos"], operationId: "recibirAvisoMercadoPago", security: [],
      summary: "Aviso firmado (x-signature HMAC-SHA256). Se persiste antes del acuse; la verdad se reconsulta.",
      parameters: [{ name: "data.id", in: "query", required: true, schema: { type: "string" } },
        { name: "x-signature", in: "header", required: true, schema: { type: "string" } },
        { name: "x-request-id", in: "header", required: true, schema: { type: "string" } }],
      requestBody: { required: true, content: JSON_DE("R2BMpAviso") },
      responses: { 200: { description: "Aviso nuevo, duplicado o contradictorio persistido", headers: H,
        content: JSON_DE("R2BMpAcuse") }, 400: R("R2BMp400"), 401: R("R2BMp401Aviso"), 413: R("R2BMp413"),
        415: R("R2BMp415"), 503: R("R2BMp503") },
    },
  },
};

export const ESQUEMAS_OPENAPI_PREFERENCIAS_MP: Record<string, unknown> = {
  R2BMpError: { type: "object", required: ["error", "mensaje"], additionalProperties: false,
    properties: { error: { type: "string" }, mensaje: { type: "string" } } },
  R2BMpEstadoVinculo: { type: "object", additionalProperties: false, required: ["estado", "version", "venceEnMs", "cuenta"],
    properties: { estado: { type: "string", enum: ["sin_vinculo", "activo", "renovando", "suspendido"] },
      version: { type: ["integer", "null"] }, venceEnMs: { type: ["integer", "null"] },
      cuenta: { type: ["string", "null"], description: "Últimos cuatro dígitos de la cuenta vinculada" },
      entorno: { type: "string", enum: ["demostracion"] } } },
  R2BMpAutorizacion: { type: "object", additionalProperties: false, required: ["urlAutorizacion", "venceEnMs"],
    properties: { urlAutorizacion: { type: "string", format: "uri" }, venceEnMs: { type: "integer" } } },
  R2BMpEstadoFinanciero: { type: "object", additionalProperties: false,
    required: ["procesoId", "moneda", "opcion", "totalCentimos", "requeridoCentimos", "retencion", "reservaId",
      "pagoElectronicoDisponible", "intento", "incidencia", "aplicado"],
    properties: { procesoId: { type: "string" }, moneda: { type: "string", enum: ["PEN"] },
      opcion: { type: "string", enum: ["total", "adelanto"] }, totalCentimos: { type: "integer", minimum: 0 },
      requeridoCentimos: { type: "integer", minimum: 1 },
      retencion: { type: "object", additionalProperties: false, required: ["venceEnMs", "vigente"],
        properties: { venceEnMs: { type: ["integer", "null"] }, vigente: { type: "boolean" } } },
      reservaId: { type: ["string", "null"] }, pagoElectronicoDisponible: { type: "boolean" },
      intento: { oneOf: [{ type: "null" }, { type: "object", additionalProperties: false,
        required: ["intentoId", "estado", "electronico"], properties: { intentoId: { type: "string" },
          estado: { type: "string", enum: ["preparado", "incierto", "pendiente", "aprobado_verificado", "rechazado_verificado"] },
          electronico: { type: "boolean" } } }] },
      incidencia: { type: "boolean" }, aplicado: { type: "boolean" },
      entorno: { type: "string", enum: ["demostracion"] } } },
  R2BMpIntento: { type: "object", additionalProperties: false, required: ["intentoId"],
    properties: { intentoId: { type: "string" } } },
  R2BMpRecuperacion: { type: "object", additionalProperties: false, required: ["estado"],
    properties: { estado: { type: "string", enum: ["incierto", "incidencia", "verificado", "sin_salida", "disponible"] },
      urlPago: { type: "string", format: "uri" }, motivo: { type: "string" }, reintentarTrasMs: { type: "integer" } } },
  R2BMpConfiguracionPago: { type: "object", additionalProperties: false,
    required: ["publicKey", "importeCentimos", "moneda", "locale", "maxCuotas", "venceEnMs"],
    properties: { publicKey: { type: "string", pattern: "^TEST-[0-9a-f-]{36}$",
      description: "public_key del vendedor receptor (pública por diseño). Solo claves de prueba." },
    importeCentimos: { type: "integer", minimum: 1, description: "Importe requerido fijado por el backend" },
    moneda: { type: "string", enum: ["PEN"] }, locale: { type: "string", enum: ["es-PE"] },
    maxCuotas: { type: "integer", enum: [1] }, venceEnMs: { type: "integer", description: "Vencimiento de la retención M05" } } },
  R2BConfiguracionDemostracion: { type: "object", additionalProperties: false,
    required: ["modalidad", "importeCentimos", "moneda", "locale", "maxCuotas", "venceEnMs"],
    properties: { modalidad: { type: "string", enum: ["demostracion"] },
      importeCentimos: { type: "integer", minimum: 1 }, moneda: { type: "string", enum: ["PEN"] },
      locale: { type: "string", enum: ["es-PE"] }, maxCuotas: { type: "integer", enum: [1] },
      venceEnMs: { type: "integer" } } },
  R2BMpPagoTarjeta: { type: "object", additionalProperties: false, required: ["token", "medioPago"],
    description: "Resultado de onSubmit del Card Payment Brick. Nunca PAN, CVV ni vencimiento.",
    properties: { token: { type: "string", pattern: "^(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{20,64}$" },
      medioPago: { type: "string", pattern: "^[a-z_]{2,30}$", description: "payment_method_id" },
      emisorId: { type: ["string", "null"], pattern: "^[0-9]{1,12}$", description: "issuer_id" },
      identificacion: { oneOf: [{ type: "null" }, { type: "object", additionalProperties: false, required: ["tipo", "numero"],
        properties: { tipo: { type: "string", pattern: "^[A-Za-z]{2,10}$" },
          numero: { type: "string", pattern: "^[A-Za-z0-9-]{4,20}$" } } }] } } },
  R2BMpResultadoTarjeta: { type: "object", additionalProperties: false, required: ["estado"],
    properties: { intentoId: { type: "string" },
      estado: { type: "string", enum: ["verificado", "rechazado", "pendiente", "desafio", "incierto", "incidencia"],
        description: "verificado: aprobado verificado por backend; confirmar con POST …/confirmacion si aplicable. " +
          "rechazado: sin efecto posible; se admite otro intento si la retención sigue vigente. " +
          "pendiente/desafio/incierto: posible efecto financiero; sin nuevo intento, reconsultar. " +
          "incidencia: en revisión; sin nuevo intento." },
      motivo: { type: "string", description: "repeticion, rechazo_por_confirmar, solicitud_rechazada, desafio_no_validado, " +
        "proveedor_limitado, consulta_no_habilitada, sin_acceso" },
      aplicable: { type: "boolean", description: "false: aprobado tardío conservado para conciliación" },
      reintentarTrasMs: { type: "integer", minimum: 0 },
      desafio: { type: "object", additionalProperties: false, required: ["url", "creq"],
        description: "3DS: formulario POST a url con el campo creq dentro de un iframe; luego recuperación",
        properties: { url: { type: "string", format: "uri" }, creq: { type: "string" } } } } },
  R2BMpAviso: { type: "object", required: ["type", "action", "data"],
    properties: { type: { type: "string" }, action: { type: "string" }, user_id: { type: ["integer", "string", "null"] },
      data: { type: "object", required: ["id"], properties: { id: { type: ["string", "integer"] } } } } },
  R2BMpAcuse: { type: "object", additionalProperties: false, required: ["recibido"],
    properties: { recibido: { type: "string", enum: ["nuevo", "duplicado", "contradictorio"] } } },
};

export const RESPUESTAS_OPENAPI_PREFERENCIAS_MP: Record<string, unknown> = {
  R2BMp400: ERR("Solicitud inválida"),
  R2BMp401: ERR("Sesión requerida", { "WWW-Authenticate": { schema: { type: "string" } } }),
  R2BMp401Aviso: ERR("Aviso sin firma válida; no deja rastro durable"),
  R2BMp403: ERR("Origen no permitido"),
  R2BMp404: ERR("Recurso inexistente o ajeno (respuesta neutral)"),
  R2BMp409: ERR("El estado actual no admite la operación"),
  R2BMp413: ERR("Cuerpo demasiado grande"),
  R2BMp415: ERR("Tipo de contenido no admitido"),
  R2BMp503: ERR("No disponible o no habilitado en este entorno", { "Retry-After": { $ref: "#/components/headers/R2BMpRetryAfter" } }),
};

export const HEADERS_OPENAPI_PREFERENCIAS_MP: Record<string, unknown> = {
  R2BMpCacheControl: { schema: { type: "string", enum: ["no-store"] } },
  R2BMpXContentTypeOptions: { schema: { type: "string", enum: ["nosniff"] } },
  R2BMpRetryAfter: { schema: { type: "integer", minimum: 0 } },
};

export function openapiPreferenciasMp() {
  return {
    api: { basePath: "/api/v1", paths: RUTAS_OPENAPI_PREFERENCIAS_MP, schemas: ESQUEMAS_OPENAPI_PREFERENCIAS_MP,
      responses: RESPUESTAS_OPENAPI_PREFERENCIAS_MP, headers: HEADERS_OPENAPI_PREFERENCIAS_MP },
    raiz: { paths: RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ },
  } as const;
}
