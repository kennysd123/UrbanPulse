// Fragmento OpenAPI ADM01 (HU15/HU16, RF21/RF22; D-01..D-12): solicitudes del rol propietario, administración de
// cuentas, resumen administrativo y estado administrativo/observaciones de establecimientos. Componentes con prefijo
// `ADM01`. Las operaciones existentes que ADM01 amplía no cambian su forma histórica: llevan la extensión
// `x-urbanpulse-adm01` con el cambio aprobado y referencias a los esquemas ADM01 (huellas históricas intactas).

import { DISTRITOS_SOLICITUD, ESTADOS_CUENTA, ESTADOS_SOLICITUD, ROLES } from "../aplicacion/administracion-usuarios.js";
import { LIMITE_CONFLICTOS } from "../../disponibilidad/dominio/conflictos-compromisos.js";
import type { ExtensionOpenApiPiloto } from "./swagger-usuarios.js";

/** Rutas nuevas de ADM01 (prefijo `/api/v1` incluido), para inventarios y pruebas de correspondencia. */
export const RUTAS_OPENAPI_ADM01 = Object.freeze([
  "/api/v1/usuarios/solicitudes-propietario",
  "/api/v1/admin/solicitudes-propietario",
  "/api/v1/admin/solicitudes-propietario/{solicitudId}",
  "/api/v1/admin/solicitudes-propietario/{solicitudId}/estado",
  "/api/v1/admin/usuarios",
  "/api/v1/admin/usuarios/{usuarioId}",
  "/api/v1/admin/usuarios/{usuarioId}/estado",
  "/api/v1/admin/resumen",
  "/api/v1/admin/establecimientos/{establecimientoId}/estado-administrativo",
  "/api/v1/admin/establecimientos/{establecimientoId}/observaciones",
]);
/** N1..N11: once operaciones nuevas. */
export const OPERACIONES_OPENAPI_ADM01 = 11;
/** E1..E6: operaciones existentes ampliadas por ADM01 (método en minúsculas, ruta con `/api/v1`). */
export const OPERACIONES_AMPLIADAS_ADM01 = Object.freeze([
  ["get", "/api/v1/admin/establecimientos"],
  ["get", "/api/v1/admin/establecimientos/{establecimientoId}"],
  ["get", "/api/v1/propietario/establecimientos/{establecimientoId}"],
  ["patch", "/api/v1/propietario/establecimientos/{establecimientoId}"],
  ["patch", "/api/v1/admin/establecimientos/{establecimientoId}/estado-publicacion"],
  ["get", "/api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas"],
  ["post", "/api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas"],
  ["put", "/api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion"],
] as const);
export const EXTENSION_ADM01 = "x-urbanpulse-adm01";

const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const fechaUtc = { type: "string", format: "date-time" };
const motivo = { type: "string", minLength: 1, maxLength: 500 };
const ref = (nombre: string) => ({ $ref: "#/components/schemas/ADM01" + nombre });
const objeto = (properties: Record<string, unknown>, requeridos = Object.keys(properties), cerrado = true) => ({
  type: "object", properties, required: requeridos, ...(cerrado ? { additionalProperties: false } : {}),
});
const parametro = (name: string, ubicacion: string, schema: object, required = false, description?: string) =>
  ({ name, in: ubicacion, required, schema, ...(description ? { description } : {}) });
const ruta = (nombre: string) => parametro(nombre, "path", id, true);
const origen = parametro("Origin", "header", { type: "string", format: "uri" }, true, "Origen HTTPS exacto de la aplicación web.");
const paginacion = [parametro("limite", "query", { type: "integer", minimum: 1, maximum: 50, default: 20 }),
  parametro("desplazamiento", "query", { type: "integer", minimum: 0, maximum: 10000, default: 0 })];
const respuesta = (description: string, schema: object) => ({
  description, headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } },
  content: { "application/json": { schema } },
});
const error = (description: string) => respuesta(description, ref("Error"));
const comunes = {
  400: error("DTO, consulta, identificador o encabezado inválido."),
  401: error("Sesión ausente, vencida o revocada."),
  403: error("Rol no autorizado, origen distinto o protección de cuentas administradoras."),
  405: error("Método no admitido."),
  503: error("Fallo técnico; reintentar."),
};
const escritura = { 413: error("JSON mayor que 4 KiB."), 415: error("Se requiere JSON UTF-8.") };
const admin = (tag: string) => ({ tags: [tag], security: [{ sesion: [] }], "x-urbanpulse-actor": "administrador" });

export function openapiAdm01(): ExtensionOpenApiPiloto {
  const paths = {
    "/usuarios/solicitudes-propietario": {
      get: { tags: ["Solicitudes del rol propietario"], security: [{ sesion: [] }], operationId: "adm01ListarSolicitudesPropias",
        summary: "N2 · Solicitudes propias (20 más recientes)",
        responses: { 200: respuesta("Solicitudes propias", objeto({ solicitudes: { type: "array", maxItems: 20, items: ref("Solicitud") } })),
          ...comunes } },
      post: { tags: ["Solicitudes del rol propietario"], security: [{ sesion: [] }], operationId: "adm01SolicitarRolPropietario",
        summary: "N1 · Un cliente solicita el rol propietario",
        description: "Solo cuentas cliente habilitadas sin rol propietario ni administrador. Una solicitud pendiente por cuenta.",
        parameters: [origen], requestBody: { required: true, content: { "application/json": { schema: ref("SolicitudEntrada") } } },
        responses: { 201: respuesta("Solicitud registrada", ref("Solicitud")),
          409: respuesta("`solicitud_pendiente` o `cuenta_suspendida`.", ref("Error")), ...comunes, ...escritura } },
    },
    "/admin/solicitudes-propietario": {
      get: { ...admin("Administración de cuentas"), operationId: "adm01ListarSolicitudes", summary: "N3 · Bandeja de solicitudes",
        parameters: [parametro("estado", "query", { type: "string", enum: [...ESTADOS_SOLICITUD] }),
          parametro("q", "query", { type: "string", maxLength: 100 }, false, "Correo o nombre comercial."), ...paginacion],
        responses: { 200: respuesta("Solicitudes (pendientes primero)", objeto({ solicitudes: { type: "array", items: ref("SolicitudAdmin") },
          navegacion: ref("Navegacion") })), ...comunes } },
    },
    "/admin/solicitudes-propietario/{solicitudId}": {
      get: { ...admin("Administración de cuentas"), operationId: "adm01ConsultarSolicitud", summary: "N4 · Detalle de una solicitud",
        parameters: [ruta("solicitudId")], responses: { 200: respuesta("Solicitud", ref("SolicitudAdmin")),
          404: error("Solicitud inexistente."), ...comunes } },
    },
    "/admin/solicitudes-propietario/{solicitudId}/estado": {
      patch: { ...admin("Administración de cuentas"), operationId: "adm01DecidirSolicitud", summary: "N5 · Aprobar o rechazar",
        description: "Compare-and-set sobre `pendiente`. La aprobación concede solo el rol propietario y conserva cliente, en la misma "
          + "transacción que la decisión; nunca concede administrador. El rechazo exige motivo; la aprobación no lo admite.",
        parameters: [ruta("solicitudId"), origen], requestBody: { required: true, content: { "application/json": { schema: ref("Decision") } } },
        responses: { 200: respuesta("Solicitud decidida", ref("SolicitudAdmin")), 404: error("Solicitud inexistente."),
          409: respuesta("`conflicto_estado` (ya decidida) o `cuenta_suspendida`.", ref("Error")), ...comunes, ...escritura } },
    },
    "/admin/usuarios": {
      get: { ...admin("Administración de cuentas"), operationId: "adm01ListarUsuarios", summary: "N6 · Buscar y filtrar usuarios",
        parameters: [parametro("q", "query", { type: "string", maxLength: 100 }), parametro("rol", "query", { type: "string", enum: [...ROLES] }),
          parametro("estado", "query", { type: "string", enum: [...ESTADOS_CUENTA] }), ...paginacion],
        responses: { 200: respuesta("Usuarios", objeto({ usuarios: { type: "array", items: ref("Usuario") }, navegacion: ref("Navegacion") })),
          ...comunes } },
    },
    "/admin/usuarios/{usuarioId}": {
      get: { ...admin("Administración de cuentas"), operationId: "adm01ConsultarUsuario", summary: "N7 · Detalle de una cuenta",
        parameters: [ruta("usuarioId")], responses: { 200: respuesta("Cuenta", ref("UsuarioDetalle")), 404: error("Cuenta inexistente."),
          ...comunes } },
    },
    "/admin/usuarios/{usuarioId}/estado": {
      patch: { ...admin("Administración de cuentas"), operationId: "adm01CambiarEstadoUsuario", summary: "N8 · Suspender o reactivar",
        description: "Suspender revoca todas las sesiones y bloquea el inicio de sesión; conserva Reservas, pagos, saldos y "
          + "titularidades y no suspende los establecimientos. Nunca sobre administradores ni sobre la propia cuenta (403). "
          + "Con retenciones vigentes o pagos en proceso o inciertos se rechaza temporalmente (`operaciones_en_curso`).",
        parameters: [ruta("usuarioId"), origen], requestBody: { required: true, content: { "application/json": { schema: ref("CambioEstado") } } },
        responses: { 200: respuesta("Cuenta actualizada", ref("Usuario")), 404: error("Cuenta inexistente."),
          409: respuesta("`conflicto_estado` u `operaciones_en_curso`.", ref("Error")), ...comunes, ...escritura } },
    },
    "/admin/resumen": {
      get: { ...admin("Administración de cuentas"), operationId: "adm01ResumenAdministrativo", summary: "N9 · Resumen administrativo",
        responses: { 200: respuesta("Resumen", ref("Resumen")), ...comunes } },
    },
    "/admin/establecimientos/{establecimientoId}/estado-administrativo": {
      patch: { ...admin("Administración de establecimientos"), operationId: "adm01EstadoAdministrativoEstablecimiento",
        summary: "N10 · Suspender o reactivar un establecimiento",
        description: "Reversible, con motivo y trazabilidad; independiente del estado de publicación. Suspendido: fuera del catálogo "
          + "y la ficha públicos y sin nuevas operaciones comerciales; las Reservas confirmadas se conservan. Con retenciones "
          + "vigentes o pagos en proceso o inciertos se rechaza temporalmente; nunca cancela pagos ni libera retenciones.",
        parameters: [ruta("establecimientoId"), origen],
        requestBody: { required: true, content: { "application/json": { schema: ref("CambioEstadoEstablecimiento") } } },
        responses: { 200: respuesta("Estado administrativo aplicado", objeto({ establecimientoId: id,
          estadoAdministrativo: { type: "string", enum: ["activo", "suspendido"] },
          reservasConfirmadasFuturas: { type: "integer", minimum: 0, description: "Se conservan; solo informativo." } })),
        404: error("Establecimiento inexistente."),
          409: respuesta("`establecimiento_retirado`, `conflicto_estado` u `operaciones_en_curso`.", ref("Error")), ...comunes, ...escritura } },
    },
    "/admin/establecimientos/{establecimientoId}/observaciones": {
      post: { ...admin("Administración de establecimientos"), operationId: "adm01ObservarEstablecimiento",
        summary: "N11 · Observación sobre un borrador", parameters: [ruta("establecimientoId"), origen],
        requestBody: { required: true, content: { "application/json": { schema: objeto({ texto: { type: "string", minLength: 1, maxLength: 1000 } }) } } },
        responses: { 201: respuesta("Observación registrada", ref("Observacion")), 404: error("Establecimiento inexistente."),
          409: respuesta("El establecimiento no está en borrador.", ref("Error")), ...comunes, ...escritura } },
    },
  };
  const conflicto = objeto({ fecha: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, inicio: { type: "string", pattern: "^\\d{2}:\\d{2}$" },
    fin: { type: "string", pattern: "^\\d{2}:\\d{2}$" }, diaSiguiente: { type: "boolean" }, recursoId: id, recursoNombre: { type: "string" },
    tipo: { type: "string", enum: ["reserva", "retencion", "compromiso_externo", "bloqueo_operativo"] } });
  const detalleConflictos = { conflictos: { type: "array", maxItems: LIMITE_CONFLICTOS, items: ref("Conflicto") },
    totalConflictos: { type: "integer", minimum: 1 }, hayMasConflictos: { type: "boolean" } };
  const schemas = {
    ADM01Error: objeto({ error: { type: "string" }, mensaje: { type: "string" } }, ["error"], false),
    ADM01Navegacion: objeto({ limite: { type: "integer" }, desplazamiento: { type: "integer" }, hayMas: { type: "boolean" },
      siguienteDesplazamiento: { type: ["integer", "null"] }, limiteNavegacionAlcanzado: { type: "boolean" } }),
    ADM01SolicitudEntrada: objeto({ nombreComercial: { type: "string", minLength: 1, maxLength: 120 },
      distrito: { type: "string", enum: [...DISTRITOS_SOLICITUD] },
      telefono: { type: "string", description: "E.164; se admiten espacios, guiones y paréntesis.", example: "+51 966 123 456" },
      mensaje: { type: ["string", "null"], maxLength: 500 } }, ["nombreComercial", "distrito", "telefono"]),
    ADM01Solicitud: objeto({ solicitudId: id, estado: { type: "string", enum: [...ESTADOS_SOLICITUD] }, nombreComercial: { type: "string" },
      distrito: { type: "string", enum: [...DISTRITOS_SOLICITUD] }, telefono: { type: "string", pattern: "^\\+[1-9][0-9]{7,14}$" },
      mensaje: { type: "string" }, creadaEn: fechaUtc, decididaEn: fechaUtc, motivo },
    ["solicitudId", "estado", "nombreComercial", "distrito", "telefono", "creadaEn"]),
    ADM01SolicitudAdmin: { allOf: [ref("Solicitud"), { type: "object", properties: {
      solicitante: objeto({ usuarioId: id, correo: { type: "string", format: "email" }, estado: { type: "string", enum: [...ESTADOS_CUENTA] } }),
      decididaPor: objeto({ correo: { type: "string", format: "email" } }) }, required: ["solicitante"] }] },
    ADM01Decision: { oneOf: [
      objeto({ estadoEsperado: { type: "string", enum: ["pendiente"] }, estado: { type: "string", enum: ["aprobada"] } }),
      objeto({ estadoEsperado: { type: "string", enum: ["pendiente"] }, estado: { type: "string", enum: ["rechazada"] }, motivo }),
    ] },
    ADM01Usuario: objeto({ usuarioId: id, correo: { type: "string", format: "email" },
      roles: { type: "array", items: { type: "string", enum: [...ROLES] } }, estado: { type: "string", enum: [...ESTADOS_CUENTA] },
      creadaEn: fechaUtc, establecimientosTitular: { type: "integer", minimum: 0 }, solicitudPendiente: { type: "boolean" } }),
    ADM01UsuarioDetalle: { allOf: [ref("Usuario"), { type: "object", properties: {
      solicitudes: { type: "array", maxItems: 5, items: ref("Solicitud") },
      eventos: { type: "array", items: { type: "object" } }, establecimientos: { type: "array", items: { type: "object" } } },
    required: ["solicitudes", "eventos", "establecimientos"] }] },
    ADM01CambioEstado: objeto({ estadoEsperado: { type: "string", enum: [...ESTADOS_CUENTA] },
      estado: { type: "string", enum: [...ESTADOS_CUENTA] }, motivo }),
    ADM01Resumen: { type: "object", required: ["consultadoEn", "acreditacionTecnica"], properties: { consultadoEn: fechaUtc,
      acreditacionTecnica: objeto({ estado: { type: "string", enum: ["vigente", "ausente", "vencida", "invalidada"] }, venceEn: fechaUtc }, ["estado"]) },
    additionalProperties: { type: "integer", minimum: 0 } },
    ADM01CambioEstadoEstablecimiento: objeto({ estadoEsperado: { type: "string", enum: ["activo", "suspendido"] },
      estado: { type: "string", enum: ["activo", "suspendido"] }, motivo }),
    ADM01EstadoAdministrativo: objeto({ estado: { type: "string", enum: ["activo", "suspendido"] }, motivo, desde: fechaUtc }, ["estado"]),
    ADM01Observacion: objeto({ observacionId: id, texto: { type: "string" }, creadaEn: fechaUtc,
      autor: objeto({ correo: { type: "string", format: "email" } }), estado: { type: "string", enum: ["abierta", "atendida"] } }),
    ADM01Conflicto: conflicto,
    ADM01ConflictoHorario: objeto({ error: { type: "string", enum: ["horario_incompatible"] }, mensaje: { type: "string" }, ...detalleConflictos,
      vigenciaSugerida: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } }),
    ADM01FichaAdministrativa: objeto({ estadoAdministrativo: ref("EstadoAdministrativo"),
      observaciones: { type: "array", items: ref("Observacion") }, observacionAbierta: { type: "boolean" },
      titular: objeto({ usuarioId: id, correo: { type: "string", format: "email" }, estado: { type: "string", enum: [...ESTADOS_CUENTA] } },
        ["correo"]) }, [], false),
  };
  return { basePath: "/api/v1", paths, schemas };
}

/** Descripción de los cambios aprobados sobre operaciones existentes (E1..E6), sin alterar su forma histórica. */
export const AMPLIACIONES_ADM01: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>> = {
  "/api/v1/admin/establecimientos": { get: { cambio: "E1 · Filtros adicionales y resumen administrativo por elemento.",
    parametrosAdicionales: ["estadoAdministrativo=activo|suspendido", "observacion=abierta", "q", "distrito", "ubicacion", "estado"],
    esquemaElemento: ref("FichaAdministrativa") } },
  "/api/v1/admin/establecimientos/{establecimientoId}": { get: { cambio: "E2 · Titular, estado administrativo y observaciones.",
    esquemaAdicional: ref("FichaAdministrativa") } },
  "/api/v1/propietario/establecimientos/{establecimientoId}": {
    get: { cambio: "E3 · GET: estado administrativo (con motivo) y observaciones del administrador.", esquemaAdicional: ref("FichaAdministrativa") },
    patch: { cambio: "E3 · PATCH (D-12): publicada, solo nombre, descripción y referencia; dirección, distrito, coordenadas, titularidad y "
      + "contacto (salvo revocación) responden 409. Se registra actor, fecha y valores anteriores; no afecta Reservas." } },
  "/api/v1/admin/establecimientos/{establecimientoId}/estado-publicacion": { patch: {
    cambio: "E4 · 409 `establecimiento_suspendido` con suspensión administrativa vigente; publicar cierra las observaciones abiertas." } },
  "/api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas": {
    get: { cambio: "E5 · D-08: `salidasProgramadas[]` y `fueraDeDistribucion` por cancha." },
    post: { cambio: "E5 · D-08: `separaciones[]` (máx. 10) y `retiros[]` (máx. 20); combinación de independientes existentes; "
      + "`409 ocupacion_incompatible` con conflictos y `vigenciaSugerida` (AAAA-MM-DDTHH:MM:SS, Lima); resultado con "
      + "`retirados[]` y `separados[]`.", esquemaConflicto: ref("Conflicto") } },
  "/api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion": { put: {
    cambio: "E6 · D-06: cambios compatibles con todos los compromisos desde mañana; si no, 409 `horario_incompatible` sin escrituras.",
    esquemaConflicto: ref("ConflictoHorario") } },
};
