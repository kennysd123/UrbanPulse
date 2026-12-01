import { CRITERIOS_TARIFA_VALIDOS } from "../../establecimientos/dominio/establecimiento.js";
import {
  ERRORES_RECURSOS_PROPIOS, RUTA_ACTIVAR_RECURSO_PROPIO, RUTA_DESACTIVAR_RECURSO_PROPIO,
  RUTA_RECURSO_PROPIO, RUTA_RECURSOS_PROPIOS,
} from "./controlador-recursos-propios-demo.js";

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const cerrado = (properties: Record<string, unknown>, required: string[]) => ({
  type: "object", additionalProperties: false, properties, required,
});
const texto = { type: "string", minLength: 1, pattern: "\\S" };
const entero = (minimum: number) => ({ type: "integer", minimum, maximum: Number.MAX_SAFE_INTEGER });
const tarifa = cerrado({
  concepto: texto, montoCentimos: entero(0), moneda: { type: "string", enum: ["PEN"] },
  criterio: { type: "string", enum: CRITERIOS_TARIFA_VALIDOS },
}, ["concepto", "montoCentimos", "moneda", "criterio"]);
const editables = { nombre: texto, capacidadReferencial: entero(1), tarifaReferencial: tarifa };
export const esquemasRecursosPropios = {
  AltaRecursoPropioDemo: cerrado(editables, ["nombre"]),
  EdicionRecursoPropioDemo: {
    ...cerrado({
      ...editables, capacidadReferencial: { ...entero(1), nullable: true },
      tarifaReferencial: { ...tarifa, nullable: true },
    }, []),
    minProperties: 1,
  },
  RecursoPropioDemo: cerrado({
    ...editables, recursoId: texto, establecimientoId: texto, modalidad: texto, activo: { type: "boolean" },
  }, ["recursoId", "establecimientoId", "nombre", "modalidad", "activo"]),
  RespuestaRecursoPropioDemo: cerrado({ recurso: ref("RecursoPropioDemo") }, ["recurso"]),
  RespuestaActividadRecursoPropioDemo: cerrado({
    recurso: ref("RecursoPropioDemo"), cambioAplicado: { type: "boolean" },
  }, ["recurso", "cambioAplicado"]),
  ListadoRecursosPropiosDemo: cerrado({
    recursos: { type: "array", items: ref("RecursoPropioDemo"), maxItems: 50 },
    navegacion: ref("NavegacionColeccion"),
  }, ["recursos", "navegacion"]),
};

const alta = {
  nombre: "Cancha auxiliar", capacidadReferencial: 12,
  tarifaReferencial: { concepto: "Alquiler referencial", montoCentimos: 8000, moneda: "PEN", criterio: "por_hora" },
};
const contexto = {
  recursoId: "demo-rec-00000000-0000-4000-8000-000000000001", establecimientoId: "demo-est-cancha-01",
  modalidad: "gras_sintetico", activo: false,
};
const recurso = { ...contexto, ...alta };
const parche = { nombre: "Cancha auxiliar renovada", capacidadReferencial: null };
const editado = { ...contexto, nombre: parche.nombre, tarifaReferencial: alta.tarifaReferencial };
const json = <T>(schema: unknown, example: T) => ({ "application/json": { schema, example } });
const noStore = { "Cache-Control": { required: true, schema: { type: "string", enum: ["no-store"] } } };
const seguridad = [{ bearerPropietarioDemo: [] }];
const parametroEst = { name: "establecimientoId", in: "path", required: true, schema: texto, example: contexto.establecimientoId };
const parametroRecurso = { name: "recursoId", in: "path", required: true, schema: texto, example: contexto.recursoId };
const base = { tags: ["Recursos del propietario"], security: seguridad };

function errores(detalle: boolean, escritura = false, accion = false) {
  return Object.fromEntries(Object.entries(ERRORES_RECURSOS_PROPIOS)
    .filter(([estado, [codigo]]) => estado !== "compromisos-no-acreditados" && (codigo !== 409 ||
      (escritura && (detalle || estado === "establecimiento-retirado"))))
    .map(([, [codigo, error, mensaje]]) => [String(codigo), {
      description: mensaje,
      headers: {
        ...noStore,
        ...(codigo === 405 ? { Allow: { schema: { type: "string", enum: [accion ? "POST" : detalle ? "GET, PATCH" : "GET, POST"] } } } : {}),
        ...(codigo === 401 ? { "WWW-Authenticate": { schema: { type: "string", enum: ["Bearer"] } } } : {}),
      },
      content: json(cerrado({ error: texto, mensaje: texto }, ["error", "mensaje"]), { error, mensaje }),
    }]));
}

function respuestaRecurso<T extends typeof editado>(descripcion: string, dato: T, creado = false) {
  return {
    description: descripcion,
    headers: { ...noStore, ...(creado ? { Location: { required: true, schema: texto } } : {}) },
    content: json(ref("RespuestaRecursoPropioDemo"), { recurso: dato }),
  };
}

const erroresEdicion = errores(true, true);
const conflictoEdicion = erroresEdicion["409"];
const conflictos = Object.values(ERRORES_RECURSOS_PROPIOS).filter(([codigo]) => codigo === 409);
const ejemplosConflicto = conflictos.filter(([, error]) => error !== "compromisos_no_acreditados")
  .map(([, error, mensaje]) => [error, { value: { error, mensaje } }]);

function accionActividad(accion: "activar" | "desactivar") {
  const activar = accion === "activar";
  const ayuda = "Requiere titularidad y modalidad compatible en un establecimiento en borrador o publicado. Sin cuerpo ni parámetros query.";
  const activo = { ...recurso, activo: true };
  const ejemplos = activar ? {
    activado: { value: { recurso: activo, cambioAplicado: true } },
    yaActivo: { value: { recurso: activo, cambioAplicado: false } },
  } : {
    yaInactivo: { value: { recurso, cambioAplicado: false } },
  };
  return {
    ...base,
    operationId: `${accion}RecursoPropioDemo`,
    summary: activar ? "Activar un recurso propio" : "Solicitar desactivación de un recurso propio",
    description: activar
      ? `${ayuda} Solo modifica activo. Una ficha ya publicada aplica sus filtros vigentes. La acción conserva la publicación y no acredita disponibilidad ni reserva.`
      : `${ayuda} Un recurso activo devuelve 409 por falta de evidencia completa de compromisos. Se conservan vínculos y solicitudes.`,
    parameters: [parametroEst, parametroRecurso],
    responses: {
      ...errores(true, false, true),
      "200": {
        description: "Estado del recurso y confirmación de si la acción aplicó un cambio.",
        headers: noStore,
        content: { "application/json": { schema: ref("RespuestaActividadRecursoPropioDemo"), examples: ejemplos } },
      },
      "409": {
        description: activar
          ? "Establecimiento retirado o modalidad incompatible."
          : "Establecimiento retirado, modalidad incompatible o compromisos no acreditados.",
        headers: noStore,
        content: { "application/json": {
          schema: conflictoEdicion.content["application/json"].schema,
          examples: Object.fromEntries(activar ? ejemplosConflicto :
            conflictos.map(([, error, mensaje]) => [error, { value: { error, mensaje } }])),
        } },
      },
    },
  };
}

export const rutasRecursosPropios = {
  [RUTA_ACTIVAR_RECURSO_PROPIO]: { post: accionActividad("activar") },
  [RUTA_DESACTIVAR_RECURSO_PROPIO]: { post: accionActividad("desactivar") },
  [RUTA_RECURSOS_PROPIOS]: {
    get: {
      ...base, operationId: "listarRecursosPropiosDemo", summary: "Listar recursos propios activos e inactivos",
      parameters: [
        parametroEst,
        { name: "limite", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
        { name: "desplazamiento", in: "query", schema: { type: "integer", minimum: 0, maximum: 10000, default: 0 } },
      ],
      responses: {
        "200": { description: "Inventario privado.", headers: noStore, content: json(ref("ListadoRecursosPropiosDemo"), {
          recursos: [recurso],
          navegacion: { limite: 20, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false },
        }) },
        ...errores(false),
      },
    },
    post: {
      ...base, operationId: "registrarRecursoPropioDemo", summary: "Registrar un recurso inactivo",
      description: "El backend deriva la modalidad. Se excluyen ID, establecimiento, modalidad, actividad y titularidad del cuerpo.",
      parameters: [parametroEst],
      requestBody: { required: true, content: json(ref("AltaRecursoPropioDemo"), alta) },
      responses: { "201": respuestaRecurso("Recurso inactivo registrado.", recurso, true), ...errores(false, true) },
    },
  },
  [RUTA_RECURSO_PROPIO]: {
    get: {
      ...base, operationId: "consultarRecursoPropioDemo", summary: "Consultar un recurso propio",
      parameters: [parametroEst, parametroRecurso],
      responses: { "200": respuestaRecurso("Detalle de recurso propio.", recurso), ...errores(true) },
    },
    patch: {
      ...base, operationId: "editarRecursoPropioDemo", summary: "Editar datos referenciales de recurso propio",
      description: "Conserva campos omitidos. null limpia capacidad o tarifa. La actividad, modalidad y pertenencia se conservan.",
      parameters: [parametroEst, parametroRecurso],
      requestBody: { required: true, content: json(ref("EdicionRecursoPropioDemo"), parche) },
      responses: {
        "200": respuestaRecurso("Recurso editado.", editado),
        ...erroresEdicion,
        "409": {
          ...conflictoEdicion,
          description: "Establecimiento retirado o modalidad histórica incompatible.",
          content: { "application/json": {
            schema: conflictoEdicion.content["application/json"].schema,
            examples: Object.fromEntries(ejemplosConflicto),
          } },
        },
      },
    },
  },
};
