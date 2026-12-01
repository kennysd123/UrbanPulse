import { PATRON_FECHA_PUBLICA } from "../../disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import {
  ERRORES_CONFIGURACION_TEMPORAL, RUTA_BLOQUES_PROPIOS, RUTA_HORARIOS_ATENCION,
} from "./controlador-configuracion-temporal-demo.js";

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const texto = { type: "string" };
const identificador = { ...texto, minLength: 1 };
const fecha = { ...texto, pattern: PATRON_FECHA_PUBLICA, description: "Fecha gregoriana válida, con año de 0001 a 9999." };
const hora = { ...texto, pattern: "^(?:[01][0-9]|2[0-3]):[0-5][0-9]$" };
const literal = (valor: string) => ({ ...texto, enum: [valor] });
const cerrado = (properties: Record<string, unknown>) => ({
  type: "object", required: Object.keys(properties), additionalProperties: false, properties,
});
const extremo = cerrado({ fecha, hora });
const bloque = cerrado({ bloqueId: identificador, inicio: extremo, fin: extremo });
const contextoBloques = { establecimientoId: identificador, recursoId: identificador, fecha, referenciaTemporal: literal("America/Lima") };
const bloques = { type: "array", items: bloque };

export const esquemasConfiguracionTemporal = {
  HorariosAtencionPropietarioDemo: cerrado({
    establecimientoId: identificador,
    horariosAtencion: { type: "array", items: cerrado({ dias: texto, horaApertura: texto, horaCierre: texto }) },
  }),
  BloquesPropietarioDemo: {
    oneOf: [
      cerrado({
        ...contextoBloques, estadoConfiguracion: literal("registrada"), revisionConfiguracion: identificador, bloques,
      }),
      cerrado({
        ...contextoBloques, estadoConfiguracion: literal("indeterminada"),
        motivo: { ...texto, enum: ["configuracion_ausente", "revisiones_multiples"] },
        bloques: { ...bloques, maxItems: 0 },
      }),
    ],
  },
};

const establecimientoId = "demo-est-cancha-01";
const recursoId = "demo-rec-cancha-01-a";
const contexto = { establecimientoId, recursoId, referenciaTemporal: "America/Lima" };
const registrada = { ...contexto, estadoConfiguracion: "registrada", revisionConfiguracion: "r1" };
const indeterminada = { ...contexto, estadoConfiguracion: "indeterminada", bloques: [] };
const noStore = { "Cache-Control": { required: true, schema: literal("no-store") } };
const base = { tags: ["Configuración temporal del propietario"], security: [{ bearerPropietarioDemo: [] }] };
const idEstablecimiento = { name: "establecimientoId", in: "path", required: true, schema: identificador, example: establecimientoId };

function errores(conModalidad: boolean) {
  return Object.fromEntries(Object.values(ERRORES_CONFIGURACION_TEMPORAL)
    .filter(([estado]) => conModalidad || estado !== 409)
    .map(([estado, error, mensaje]) => [String(estado), {
      description: mensaje,
      headers: {
        ...noStore,
        ...(estado === 401 ? { "WWW-Authenticate": { required: true, schema: literal("Bearer") } } : {}),
        ...(estado === 405 ? { Allow: { required: true, schema: literal("GET") } } : {}),
      },
      content: { "application/json": {
        schema: cerrado({ error: literal(error), mensaje: texto }), example: { error, mensaje },
      } },
    }]));
}

export const rutasConfiguracionTemporal = {
  [RUTA_HORARIOS_ATENCION]: { get: {
    ...base, operationId: "consultarHorariosAtencionPropietarioDemo", summary: "Consultar horarios comerciales propios",
    description: "Horario informativo del establecimiento, en el orden registrado. Consulta sin cuerpo ni query.",
    parameters: [idEstablecimiento],
    responses: {
      ...errores(false),
      "200": { description: "Horario comercial registrado o lista vacía.", headers: noStore, content: { "application/json": {
        schema: ref("HorariosAtencionPropietarioDemo"),
        examples: {
          informado: { value: { establecimientoId, horariosAtencion: [{ dias: "Lunes a Domingo", horaApertura: "07:00", horaCierre: "23:00" }] } },
          vacio: { value: { establecimientoId, horariosAtencion: [] } },
        },
      } } },
    },
  } },
  [RUTA_BLOQUES_PROPIOS]: { get: {
    ...base, operationId: "consultarBloquesPropietarioDemo", summary: "Consultar bloques registrados de una cancha propia",
    description: "Consulta de solo lectura y sin cuerpo por fecha civil de inicio en America/Lima. La revisión registrada no acredita disponibilidad.",
    parameters: [
      idEstablecimiento,
      { name: "recursoId", in: "path", required: true, schema: identificador, example: recursoId },
      { name: "fecha", in: "query", required: true, schema: fecha, example: "2028-02-29" },
    ],
    responses: {
      ...errores(true),
      "200": { description: "Configuración registrada o indeterminada.", headers: noStore, content: { "application/json": {
        schema: ref("BloquesPropietarioDemo"),
        examples: {
          cruceMedianoche: { value: { ...registrada, fecha: "2028-02-29", bloques: [{
            bloqueId: "interno-noche", inicio: { fecha: "2028-02-29", hora: "23:00" }, fin: { fecha: "2028-03-01", hora: "01:00" },
          }] } },
          registradaVacia: { value: { ...registrada, fecha: "2028-03-01", bloques: [] } },
          configuracionAusente: { value: { ...indeterminada, fecha: "2028-03-02", motivo: "configuracion_ausente" } },
          revisionesMultiples: { value: { ...indeterminada, fecha: "2028-03-03", motivo: "revisiones_multiples" } },
        },
      } } },
    },
  } },
};
