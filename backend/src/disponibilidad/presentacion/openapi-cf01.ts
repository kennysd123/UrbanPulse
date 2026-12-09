import { conflictosCf01Base } from "../aplicacion/gestion-ocupacion-cf01.js";
import { canalesCf01, categoriasCf01 } from "./dto-cf01.js";
import { rutasCf01 } from "./http-cf01.js";

const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const revision = { type: "integer", minimum: 1 };
const civil = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}$", example: "2026-12-05T09:20:00" };
const zona = { const: "America/Lima" };
const texto = { type: "string", minLength: 1, maxLength: 256 };
const tipo = { enum: ["restriccion", "compromiso_externo"] };
const categoria = { enum: categoriasCf01 };
const canal = { enum: canalesCf01 };
const cobertura = { enum: ["acreditada", "indeterminada"] };
const fechaUtc = { type: "string", format: "date-time" };
const ref = (nombre: string) => ({ $ref: "#/components/schemas/CF01" + nombre });
const arreglo = (items: object) => ({ type: "array", items });
const objeto = (properties: Record<string, unknown>, requeridos = Object.keys(properties)) => ({
  type: "object", properties, required: requeridos, additionalProperties: false,
});
const nulo = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
const parametro = (name: string, ubicacion: string, schema: object, required = false) => ({ name, in: ubicacion, required, schema });
const ambito = parametro("establecimientoId", "path", id, true);
const ocupacionId = parametro("ocupacionId", "path", id, true);
const clave = parametro("Idempotency-Key", "header", id, true);
const origen = parametro("Origin", "header", { type: "string", format: "uri" }, true);
const privado = { tags: ["Ocupación operativa"], security: [{ sesion: [] }] };
const contenido = (schema: object) => ({ "application/json": { schema } });
const respuesta = (description: string, schema: object, headers: object = {}) => ({
  description, headers: { "Cache-Control": { schema: { const: "no-store" } }, ...headers }, content: contenido(schema),
});
const mensaje = { type: "string" };
const errores = {
  400: respuesta("DTO, consulta o encabezado inválido.", ref("Error")),
  401: respuesta("Sesión ausente o inválida.", ref("Error"), { "WWW-Authenticate": { schema: mensaje } }),
  403: respuesta("Origen o permiso no autorizado.", ref("Error")),
  404: respuesta("Recurso fuera del ámbito visible.", ref("Error")),
  409: respuesta("Conflicto, revisión desactualizada o cobertura no acreditada.", ref("Conflicto")),
  503: respuesta("Fallo técnico. Reintentar una mutación incierta con la misma clave.", ref("Error")),
};
const cuerpo = (nombre: string) => ({ required: true, content: contenido(ref(nombre)) });
const consulta = (operationId: string, summary: string, schema: string, parameters: object[]) => ({
  ...privado, operationId, summary, parameters, responses: { 200: respuesta(summary, ref(schema)), ...errores },
});
const mutacion = (operationId: string, summary: string, entrada: string, salida: string, estados: readonly number[]) => ({
  ...privado, operationId, summary, description: "Requiere sesión del propietario, origen HTTPS e idempotencia. Repetir mismo DTO y clave para recuperar el resultado previo.",
  parameters: [origen, clave], requestBody: cuerpo(entrada),
  responses: { ...Object.fromEntries(estados.map(estado => [estado, respuesta(summary, ref(salida))])), ...errores,
    413: respuesta("JSON mayor que 64 KiB.", ref("Error")), 415: respuesta("Se requiere JSON UTF-8.", ref("Error")) },
});
const composicion = { establecimientoId: id, revision, unidades: arreglo(id), asignaciones: arreglo(ref("Asignacion")) };
const comando = { recursoId: id, periodo: ref("Periodo"), revisionEspacialEsperada: revision, categoria, canal, motivo: texto };
const requeridoComando = ["recursoId", "periodo", "revisionEspacialEsperada"];
const selector = { oneOf: [{ required: ["categoria"], not: { required: ["canal"] } }, { required: ["canal"], not: { required: ["categoria"] } }] };
const ocupacion = { ocupacionId: id, revision, revisionEspacial: revision, recursoId: id, tipo, categoria, canal,
  motivo: texto, periodo: ref("Periodo"), estado: { enum: ["vigente", "revocada"] }, efectivaEn: fechaUtc };
const requeridosOcupacion = ["ocupacionId", "revision", "revisionEspacial", "recursoId", "tipo", "periodo", "estado", "efectivaEn"];

export function openapiCf01() {
  return { paths: {
    [rutasCf01.espacio]: { parameters: [ambito],
      get: consulta("consultarConfiguracionEspacialCf01", "Consultar configuración espacial propia", "Espacio", [parametro("fechaHora", "query", civil)]),
      put: mutacion("guardarConfiguracionEspacialCf01", "Crear nueva revisión espacial", "Propuesta", "EspacioGuardado", [200, 201]) },
    [rutasCf01.ocupaciones]: { parameters: [ambito],
      get: consulta("consultarOcupacionesCf01", "Consultar ocupaciones propias e historial", "Ventana", [
        parametro("desde", "query", civil, true), parametro("hasta", "query", civil, true), parametro("zona", "query", zona, true),
        parametro("recursoId", "query", id), parametro("tipo", "query", tipo),
        parametro("cursor", "query", { pattern: "^\\d{1,9}$", type: "string" }),
        parametro("limite", "query", { type: "integer", minimum: 1, maximum: 100, default: 50 }),
      ]),
      post: mutacion("registrarOcupacionCf01", "Registrar restricción o compromiso externo", "Alta", "Ocupacion", [201]) },
    [rutasCf01.ocupacion]: { parameters: [ambito, ocupacionId],
      patch: mutacion("revisarOcupacionCf01", "Corregir ocupación prospectivamente", "Revision", "Ocupacion", [200]) },
    [rutasCf01.revocacion]: { parameters: [ambito, ocupacionId],
      post: mutacion("revocarOcupacionCf01", "Revocar ocupación prospectivamente", "Revocacion", "Ocupacion", [200]) },
  }, schemas: {
    CF01Asignacion: objeto({ recursoId: id, unidades: { ...arreglo(id), minItems: 1, uniqueItems: true } }),
    CF01Espacio: objeto({ ...composicion, revision: nulo(revision), revisionUltima: nulo(revision),
      vigenteDesde: nulo(fechaUtc), cobertura, historial: arreglo(objeto({ revision, vigenteDesde: fechaUtc })) }),
    CF01Propuesta: objeto({ revisionEsperada: nulo(revision), vigenciaDesde: civil, altasUnidades: arreglo(id), asignaciones: arreglo(ref("Asignacion")) }),
    CF01EspacioGuardado: objeto({ ...composicion, vigenteDesde: civil }),
    CF01Periodo: objeto({ inicio: civil, fin: civil, zona }),
    CF01Alta: { ...objeto({ ...comando, tipo }, ["tipo", ...requeridoComando]), ...selector,
      allOf: [{ if: { properties: { tipo: { const: "restriccion" } } }, then: { required: ["categoria"] }, else: { required: ["canal"] } },
        { if: { anyOf: [{ required: ["categoria"], properties: { categoria: { const: "otra" } } },
          { required: ["canal"], properties: { canal: { const: "otro" } } }] }, then: { required: ["motivo"] } }] },
    CF01Revision: { ...objeto({ ...comando, revisionEsperada: revision }, ["revisionEsperada", "motivo", ...requeridoComando]), ...selector },
    CF01Revocacion: objeto({ revisionEsperada: revision, motivo: texto }),
    CF01Ocupacion: objeto(ocupacion, requeridosOcupacion),
    CF01OcupacionHistorica: objeto({ ...ocupacion, esRevisionActual: { type: "boolean" } }, [...requeridosOcupacion, "esRevisionActual"]),
    CF01Ventana: objeto({ establecimientoId: id, periodo: ref("Periodo"), cobertura,
      ocupaciones: arreglo(ref("OcupacionHistorica")), cursorSiguiente: nulo({ type: "string" }) }),
    CF01Error: objeto({ error: mensaje, mensaje }),
    CF01Conflicto: objeto({ error: { enum: conflictosCf01Base }, mensaje }),
  } };
}
