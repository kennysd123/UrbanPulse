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
export function crearOpenApiDemo(conLectura: boolean, conColeccion = false) {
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
  if (conColeccion) paths["/api/v1/demo/solicitudes-evento"] = { get: operacionColeccion() };
  return {
    openapi: "3.0.3",
    info: { title: "UrbanPulse — API de demostración", version: "0.0.0",
      description: "Demo local. Try it out ejecuta operaciones reales sobre la base de demostración. Registrar una solicitud no confirma una reserva. Esta documentación no aprueba el stack definitivo ni nuevas funciones de negocio." },
    servers: [{ url: "/", description: "Servidor local actual" }], paths,
    components: { schemas: {
      ...(conColeccion ? esquemasColeccion() : {}),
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

function esquemasColeccion() {
  return {
    NavegacionColeccion: {
      type: "object", additionalProperties: false,
      required: ["limite", "desplazamiento", "hayMas", "siguienteDesplazamiento", "limiteNavegacionAlcanzado"],
      properties: {
        limite: { type: "integer", minimum: 1, maximum: 50 },
        desplazamiento: { type: "integer", minimum: 0, maximum: 10000 },
        hayMas: { type: "boolean", description: "Había una fila adicional al realizar esta lectura; no garantiza una página futura." },
        siguienteDesplazamiento: { type: "integer", minimum: 0, maximum: 10000, nullable: true },
        limiteNavegacionAlcanzado: { type: "boolean", description: "Hay más filas, pero el siguiente desplazamiento superaría 10000. No significa fin de colección." },
      },
    },
    ColeccionSolicitudesEvento: {
      type: "object", additionalProperties: false, required: ["estado", "solicitudes", "navegacion"],
      properties: {
        estado: { type: "string", enum: ["consultada"] },
        solicitudes: { type: "array", maxItems: 50, items: ref("SolicitudEvento") },
        navegacion: ref("NavegacionColeccion"),
      },
    },
  };
}

function operacionColeccion() {
  const cabeceras = {
    "Cache-Control": { schema: { type: "string", enum: ["no-store"] } },
    "Content-Length": { description: "Longitud del JSON en bytes UTF-8; HEAD no transmite cuerpo.", schema: { type: "integer", minimum: 0 } },
  };
  const ejemplo = (solicitudes: unknown[], desplazamiento = 0, hayMas = false) => ({
    estado: "consultada", solicitudes,
    navegacion: { limite: 20, desplazamiento, hayMas, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: hayMas && desplazamiento + 20 > 10000 },
  });
  const respuestaError = (description: string, codigo: string, mensaje: string) => ({
    description, headers: cabeceras, content: json(ref("Error"), { error: codigo, mensaje }),
  });
  return {
    operationId: "consultarColeccionSolicitudesEvento", tags: ["Solicitudes de evento"],
    summary: "Consultar una colección paginada de solicitudes iniciales",
    description: "Demostración local en 127.0.0.1, exclusivamente con datos sintéticos y sin identidad o autorización real. Orden técnico solicitud_id COLLATE BINARY ASC, no cronológico. Sin instantánea entre páginas: inserciones pueden repetir u omitir elementos durante el recorrido. Solo admite limite y desplazamiento, una vez cada uno, en decimal canónico: sin signos, espacios, ceros iniciales, porcentajes codificados ni +. Rechaza parámetros desconocidos, duplicados o vacíos. No admite cuerpo declarado, fragmentos literales ni destinos absolutos. No consulta disponibilidad ni confirma reservas o pagos. Métodos distintos de GET reciben 405; HEAD no transmite cuerpo.",
    parameters: [
      { name: "limite", in: "query", required: false, description: "Máximo de solicitudes por página; decimal canónico de 1 a 50.", schema: { type: "integer", default: 20, minimum: 1, maximum: 50 }, example: 20 },
      { name: "desplazamiento", in: "query", required: false, description: "Posición inicial de lectura; decimal canónico de 0 a 10000.", schema: { type: "integer", default: 0, minimum: 0, maximum: 10000 }, example: 0 },
    ],
    responses: {
      "200": { description: "Colección consultada, incluso vacía. Content-Type: application/json; charset=utf-8.", headers: cabeceras, content: {
        "application/json": { schema: ref("ColeccionSolicitudesEvento"), examples: {
          vacia: { value: ejemplo([]) },
          conDatos: { value: ejemplo([ejemploSolicitud]) },
          limiteNavegacion: { value: ejemplo(Array.from({ length: 20 }, (_, i) => ({ ...ejemploSolicitud, solicitudId: `demo-tope-${String(i).padStart(2, "0")}` })), 10000, true) },
        } },
      } },
      "400": { description: "Parámetros o petición inválidos. Si se declara cuerpo, se cierra la conexión sin esperar su recepción completa.", headers: {
        ...cabeceras, Connection: { description: "close cuando se rechaza cuerpo declarado.", schema: { type: "string", enum: ["close"] } },
      }, content: { "application/json": { schema: ref("Error"), examples: {
        parametros: { value: { error: "parametros_invalidos", mensaje: "Solo se admiten limite entre 1 y 50 y desplazamiento entre 0 y 10000, sin repeticiones." } },
        peticion: { value: { error: "peticion_invalida", mensaje: "La consulta de colección no admite cuerpo ni fragmento y requiere una ruta de origen válida." } },
      } } } },
      "405": { ...respuestaError("Método distinto de GET sobre esta ruta; HEAD devuelve cabeceras sin cuerpo.", "metodo_no_permitido", "La consulta de colección solo admite GET."), headers: { ...cabeceras, Allow: { schema: { type: "string", enum: ["GET"] } } } },
      "503": respuestaError("Fallo de lectura; no se presenta una colección vacía ni parcial.", "lectura_no_acreditada", "No se pudo completar la lectura de la colección en el almacenamiento local."),
      "500": respuestaError("Fallo inesperado fuera del contrato de lectura.", "error_interno", "Ocurrió un error inesperado al procesar la consulta de colección."),
    },
  };
}
