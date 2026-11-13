import { compararExtremos, evaluarPeriodo } from "../../disponibilidad/dominio/periodo-temporal.js";
import type {
  CausaPeriodo,
  EntradaPeriodo,
  PeriodoValidado,
} from "../../disponibilidad/dominio/periodo-temporal.js";
import type {
  IdentidadSolicitudEvento,
} from "../../solicitudes/aplicacion/registrar-solicitud-evento.js";

/** Evidencia suministrada por un colaborador interno de confianza.
 * Este contrato aislado no acredita autenticidad, vigencia ni persistencia real.
 */
export type CondicionesAceptadasEvento = Readonly<{
  identidad: IdentidadSolicitudEvento;
  condicionesId: string;
  periodo: EntradaPeriodo;
  evidencia: Readonly<{
    aceptacionId: string;
    condicionesId: string;
    clienteId: string;
    origen: "urbanpulse";
  }>;
}>;

export type EntradaPrecondicionTemporalEvento = Readonly<{
  identidad: IdentidadSolicitudEvento;
  periodoEvaluado: EntradaPeriodo;
  condicionesAceptadas?: CondicionesAceptadasEvento;
}>;

export type PeriodoNoAcreditado = Readonly<{
  estado: "incompleto" | "invalido" | "no-comparable";
  causas: readonly CausaPeriodo[];
}>;

export type MotivoAceptacionInsuficiente =
  | "aceptacion-ausente"
  | "solicitud-distinta"
  | "unidad-distinta"
  | "modalidad-distinta"
  | "cliente-distinto"
  | "evidencia-inconsistente"
  | "periodo-distinto";

export type ResultadoPrecondicionTemporalEvento =
  | Readonly<{
      estado: "bloqueada";
      motivo: "periodo-evaluado-no-acreditado";
      diagnostico: PeriodoNoAcreditado;
    }>
  | Readonly<{
      estado: "bloqueada";
      motivo: "periodo-aceptado-no-acreditado";
      periodoEvaluado: PeriodoValidado;
      diagnostico: PeriodoNoAcreditado;
    }>
  | Readonly<{
      estado: "bloqueada";
      motivo: MotivoAceptacionInsuficiente;
      periodoEvaluado: PeriodoValidado;
    }>
  | Readonly<{
      estado: "habilitada-para-evaluar-guardas";
      periodoEvaluado: PeriodoValidado;
      aceptacionId: string;
      condicionesId: string;
    }>;

function diagnosticar(causas: readonly CausaPeriodo[]): PeriodoNoAcreditado {
  const invalido = causas.some(c => c.tipo === "dato-invalido" ||
    c.tipo === "duracion-cero" || c.tipo === "extremos-invertidos");
  return {
    estado: invalido ? "invalido" :
      causas.some(c => c.tipo === "dato-ausente") ? "incompleto" : "no-comparable",
    causas,
  };
}

function identificador(valor: unknown): boolean {
  return typeof valor === "string" && valor.trim().length > 0;
}

export function evaluarPrecondicionTemporalEvento(
  entrada: EntradaPrecondicionTemporalEvento,
): ResultadoPrecondicionTemporalEvento {
  const evaluado = evaluarPeriodo(entrada.periodoEvaluado);
  if (evaluado.estado === "no-acreditado") return {
    estado: "bloqueada",
    motivo: "periodo-evaluado-no-acreditado",
    diagnostico: diagnosticar(evaluado.causas),
  };
  const periodoEvaluado = evaluado.periodo;
  const bloquear = (motivo: MotivoAceptacionInsuficiente): ResultadoPrecondicionTemporalEvento =>
    ({ estado: "bloqueada", motivo, periodoEvaluado });
  const aceptadas = entrada.condicionesAceptadas;
  if (!aceptadas) return bloquear("aceptacion-ausente");
  const identidad = entrada.identidad;
  const otra = aceptadas.identidad;
  if (!identidad || !otra) return bloquear("evidencia-inconsistente");
  if (identidad.solicitudId !== otra.solicitudId) return bloquear("solicitud-distinta");
  if (identidad.unidadId !== otra.unidadId) return bloquear("unidad-distinta");
  if (identidad.modalidad !== otra.modalidad) return bloquear("modalidad-distinta");
  if (identidad.clienteId !== otra.clienteId) return bloquear("cliente-distinto");
  const evidencia = aceptadas.evidencia;
  if (!evidencia) return bloquear("evidencia-inconsistente");
  if (evidencia.clienteId !== identidad.clienteId) return bloquear("cliente-distinto");
  if (![identidad.solicitudId, identidad.unidadId, identidad.clienteId,
        aceptadas.condicionesId, evidencia.condicionesId, evidencia.aceptacionId]
        .every(identificador) ||
      (identidad.modalidad !== "salon" && identidad.modalidad !== "recreo") ||
      evidencia.condicionesId !== aceptadas.condicionesId ||
      evidencia.origen !== "urbanpulse") return bloquear("evidencia-inconsistente");

  const aceptado = evaluarPeriodo(aceptadas.periodo);
  if (aceptado.estado === "no-acreditado") return {
    estado: "bloqueada",
    motivo: "periodo-aceptado-no-acreditado",
    periodoEvaluado,
    diagnostico: diagnosticar(aceptado.causas),
  };
  if (compararExtremos(periodoEvaluado.inicio, aceptado.periodo.inicio) !== 0 ||
      compararExtremos(periodoEvaluado.fin, aceptado.periodo.fin) !== 0) {
    return bloquear("periodo-distinto");
  }
  return {
    estado: "habilitada-para-evaluar-guardas",
    periodoEvaluado,
    aceptacionId: evidencia.aceptacionId,
    condicionesId: aceptadas.condicionesId,
  };
}
