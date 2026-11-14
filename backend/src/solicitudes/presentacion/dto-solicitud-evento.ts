import type { SolicitudInicialEvento } from "../aplicacion/registrar-solicitud-evento.js";

export type ResultadoParseoDto =
  | { exito: true; datos: SolicitudInicialEvento }
  | { exito: false; error: "json_invalido" | "cuerpo_no_objeto"; mensaje: string };

export function parsearCuerpoJson(cuerpoTexto: string): ResultadoParseoDto {
  let objeto: unknown;
  try {
    objeto = JSON.parse(cuerpoTexto);
  } catch {
    return {
      exito: false,
      error: "json_invalido",
      mensaje: "El cuerpo de la petición no contiene una cadena JSON válida.",
    };
  }

  if (typeof objeto !== "object" || objeto === null || Array.isArray(objeto)) {
    return {
      exito: false,
      error: "cuerpo_no_objeto",
      mensaje: "El cuerpo de la petición debe ser un objeto JSON.",
    };
  }

  // Se transfieren los campos sin validar reglas de dominio,
  // delegando completamente la verificación semántica a registrarSolicitudEvento.
  const registro = objeto as Record<string, unknown>;

  const entrada = {
    solicitudId: registro.solicitudId,
    clienteId: registro.clienteId,
    unidadId: registro.unidadId,
    modalidad: registro.modalidad,
    fechaEvento: registro.fechaEvento,
    cantidadPersonas: registro.cantidadPersonas,
    serviciosSolicitados: registro.serviciosSolicitados,
    ...(registro.horaInicio !== undefined ? { horaInicio: registro.horaInicio } : {}),
    ...(registro.horaFin !== undefined ? { horaFin: registro.horaFin } : {}),
    ...(registro.fechaFin !== undefined ? { fechaFin: registro.fechaFin } : {}),
  } as unknown as SolicitudInicialEvento;

  return { exito: true, datos: entrada };
}
