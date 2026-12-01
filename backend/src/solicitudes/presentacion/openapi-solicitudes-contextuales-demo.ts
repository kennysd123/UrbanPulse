import {
  ERRORES_SOLICITUDES_CONTEXTUALES, RUTA_ALTA_CONTEXTUAL, RUTA_BANDEJA_PROPIETARIO,
} from "./controlador-solicitudes-contextuales-demo.js";

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const cerrado = (properties: Record<string, unknown>) => ({
  type: "object", additionalProperties: false, required: Object.keys(properties), properties,
});
const id = { type: "string", minLength: 1, pattern: "\\S" };
const entrada = {
  solicitudId: id, establecimientoId: id, unidadId: id,
  fechaEvento: cerrado({
    anio: { type: "integer", minimum: 1, maximum: 9999 },
    mes: { type: "integer", minimum: 1, maximum: 12 },
    dia: { type: "integer", minimum: 1, maximum: 31 },
  }),
  cantidadPersonas: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
  serviciosSolicitados: { type: "array", items: id },
};
const solicitud = ref("SolicitudContextualDemo");
const estado = { type: "string", enum: ["registrada"] };
const ejemplo = {
  solicitudId: "evento-contextual-demo", establecimientoId: "demo-est-salon-01",
  unidadId: "demo-rec-salon-01-a", fechaEvento: { anio: 2028, mes: 2, dia: 29 },
  cantidadPersonas: 12, serviciosSolicitados: ["Decoración"],
};
const ejemploSolicitud = { ...ejemplo, modalidad: "salon", estado: "registrada" };
export const esquemasSolicitudesContextuales = {
  EntradaSolicitudContextualDemo: cerrado(entrada),
  SolicitudContextualDemo: cerrado({ ...entrada, modalidad: { type: "string", enum: ["salon", "recreo"] }, estado }),
  RegistroSolicitudContextualDemo: cerrado({ estado, solicitud }),
  BandejaSolicitudesContextualesDemo: cerrado({
    solicitudes: { type: "array", items: solicitud },
    navegacion: ref("NavegacionColeccion"),
  }),
};

const noStore = { "Cache-Control": { required: true, schema: { type: "string", enum: ["no-store"] } } };
const json = (schema: unknown, example: unknown) => ({ "application/json": { schema, example } });
const seguridad = [{ bearerSolicitudesDemo: [] }];
type ErrorContextual = keyof typeof ERRORES_SOLICITUDES_CONTEXTUALES;

function errores(metodo: "GET" | "POST", extras: readonly ErrorContextual[] = []) {
  const comunes: ErrorContextual[] = [
    "entrada-invalida", "sin-credencial", "prohibida", "metodo-no-permitido", "error-interno", "fallo-tecnico",
  ];
  return Object.fromEntries([...comunes, ...extras].map(estadoError => {
    const [codigo, error, mensaje] = ERRORES_SOLICITUDES_CONTEXTUALES[estadoError];
    return [String(codigo), {
      description: mensaje,
      headers: {
        ...noStore,
        ...(codigo === 405 ? { Allow: { required: true, schema: { type: "string", enum: [metodo] } } } : {}),
        ...(codigo === 401 ? { "WWW-Authenticate": { required: true, schema: { type: "string", enum: ["Bearer"] } } } : {}),
      },
      content: json(cerrado({ error: { type: "string", enum: [error] }, mensaje: { type: "string" } }), { error, mensaje }),
    }];
  }));
}
export const rutasSolicitudesContextuales = {
  [RUTA_ALTA_CONTEXTUAL]: { post: {
    operationId: "registrarSolicitudContextualDemo",
    tags: ["Solicitudes de evento"],
    summary: "Registrar una solicitud inicial sobre una unidad publicada",
    description: "Requiere bearer de cliente. La identidad y la modalidad las determina el backend.",
    security: seguridad,
    requestBody: { required: true, content: json(ref("EntradaSolicitudContextualDemo"), ejemplo) },
    responses: {
      "201": { description: "Solicitud inicial registrada.", headers: noStore,
        content: json(ref("RegistroSolicitudContextualDemo"), { estado: "registrada", solicitud: ejemploSolicitud }) },
      ...errores("POST", ["unidad-no-encontrada", "id-duplicado"]),
    },
  } },
  [RUTA_BANDEJA_PROPIETARIO]: { get: {
    operationId: "consultarBandejaSolicitudesPropietarioDemo",
    tags: ["Solicitudes de evento"],
    summary: "Consultar solicitudes iniciales de establecimientos propios",
    description: "Requiere bearer de propietario. El backend comprueba titularidad y omite datos privados.",
    security: seguridad,
    parameters: [
      { name: "limite", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
      { name: "desplazamiento", in: "query", required: false, schema: { type: "integer", minimum: 0, maximum: 10000, default: 0 } },
    ],
    responses: {
      "200": { description: "Bandeja de solicitudes propias.", headers: noStore,
        content: json(ref("BandejaSolicitudesContextualesDemo"), {
          solicitudes: [ejemploSolicitud],
          navegacion: { limite: 20, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false },
        }) },
      ...errores("GET"),
    },
  } },
};
