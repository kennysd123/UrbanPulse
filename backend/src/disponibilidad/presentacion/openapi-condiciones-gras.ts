// Fragmento OpenAPI CF02 (contrato ratificado, componentes IncrementoAGras*). Dueño de OpcionPago,
// DesgloseBloque y del oneOf de condiciones. Referencia comunes del fragmento M02. Sin montar.

import {
  anulable, idPublico, PREFIJO_COMPONENTES, refGras, respuestaJson, respuestasCf02,
} from "../../establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { RUTA_CONDICIONES_GRAS } from "./http-condiciones-gras.js";
import { MAX_BLOQUES_SELECCION } from "../dominio/resolver-condiciones-gras.js";

const centimos = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER };

export function openapiCondicionesGras() {
  return {
    paths: {
      [RUTA_CONDICIONES_GRAS]: {
        get: {
          operationId: "leerCondicionesGras",
          summary: "Consultar resumen comercial sin efectos ni retención",
          description: "Aplica elegibilidad temporal DF-A02 (inicioMs > ahoraMs y [hoy, hoy+29] Lima), cota comercial de 1 a "
            + "24 bloques consecutivos y revisiones por bloque D4 mínima. Si las cabeceras totales superan maxHeaderSize "
            + "(16 384 bytes) el transporte HTTP emite 431.",
          tags: ["Comercial gras"], security: [], "x-urbanpulse-actor": "publico",
          parameters: [
            { name: "recursoId", in: "path", required: true, schema: idPublico },
            { name: "fecha", in: "query", required: true, schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } },
            {
              name: "clavesDeBloque", in: "query", required: true, style: "form", explode: true,
              description: "Entre 1 y 24 claves consecutivas únicas g1.<recursoId>.<AAAA-MM-DD>.<HH>.",
              schema: { type: "array", minItems: 1, maxItems: MAX_BLOQUES_SELECCION, uniqueItems: true, items: { type: "string" } },
            },
            { name: "opcion", in: "query", required: false, schema: refGras("OpcionPago") },
          ],
          responses: {
            "200": respuestaJson("Resumen comercial calculado por backend", refGras("CondicionesGrasResponse")),
            ...respuestasCf02(["400", "404", "405", "503"]),
          },
        },
      },
    },
    schemas: {
      [`${PREFIJO_COMPONENTES}OpcionPago`]: { type: "string", enum: ["total", "adelanto"] },
      [`${PREFIJO_COMPONENTES}DesgloseBloque`]: {
        type: "object", additionalProperties: false, required: ["claveDeBloque", "franja", "tarifaCentimos"],
        properties: {
          claveDeBloque: { type: "string" },
          franja: { type: "string", enum: ["diurna", "nocturna"] },
          tarifaCentimos: { type: "integer" },
        },
      },
      [`${PREFIJO_COMPONENTES}CondicionesGrasResponse`]: {
        oneOf: [refGras("CondicionesGrasLibre"), refGras("CondicionesGrasSinOferta")],
      },
      [`${PREFIJO_COMPONENTES}CondicionesGrasLibre`]: {
        type: "object", additionalProperties: false,
        required: ["recursoId", "cobertura", "condicionesVersion", "moneda", "desglose", "totalCentimos", "modalidadPago", "adelanto"],
        properties: {
          recursoId: { type: "string" },
          cobertura: { type: "string", enum: ["Libre"] },
          condicionesVersion: { type: "string", minLength: 1 },
          moneda: { type: "string", enum: ["PEN"] },
          desglose: { type: "array", items: refGras("DesgloseBloque") },
          totalCentimos: centimos,
          modalidadPago: refGras("ModalidadPago"),
          adelanto: anulable(refGras("AdelantoConfig")),
          requeridoCentimos: { ...centimos, description: "Presente si existe opción efectiva; omitido si aún debe elegir." },
        },
      },
      [`${PREFIJO_COMPONENTES}CondicionesGrasSinOferta`]: {
        type: "object", additionalProperties: false, required: ["recursoId", "cobertura", "moneda"],
        properties: {
          recursoId: { type: "string" },
          cobertura: { type: "string", enum: ["No disponible", "Por verificar"] },
          moneda: { type: "string", enum: ["PEN"] },
        },
      },
    },
  };
}
