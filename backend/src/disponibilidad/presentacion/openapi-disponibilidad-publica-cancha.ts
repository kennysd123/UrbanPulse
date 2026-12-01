import {
  MOTIVOS_PUBLICOS, PATRON_FECHA_PUBLICA, PATRON_RECURSO_PUBLICO,
} from "../aplicacion/consultar-disponibilidad-publica-cancha.js";
import { ERRORES_DISPONIBILIDAD } from "./controlador-disponibilidad-publica-cancha.js";

const cerrado = (properties: Record<string, unknown>) => ({
  type: "object", additionalProperties: false, required: Object.keys(properties), properties,
});
const texto = { type: "string" };
const literal = (value: string) => ({ type: "string", enum: [value] });
const entero = (minimum: number, maximum?: number) => ({
  type: "integer", minimum, ...(maximum === undefined ? {} : { maximum }),
});
const identificador = { ...texto, pattern: PATRON_RECURSO_PUBLICO };
const fecha = { ...texto, format: "date", pattern: PATRON_FECHA_PUBLICA };
const falso = { type: "boolean", enum: [false] };
const motivos = { type: "array", minItems: 1, items: { ...texto, enum: MOTIVOS_PUBLICOS } };
const extremo = cerrado({
  fecha: cerrado({ anio: entero(1, 9999), mes: entero(1, 12), dia: entero(1, 31) }),
  hora: cerrado({ hora: entero(0, 23), minuto: entero(0, 59) }),
});
const extremos = { inicio: extremo, fin: extremo };
const bloque = {
  oneOf: [
    cerrado({ ...extremos, resultado: literal("compatible-segun-evidencia") }),
    cerrado({ ...extremos, resultado: literal("impedido"), motivo: literal("uso-incompatible") }),
    cerrado({ ...extremos, resultado: literal("no-determinable"), motivos }),
  ],
};
const resumen = cerrado({
  totalBloquesConfigurados: entero(0), compatiblesSegunEvidencia: entero(0),
  impedidos: entero(0), noDeterminables: entero(0),
});
const base = {
  estado: literal("consultada"), naturalezaEvidencia: literal("sintetica"),
  recursoId: identificador, establecimientoId: texto, fecha,
  referenciaTemporal: literal("America/Lima"), garantiaReserva: falso, retencionCreada: falso,
};

export const esquemasDisponibilidadCancha = {
  DisponibilidadPublicaCancha: {
    oneOf: [
      cerrado({
        ...base, estadoConfiguracion: literal("acreditada"), revisionConfiguracion: texto,
        resumen, bloques: { type: "array", items: bloque },
      }),
      cerrado({
        ...base, estadoConfiguracion: literal("no-determinable"), motivosNoDeterminable: motivos,
        resumen, bloques: { type: "array", maxItems: 0, items: bloque },
      }),
    ],
  },
};

const recursoId = "demo-rec-cancha-01-a";
const contexto = {
  estado: "consultada", naturalezaEvidencia: "sintetica", recursoId,
  establecimientoId: "demo-est-cancha-01", referenciaTemporal: "America/Lima",
  garantiaReserva: false, retencionCreada: false,
};
const cero = { totalBloquesConfigurados: 0, compatiblesSegunEvidencia: 0, impedidos: 0, noDeterminables: 0 };
const acreditada = { ...contexto, estadoConfiguracion: "acreditada", revisionConfiguracion: "r1" };
const punto = (hora: number, dia = 29, mes = 2) => ({ fecha: { anio: 2028, mes, dia }, hora: { hora, minuto: 0 } });
const ejemplos = {
  conBloques: { summary: "Bloques con impedimento o evidencia espacial insuficiente", value: {
    ...acreditada, fecha: "2028-02-29",
    resumen: { ...cero, totalBloquesConfigurados: 3, impedidos: 1, noDeterminables: 2 },
    bloques: [
      { inicio: punto(7), fin: punto(9), resultado: "no-determinable", motivos: ["evidencia-espacial-insuficiente"] },
      { inicio: punto(9), fin: punto(10), resultado: "impedido", motivo: "uso-incompatible" },
      { inicio: punto(23), fin: punto(1, 1, 3), resultado: "no-determinable", motivos: ["evidencia-espacial-insuficiente"] },
    ],
  } },
  acreditadaVacia: { summary: "Configuración acreditada sin bloques", value: {
    ...acreditada, fecha: "2028-03-01", resumen: cero, bloques: [],
  } },
  configuracionIndeterminada: { summary: "Configuración no acreditada para ese día", value: {
    ...contexto, fecha: "2028-03-02", estadoConfiguracion: "no-determinable",
    motivosNoDeterminable: ["configuracion-desconocida"], resumen: cero, bloques: [],
  } },
};

const cabeceras = {
  "Cache-Control": { description: "Respuesta de solo lectura sin caché.", required: true, schema: literal("no-store") },
};

export const esquemasComunesConsultaCancha = { cerrado, literal, texto, motivos, extremos, base, cabeceras };

function errorHttp(status: number, description: string) {
  const errores = Object.entries(ERRORES_DISPONIBILIDAD).filter(([, [codigo]]) => codigo === status);
  return {
    description,
    headers: {
      ...cabeceras,
      ...(status === 405 ? { Allow: { required: true, schema: literal("GET") } } : {}),
    },
    content: { "application/json": {
      schema: cerrado({ error: { ...texto, enum: errores.map(([error]) => error) }, mensaje: texto }),
      examples: Object.fromEntries(errores.map(([error, [, mensaje]]) => [error, { value: { error, mensaje } }])),
    } },
  };
}

export const operacionDisponibilidadCancha = {
  operationId: "consultarDisponibilidadPublicaCancha",
  tags: ["Disponibilidad de cancha"],
  summary: "Consultar los bloques configurados de una cancha por fecha",
  description: "Consulta informativa con evidencia sintética en America/Lima. La consulta no retiene recursos ni garantiza una reserva. HEAD devuelve 405 sin cuerpo.",
  parameters: [
    { in: "path", name: "recursoId", required: true, schema: identificador, example: recursoId },
    { in: "query", name: "fecha", required: true, schema: fecha, example: "2028-02-29" },
  ],
  responses: {
    "200": {
      description: "Consulta efectuada con configuración acreditada o indeterminada.",
      headers: cabeceras,
      content: { "application/json": { schema: { $ref: "#/components/schemas/DisponibilidadPublicaCancha" }, examples: ejemplos } },
    },
    "400": errorHttp(400, "Petición, identificador, fecha o modalidad inválida."),
    "404": errorHttp(404, "Cancha no encontrada."),
    "405": errorHttp(405, "Método no permitido."),
    "500": errorHttp(500, "Fallo no recuperable."),
    "503": errorHttp(503, "Lectura no acreditada."),
  },
};
