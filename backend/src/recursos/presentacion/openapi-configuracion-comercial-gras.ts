// Fragmento OpenAPI M03 (contrato ratificado, componentes IncrementoAGras*). Referencia los componentes
// comunes del fragmento M02; A4/5.1 agrega ambos y verifica refs, claves y paridad.

import {
  anulable, cuerpoPutGras, idPublico, PREFIJO_COMPONENTES, refGras, respuestaJson, respuestasAdmin, RESPUESTAS_GET_ADMIN,
  RESPUESTAS_PUT_ADMIN, seguridadSesion,
} from "../../establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { RUTA_CONFIGURACION_COMERCIAL_GRAS } from "./http-configuracion-comercial-gras.js";

const parametroRecurso = { name: "recursoId", in: "path", required: true, schema: idPublico };
const vigencia = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}$" };
const modalidadAnulable = { type: ["string", "null"], enum: ["total", "adelanto", "eleccion", null] };
const franjasAnulables = { type: ["array", "null"], items: refGras("FranjaTarifa") };
const respuesta = (description: string) => respuestaJson(description, refGras("ConfiguracionComercialGrasResponse"));

export function openapiConfiguracionComercialGras() {
  return {
    paths: {
      [RUTA_CONFIGURACION_COMERCIAL_GRAS]: {
        get: {
          operationId: "leerConfiguracionComercialGras",
          summary: "Leer configuración comercial por recurso (heredado vs específico)",
          tags: ["Comercial gras"], security: seguridadSesion, "x-urbanpulse-actor": "propietario-titular",
          parameters: [parametroRecurso],
          responses: { "200": respuesta("Configuración comercial del recurso"), ...respuestasAdmin(RESPUESTAS_GET_ADMIN) },
        },
        put: {
          operationId: "guardarConfiguracionComercialGras",
          summary: "Configurar específicos comerciales por recurso o limpiar herencia con null",
          tags: ["Comercial gras"], security: seguridadSesion, "x-urbanpulse-actor": "propietario-titular",
          parameters: [parametroRecurso],
          requestBody: cuerpoPutGras(refGras("ConfiguracionComercialGrasPut")),
          responses: {
            "200": respuesta("Actualización aplicada"),
            "201": respuesta("Configuración inicial creada"),
            ...respuestasAdmin(RESPUESTAS_PUT_ADMIN),
          },
        },
      },
    },
    schemas: {
      [`${PREFIJO_COMPONENTES}ConfiguracionComercialGrasPut`]: {
        type: "object", additionalProperties: false,
        required: ["revisionEsperada", "vigenteDesde", "modalidadPago", "adelanto", "franjas"],
        properties: {
          revisionEsperada: { type: ["integer", "null"], minimum: 1 },
          vigenteDesde: vigencia,
          modalidadPago: modalidadAnulable,
          adelanto: anulable(refGras("AdelantoConfig")),
          franjas: franjasAnulables,
        },
      },
      [`${PREFIJO_COMPONENTES}ConfiguracionComercialGrasResponse`]: {
        type: "object", additionalProperties: false,
        required: ["recursoId", "revision", "vigenteDesde", "heredado", "especifico"],
        properties: {
          recursoId: { type: "string" },
          revision: { type: ["integer", "null"] },
          vigenteDesde: { type: ["string", "null"] },
          heredado: {
            type: "object", additionalProperties: false, required: ["modalidadPago", "adelanto", "franjas"],
            properties: {
              modalidadPago: refGras("ModalidadPago"),
              adelanto: anulable(refGras("AdelantoConfig")),
              franjas: { type: "array", items: refGras("FranjaTarifa") },
            },
          },
          especifico: anulable({
            type: "object", additionalProperties: false,
            properties: {
              modalidadPago: modalidadAnulable,
              adelanto: anulable(refGras("AdelantoConfig")),
              franjas: franjasAnulables,
            },
          }),
        },
      },
    },
  };
}
