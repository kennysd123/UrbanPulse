// Fragmento OpenAPI UX02 (DH-UX02-01/02/03): configuración de canchas, declaraciones del propietario y
// horarios y tarifas. Componentes con prefijo `UX02`; reutiliza la modalidad y el adelanto del fragmento M02.

import { refGras } from "../../establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { LIMITES_CONFIGURACION_CANCHAS } from "../aplicacion/configuracion-canchas.js";
import { conflictosCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import { ESTADOS_HORARIOS_TARIFAS, MOTIVOS_NO_DISPONIBLE } from "../aplicacion/consultar-horarios-tarifas-gras.js";
import { ESTADOS_DECLARACION, TIPOS_DECLARACION, VENTANA_DECLARACION } from "../aplicacion/puerto-declaraciones-cf01.js";
import { canalesCf01 } from "./dto-cf01.js";
import { RUTAS_CONFIGURACION_CANCHAS } from "./http-configuracion-canchas.js";
import { RUTA_HORARIOS_TARIFAS_GRAS } from "./http-horarios-tarifas-gras.js";
import { RUTA_AGENDA_OPERATIVA } from "./http-agenda-operativa.js";
import { LIMITES_AGENDA_OPERATIVA, ORIGENES_AGENDA, TIPOS_CANCHA_AGENDA } from "../aplicacion/consultar-agenda-operativa.js";

/** Rutas documentadas por UX02 (prefijo `/api/v1` incluido), para inventarios y pruebas de correspondencia. */
export const RUTAS_OPENAPI_UX02 = Object.freeze([
  RUTAS_CONFIGURACION_CANCHAS.configuracion,
  RUTAS_CONFIGURACION_CANCHAS.declaraciones,
  RUTAS_CONFIGURACION_CANCHAS.revocacion,
  RUTA_HORARIOS_TARIFAS_GRAS,
  RUTA_AGENDA_OPERATIVA,
]);
/**
 * Operaciones nuevas de UX02: GET/POST configuración, GET/POST declaraciones, POST revocación, GET horarios y
 * (R3) GET agenda operativa.
 */
export const OPERACIONES_OPENAPI_UX02 = 7;

const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const revision = { type: "integer", minimum: 1 };
const civil = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}$", example: "2026-12-10T18:00:00" };
const fecha = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", example: "2027-01-07" };
const fechaUtc = { type: "string", format: "date-time" };
const texto = { type: "string", minLength: 1, maxLength: 256 };
const zona = { type: "string", enum: ["America/Lima"] };
const ref = (nombre: string) => ({ $ref: "#/components/schemas/UX02" + nombre });
const arreglo = (items: object, extra: object = {}) => ({ type: "array", items, ...extra });
const objeto = (properties: Record<string, unknown>, requeridos = Object.keys(properties)) => ({
  type: "object", properties, required: requeridos, additionalProperties: false,
});
const nulo = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
const parametro = (name: string, ubicacion: string, schema: object, required = false, description?: string) =>
  ({ name, in: ubicacion, required, schema, ...(description ? { description } : {}) });
const ambito = parametro("establecimientoId", "path", id, true);
const declaracionId = parametro("declaracionId", "path", id, true);
const clave = parametro("Idempotency-Key", "header", id, true,
  "Clave por actor, establecimiento y comando. Repetir el mismo DTO con la misma clave devuelve el resultado registrado con 200.");
const origen = parametro("Origin", "header", { type: "string", format: "uri" }, true, "Origen HTTPS exacto de la aplicación web.");
const privado = { tags: ["Configuración de canchas"], security: [{ sesion: [] }], "x-urbanpulse-actor": "propietario" };
const respuesta = (description: string, schema: object, ejemplos?: Record<string, unknown>) => ({
  description, headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } },
  content: { "application/json": { schema, ...(ejemplos ? { examples: Object.fromEntries(
    Object.entries(ejemplos).map(([nombre, value]) => [nombre, { value }])) } : {}) } },
});
const errores = (conflictos: readonly string[]) => ({
  400: respuesta("DTO, referencia, ventana, consulta o encabezado inválido.", ref("Error")),
  401: respuesta("Sesión ausente o inválida.", ref("Error")),
  403: respuesta("Origen, rol o permiso no autorizado.", ref("Error")),
  404: respuesta("Establecimiento o declaración fuera del ámbito del titular (respuesta neutral).", ref("Error")),
  405: respuesta("Método no admitido.", ref("Error")),
  409: respuesta(`Conflicto: ${conflictos.join(", ")}.`, { ...objeto({ error: { type: "string", enum: conflictos }, mensaje: texto }) }),
  503: respuesta("Fallo técnico o `contencion_temporal`; reintentar con la misma clave.", ref("Error")),
});
const errorMutacion = {
  413: respuesta("JSON mayor que 64 KiB.", ref("Error")),
  415: respuesta("Se requiere JSON UTF-8.", ref("Error")),
};

const CONFLICTOS_CONFIGURACION = ["revision_desactualizada", "vigencia_invalida", "establecimiento_retirado",
  "modalidad_incompatible", "nombre_duplicado", "division_invalida", "ocupacion_incompatible", "compromisos_no_acreditados",
  "declaracion_incompleta", "clave_idempotencia_reutilizada"] as const;
const CONFLICTOS_DECLARACION = ["revision_desactualizada", "establecimiento_retirado", "modalidad_incompatible",
  "declaracion_incompleta", "compromisos_no_acreditados", "clave_idempotencia_reutilizada"] as const;
const CONFLICTOS_REVOCACION = ["establecimiento_retirado", "modalidad_incompatible", "declaracion_inactiva",
  "clave_idempotencia_reutilizada"] as const;
for (const codigo of [...CONFLICTOS_CONFIGURACION, ...CONFLICTOS_DECLARACION, ...CONFLICTOS_REVOCACION]) {
  if (!conflictosCf01.includes(codigo)) throw new Error(`Conflicto UX02 no reconocido: ${codigo}`);
}

const EJEMPLO_DECLARACION = {
  declaracionId: "3f0c7a52-9d1e-4b51-8f4a-2f2a1c0d9e11", origen: "declaracion-propietario",
  tipo: "sin_compromisos_pendientes", revisionEspacial: 2,
  ventana: { inicio: "2026-12-09T15:00:00", fin: "2027-01-08T00:00:00", zona: "America/Lima" },
  emitidaEn: "2026-12-09T20:00:00.000Z", estado: "vigente",
};
const EJEMPLO_ESTADO = {
  establecimientoId: "huamanga-demo", consultadaEn: "2026-12-09T20:00:00.000Z", revisionEspacial: 2,
  vigenteDesde: "2026-12-09T15:00:00", estadoRevision: "vigente",
  revisionVigente: { revisionEspacial: 2, vigenteDesde: "2026-12-09T15:00:00" },
  horario: "registrado", politicaComercial: "registrada", validacionTecnica: "vigente",
  cobertura: "acreditada", declaracion: EJEMPLO_DECLARACION,
  canchas: [
    { recursoId: "cancha-demo", nombre: "Cancha Principal", activo: true, tipo: "divisible", divisiones: ["cancha-a", "cancha-b"],
      papelVigente: "divisible", configuracionComercial: "heredada", publicable: true, pendientes: [] },
    { recursoId: "cancha-a", nombre: "Cancha A", activo: true, tipo: "division", principalId: "cancha-demo",
      papelVigente: "division", configuracionComercial: "heredada", publicable: true, pendientes: [] },
    { recursoId: "cancha-b", nombre: "Cancha B", activo: true, tipo: "division", principalId: "cancha-demo",
      papelVigente: "division", configuracionComercial: "heredada", publicable: true, pendientes: [] },
    { recursoId: "cancha-2", nombre: "Cancha 2", activo: true, tipo: "independiente",
      papelVigente: "independiente", configuracionComercial: "propia", publicable: true, pendientes: [] },
  ],
  siguientePaso: "listo",
};
const EJEMPLO_PETICION = {
  revisionEsperada: 1,
  vigenciaDesde: "2026-12-09T15:30:00",
  altas: [{ ref: "c2", nombre: "Cancha 2" }, { ref: "a", nombre: "Cancha A" }, { ref: "b", nombre: "Cancha B" }],
  divisiones: [{ principal: "cancha-demo", partes: ["a", "b"] }],
  activar: ["c2", "a", "b"],
  declaracion: {
    tipo: "compromisos_registrados", hasta: "2027-01-07",
    compromisos: [{ cancha: "c2", periodo: { inicio: "2026-12-10T18:00:00", fin: "2026-12-10T20:00:00", zona: "America/Lima" },
      canal: "telefono", motivo: "Reserva telefónica" }],
  },
};
const EJEMPLO_HORARIOS = {
  establecimientoId: "huamanga-demo", recursoId: "cancha-demo", fecha: "2026-12-10", referenciaTemporal: "America/Lima",
  consultadaEn: "2026-12-09T20:00:00.000Z", estadoConfiguracion: "generada", moneda: "PEN",
  condicionesPago: { modalidadPago: "eleccion", adelanto: { tipo: "fijo", valor: 2000 } },
  bloques: [
    { bloqueId: "g1.cancha-demo.2026-12-10.17", inicio: { fecha: "2026-12-10", hora: "17:00" }, fin: { fecha: "2026-12-10", hora: "18:00" },
      estado: "libre", franja: "diurna", tarifaCentimos: 5000 },
    { bloqueId: "g1.cancha-demo.2026-12-10.18", inicio: { fecha: "2026-12-10", hora: "18:00" }, fin: { fecha: "2026-12-10", hora: "19:00" },
      estado: "reservado", franja: null, tarifaCentimos: null },
    { bloqueId: "g1.cancha-demo.2026-12-10.19", inicio: { fecha: "2026-12-10", hora: "19:00" }, fin: { fecha: "2026-12-10", hora: "20:00" },
      estado: "no_disponible", motivo: "en_proceso", franja: null, tarifaCentimos: null },
  ],
};

const EJEMPLO_AGENDA = {
  establecimientoId: "huamanga-demo",
  periodo: { inicio: "2026-12-10T00:00:00", fin: "2026-12-11T00:00:00", zona: "America/Lima" },
  consultadaEn: "2026-12-09T20:00:00.000Z",
  canchas: [
    { recursoId: "cancha-demo", nombre: "Cancha Principal", activo: true, tipo: "independiente" },
    { recursoId: "cancha-grande", nombre: "Cancha Grande", activo: true, tipo: "completa", divisiones: ["cancha-grande-a", "cancha-grande-b"] },
    { recursoId: "cancha-grande-a", nombre: "Cancha Grande A", activo: true, tipo: "division", completaId: "cancha-grande" },
    { recursoId: "cancha-grande-b", nombre: "Cancha Grande B", activo: true, tipo: "division", completaId: "cancha-grande" },
  ],
  entradas: [
    { origen: "reserva_urbanpulse", recursoId: "cancha-demo", reservaId: "47a7accf-38ab-4db1-96ed-ab59586c96d5",
      periodo: { inicio: "2026-12-10T08:00:00", fin: "2026-12-10T09:00:00", zona: "America/Lima" }, canchasRelacionadas: [] },
    { origen: "restriccion", recursoId: "cancha-grande-b", ocupacionId: "2c1f6a0e-8b9d-4c1e-9a77-0e5d3b2f1a10", revision: 1,
      revisionEspacial: 3, categoria: "limpieza",
      periodo: { inicio: "2026-12-10T13:00:00", fin: "2026-12-10T14:00:00", zona: "America/Lima" },
      canchasRelacionadas: ["cancha-grande"] },
  ],
  compromisosFuturos: { total: 2, completo: true, proximos: [] },
};

const pendiente = { type: "string", enum: ["asignacion_espacial", "horario", "politica_comercial", "activacion",
  "declaracion_propietario", "validacion_tecnica", "vigencia_programada"] };
const horaCivil = objeto({ fecha, hora: { type: "string", pattern: "^\\d{2}:\\d{2}$" } });

export function openapiUx02() {
  return {
    paths: {
      [RUTAS_CONFIGURACION_CANCHAS.configuracion]: {
        parameters: [ambito],
        get: {
          ...privado, operationId: "consultarConfiguracionCanchas",
          summary: "Consultar canchas, papeles espaciales, pendientes y siguiente paso",
          description: "El papel se deriva de la revisión espacial CF01 vigente: `divisible` contiene estrictamente las unidades de "
            + "otra cancha, `division` está contenida en otra e `independiente` en los demás casos. `validacionTecnica` refleja "
            + "OBS01, que solo emite el operador; la declaración del propietario no la sustituye.",
          responses: { 200: respuesta("Estado de configuración", ref("EstadoCanchas"), { divisibleYMixto: EJEMPLO_ESTADO }),
            ...errores(["modalidad_incompatible"]) },
        },
        post: {
          ...privado, operationId: "configurarCanchas",
          summary: "Operación compuesta: altas, divisiones, declaración, compromisos externos y activación",
          description: "Una sola transacción SQLite con rollback total. Las canchas nuevas son independientes salvo que se declaren "
            + "como división (exactamente dos partes; la principal ocupa la unión de sus unidades). Una revisión se rechaza con "
            + "`ocupacion_incompatible` si un compromiso abarca la vigencia o si hay compromisos posteriores sobre canchas "
            + "cuya composición cambia. Sin `vigenciaDesde`, el servidor elige el primer segundo seguro y lo desplaza tras los "
            + "compromisos que lo abarcan. Una cancha se activa solo con horario y política comercial registrados.",
          parameters: [origen, clave],
          requestBody: { required: true, content: { "application/json": { schema: ref("ConfiguracionCanchas"),
            examples: { divisionYCanchaIndependiente: { value: EJEMPLO_PETICION } } } } },
          responses: {
            201: respuesta("Configuración aplicada", ref("ResultadoConfiguracion")),
            200: respuesta("Repetición equivalente con la misma clave", ref("ResultadoConfiguracion")),
            ...errores(CONFLICTOS_CONFIGURACION), ...errorMutacion,
          },
        },
      },
      [RUTAS_CONFIGURACION_CANCHAS.declaraciones]: {
        parameters: [ambito],
        get: {
          ...privado, operationId: "consultarDeclaracionesCompromisos",
          summary: "Consultar la declaración vigente y el historial (50 más recientes)",
          responses: { 200: respuesta("Declaraciones del establecimiento", ref("Declaraciones")), ...errores(["modalidad_incompatible"]) },
        },
        post: {
          ...privado, operationId: "declararCompromisosExternos",
          summary: "Declarar compromisos externos para una revisión espacial existente",
          description: `Ventana de ${VENTANA_DECLARACION.minima} a ${VENTANA_DECLARACION.maxima} fechas civiles de Lima `
            + `(${VENTANA_DECLARACION.predeterminada} por defecto). (B) exige al menos un compromiso externo CF01 vigente en la `
            + "ventana. (C) queda registrado sin conceder cobertura. Sustituye la declaración activa de la misma revisión.",
          parameters: [origen, clave],
          requestBody: { required: true, content: { "application/json": { schema: ref("EntradaDeclaracion"),
            examples: { sinCompromisos: { value: { tipo: "sin_compromisos_pendientes", revisionEspacial: 2, hasta: "2027-01-07" } } } } } },
          responses: {
            201: respuesta("Declaración registrada", ref("Declaracion"), { vigente: EJEMPLO_DECLARACION }),
            200: respuesta("Repetición equivalente con la misma clave", ref("Declaracion")),
            ...errores(CONFLICTOS_DECLARACION), ...errorMutacion,
          },
        },
      },
      [RUTAS_CONFIGURACION_CANCHAS.revocacion]: {
        parameters: [ambito, declaracionId],
        post: {
          ...privado, operationId: "revocarDeclaracionCompromisos",
          summary: "Revocar una declaración activa del propietario",
          parameters: [origen, clave],
          requestBody: { required: true, content: { "application/json": { schema: objeto({ motivo: texto }) } } },
          responses: { 200: respuesta("Declaración revocada", ref("Declaracion")), ...errores(CONFLICTOS_REVOCACION), ...errorMutacion },
        },
      },
      [RUTA_HORARIOS_TARIFAS_GRAS]: {
        get: {
          operationId: "consultarHorariosTarifasGras",
          summary: "Consultar horarios, disponibilidad y tarifas de una cancha para una fecha",
          description: "Consulta pública sin efectos ni retención, en un único corte de lectura: jornada M04 y resolución CF02 por "
            + "bloque (CF01, retenciones M05, Reservas, OBS01 y política efectiva). No contiene datos personales. La tarifa "
            + "solo se informa en bloques `libre`; la selección y el resumen comercial siguen en `condiciones-gras`.",
          tags: ["Comercial gras"], security: [], "x-urbanpulse-actor": "publico",
          parameters: [parametro("recursoId", "path", id, true), parametro("fecha", "query", fecha, true, "Fecha civil de Lima.")],
          responses: {
            200: respuesta("Horarios y tarifas", ref("HorariosTarifas"), { jornada: EJEMPLO_HORARIOS }),
            400: respuesta("Identificador, fecha o consulta inválidos.", ref("Error")),
            404: respuesta("Cancha no publicada o inexistente.", ref("Error")),
            405: respuesta("Método no admitido.", ref("Error")),
            503: respuesta("Fallo técnico.", ref("Error")),
          },
        },
      },
      [RUTA_AGENDA_OPERATIVA]: {
        parameters: [ambito],
        get: {
          tags: ["Agenda operativa"], security: [{ sesion: [] }], "x-urbanpulse-actor": "propietario",
          operationId: "consultarAgendaOperativa",
          summary: "Agenda centralizada: Reservas confirmadas, retenciones vigentes y ocupaciones CF01 por cancha",
          description: "Solo lectura del titular (permiso `ocupacion:leer`), en un único corte de lectura. Proyecta lo que CF01 y "
            + "M05 ya registran: no crea otra autoridad ni convierte retenciones en Reservas o compromisos externos en Reservas. "
            + `Periodo civil de Lima de hasta ${LIMITES_AGENDA_OPERATIVA.periodoMaximoMs / 86_400_000} días; la respuesta es completa `
            + `(hasta ${LIMITES_AGENDA_OPERATIVA.entradasMaximas} entradas) o 400, sin paginación parcial. Incluye todas las canchas `
            + "de gras, también sin entradas; una cancha vacía no acredita disponibilidad comercial. `canchasRelacionadas` "
            + "indica las canchas que comparten espacio con la de la entrada (cancha completa y divisiones) según la revisión "
            + "espacial aplicable; no son entradas adicionales. Las retenciones no incluyen datos del cliente. "
            + "`compromisosFuturos` resume los compromisos desde ahora, que deben seguir cubiertos al modificar el horario efectivo (D-06).",
          parameters: [
            parametro("desde", "query", civil, true, "Inicio civil de Lima (incluido)."),
            parametro("hasta", "query", civil, true, "Fin civil de Lima (excluido)."),
            parametro("zona", "query", zona, false, "Solo `America/Lima` (valor por defecto)."),
          ],
          responses: {
            200: respuesta("Agenda operativa del periodo", ref("AgendaOperativa"), { dia: EJEMPLO_AGENDA }),
            400: respuesta("Identificador, periodo (máx. 7 días), consulta o volumen inválidos.", ref("Error")),
            401: respuesta("Sesión ausente o inválida.", ref("Error")),
            403: respuesta("Rol o permiso no autorizado.", ref("Error")),
            404: respuesta("Establecimiento fuera del ámbito del titular (respuesta neutral).", ref("Error")),
            405: respuesta("Método no admitido.", ref("Error")),
            409: respuesta("Conflicto: modalidad_incompatible.", objeto({ error: { type: "string", enum: ["modalidad_incompatible"] },
              mensaje: texto })),
            503: respuesta("Fallo técnico o `contencion_temporal`; reintentar.", ref("Error")),
          },
        },
      },
    },
    schemas: {
      UX02CanchaAgenda: objeto({
        recursoId: id, nombre: { type: "string" }, activo: { type: "boolean" },
        tipo: { type: "string", enum: TIPOS_CANCHA_AGENDA },
        completaId: { ...id, description: "Solo en `division`: cancha completa que la contiene." },
        divisiones: { ...arreglo(id), description: "Solo en `completa`: divisiones contenidas." },
      }, ["recursoId", "nombre", "activo", "tipo"]),
      UX02EntradaAgenda: objeto({
        origen: { type: "string", enum: ORIGENES_AGENDA },
        recursoId: id, periodo: ref("Ventana"),
        canchasRelacionadas: { ...arreglo(id), description: "Canchas que comparten espacio con la de la entrada." },
        reservaId: { ...id, description: "Solo en `reserva_urbanpulse`." },
        venceEn: { ...fechaUtc, description: "Solo en `retencion_temporal`: fin de la retención." },
        ocupacionId: id, revision, revisionEspacial: revision,
        categoria: { type: "string", description: "Restricción: mantenimiento, limpieza, reparacion, cierre_temporal u otra." },
        canal: { type: "string", enum: canalesCf01 }, motivo: texto,
      }, ["origen", "recursoId", "periodo", "canchasRelacionadas"]),
      UX02AgendaOperativa: objeto({
        establecimientoId: id, periodo: ref("Ventana"), consultadaEn: fechaUtc,
        canchas: arreglo(ref("CanchaAgenda")),
        entradas: arreglo(ref("EntradaAgenda"), { maxItems: LIMITES_AGENDA_OPERATIVA.entradasMaximas }),
        compromisosFuturos: objeto({
          total: { type: "integer", minimum: 0 }, completo: { type: "boolean" },
          proximos: arreglo(ref("EntradaAgenda"), { maxItems: 5 }),
        }),
      }),
      UX02Error: objeto({ error: { type: "string" }, mensaje: { type: "string" } }),
      UX02Ventana: objeto({ inicio: civil, fin: civil, zona }),
      UX02Declaracion: objeto({
        declaracionId: id, origen: { type: "string", enum: ["declaracion-propietario"] },
        tipo: { type: "string", enum: TIPOS_DECLARACION }, revisionEspacial: revision, ventana: ref("Ventana"),
        emitidaEn: fechaUtc, estado: { type: "string", enum: ESTADOS_DECLARACION }, revocadaEn: fechaUtc, motivoRevocacion: texto,
      }, ["declaracionId", "origen", "tipo", "revisionEspacial", "ventana", "emitidaEn", "estado"]),
      UX02Declaraciones: objeto({ establecimientoId: id, vigente: nulo(ref("Declaracion")), historial: arreglo(ref("Declaracion")) }),
      UX02EntradaDeclaracion: objeto({ tipo: { type: "string", enum: TIPOS_DECLARACION }, revisionEspacial: revision, hasta: fecha },
        ["tipo", "revisionEspacial"]),
      UX02Compromiso: objeto({
        cancha: { ...id, description: "recursoId existente del establecimiento o `ref` de `altas`." },
        periodo: ref("Ventana"), canal: { type: "string", enum: canalesCf01 }, motivo: texto,
      }, ["cancha", "periodo", "canal"]),
      UX02ConfiguracionCanchas: objeto({
        revisionEsperada: nulo(revision), vigenciaDesde: civil,
        altas: arreglo(objeto({ ref: id, nombre: { type: "string", minLength: 1, maxLength: 80 } }),
          { maxItems: LIMITES_CONFIGURACION_CANCHAS.altas }),
        divisiones: arreglo(objeto({ principal: id, partes: arreglo(id, { minItems: 2, maxItems: 2 }) }),
          { maxItems: LIMITES_CONFIGURACION_CANCHAS.divisiones }),
        activar: arreglo(id),
        // D-08 (ADM01): separaciones de canchas divisibles y retiros de canchas independientes.
        separaciones: arreglo(objeto({ principal: id, conservar: { type: "string", enum: ["completa", "partes"],
          description: "`completa`: salen las divisiones y la principal queda independiente; `partes`: sale la principal." } }),
        { maxItems: LIMITES_CONFIGURACION_CANCHAS.separaciones }),
        retiros: arreglo(id, { maxItems: LIMITES_CONFIGURACION_CANCHAS.retiros, uniqueItems: true }),
        declaracion: objeto({
          tipo: { type: "string", enum: ["sin_compromisos_pendientes", "compromisos_registrados"] }, hasta: fecha,
          compromisos: arreglo(ref("Compromiso"), { maxItems: LIMITES_CONFIGURACION_CANCHAS.compromisos }),
        }, ["tipo"]),
      }, ["revisionEsperada", "declaracion"]),
      UX02Cancha: objeto({
        recursoId: id, nombre: { type: "string" }, activo: { type: "boolean" },
        tipo: { type: "string", enum: ["independiente", "divisible", "division"] },
        divisiones: arreglo(id), principalId: id,
        papelVigente: { ...nulo({ type: "string", enum: ["independiente", "divisible", "division"] }),
          description: "Papel en la revisión vigente ahora; null si la cancha solo figura en una revisión programada." },
        configuracionComercial: { type: "string", enum: ["heredada", "propia"] },
        publicable: { type: "boolean" }, pendientes: arreglo(pendiente),
        fueraDeDistribucion: { type: "boolean", description: "D-08: ausente de la última configuración (retirada o separada), ya efectiva o programada; mientras no rige conserva papelVigente y sigue reservable (ver salidasProgramadas). No vuelve a la distribución y conserva su historial." },
      }, ["recursoId", "nombre", "activo", "tipo", "papelVigente", "configuracionComercial", "publicable", "pendientes"]),
      UX02EstadoCanchas: objeto({
        establecimientoId: id, consultadaEn: fechaUtc, revisionEspacial: nulo(revision), vigenteDesde: nulo(civil),
        estadoRevision: { ...nulo({ type: "string", enum: ["vigente", "programada"] }),
          description: "Estado de la última revisión (la administrada): `programada` si `vigenteDesde` es posterior a `consultadaEn`." },
        revisionVigente: { ...nulo(objeto({ revisionEspacial: revision, vigenteDesde: civil })),
          description: "Revisión en vigor en `consultadaEn`; la disponibilidad actual se resuelve con ella, nunca con una programada." },
        horario: { type: "string", enum: ["registrado", "pendiente"] },
        politicaComercial: { type: "string", enum: ["registrada", "pendiente"] },
        validacionTecnica: { type: "string", enum: ["vigente", "pendiente"] },
        cobertura: { type: "string", enum: ["acreditada", "indeterminada"] },
        declaracion: { oneOf: [ref("Declaracion"), objeto({ estado: { type: "string", enum: ["ausente"] } })] },
        canchas: arreglo(ref("Cancha")),
        siguientePaso: { type: "string", enum: ["registrar_horario", "registrar_politica_comercial", "configurar_canchas",
          "declarar_compromisos", "activar_canchas", "validacion_tecnica_pendiente", "listo"] },
        salidasProgramadas: arreglo(objeto({ recursoId: id, nombre: { type: "string" }, desde: fechaUtc,
          motivo: { type: "string", enum: ["retiro", "separacion"] } })),
      }, ["establecimientoId", "consultadaEn", "revisionEspacial", "vigenteDesde", "estadoRevision", "revisionVigente", "horario",
        "politicaComercial", "validacionTecnica", "cobertura", "declaracion", "canchas", "siguientePaso"]),
      UX02ResultadoConfiguracion: objeto({
        resultado: objeto({
          revisionEspacial: revision, vigenteDesde: civil,
          recursosCreados: arreglo(objeto({ ref: id, recursoId: id, nombre: { type: "string" } })),
          activados: arreglo(id),
          noActivados: arreglo(objeto({ recursoId: id, pendientes: arreglo(pendiente) })),
          declaracionId: id, compromisosRegistrados: arreglo(id),
          retirados: arreglo(id),
          separados: arreglo(objeto({ principal: id, conservar: { type: "string", enum: ["completa", "partes"] }, salen: arreglo(id) })),
        }, ["revisionEspacial", "vigenteDesde", "recursosCreados", "activados", "noActivados", "declaracionId", "compromisosRegistrados"]),
        estado: ref("EstadoCanchas"),
      }),
      UX02BloqueHorario: objeto({
        bloqueId: { type: "string" }, inicio: horaCivil, fin: horaCivil,
        estado: { type: "string", enum: ESTADOS_HORARIOS_TARIFAS },
        motivo: { type: "string", enum: MOTIVOS_NO_DISPONIBLE },
        franja: nulo({ type: "string", enum: ["diurna", "nocturna"] }),
        tarifaCentimos: nulo({ type: "integer", minimum: 1 }),
      }, ["bloqueId", "inicio", "fin", "estado", "franja", "tarifaCentimos"]),
      UX02HorariosTarifas: objeto({
        establecimientoId: id, recursoId: id, fecha, referenciaTemporal: { type: "string", enum: ["America/Lima"] },
        consultadaEn: fechaUtc, estadoConfiguracion: { type: "string", enum: ["generada", "cerrada", "indeterminada"] },
        motivoConfiguracion: { type: "string" }, moneda: { type: "string", enum: ["PEN"] },
        condicionesPago: nulo(objeto({ modalidadPago: refGras("ModalidadPago"), adelanto: nulo(refGras("AdelantoConfig")) })),
        bloques: arreglo(ref("BloqueHorario")),
      }, ["establecimientoId", "recursoId", "fecha", "referenciaTemporal", "consultadaEn", "estadoConfiguracion", "moneda",
        "condicionesPago", "bloques"]),
    },
  };
}
