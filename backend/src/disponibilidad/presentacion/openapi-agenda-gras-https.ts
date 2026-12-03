import { ESTADOS_DISPONIBILIDAD_GRAS, MAX_BLOQUES_GRAS_DIA,
  MOTIVOS_CONFIGURACION_GRAS } from "../aplicacion/consultar-agenda-gras-https.js";
import { ERRORES_AGENDA_GRAS, RUTA_AGENDA_GRAS } from "./http-agenda-gras-https.js";

const literal = (valor: string) => ({ type: "string", const: valor });
const cerrado = (properties: Record<string, unknown>) => ({
  type: "object", additionalProperties: false, properties, required: Object.keys(properties),
});
const ref = (nombre: string) => ({ $ref: "#/components/schemas/AgendaGras" + nombre });
const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const fecha = { type: "string", format: "date" };
const hora = { type: "string", pattern: "^(?:[01][0-9]|2[0-3]):00$" };
const base = {
  establecimientoId: id, recursoId: id, fecha, referenciaTemporal: literal("America/Lima"),
  consultadaEn: { type: "string", format: "date-time", pattern: "Z$" },
};
const bloque = cerrado({
  bloqueId: { type: "string", pattern: "^g1\\.[A-Za-z0-9_-]{1,64}\\.\\d{4}-\\d{2}-\\d{2}\\.(?:[01][0-9]|2[0-3])$" },
  inicio: ref("Extremo"), fin: ref("Extremo"),
  estadoDisponibilidad: {
    type: "string", enum: ESTADOS_DISPONIBILIDAD_GRAS,
    description: "La composición inicial emite indeterminado. Libre, reservado, bloqueado e impedido se reservan para futuras fuentes ratificadas.",
  },
});
const bloques = (minItems: number, maxItems: number) => ({
  type: "array", items: ref("Bloque"), minItems, maxItems,
});
const cabeceras = { "Cache-Control": { required: true, schema: literal("no-store") } };

function error(estado: keyof typeof ERRORES_AGENDA_GRAS) {
  const ejemplo = ERRORES_AGENDA_GRAS[estado];
  return {
    description: estado === 405 ? "Método excluido. HEAD carece de cuerpo." : ejemplo.mensaje,
    headers: { ...cabeceras, ...(estado === 405 ? { Allow: { required: true, schema: literal("GET") } } : {}) },
    content: { "application/json": {
      schema: cerrado({ error: literal(ejemplo.error), mensaje: { type: "string" } }), example: ejemplo,
    } },
  };
}

const muestra = {
  establecimientoId: "cancha-centro", recursoId: "gras-01", fecha: "2026-12-07", referenciaTemporal: "America/Lima",
  consultadaEn: "2026-12-03T22:00:00.000Z",
};
function ejemploBloque(hh: number) {
  const inicio = String(hh).padStart(2, "0");
  const fin = String((hh + 1) % 24).padStart(2, "0");
  return {
    bloqueId: ["g1", muestra.recursoId, muestra.fecha, inicio].join("."),
    inicio: { fecha: muestra.fecha, hora: inicio + ":00" },
    fin: { fecha: hh === 23 ? "2026-12-08" : muestra.fecha, hora: fin + ":00" },
    estadoDisponibilidad: "indeterminado",
  };
}

export function openapiAgendaGrasHttps() {
  return {
    paths: {
      [RUTA_AGENDA_GRAS]: { get: {
        tags: ["Agenda pública de gras"], operationId: "consultarAgendaPublicaGras", security: [],
        summary: "Consultar la jornada de una cancha publicada por fecha",
        description: "Una única fecha civil YYYY-MM-DD, sin parámetros ajenos ni cuerpo. Incluye toda la programación aplicable. La consulta no reserva ni retiene.",
        parameters: [
          { name: "recursoId", in: "path", required: true, schema: id, example: muestra.recursoId },
          { name: "fecha", in: "query", required: true, schema: fecha, example: muestra.fecha },
        ],
        responses: {
          200: { description: "Jornada configurada, cerrada o indeterminada.", headers: cabeceras,
            content: { "application/json": { schema: ref("Respuesta"), examples: {
              jornadaCompleta: { value: { ...muestra, estadoConfiguracion: "generada",
                bloques: Array.from({ length: 16 }, (_, i) => ejemploBloque(i + 7)) } },
              cerrada: { value: { ...muestra, estadoConfiguracion: "cerrada", bloques: [] } },
              horarioAusente: { value: { ...muestra, estadoConfiguracion: "indeterminada",
                motivoConfiguracion: "horario_ausente", bloques: [] } },
              procedenciaInsuficiente: { value: { ...muestra, estadoConfiguracion: "indeterminada",
                motivoConfiguracion: "procedencia_no_acreditada", bloques: [] } },
              cruceMedianoche: { value: { ...muestra, estadoConfiguracion: "generada",
                bloques: [ejemploBloque(22), ejemploBloque(23)] } },
            } } } },
          400: error(400), 404: error(404), 405: error(405), 503: error(503),
        },
      } },
    },
    schemas: {
      AgendaGrasRespuesta: { oneOf: [
        cerrado({ ...base, estadoConfiguracion: literal("generada"), bloques: bloques(1, MAX_BLOQUES_GRAS_DIA) }),
        cerrado({ ...base, estadoConfiguracion: literal("cerrada"), bloques: bloques(0, 0) }),
        cerrado({ ...base, estadoConfiguracion: literal("indeterminada"), bloques: bloques(0, 0),
          motivoConfiguracion: { type: "string", enum: MOTIVOS_CONFIGURACION_GRAS } }),
      ] },
      AgendaGrasBloque: bloque,
      AgendaGrasExtremo: cerrado({ fecha, hora }),
    },
  };
}
