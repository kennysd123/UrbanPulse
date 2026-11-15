import type { SolicitudInicialEvento } from "./registrar-solicitud-evento.js";

export type EntradaConsultaSolicitudEvento = Readonly<{ solicitudId: string }>;

export interface PuertoLecturaSolicitudEvento {
  buscarPorId(solicitudId: string):
    | SolicitudInicialEvento | null | Promise<SolicitudInicialEvento | null>;
}

export type ResultadoConsultaSolicitudEvento =
  | Readonly<{ estado: "encontrada"; solicitud: SolicitudInicialEvento }>
  | Readonly<{ estado: "inexistente" }>
  | Readonly<{ estado: "identificador-invalido" }>
  | Readonly<{ estado: "lectura-no-acreditada" }>;

export async function consultarSolicitudEvento(
  entrada: EntradaConsultaSolicitudEvento,
  lectura: PuertoLecturaSolicitudEvento,
): Promise<ResultadoConsultaSolicitudEvento> {
  if (typeof entrada.solicitudId !== "string" || entrada.solicitudId.trim().length === 0) {
    return { estado: "identificador-invalido" };
  }
  try {
    const solicitud = await lectura.buscarPorId(entrada.solicitudId);
    return solicitud === null ? { estado: "inexistente" } : { estado: "encontrada", solicitud };
  } catch {
    return { estado: "lectura-no-acreditada" };
  }
}
