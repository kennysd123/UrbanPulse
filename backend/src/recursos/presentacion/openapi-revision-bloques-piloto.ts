import { ERRORES_REVISION_BLOQUES } from "./controlador-revision-bloques-piloto.js";

const texto = { type: "string" } as const;
const fecha = { ...texto, format: "date", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" };
const hora = { ...texto, pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" };
const cerrado = (properties: Record<string, unknown>) =>
  ({ type: "object", required: Object.keys(properties), additionalProperties: false, properties });
const extremo = cerrado({ fecha, hora });
const base = {
  establecimientoId: "demo-est-cancha-01", recursoId: "demo-rec-cancha-01-a", fecha: "2026-12-10",
  referenciaTemporal: "America/Lima",
};
const ejemploExtremo = (hora: string, fecha = base.fecha) => ({ fecha, hora });
const ejemplo = {
  fecha: base.fecha, revisionEsperada: "r1",
  bloques: [
    { inicio: ejemploExtremo("00:00"), fin: ejemploExtremo("00:30") },
    { inicio: ejemploExtremo("19:00"), fin: ejemploExtremo("20:30") },
    { inicio: ejemploExtremo("23:00"), fin: ejemploExtremo("01:00", "2026-12-11") },
  ],
};
const contenido = <T>(schema: unknown, example: T) => ({ "application/json": { schema, example } });
function exito(cambioAplicado: boolean) {
  return {
    description: cambioAplicado ? "Nueva revisión registrada." : "El conjunto coincide con el vigente.",
    content: contenido(cerrado({
      establecimientoId: texto, recursoId: texto, fecha, revisionConfiguracion: texto,
      referenciaTemporal: { ...texto, enum: ["America/Lima"] },
      cambioAplicado: { type: "boolean", enum: [cambioAplicado] },
    }), { ...base, revisionConfiguracion: cambioAplicado ? "rf09d-revision-ejemplo" : "r1", cambioAplicado }),
  };
}
function error(status: number, description: string) {
  const variantes = Object.values(ERRORES_REVISION_BLOQUES).filter(([codigo]) => codigo === status);
  return {
    description,
    ...(status === 401 ? { headers: { "WWW-Authenticate": { schema: { ...texto, enum: ["Bearer"] } } } } : {}),
    ...(status === 405 ? { headers: { Allow: { schema: { ...texto, enum: ["POST"] } } } } : {}),
    content: { "application/json": {
      schema: cerrado({ error: { ...texto, enum: variantes.map(([, id]) => id) }, mensaje: texto }),
      examples: Object.fromEntries(variantes.map(([, error, mensaje]) => [error, { value: { error, mensaje } }])),
    } },
  };
}

export const operacionRevisionBloquesPiloto = {
  operationId: "registrarRevisionBloquesCanchaDemo",
  tags: ["Configuración temporal"],
  summary: "Registrar una revisión protegida de bloques de cancha",
  description: "Piloto sintético privado. Enviar todos los bloques de la fecha. Los extremos civiles usan America/Lima y pueden cruzar medianoche. Consultar el GET privado tras 201 o 409 revision_desactualizada. La escritura no acredita disponibilidad.",
  security: [{ bearerPropietarioDemo: [] }],
  parameters: ["establecimientoId", "recursoId"].map(name => ({ name, in: "path", required: true, schema: texto })),
  requestBody: {
    required: true,
    content: contenido(cerrado({
      fecha, revisionEsperada: { ...texto, minLength: 1 },
      bloques: { type: "array", minItems: 1, uniqueItems: true, items: cerrado({ inicio: extremo, fin: extremo }) },
    }), ejemplo),
  },
  responses: {
    200: exito(false), 201: exito(true),
    400: error(400, "Petición inválida."), 401: error(401, "Credencial inválida."),
    403: error(403, "Rol distinto de propietario."), 404: error(404, "Par inexistente o ajeno."),
    405: error(405, "Método no admitido."), 409: error(409, "Una guarda impide el cambio."),
    503: error(503, "Fallo de lectura o escritura."),
  },
};
