/**
 * Guardas puras de confirmación de reservas de gras (Incremento B M05).
 * Sin E/S, sin reloj propio y sin hechos financieros inferidos: solo interpreta la proyección M08.
 */

export type EstadoOperacionGras = "retenida" | "expirada" | "confirmada";

export const MOTIVOS_NO_CONFIRMACION = [
  "PAGO_NO_INICIADO",
  "PAGO_EN_PROCESO",
  "PAGO_INCIERTO",
  "PAGO_RECHAZADO",
  "PAGO_CON_INCIDENCIA",
  "PAGO_DISCORDANTE",
  "RETENCION_EXPIRADA",
  "TITULARIDAD_CAMBIADA",
  "DISPONIBILIDAD_INCOMPATIBLE",
  "COBERTURA_INSUFICIENTE",
] as const;
export type MotivoNoConfirmacion = (typeof MOTIVOS_NO_CONFIRMACION)[number];

/** Motivos de guarda M05 que, con aprobación verificada, generan evaluación durable (N08). */
export const MOTIVOS_EVALUACION_DURABLE = [
  "PAGO_DISCORDANTE",
  "RETENCION_EXPIRADA",
  "TITULARIDAD_CAMBIADA",
  "DISPONIBILIDAD_INCOMPATIBLE",
  "COBERTURA_INSUFICIENTE",
] as const;
export type MotivoEvaluacionDurable = (typeof MOTIVOS_EVALUACION_DURABLE)[number];
export type ResultadoEvaluacion = MotivoEvaluacionDurable | "CONFIRMADA";

/** Contrato §9: la retención es válida solo si `ahoraMs < venceEnMs`. */
export function retencionVigente(venceEnMs: number, ahoraMs: number): boolean {
  return Number.isSafeInteger(venceEnMs) && Number.isSafeInteger(ahoraMs) && ahoraMs < venceEnMs;
}

/** Contrato §12: Reserva existente → confirmada; si no, retenida/expirada por reloj. */
export function proyectarEstadoOperacion(
  venceEnMs: number,
  ahoraMs: number,
  reservaId: string | null,
): EstadoOperacionGras {
  if (reservaId !== null) return "confirmada";
  return retencionVigente(venceEnMs, ahoraMs) ? "retenida" : "expirada";
}

export function esMotivoEvaluacionDurable(motivo: MotivoNoConfirmacion): motivo is MotivoEvaluacionDurable {
  return (MOTIVOS_EVALUACION_DURABLE as readonly string[]).includes(motivo);
}

type TipoSituacion =
  | "sin_intento"
  | "en_proceso"
  | "incierto"
  | "rechazado_verificado"
  | "incidencia"
  | "aprobado_verificado"
  | "aplicado";

/**
 * Motivo financiero para situaciones que no permiten solicitar aplicación.
 * `aprobado_verificado` → null (sigue la evaluación de concordancia).
 * `aplicado` sin Reserva → "integridad" (no debe existir con Tx-C atómica; 503 sin efectos).
 */
export function motivoPorSituacion(tipo: TipoSituacion): MotivoNoConfirmacion | "integridad" | null {
  switch (tipo) {
    case "sin_intento":
      return "PAGO_NO_INICIADO";
    case "en_proceso":
      return "PAGO_EN_PROCESO";
    case "incierto":
      return "PAGO_INCIERTO";
    case "rechazado_verificado":
      return "PAGO_RECHAZADO";
    case "incidencia":
      return "PAGO_CON_INCIDENCIA";
    case "aprobado_verificado":
      return null;
    case "aplicado":
      return "integridad";
  }
}

export type IdentidadComparable = Readonly<{
  procesoId: string;
  retencionId: string;
  obligacionId: string;
  operacionId: string;
}>;

export function mismaIdentidad(a: IdentidadComparable, b: IdentidadComparable): boolean {
  return (
    a.procesoId === b.procesoId &&
    a.retencionId === b.retencionId &&
    a.obligacionId === b.obligacionId &&
    a.operacionId === b.operacionId
  );
}

/**
 * Concordancia de una aprobación verificada con lo fijado por M05 (instantánea + identidad A3).
 * El receptor se contrasta en M08 (autoridad del receptor) al aplicar.
 */
export function aprobacionConcordante(
  aprobacion: Readonly<{
    identidad: IdentidadComparable;
    importeCentimos: number;
    moneda: string;
    huellaInstantanea: string;
  }>,
  fijado: Readonly<{
    identidad: IdentidadComparable;
    requeridoCentimos: number;
    huellaInstantanea: string;
  }>,
): boolean {
  return (
    mismaIdentidad(aprobacion.identidad, fijado.identidad) &&
    Number.isSafeInteger(aprobacion.importeCentimos) &&
    aprobacion.importeCentimos === fijado.requeridoCentimos &&
    aprobacion.moneda === "PEN" &&
    aprobacion.huellaInstantanea === fijado.huellaInstantanea
  );
}

/** Intersección de periodos semiabiertos `[inicio, fin)`; la adyacencia no se solapa. */
export function periodosSeSolapan(
  a: Readonly<{ inicioMs: number; finMs: number }>,
  b: Readonly<{ inicioMs: number; finMs: number }>,
): boolean {
  return a.inicioMs < b.finMs && b.inicioMs < a.finMs;
}

/** Correspondencia motivo M08 de aplicación rechazada → resultado M05 (sin efectos). */
export function motivoPorAplicacionRechazada(
  motivo: "no_verificado" | "discordante" | "incidencia" | "destino_no_acreditado" | "aplicado_a_otro_destino",
): MotivoNoConfirmacion | "integridad" {
  switch (motivo) {
    case "no_verificado":
      return "PAGO_INCIERTO";
    case "discordante":
      return "PAGO_DISCORDANTE";
    case "incidencia":
    case "aplicado_a_otro_destino":
      return "PAGO_CON_INCIDENCIA";
    case "destino_no_acreditado":
      return "integridad";
  }
}
