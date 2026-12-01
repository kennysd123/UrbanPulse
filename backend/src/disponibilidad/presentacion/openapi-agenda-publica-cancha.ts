import { esquemasComunesConsultaCancha, operacionDisponibilidadCancha } from "./openapi-disponibilidad-publica-cancha.js";

const { cerrado, literal, texto, motivos, extremos, base, cabeceras } = esquemasComunesConsultaCancha;
const bloque = {
  oneOf: [
    cerrado({ ...extremos, estado: { ...texto, enum: ["libre", "reservado", "bloqueado"] } }),
    cerrado({ ...extremos, estado: literal("impedido"), motivo: literal("uso-incompatible") }),
    cerrado({ ...extremos, estado: literal("indeterminado"), motivos }),
  ],
};
const contexto = { ...base, consultadaEn: { ...texto, format: "date-time" } };

export const esquemasAgendaCancha = {
  AgendaPublicaCancha: {
    oneOf: [
      cerrado({
        ...contexto, estadoConfiguracion: literal("acreditada"), revisionConfiguracion: texto,
        bloques: { type: "array", items: bloque },
      }),
      cerrado({
        ...contexto, estadoConfiguracion: literal("no-determinable"), motivosNoDeterminable: motivos,
        bloques: { type: "array", maxItems: 0, items: bloque },
      }),
    ],
  },
};

const ejemplo = {
  estado: "consultada", naturalezaEvidencia: "sintetica", recursoId: "demo-rec-cancha-01-a",
  establecimientoId: "demo-est-cancha-01", referenciaTemporal: "America/Lima",
  garantiaReserva: false, retencionCreada: false, consultadaEn: "2026-12-01T21:00:00.000Z",
};
const acreditada = { ...ejemplo, estadoConfiguracion: "acreditada", revisionConfiguracion: "r1" };
const punto = (hora: number, minuto = 0, dia = 10) => ({ fecha: { anio: 2026, mes: 12, dia }, hora: { hora, minuto } });

export const operacionAgendaCancha = {
  ...operacionDisponibilidadCancha,
  operationId: "consultarAgendaPublicaCancha",
  summary: "Consultar la agenda pública sintética de una cancha por fecha",
  description: "Cada GET obtiene una nueva instantánea. Libre, reservado y bloqueado requieren evidencia sintética acreditada. Impedido identifica un uso incompatible sin atribución pública concluyente. La consulta no crea retenciones ni garantiza una reserva. No admite cuerpo ni otros parámetros. HEAD devuelve 405 sin cuerpo.",
  parameters: operacionDisponibilidadCancha.parameters.map(p => p.in === "query" ? { ...p, example: "2026-12-10" } : p),
  responses: {
    ...operacionDisponibilidadCancha.responses,
    "200": {
      description: "Consulta efectuada con configuración acreditada o indeterminada.",
      headers: cabeceras,
      content: { "application/json": {
        schema: { $ref: "#/components/schemas/AgendaPublicaCancha" },
        examples: {
          estados: { value: {
            ...acreditada, fecha: "2026-12-10",
            bloques: [
              { inicio: punto(0), fin: punto(0, 30), estado: "impedido", motivo: "uso-incompatible" },
              { inicio: punto(7), fin: punto(9), estado: "libre" },
              { inicio: punto(9), fin: punto(10), estado: "reservado" },
              { inicio: punto(10), fin: punto(11, 30), estado: "bloqueado" },
              { inicio: punto(11, 30), fin: punto(12, 30), estado: "impedido", motivo: "uso-incompatible" },
              { inicio: punto(23), fin: punto(1, 0, 11), estado: "indeterminado", motivos: ["evidencia-espacial-insuficiente"] },
            ],
          } },
          vacia: { value: { ...acreditada, fecha: "2026-12-11", bloques: [] } },
          indeterminada: { value: {
            ...ejemplo, fecha: "2026-12-12", estadoConfiguracion: "no-determinable",
            motivosNoDeterminable: ["configuracion-desconocida"], bloques: [],
          } },
        },
      } },
    },
  },
};
