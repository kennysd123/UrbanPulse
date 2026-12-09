import type { Corte, Escritura, Id, InstantaneaSellada, MsUtc } from "./puertos-inicio-gras.js";
import type { IdentidadA3, OrigenConfirmacion } from "./puertos-confirmacion-gras.js";
import type { ResultadoEvaluacion } from "../dominio/confirmacion-gras.js";

/** Reserva confirmada de gras: referencia la instantánea inmutable de A (sin recálculo). */
export type ReservaPersistida = Readonly<{
  reservaId: Id;
  identidad: IdentidadA3;
  clienteId: Id;
  establecimientoId: Id;
  aplicacionId: Id;
  origen: OrigenConfirmacion;
  confirmadaEnMs: MsUtc;
  instantanea: InstantaneaSellada;
}>;

/** Ocupación durable de una Reserva confirmada (no expira con la retención). */
export type OcupacionReservaM05 = Readonly<{
  reservaId: Id;
  procesoId: Id;
  unidades: readonly Id[];
  inicioMs: MsUtc;
  finMs: MsUtc;
}>;

export type FiltroPaginaReservas = Readonly<{
  despuesDe: Readonly<{ inicioMs: MsUtc; reservaId: Id }> | null;
  limite: number;
  /** DH-UX02-04: intersección del uso [inicio, fin) con el rango civil; se aplica antes de paginar. */
  uso?: Readonly<{ inicioMs: MsUtc; finMs: MsUtc }>;
  /** DH-UX02-04: restringe al recurso de la operación; un recurso ajeno produce una página vacía. */
  recursoId?: Id;
}>;

export interface RepositorioReservasGras {
  reservaPorProceso(corte: Corte, procesoId: Id): ReservaPersistida | null;
  reservaPorId(corte: Corte, reservaId: Id): ReservaPersistida | null;
  reservasConfirmadasPorUnidades(
    corte: Corte,
    establecimientoId: Id,
    unidades: readonly Id[],
    inicioMs: MsUtc,
    finMs: MsUtc,
  ): readonly OcupacionReservaM05[];
  insertarReserva(scope: Escritura, reserva: ReservaPersistida): void;
  /** Devuelve `true` si insertó; `false` si ya existía (proceso, resultado). */
  registrarEvaluacion(
    scope: Escritura,
    evaluacion: Readonly<{
      procesoId: Id;
      resultado: ResultadoEvaluacion;
      origen: OrigenConfirmacion;
      intentoId: Id;
      evaluadaEnMs: MsUtc;
    }>,
  ): boolean;
  evaluaciones(
    corte: Corte,
    procesoId: Id,
  ): readonly Readonly<{ motivo: string; origen: OrigenConfirmacion; evaluadaEnMs: MsUtc }>[];
  paginaPorCliente(corte: Corte, clienteId: Id, filtro: FiltroPaginaReservas): readonly ReservaPersistida[];
  paginaPorEstablecimiento(corte: Corte, establecimientoId: Id, filtro: FiltroPaginaReservas): readonly ReservaPersistida[];
}
