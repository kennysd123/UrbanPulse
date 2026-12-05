import { RUTAS_M02 } from "../../establecimientos/presentacion/http-establecimientos-https.js";
import { openapiEstablecimientosHttps } from "../../establecimientos/presentacion/openapi-establecimientos-https.js";
import { RUTA_AGENDA_GRAS } from "../../disponibilidad/presentacion/http-agenda-gras-https.js";
import { openapiAgendaGrasHttps } from "../../disponibilidad/presentacion/openapi-agenda-gras-https.js";

export function openapiDemoPublica(salud: { get: { responses: { 400: object; 405: object } } }) {
  const m02 = openapiEstablecimientosHttps();
  const m04 = openapiAgendaGrasHttps();
  const ficha = `${RUTAS_M02.publico}/{establecimientoId}`;
  const consultaFicha = m02.paths[ficha].get;
  if (!consultaFicha) throw new Error("El contrato de ficha pública no está disponible");
  const { M02Catalogo, M02Navegacion, M02Resumen, M02RespuestaFicha, M02Ficha, M02Error, M02Ubicacion } = m02.schemas;
  const error = (description: string) => ({
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/M02Error" } } },
  });
  const conErroresRuntime = (operacion: (typeof m02.paths)[typeof RUTAS_M02.publico]["get"]) => ({
    get: {
      ...operacion,
      responses: {
        ...operacion.responses,
        405: { ...error("Método no permitido"), headers: { Allow: { schema: { const: "GET" } } } },
        503: error("Servicio no disponible"),
      },
    },
  });
  return {
    openapi: "3.1.0",
    info: { title: "UrbanPulse DEMO pública", version: "1.0.0" },
    paths: {
      [RUTAS_M02.publico]: conErroresRuntime(m02.paths[RUTAS_M02.publico].get),
      [ficha]: conErroresRuntime(consultaFicha),
      [RUTA_AGENDA_GRAS]: m04.paths[RUTA_AGENDA_GRAS],
      "/healthz": {
        get: {
          ...salud.get,
          responses: {
            ...salud.get.responses,
            400: { ...salud.get.responses[400], ...error("Petición de salud inválida") },
            405: { ...salud.get.responses[405], ...error("Método no admitido. HEAD responde sin cuerpo.") },
          },
        },
      },
    },
    components: {
      schemas: { M02Catalogo, M02Navegacion, M02Resumen, M02RespuestaFicha, M02Ficha, M02Error, M02Ubicacion, ...m04.schemas },
    },
  };
}
