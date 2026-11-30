import { CATEGORIAS_VALIDAS, DISTRITOS_DEMO_VALIDOS } from "../dominio/establecimiento.js";
import {
  ERRORES_EDICION_BORRADOR, ERRORES_FICHA_BORRADOR, ERRORES_LISTADO_BORRADORES,
  ERRORES_REGISTRO_ESTABLECIMIENTO, LIMITE_REGISTRO_ESTABLECIMIENTO, METODOS_FICHA_CON_EDICION,
} from "./controlador-registro-establecimiento-demo.js";

import { PAGINACION_BORRADORES } from "../aplicacion/consultar-borradores-propietario-demo.js";

const texto = { type: "string", minLength: 1, pattern: "\\S" };
const datos = {
  nombrePublico: texto,
  categoria: { type: "string", enum: CATEGORIAS_VALIDAS },
  descripcionPublica: texto,
  ubicacion: {
    type: "object",
    additionalProperties: false,
    required: ["distrito", "direccionCivil"],
    properties: {
      distrito: { type: "string", enum: DISTRITOS_DEMO_VALIDOS },
      direccionCivil: texto,
      referencia: texto,
      coordenadas: {
        type: "object",
        additionalProperties: false,
        required: ["latitud", "longitud"],
        properties: {
          latitud: { type: "number", minimum: -90, maximum: 90 },
          longitud: { type: "number", minimum: -180, maximum: 180 },
        },
      },
    },
  },
};
const requeridos = ["nombrePublico", "categoria", "ubicacion"];

export const esquemasRegistroEstablecimientoDemo = {
  EntradaRegistroEstablecimiento: {
    type: "object", additionalProperties: false, required: requeridos, properties: datos,
  },
  BorradorEstablecimientoRegistrado: {
    type: "object", additionalProperties: false,
    required: ["establecimientoId", "estadoPublicacion", ...requeridos],
    properties: {
      establecimientoId: { type: "string", description: "Identificador generado por el backend." },
      estadoPublicacion: { type: "string", enum: ["borrador"] },
      ...datos,
    },
  },
};

const ejemplo = {
  nombrePublico: "Cancha Norte",
  categoria: "cancha",
  ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Demostración 101" },
};
const ejemploBorrador = {
  establecimientoId: "demo-est-00000000-0000-4000-8000-000000000001",
  estadoPublicacion: "borrador",
  ...ejemplo,
};
const noStore = { schema: { type: "string", enum: ["no-store"] } };

function respuestasError(
  errores: Readonly<Record<string, readonly [number, string, string]>>,
  permitir: string,
) {
  return Object.fromEntries(Object.values(errores).map(([estado, error, mensaje]) => [
    String(estado), {
      description: mensaje,
      headers: {
        "Cache-Control": noStore,
        ...(estado === 401 ? { "WWW-Authenticate": { schema: { type: "string", enum: ["Bearer"] } } } : {}),
        ...(estado === 405 ? { Allow: { schema: { type: "string", enum: [permitir] } } } : {}),
      },
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Error" }, example: { error, mensaje } },
      },
    },
  ]));
}

export function operacionRegistroEstablecimientoDemo(conListado = false) {
  return {
    operationId: "registrarEstablecimientoPropietarioDemo",
    tags: ["Establecimientos del propietario"],
    summary: "Registrar un establecimiento en borrador",
    description: `Demo local sintética. Requiere permiso de registro. El borrador y su titularidad se confirman juntos. Límite del cuerpo: ${LIMITE_REGISTRO_ESTABLECIMIENTO} bytes.`,
    security: [{ bearerPropietarioDemo: [] }],
    parameters: [],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/EntradaRegistroEstablecimiento" },
          examples: {
            alta: { summary: "Alta válida", value: ejemplo },
            protegido: {
              summary: "Rechazado: estado suministrado por el cliente",
              value: { ...ejemplo, estadoPublicacion: "publicado" },
            },
          },
        },
      },
    },
    responses: {
      "201": {
        description: "Borrador propio confirmado",
        headers: { "Cache-Control": noStore },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/BorradorEstablecimientoRegistrado" },
            example: ejemploBorrador,
          },
        },
      },
      ...respuestasError(
        conListado
          ? { ...ERRORES_REGISTRO_ESTABLECIMIENTO, "metodo-no-permitido": ERRORES_LISTADO_BORRADORES["metodo-no-permitido"] }
          : ERRORES_REGISTRO_ESTABLECIMIENTO,
        conListado ? "GET, POST" : "POST",
      ),
    },
  };
}

export const esquemasListadoBorradoresDemo = {
  ColeccionBorradoresPropietario: {
    type: "object",
    additionalProperties: false,
    required: ["establecimientos", "navegacion"],
    properties: {
      establecimientos: {
        type: "array",
        items: { $ref: "#/components/schemas/BorradorEstablecimientoRegistrado" },
      },
      navegacion: {
        type: "object",
        additionalProperties: false,
        required: ["limite", "desplazamiento", "hayMas", "siguienteDesplazamiento", "limiteNavegacionAlcanzado"],
        properties: {
          limite: { type: "integer", minimum: 1, maximum: 50 },
          desplazamiento: { type: "integer", minimum: 0, maximum: 10000 },
          hayMas: { type: "boolean" },
          siguienteDesplazamiento: { type: "integer", nullable: true, minimum: 0, maximum: 10000 },
          limiteNavegacionAlcanzado: { type: "boolean" },
        },
      },
    },
  },
};

export function operacionListadoBorradoresDemo() {
  return {
    operationId: "listarBorradoresPropietarioDemo",
    tags: ["Establecimientos del propietario"],
    summary: "Listar borradores propios",
    description: "Requiere permiso de consulta. Orden binario ascendente por identificador. Cada página es una consulta independiente.",
    security: [{ bearerPropietarioDemo: [] }],
    parameters: Object.entries(PAGINACION_BORRADORES).map(([name, reglas]) => ({
      name, in: "query", required: false,
      description: "Entero decimal canónico, sin repetir el parámetro.",
      schema: { type: "integer", minimum: reglas.minimo, maximum: reglas.maximo, default: reglas.predeterminado },
    })),
    responses: {
      "200": {
        description: "Colección de borradores propios, incluso vacía",
        headers: { "Cache-Control": noStore },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ColeccionBorradoresPropietario" },
            example: {
              establecimientos: [ejemploBorrador],
              navegacion: {
                limite: 20, desplazamiento: 0, hayMas: false,
                siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false,
              },
            },
          },
        },
      },
      ...respuestasError(ERRORES_LISTADO_BORRADORES, "GET, POST"),
    },
  };
}

const parametroEstablecimientoId = {
  name: "establecimientoId", in: "path", required: true,
  schema: { type: "string", minLength: 1, maxLength: 64, pattern: "^[a-zA-Z0-9_-]{1,64}$" },
  example: ejemploBorrador.establecimientoId,
};

export function operacionFichaBorradorDemo(conEdicion = false) {
  return {
    operationId: "consultarBorradorPropietarioDemo",
    tags: ["Establecimientos del propietario"],
    summary: "Consultar un borrador propio por identificador",
    description: "Requiere permiso de consulta. La ficha solo admite el identificador de ruta y no admite cuerpo.",
    security: [{ bearerPropietarioDemo: [] }],
    parameters: [parametroEstablecimientoId],
    responses: {
      "200": {
        description: "Borrador propio encontrado",
        headers: { "Cache-Control": noStore },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/BorradorEstablecimientoRegistrado" },
            example: ejemploBorrador,
          },
        },
      },
      ...respuestasError(
        conEdicion ? { ...ERRORES_FICHA_BORRADOR, "metodo-no-permitido": METODOS_FICHA_CON_EDICION } : ERRORES_FICHA_BORRADOR,
        conEdicion ? "GET, PATCH" : "GET",
      ),
    },
  };
}

export const esquemaEdicionBorradorDemo = {
  CambiosBorradorEstablecimiento: {
    type: "object", additionalProperties: false, minProperties: 1,
    properties: {
      nombrePublico: datos.nombrePublico,
      descripcionPublica: { ...datos.descripcionPublica, nullable: true },
      ubicacion: {
        type: "object", additionalProperties: false, minProperties: 1,
        properties: {
          ...datos.ubicacion.properties,
          referencia: { ...datos.ubicacion.properties.referencia, nullable: true },
          coordenadas: { ...datos.ubicacion.properties.coordenadas, nullable: true },
        },
      },
    },
  },
};

export function operacionEdicionBorradorDemo() {
  return {
    operationId: "editarBorradorPropietarioDemo",
    tags: ["Establecimientos del propietario"],
    summary: "Editar un borrador propio",
    description: `Requiere permiso de edición. Los campos omitidos se conservan. null elimina descripción, referencia o el par de coordenadas. Límite del cuerpo: ${LIMITE_REGISTRO_ESTABLECIMIENTO} bytes.`,
    security: [{ bearerPropietarioDemo: [] }],
    parameters: [parametroEstablecimientoId],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/CambiosBorradorEstablecimiento" },
          example: { nombrePublico: "Cancha Norte renovada", ubicacion: { referencia: null } },
        },
      },
    },
    responses: {
      "200": {
        description: "Borrador confirmado tras la edición",
        headers: { "Cache-Control": noStore },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/BorradorEstablecimientoRegistrado" },
            example: { ...ejemploBorrador, nombrePublico: "Cancha Norte renovada" },
          },
        },
      },
      ...respuestasError(ERRORES_EDICION_BORRADOR, "GET, PATCH"),
    },
  };
}
