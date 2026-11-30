import { CATEGORIAS_VALIDAS, DISTRITOS_DEMO_VALIDOS } from "../dominio/establecimiento.js";
import {
  ERRORES_REGISTRO_ESTABLECIMIENTO, LIMITE_REGISTRO_ESTABLECIMIENTO,
} from "./controlador-registro-establecimiento-demo.js";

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
const noStore = { schema: { type: "string", enum: ["no-store"] } };

export function operacionRegistroEstablecimientoDemo() {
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
            example: {
              establecimientoId: "demo-est-00000000-0000-4000-8000-000000000001",
              estadoPublicacion: "borrador",
              ...ejemplo,
            },
          },
        },
      },
      ...Object.fromEntries(Object.values(ERRORES_REGISTRO_ESTABLECIMIENTO).map(([estado, error, mensaje]) => [
        String(estado), {
          description: mensaje,
          headers: {
            "Cache-Control": noStore,
            ...(estado === 401 ? { "WWW-Authenticate": { schema: { type: "string", enum: ["Bearer"] } } } : {}),
            ...(estado === 405 ? { Allow: { schema: { type: "string", enum: ["POST"] } } } : {}),
          },
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/Error" }, example: { error, mensaje } },
          },
        },
      ])),
    },
  };
}
