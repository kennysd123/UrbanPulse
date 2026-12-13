import { conflictosM04Historicos } from "../aplicacion/gestion-horario-m04.js";
import { DESAFIO_SESION } from "../../usuarios/presentacion/http-usuarios.js";
import { ERRORES_M04, RUTA_BLOQUES_M04, RUTA_HORARIO_M04 } from "./http-disponibilidad-https.js";

const cerrado = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
  type: "object", additionalProperties: false, properties, required,
});
const ref = (nombre: string) => ({ $ref: "#/components/schemas/M04" + nombre });
const lista = (items: object) => ({ type: "array", items });
const literal = (valor: string) => ({ type: "string", const: valor });
const enumTexto = (...valores: readonly string[]) => ({ type: "string", enum: valores });
const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const referenciaTemporal = literal("America/Lima");
const fecha = { type: "string", format: "date" };
const hora = { type: "string", pattern: "^(?:[01][0-9]|2[0-3]):00$" };
const revision = { anyOf: [id, { type: "null" }] };
const dias = { ...lista(ref("Dia")), minItems: 7, maxItems: 7 };
const booleano = { type: "boolean" };
const cabecerasPrivadas = { "Cache-Control": { required: true, schema: literal("no-store") } };
const ubicacion = { Location: { required: true, schema: { type: "string" } } };
const desafio = { "WWW-Authenticate": { required: true, schema: literal(DESAFIO_SESION) } };
const cuerpo = (schema: object) => ({ "application/json": { schema } });
const respuesta = (description: string, schema: object, headers: object = {}) => ({
  description, headers: { ...cabecerasPrivadas, ...headers }, content: cuerpo(schema),
});
const error = (estado: keyof typeof ERRORES_M04) => {
  const ejemplo = ERRORES_M04[estado];
  return respuesta(ejemplo.mensaje, cerrado({ error: literal(ejemplo.error), mensaje: { type: "string" } }),
    estado === "401" ? desafio : {});
};
const errores = {
  400: error("400"), 401: error("401"), 403: error("403"), 404: error("404"), 503: error("503"),
  409: respuesta("Precondición operativa incumplida. Ninguna escritura parcial.", ref("Conflicto")),
};
const parametros = [{ name: "establecimientoId", in: "path", required: true, schema: id }];
const privado = { tags: ["Disponibilidad operativa"], security: [{ sesion: [] }] };
const baseHorario = { establecimientoId: id, referenciaTemporal, revisionVigente: revision };
const registrado = { ...baseHorario, estadoHorario: literal("registrado"),
  estadoVigenciaUltima: enumTexto("vigente", "pendiente"), revisionHorario: id, vigenteDesde: fecha, dias };
const baseBloques = { establecimientoId: id, recursoId: id, fecha, referenciaTemporal };

export function openapiDisponibilidadHttps() {
  return {
    paths: {
      [RUTA_HORARIO_M04]: {
        parameters: parametros,
        get: { ...privado, operationId: "obtenerHorarioAtencionM04", summary: "Consultar horario propio",
          responses: { 200: respuesta("Horario o ausencia explícita.", ref("Horario")), ...errores } },
        put: { ...privado, operationId: "guardarHorarioAtencionM04", summary: "Configurar o corregir el horario propio",
          description: "Requiere Origin HTTPS del piloto y JSON UTF-8 de hasta 64 KiB. Cada fecha usa America/Lima. Un cambio requiere acreditación vigente.",
          requestBody: { required: true, content: {
            "application/json": { schema: ref("Edicion"), example: { revisionEsperada: null, vigenteDesde: "2030-01-01",
              dias: [1, 2, 3, 4, 5, 6, 7].map(dia => ({ diaSemana: dia, intervalos: [{ horaApertura: "07:00", horaCierre: "23:00", diaSiguiente: false }] })) } },
          } },
          responses: { 200: respuesta("Corrección o no-op.", ref("HorarioEditado")),
            201: respuesta("Primera configuración.", ref("HorarioEditado"), ubicacion),
            ...errores, 413: error(413), 415: error(415) } },
      },
      [RUTA_BLOQUES_M04]: {
        parameters: [...parametros, { name: "recursoId", in: "path", required: true, schema: id }],
        get: { ...privado, operationId: "obtenerBloquesConfiguradosM04", summary: "Consultar los bloques configurados del recurso propio",
          description: "La jornada 07:00–23:00 genera 16 bloques de 60 minutos. La vista incluye el arrastre desde la víspera. Cada clave identifica la hora del recurso en la fecha, incluso tras una corrección que conserve esa hora.",
          parameters: [{ name: "fecha", in: "query", required: true, schema: fecha }],
          responses: { 200: respuesta("Vista previa privada.", ref("Bloques")), ...errores } },
      },
    },
    schemas: {
      M04Dia: cerrado({ diaSemana: { type: "integer", minimum: 1, maximum: 7 },
        intervalos: { ...lista(cerrado({ horaApertura: hora, horaCierre: hora, diaSiguiente: booleano })), maxItems: 24 } }),
      M04Edicion: cerrado({ revisionEsperada: revision, vigenteDesde: fecha, dias }),
      M04Horario: { oneOf: [cerrado({ ...baseHorario, estadoHorario: literal("ausente"),
        estadoVigenciaUltima: literal("sin_programacion"), dias: { ...lista(ref("Dia")), maxItems: 0 } }), cerrado(registrado)] },
      M04HorarioEditado: cerrado({ ...registrado, cambioAplicado: booleano }),
      M04Conflicto: cerrado({ error: enumTexto(...conflictosM04Historicos), mensaje: { type: "string" } }),
      M04Bloques: { oneOf: [
        cerrado({ ...baseBloques, estadoConfiguracion: enumTexto("generada", "cerrada"), bloques: lista(ref("Bloque")),
          revisionesHorario: { ...lista(ref("Revision")), minItems: 1, maxItems: 2 } }),
        cerrado({ ...baseBloques, estadoConfiguracion: literal("indeterminada"),
          motivo: enumTexto("horario_ausente", "sin_revision_aplicable", "procedencia_no_acreditada"), bloques: { ...lista(ref("Bloque")), maxItems: 0 },
          revisionesHorario: { ...lista(ref("Revision")), maxItems: 0 } }),
      ] },
      M04Revision: cerrado({ revisionHorario: id, vigenteDesde: fecha }),
      M04Extremo: cerrado({ fecha, hora }),
      M04Bloque: cerrado({ bloqueId: { type: "string" }, inicio: ref("Extremo"), fin: ref("Extremo") }),
    },
  };
}

/** Contrato oficial UX03. El perfil M04 anterior permanece disponible para composiciones históricas. */
export function openapiDisponibilidadUx03() {
  const base = openapiDisponibilidadHttps();
  const horario = base.paths[RUTA_HORARIO_M04];
  if (!horario.put) throw new Error("Falta la escritura de horario M04");
  const individual = { establecimientoId: id, recursoId: id, revisionGeneral: id, revisionHorario: revision,
    vigenteDesde: { anyOf: [fecha, { type: "null" }] }, revisionVigente: revision,
    estadoVigenciaUltima: enumTexto("sin_programacion", "pendiente", "vigente"),
    dias: { anyOf: [dias, { type: "null" }] }, diasVigentes: { anyOf: [dias, { type: "null" }] } };
  const solicitud = { recursoId: id, revisionEsperada: revision, revisionGeneralEsperada: id,
    vigenteDesde: fecha, dias: individual.dias };
  const seleccion = { name: "recursoId", in: "query", required: false, schema: id,
    description: "Omitir para la semana general. Una única cancha propia para la limitación individual." };
  const conflicto = respuesta("Precondición incumplida. Si hay compromisos incompatibles, incluye el detalle y la vigencia sugerida cuando exista.", {
    oneOf: [
      cerrado({ error: enumTexto(...conflictosM04Historicos, "establecimiento_suspendido"), mensaje: { type: "string" } }),
      { $ref: "#/components/schemas/ADM01ConflictoHorario" },
    ],
  });
  const consulta = { oneOf: [ref("Horario"), ref("Limite")] };
  const edicion = { oneOf: [ref("HorarioEditado"), ref("LimiteEditado")] };
  const sello = { "x-urbanpulse-ux03-geo01": true };
  return {
    paths: {
      ...base.paths,
      [RUTA_HORARIO_M04]: {
        parameters: parametros,
        get: { ...horario.get, ...sello, parameters: [seleccion],
          description: "Requiere disponibilidad:leer. La última programación puede ser futura. Null en días individuales "
            + "significa herencia. La semana de siete días cerrados es una restricción explícita.",
          responses: { ...horario.get.responses, 200: respuesta("Semana general o restricción individual.", consulta), 409: conflicto } },
        put: { ...horario.put, ...sello, parameters: [seleccion,
          { name: "Origin", in: "header", required: true, schema: { type: "string", format: "uri" } }],
          description: "Requiere disponibilidad:horarios:escribir, origen HTTPS exacto y JSON UTF-8 de hasta 64 KiB. "
            + "En modo individual el recursoId del cuerpo y la consulta deben coincidir. Se cotejan ambas revisiones. "
            + "Se guarda la restricción solicitada y solo se ofrecen bloques dentro de la intersección con el general. "
            + "Enviar dias null para restablecer herencia. America/Lima, días ISO únicos y sin solapes semanales.",
          requestBody: { required: true, content: { "application/json": {
            schema: { oneOf: [ref("Edicion"), ref("EdicionLimite")] },
            examples: {
              general: { value: horario.put.requestBody.content["application/json"].example },
              herencia: { value: { recursoId: "c1", revisionEsperada: "l1", revisionGeneralEsperada: "g2",
                vigenteDesde: "2030-01-01", dias: null } },
            },
          } } },
          responses: { ...horario.put.responses, 200: respuesta("Corrección o repetición sin cambio.", edicion),
            201: respuesta("Primera configuración.", edicion, ubicacion), 409: conflicto } },
      },
    },
    schemas: { ...base.schemas, M04Limite: cerrado(individual),
      M04LimiteEditado: cerrado({ ...individual, cambioAplicado: booleano }), M04EdicionLimite: cerrado(solicitud) },
  };
}
