import type { Corte, Evidencia, Id, MsUtc } from "./puertos-inicio-gras.js";
import type { OcupacionReservaM05, RepositorioReservasGras } from "./repositorio-reservas-gras.js";

/**
 * Productor autoritativo de ocupación por Reservas confirmadas de gras (delta
 * gestion-operativa-disponibilidad). Contrato preparado para CF02, CF01, M04, M03 y OBS01: lo
 * consumen en el mismo corte transaccional; su cableado en esos escritores corresponde a la
 * composición conjunta. La Reserva es impedimento durable: no expira con la retención.
 */
export type ConsultaReservasConfirmadasM05 = Readonly<{
  establecimientoId: Id;
  unidades: readonly Id[];
  inicioMs: MsUtc;
  finMs: MsUtc;
  ahoraMs: MsUtc;
}>;

/** Evidencia de cobertura del inventario de Reservas (acreditación OBS01 compuesta). */
export interface FuenteAcreditacionReservasM05 {
  evaluarCobertura(
    corte: Corte,
    consulta: ConsultaReservasConfirmadasM05,
    reservas: readonly OcupacionReservaM05[],
  ): readonly Evidencia[];
}

export interface LecturaReservasConfirmadasM05 {
  leer(
    corte: Corte,
    consulta: ConsultaReservasConfirmadasM05,
  ): Readonly<{ evidencia: readonly Evidencia[]; reservas: readonly OcupacionReservaM05[] }>;
}

export function crearLecturaReservasConfirmadasM05(
  repo: Pick<RepositorioReservasGras, "reservasConfirmadasPorUnidades">,
  acreditacion: FuenteAcreditacionReservasM05,
): LecturaReservasConfirmadasM05 {
  return {
    leer(corte, consulta) {
      const reservas = repo.reservasConfirmadasPorUnidades(
        corte,
        consulta.establecimientoId,
        consulta.unidades,
        consulta.inicioMs,
        consulta.finMs,
      );
      // Una lista vacía sin evidencia no acredita ausencia: la decisión queda en el consumidor.
      return { evidencia: acreditacion.evaluarCobertura(corte, consulta, reservas), reservas };
    },
  };
}
