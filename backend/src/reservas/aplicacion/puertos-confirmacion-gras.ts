/**
 * Puertos del Incremento B M05 (confirmación y consulta de reservas de gras).
 * Frontera semántica: CONTRATO-COMUN-M05-M08-R1 (SHA-256 f1dc0d8c…8d25).
 * Cada consumidor declara sus puertos; la composición los adapta. Este archivo no importa
 * aplicaciones de otros módulos (sin ciclos M05 ↔ M08).
 */
import type {
  Actor,
  Centimos,
  Corte,
  Escritura,
  Id,
  MsUtc,
  Resultado,
  Sha256,
} from "./puertos-inicio-gras.js";

// ── Identidad común (contrato §4) ───────────────────────────────────────────────────────────
export type IdentidadA3 = Readonly<{
  procesoId: Id;
  retencionId: Id;
  obligacionId: Id;
  operacionId: Id;
}>;

export type SujetoM05 = Readonly<{ autoridad: "M05"; procesoId: Id }>;

export type ContextoFinancieroFijado = IdentidadA3 &
  Readonly<{
    receptorId: Id;
    propietarioId: Id;
    moneda: "PEN";
    totalCentimos: Centimos;
    requeridoCentimos: Centimos;
    opcion: "total" | "adelanto";
    condicionesVersion: Sha256;
    huellaInstantanea: Sha256;
  }>;

// ── Situación financiera proyectada por M08 (contrato §5) ──────────────────────────────────
// Forma alineada estructuralmente con la entrega M08 (continuidad-gras.ts, CONTRACT-DDL-TRANSFER-01):
// las variantes sin aprobación no transportan identidad; `aplicado` incluye constancia e incidencia.
type AprobacionVerificadaM08 = Readonly<{
  identidad: IdentidadA3;
  intentoId: Id;
  importeCentimos: Centimos;
  moneda: "PEN";
  receptorId: Id;
  huellaInstantanea: Sha256;
  verificadaEnMs: MsUtc;
}>;

export type SituacionFinancieraM08 =
  | Readonly<{ tipo: "sin_intento" | "en_proceso" | "incierto" | "rechazado_verificado" | "incidencia" }>
  | (Readonly<{ tipo: "aprobado_verificado" }> & AprobacionVerificadaM08)
  | (Readonly<{ tipo: "aplicado"; constancia: ConstanciaAplicacion; incidencia: boolean }> & AprobacionVerificadaM08);

export interface SituacionFinancieraPuertoM08 {
  situacion(corte: Corte, sujeto: SujetoM05): SituacionFinancieraM08 | null;
}

// ── Aplicación participante en Tx-C (contrato §7) ──────────────────────────────────────────
export type SolicitudAplicacionConfirmacion = Readonly<{
  identidad: IdentidadA3;
  intentoId: Id;
  destino: SujetoM05;
  huellaInstantanea: Sha256;
  requeridoCentimos: Centimos;
  receptorId: Id;
  moneda: "PEN";
}>;

export type ConstanciaAplicacion = Readonly<{
  aplicacionId: Id;
  operacionId: Id;
  intentoId: Id;
  destino: SujetoM05;
  importeCentimos: Centimos;
  moneda: "PEN";
  aplicadaEnMs: MsUtc;
}>;

export type ResultadoAplicacionM08 =
  | Readonly<{ ok: true; constancia: ConstanciaAplicacion; replay: boolean }>
  | Readonly<{
      ok: false;
      motivo:
        | "no_verificado"
        | "discordante"
        | "incidencia"
        | "destino_no_acreditado"
        | "aplicado_a_otro_destino";
    }>;

export interface AplicacionConfirmacionPuertoM08 {
  aplicarParaConfirmar(
    scope: Escritura,
    solicitud: SolicitudAplicacionConfirmacion,
  ): ResultadoAplicacionM08;
}

/** Implementado por M05; consumido por M08 dentro de Tx-C. */
export interface AutoridadDestinoM05 {
  acreditaDestino(scope: Escritura, identidad: IdentidadA3, destino: SujetoM05): boolean;
}

// ── Resumen financiero (contrato §7; DH-B10) ──────────────────────────────────────────────
export type ResumenFinancieroM08 = Readonly<{
  moneda: "PEN";
  totalCentimos: Centimos;
  requeridoCentimos: Centimos;
  aplicadoCentimos: Centimos | null;
  pendienteCentimos: Centimos | null;
  recepcionPosterior: null;
}>;

export interface ResumenFinancieroPuertoM08 {
  resumen(corte: Corte, sujeto: SujetoM05): ResumenFinancieroM08 | null;
}

// ── Lectores M05 consumidos por M08 (contrato §7) ─────────────────────────────────────────
export interface LectorVigenciaM05 {
  vigencia(
    corte: Corte,
    sujeto: SujetoM05,
    ahoraMs: MsUtc,
  ): Readonly<{ venceEnMs: MsUtc; retenida: boolean; reservaId: Id | null }> | null;
}

export type OrigenConfirmacion = "cliente" | "servicio";

export interface LectorEvaluacionesM05 {
  evaluaciones(
    corte: Corte,
    sujeto: SujetoM05,
  ): readonly Readonly<{ motivo: string; evaluadaEnMs: MsUtc; origen: OrigenConfirmacion }>[];
}

// ── Puertos propios M05 (adaptados por la composición) ────────────────────────────────────
/**
 * Adaptación documentada de `RevalidacionAutorizacionM01` (A): el revalidador vigente de la
 * composición exige rol `cliente`; E5 necesita `propietario`. La composición implementará esta
 * variante con la misma huella privada por petición (BLQ-A4-01), sin aceptar `actor.id` aislado.
 */
export interface RevalidacionSesionM01 {
  revalidar(
    corte: Corte,
    ahoraMs: MsUtc,
    actor: Actor,
    rolExigido: "cliente" | "propietario",
  ): Resultado<Actor>;
}

/** Principal de servicio auténtico y acotado para el disparador T2 (no es una sesión M01). */
export type PrincipalServicioConfirmacion = Readonly<{ servicio: "confirmacion-gras-t2" }>;

export interface AutorizacionServicioConfirmacion {
  autoriza(corte: Corte, ahoraMs: MsUtc, principal: PrincipalServicioConfirmacion): boolean;
}

export type ConsultaDisponibilidadExterna = Readonly<{
  establecimientoId: Id;
  recursoId: Id;
  unidades: readonly Id[];
  inicioMs: MsUtc;
  finMs: MsUtc;
  ahoraMs: MsUtc;
}>;

/**
 * Fuentes externas a M05 para la disponibilidad física al confirmar: ocupaciones CF01,
 * validez espacial de las unidades del recurso y cobertura OBS01 vigente. Sin recálculo económico.
 */
export interface DisponibilidadExternaConfirmacion {
  /** UX03: vigencia temporal de los mismos bloques de la instantánea, sin volver a tarificar. */
  horario(corte: Corte, consulta: Readonly<{ establecimientoId: Id; recursoId: Id; claves: readonly string[]; ahoraMs: MsUtc }>): boolean;
  evaluar(
    corte: Corte,
    consulta: ConsultaDisponibilidadExterna,
  ): "acreditada" | "impedimento" | "no_acreditada";
}

export interface GeneradorIdsReserva {
  nuevaReservaId(): Id;
}
