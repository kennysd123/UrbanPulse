import type { IncomingMessage, ServerResponse } from "node:http";

const cacheControl = "no-store";
const estadosSalud = { 200: "ok", 503: "unavailable" } as const;

export function atenderSaludRuntime(
  _req: IncomingMessage,
  res: ServerResponse,
  disponible: () => boolean,
): void {
  // El despachador de F04 ya validó la ruta, el método y la entrada.
  let estado: keyof typeof estadosSalud = 503;
  try {
    if (disponible() === true) estado = 200;
  } catch {
    // Un fallo de la señal se representa con la misma respuesta de indisponibilidad.
  }
  res.writeHead(estado, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
  });
  res.end(JSON.stringify({ status: estadosSalud[estado] }));
}

function documentarEstado(estado: keyof typeof estadosSalud, description: string) {
  const status = estadosSalud[estado];
  return {
    description,
    headers: {
      "Cache-Control": {
        required: true,
        schema: { type: "string", enum: [cacheControl] },
      },
    },
    content: {
      "application/json": {
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["status"],
          properties: { status: { type: "string", enum: [status] } },
        },
        example: { status },
      },
    },
  };
}

export const openapiSaludRuntime = {
  get: {
    operationId: "consultarSaludRuntime",
    summary: "Consultar si la DEMO pública está lista",
    description: "Admite GET sin parámetros ni cuerpo. La preparación requiere una señal SQLite positiva.",
    security: [],
    responses: {
      "200": documentarEstado(200, "Runtime listo."),
      "400": { description: "Petición de salud inválida." },
      "405": {
        description: "Método no admitido. HEAD recibe esta respuesta sin cuerpo.",
        headers: { Allow: { required: true, schema: { type: "string", enum: ["GET"] } } },
      },
      "503": documentarEstado(503, "Runtime no disponible."),
    },
  },
};
