import { DESAFIO_SESION } from "../../usuarios/presentacion/http-usuarios.js";
import { CRITERIOS_TARIFA_VALIDOS } from "../../establecimientos/dominio/establecimiento.js";
import { LIMITE_CUERPO_M02 } from "../../establecimientos/dominio/gestion-https.js";
import {
  ERRORES_CONFLICTO_M03, ERRORES_M03, RUTA_ACTIVAR_RECURSO_HTTPS, RUTA_DESACTIVAR_RECURSO_HTTPS,
  RUTA_RECURSO_HTTPS, RUTA_RECURSOS_HTTPS,
} from "./http-recursos-https.js";

const ref = (nombre: string) => ({ $ref: "#/components/schemas/M03" + nombre });
const cerrado = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object", additionalProperties: false, properties, ...(required.length ? { required } : {}),
});
const texto = { type: "string", minLength: 1, pattern: "\\S" };
const nulo = { type: "null" };
const permiteBorrar = (schema: object) => ({ anyOf: [schema, nulo] });
const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const entero = (minimum: number) => ({ type: "integer", minimum, maximum: Number.MAX_SAFE_INTEGER });
const booleano = { type: "boolean" };

const tarifa = cerrado({
  concepto: texto,
  montoCentimos: entero(0),
  moneda: { type: "string", enum: ["PEN"] },
  criterio: { type: "string", enum: CRITERIOS_TARIFA_VALIDOS },
}, ["concepto", "montoCentimos", "moneda", "criterio"]);

const editables = {
  nombre: texto,
  capacidadReferencial: entero(1),
  tarifaReferencial: tarifa,
};

const altaEjemplo = {
  nombre: "Cancha auxiliar",
  capacidadReferencial: 12,
  tarifaReferencial: { concepto: "Alquiler referencial", montoCentimos: 8000, moneda: "PEN", criterio: "por_hora" },
};

const ejemplosModalidades = {
  cancha: {
    value: {
      recursoId: "rec-cancha-01", establecimientoId: "est-cancha-01",
      nombre: "Cancha auxiliar", modalidad: "gras_sintetico", activo: false,
      capacidadReferencial: 12, tarifaReferencial: altaEjemplo.tarifaReferencial,
    },
  },
  karaoke: {
    value: {
      recursoId: "rec-karaoke-01", establecimientoId: "est-karaoke-01",
      nombre: "Sala pequeña", modalidad: "karaoke_box", activo: false,
      capacidadReferencial: 8,
      tarifaReferencial: { concepto: "Sala por hora", montoCentimos: 5500, moneda: "PEN", criterio: "por_hora" },
    },
  },
  salon: {
    value: {
      recursoId: "rec-salon-01", establecimientoId: "est-salon-01",
      nombre: "Salón principal", modalidad: "salon", activo: false,
      capacidadReferencial: 150,
      tarifaReferencial: { concepto: "Alquiler referencial", montoCentimos: 180000, moneda: "PEN", criterio: "por_evento" },
    },
  },
  recreo: {
    value: {
      recursoId: "rec-recreo-01", establecimientoId: "est-recreo-01",
      nombre: "Ambiente familiar", modalidad: "recreo", activo: false,
      capacidadReferencial: 40,
      tarifaReferencial: { concepto: "Ingreso referencial", montoCentimos: 2500, moneda: "PEN", criterio: "por_persona" },
    },
  },
};

const recursoEjemplo = ejemplosModalidades.cancha.value;
const recursoEditado = {
  ...recursoEjemplo,
  nombre: "Cancha auxiliar renovada",
  capacidadReferencial: undefined,
};
delete recursoEditado.capacidadReferencial;

const cabecerasPrivadas = { "Cache-Control": { required: true, schema: { type: "string", const: "no-store" } } };
const seguridad = [{ sesion: [] }];
const paramEst = { name: "establecimientoId", in: "path", required: true, schema: id, example: "est-cancha-01" };
const paramRec = { name: "recursoId", in: "path", required: true, schema: id, example: "rec-cancha-01" };
const paramsPag = [
  { name: "limite", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
  { name: "desplazamiento", in: "query", schema: { type: "integer", minimum: 0, maximum: 10000, default: 0 } },
];

type CodigoComun = keyof typeof ERRORES_M03;

function respuestasErrores(codigos: readonly CodigoComun[], allow: string, con409?: readonly (keyof typeof ERRORES_CONFLICTO_M03)[]) {
  const base: Record<string, unknown> = Object.fromEntries(([...codigos, 405, 503] as const).map(c => [String(c), {
    description: ERRORES_M03[c].mensaje,
    headers: {
      ...cabecerasPrivadas,
      ...(c === 401 ? { "WWW-Authenticate": { schema: { type: "string", const: DESAFIO_SESION } } } : {}),
      ...(c === 405 ? { Allow: { schema: { type: "string", const: allow } } } : {}),
    },
    content: { "application/json": { schema: ref("Error"), example: ERRORES_M03[c] } },
  }]));
  if (con409?.length) {
    base["409"] = {
      description: "Conflicto de estado, modalidad o falta de evidencia de compromisos.",
      headers: cabecerasPrivadas,
      content: {
        "application/json": {
          schema: ref("Error"),
          examples: Object.fromEntries(con409.map(k => [k, { value: ERRORES_CONFLICTO_M03[k] }])),
        },
      },
    };
  }
  return base;
}

const lectura = [400, 401, 403, 404] as const;
const escritura = [400, 401, 403, 404, 413, 415] as const;

/** Fragmento OpenAPI 3.1 para las seis operaciones privadas de Recursos (M03 R1). */
export function openapiRecursosHttps() {
  return {
    paths: {
      [RUTA_RECURSOS_HTTPS]: {
        get: {
          operationId: "listarRecursosPropios",
          summary: "Propietario · listar recursos propios",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst, ...paramsPag],
          responses: {
            "200": {
              description: "Inventario privado paginado del establecimiento.",
              headers: cabecerasPrivadas,
              content: {
                "application/json": {
                  schema: ref("ListadoRecursos"),
                  example: {
                    recursos: [recursoEjemplo],
                    navegacion: {
                      limite: 20, desplazamiento: 0, hayMas: false,
                      siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false,
                    },
                  },
                },
              },
            },
            ...respuestasErrores(lectura, "GET, POST"),
          },
        },
        post: {
          operationId: "registrarRecursoPropio",
          summary: "Propietario · registrar recurso inactivo",
          description: "Deriva modalidad desde la categoría del establecimiento e inicializa activo en false.",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst],
          requestBody: {
            required: true,
            description: `JSON UTF-8 cerrado de hasta ${LIMITE_CUERPO_M02} bytes. Origin HTTPS exacto.`,
            content: { "application/json": { schema: ref("AltaRecurso"), example: altaEjemplo } },
          },
          responses: {
            "201": {
              description: "Recurso inactivo creado.",
              headers: { ...cabecerasPrivadas, Location: { required: true, schema: { type: "string" } } },
              content: {
                "application/json": {
                  schema: ref("RespuestaRecurso"),
                  examples: {
                    cancha: { value: { recurso: ejemplosModalidades.cancha.value } },
                    karaoke: { value: { recurso: ejemplosModalidades.karaoke.value } },
                    salon: { value: { recurso: ejemplosModalidades.salon.value } },
                    recreo: { value: { recurso: ejemplosModalidades.recreo.value } },
                  },
                },
              },
            },
            ...respuestasErrores(escritura, "GET, POST", ["establecimiento_retirado"]),
          },
        },
      },
      [RUTA_RECURSO_HTTPS]: {
        get: {
          operationId: "consultarRecursoPropio",
          summary: "Propietario · consultar detalle de recurso propio",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst, paramRec],
          responses: {
            "200": {
              description: "Detalle privado del recurso.",
              headers: cabecerasPrivadas,
              content: { "application/json": { schema: ref("RespuestaRecurso"), example: { recurso: recursoEjemplo } } },
            },
            ...respuestasErrores(lectura, "GET, PATCH"),
          },
        },
        patch: {
          operationId: "editarRecursoPropio",
          summary: "Propietario · editar datos referenciales del recurso",
          description: "Conserva campos omitidos, modalidad y actividad. null limpia capacidad o tarifa.",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst, paramRec],
          requestBody: {
            required: true,
            description: `JSON UTF-8 cerrado de hasta ${LIMITE_CUERPO_M02} bytes. Origin HTTPS exacto.`,
            content: {
              "application/json": {
                schema: ref("EdicionRecurso"),
                example: { nombre: "Cancha auxiliar renovada", capacidadReferencial: null },
              },
            },
          },
          responses: {
            "200": {
              description: "Recurso actualizado.",
              headers: cabecerasPrivadas,
              content: { "application/json": { schema: ref("RespuestaRecurso"), example: { recurso: recursoEditado } } },
            },
            ...respuestasErrores(escritura, "GET, PATCH", ["establecimiento_retirado", "modalidad_incompatible"]),
          },
        },
      },
      [RUTA_ACTIVAR_RECURSO_HTTPS]: {
        post: {
          operationId: "activarRecursoPropio",
          summary: "Propietario · activar recurso propio",
          description: "Origin HTTPS exacto. Sin cuerpo ni parámetros query.",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst, paramRec],
          responses: {
            "200": {
              description: "Estado actualizado o idempotente sin escritura.",
              headers: cabecerasPrivadas,
              content: {
                "application/json": {
                  schema: ref("RespuestaActividad"),
                  examples: {
                    activado: { value: { recurso: { ...recursoEjemplo, activo: true }, cambioAplicado: true } },
                    yaActivo: { value: { recurso: { ...recursoEjemplo, activo: true }, cambioAplicado: false } },
                  },
                },
              },
            },
            ...respuestasErrores(lectura, "POST", ["establecimiento_retirado", "modalidad_incompatible"]),
          },
        },
      },
      [RUTA_DESACTIVAR_RECURSO_HTTPS]: {
        post: {
          operationId: "desactivarRecursoPropio",
          summary: "Propietario · solicitar desactivación de recurso propio",
          description: "Origin HTTPS exacto. Un recurso activo devuelve 409 compromisos_no_acreditados en R1.",
          tags: ["Recursos"],
          security: seguridad,
          parameters: [paramEst, paramRec],
          responses: {
            "200": {
              description: "Recurso ya inactivo sin escritura.",
              headers: cabecerasPrivadas,
              content: {
                "application/json": {
                  schema: ref("RespuestaActividad"),
                  example: { recurso: recursoEjemplo, cambioAplicado: false },
                },
              },
            },
            ...respuestasErrores(lectura, "POST", [
              "establecimiento_retirado", "modalidad_incompatible", "compromisos_no_acreditados",
            ]),
          },
        },
      },
    },
    schemas: {
      M03TarifaReferencial: tarifa,
      M03AltaRecurso: cerrado(editables, ["nombre"]),
      M03EdicionRecurso: {
        ...cerrado({
          ...editables,
          capacidadReferencial: permiteBorrar(entero(1)),
          tarifaReferencial: permiteBorrar(tarifa),
        }),
        minProperties: 1,
      },
      M03Recurso: cerrado({
        recursoId: id,
        establecimientoId: id,
        nombre: texto,
        modalidad: { type: "string", enum: ["gras_sintetico", "karaoke_box", "salon", "recreo"] },
        activo: booleano,
        capacidadReferencial: entero(1),
        tarifaReferencial: tarifa,
      }, ["recursoId", "establecimientoId", "nombre", "modalidad", "activo"]),
      M03RespuestaRecurso: cerrado({ recurso: ref("Recurso") }, ["recurso"]),
      M03RespuestaActividad: cerrado({ recurso: ref("Recurso"), cambioAplicado: booleano }, ["recurso", "cambioAplicado"]),
      M03Navegacion: cerrado({
        limite: entero(1),
        desplazamiento: entero(0),
        hayMas: booleano,
        siguienteDesplazamiento: permiteBorrar(entero(0)),
        limiteNavegacionAlcanzado: booleano,
      }, ["limite", "desplazamiento", "hayMas", "siguienteDesplazamiento", "limiteNavegacionAlcanzado"]),
      M03ListadoRecursos: cerrado({
        recursos: { type: "array", items: ref("Recurso"), maxItems: 50 },
        navegacion: ref("Navegacion"),
      }, ["recursos", "navegacion"]),
      M03Error: cerrado({ error: texto, mensaje: texto }, ["error", "mensaje"]),
    },
  };
}
