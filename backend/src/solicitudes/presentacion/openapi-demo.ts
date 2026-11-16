import { RUTA_SOLICITUDES_EVENTO } from "./controlador-solicitud-evento.js";

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const identificador = { type: "string", minLength: 1, pattern: "\\S" };
export const ejemploSolicitud = {
  solicitudId: "swagger-evento-001", clienteId: "cliente-demo", unidadId: "ambiente-demo",
  modalidad: "salon", fechaEvento: { anio: 2027, mes: 1, dia: 20 },
  cantidadPersonas: 30, serviciosSolicitados: [],
};
const ejemploCompleto = {
  ...ejemploSolicitud, solicitudId: "swagger-evento-002", modalidad: "recreo",
  horaInicio: { hora: 18, minuto: 0 }, horaFin: { hora: 22, minuto: 0 },
  fechaFin: { anio: 2027, mes: 1, dia: 20 },
};
const json = (schema: unknown, example?: unknown) => ({
  "application/json": { schema, ...(example === undefined ? {} : { example }) },
});
const error = (description: string, codigo: string) => ({
  description, content: json(ref("Error"), { error: codigo, mensaje: description }),
});
const respuesta = (estado: string) => ({
  type: "object", required: ["estado", "solicitud"],
  properties: { estado: { type: "string", enum: [estado] }, solicitud: ref("SolicitudEvento") },
});

/** Describe la demo observada; no introduce contratos de negocio adicionales. */
export function crearOpenApiDemo(conLectura: boolean) {
  const paths: Record<string, unknown> = {
    [RUTA_SOLICITUDES_EVENTO]: {
      post: {
        operationId: "registrarSolicitudEvento", tags: ["Solicitudes de evento"],
        summary: "Registrar una solicitud inicial",
        description: "Escribe en la base local. No confirma una reserva, retiene disponibilidad ni procesa pagos. Cambie solicitudId para cada registro. Límite del cuerpo: 65536 bytes.",
        requestBody: { required: true, content: {
          "application/json": { schema: ref("SolicitudEvento"), examples: {
            sinHorario: { summary: "Solicitud sin horario", value: ejemploSolicitud },
            conHorario: { summary: "Solicitud con horario", value: ejemploCompleto },
          } },
        } },
        responses: {
          "201": { description: "Solicitud registrada", headers: {
            Location: { description: "Ruta de la solicitud con identificador codificado", schema: { type: "string" } },
          }, content: json(respuesta("registrada"), { estado: "registrada", solicitud: ejemploSolicitud }) },
          "400": { description: "JSON inválido, cuerpo no objeto o solicitud inválida", content: {
            "application/json": { schema: { oneOf: [ref("Error"), ref("ErrorValidacion")] }, examples: {
              json: { value: { error: "json_invalido", mensaje: "El cuerpo de la petición no contiene una cadena JSON válida." } },
              objeto: { value: { error: "cuerpo_no_objeto", mensaje: "El cuerpo de la petición debe ser un objeto JSON." } },
              validacion: { value: { error: "solicitud_invalida", motivos: [{ tipo: "dato-ausente", campo: "solicitudId" }] } },
            } },
          } },
          "405": { ...error("Método no admitido en la colección", "metodo_no_permitido"), headers: { Allow: { schema: { type: "string", enum: ["POST"] } } } },
          "409": error("Identificador ya registrado", "id_duplicado"),
          "413": error("Cuerpo superior a 65536 bytes", "peticion_demasiado_grande"),
          "415": error("Se requiere Content-Type application/json", "tipo_contenido_no_soportado"),
          "500": error("Fallo interno o del despachador HTTP (error_interno o error_fatal)", "error_interno"),
          "503": error("Registro persistente no acreditado", "persistencia_no_acreditada"),
        },
      },
    },
  };
  if (conLectura) paths[`${RUTA_SOLICITUDES_EVENTO}/{solicitudId}`] = {
    get: {
      operationId: "consultarSolicitudEvento", tags: ["Solicitudes de evento"],
      summary: "Consultar una solicitud por identificador",
      description: "Lectura local sin cuerpo ni parámetros de consulta. Identificador en un único segmento correctamente codificado; no admite los identificadores punto y doble punto. No confirma reservas. Otros métodos en esta ruta reciben 404 del despachador existente.",
      parameters: [{ name: "solicitudId", in: "path", required: true, schema: identificador, example: ejemploSolicitud.solicitudId }],
      responses: {
        "200": { description: "Solicitud encontrada", headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } }, content: json(respuesta("encontrada"), { estado: "encontrada", solicitud: ejemploSolicitud }) },
        "400": error("Ruta o identificador inválido, query o cuerpo no admitido (ruta_invalida, identificador_invalido o peticion_invalida)", "ruta_invalida"),
        "404": error("Solicitud inexistente", "solicitud_no_encontrada"),
        "500": error("Fallo no recuperable en el despachador HTTP", "error_fatal"),
        "503": error("Lectura local no acreditada", "lectura_no_acreditada"),
      },
    },
  };
  return {
    openapi: "3.0.3",
    info: { title: "UrbanPulse — API de demostración", version: "0.0.0",
      description: "Demo local. Try it out ejecuta operaciones reales sobre la base de demostración. Registrar una solicitud no confirma una reserva. Esta documentación no aprueba el stack definitivo ni nuevas funciones de negocio." },
    servers: [{ url: "/", description: "Servidor local actual" }], paths,
    components: { schemas: {
      FechaCivil: { type: "object", required: ["anio", "mes", "dia"], description: "Fecha civil válida; el backend valida los días del mes y años bisiestos.", properties: {
        anio: { type: "integer", minimum: 1, maximum: 9999 }, mes: { type: "integer", minimum: 1, maximum: 12 }, dia: { type: "integer", minimum: 1, maximum: 31 },
      } },
      HoraCivil: { type: "object", required: ["hora", "minuto"], properties: {
        hora: { type: "integer", minimum: 0, maximum: 23 }, minuto: { type: "integer", minimum: 0, maximum: 59 },
      } },
      SolicitudEvento: { type: "object", required: ["solicitudId", "clienteId", "unidadId", "modalidad", "fechaEvento", "cantidadPersonas", "serviciosSolicitados"], properties: {
        solicitudId: identificador, clienteId: identificador, unidadId: identificador,
        modalidad: { type: "string", enum: ["salon", "recreo"] }, fechaEvento: ref("FechaCivil"),
        cantidadPersonas: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
        serviciosSolicitados: { type: "array", items: identificador },
        horaInicio: ref("HoraCivil"), horaFin: ref("HoraCivil"), fechaFin: ref("FechaCivil"),
      } },
      Error: { type: "object", required: ["error", "mensaje"], properties: { error: { type: "string" }, mensaje: { type: "string" } } },
      ErrorValidacion: { type: "object", required: ["error", "motivos"], properties: {
        error: { type: "string", enum: ["solicitud_invalida"] }, motivos: { type: "array", items: {
          type: "object", required: ["tipo", "campo"], properties: {
            tipo: { type: "string", enum: ["dato-ausente", "dato-invalido", "modalidad-no-admitida"] }, campo: { type: "string" },
          },
        } },
      } },
    } },
  };
}
