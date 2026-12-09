import type {
  M08ConfiguracionPago,
  M08EstadoFinanciero,
  M08EstadoVisual,
  M08ResultadoTarjeta,
} from "../types/m08Payments.types";

export const M08_MAX_POLL_ATTEMPTS = 12;
export const M08_DEFAULT_POLL_MS = 2500;

export function isRetencionVigente(venceEnMs: number | null | undefined, ahoraMs: number): boolean {
  return typeof venceEnMs === "number" && Number.isFinite(venceEnMs) && Number.isFinite(ahoraMs) && ahoraMs < venceEnMs;
}

export function formatCountdownMmSs(venceEnMs: number | null | undefined, ahoraMs: number): string {
  if (typeof venceEnMs !== "number" || !Number.isFinite(venceEnMs)) return "00:00";
  const diff = venceEnMs - ahoraMs;
  if (diff <= 0) return "00:00";
  const totalSec = Math.floor(diff / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function getBrickAmountSoles(config: Pick<M08ConfiguracionPago, "importeCentimos">): number {
  return Number((config.importeCentimos / 100).toFixed(2));
}

export function canMountCardBrick(
  config: M08ConfiguracionPago | null,
  estado: M08EstadoFinanciero | null,
  ahoraMs: number,
): boolean {
  return config?.modalidad !== "demostracion" && canPayWithConfig(config, estado, ahoraMs);
}

export function canPayWithConfig(
  config: M08ConfiguracionPago | null,
  estado: M08EstadoFinanciero | null,
  ahoraMs: number,
): boolean {
  if (!config || !estado?.pagoElectronicoDisponible) return false;
  if (config.modalidad !== "demostracion" && !config.publicKey?.trim()) return false;
  if (!Number.isInteger(config.importeCentimos) || config.importeCentimos <= 0) return false;
  if (config.moneda !== "PEN") return false;
  if (!estado.retencion.vigente || !isRetencionVigente(estado.retencion.venceEnMs, ahoraMs)) return false;
  if (!isRetencionVigente(config.venceEnMs, ahoraMs)) return false;
  return true;
}

export function deriveVisualStateFromBackend(params: {
  loading: boolean;
  estadoFinanciero: M08EstadoFinanciero | null;
  configPago: M08ConfiguracionPago | null;
  inFlight: boolean;
  uncertainNetwork: boolean;
  ahoraMs: number;
}): M08EstadoVisual {
  const { loading, estadoFinanciero, configPago, inFlight, uncertainNetwork, ahoraMs } = params;

  if (estadoFinanciero?.reservaId) return "confirmada";
  if (loading && !estadoFinanciero) return "preparando";
  if (inFlight) return "procesando";
  if (uncertainNetwork) return "incierto";
  if (!estadoFinanciero) return "no_disponible";

  if (estadoFinanciero.aplicado && estadoFinanciero.reservaId) {
    return "confirmada";
  }
  if (estadoFinanciero.tardio) {
    return "tardio";
  }
  if (estadoFinanciero.incidencia) {
    return "incidencia";
  }
  if (estadoFinanciero.desafio?.url && estadoFinanciero.desafio?.creq) {
    return "desafio";
  }

  const intentoEstado = estadoFinanciero.intento?.estado;
  if (intentoEstado === "aprobado_verificado") {
    return estadoFinanciero.retencion.vigente ? "aprobado" : "tardio";
  }
  if (intentoEstado === "pendiente") {
    return "pendiente";
  }
  if (intentoEstado === "incierto") {
    return "incierto";
  }

  if (!estadoFinanciero.retencion.vigente || !isRetencionVigente(estadoFinanciero.retencion.venceEnMs, ahoraMs)) {
    return "expirada";
  }

  if (intentoEstado === "rechazado_verificado") {
    return "rechazado";
  }

  if (!estadoFinanciero.pagoElectronicoDisponible || !canPayWithConfig(configPago, estadoFinanciero, ahoraMs)) {
    return "no_disponible";
  }

  return "listo";
}

export function mapResultadoTarjetaToVisualState(res: M08ResultadoTarjeta): M08EstadoVisual {
  switch (res.estado) {
    case "desafio":
      return res.desafio ? "desafio" : "pendiente";
    case "pendiente":
      return "pendiente";
    case "incierto":
      return "incierto";
    case "rechazado":
      return "rechazado";
    case "verificado":
      if (res.aplicable === false) return "tardio";
      return res.reservaId ? "confirmada" : "aprobado";
    case "incidencia":
      return "incidencia";
  }
}

export function canStartNewAttempt(params: {
  visualState: M08EstadoVisual;
  estadoFinanciero: M08EstadoFinanciero | null;
  configPago: M08ConfiguracionPago | null;
  inFlight: boolean;
  ahoraMs: number;
}): boolean {
  const { visualState, estadoFinanciero, configPago, inFlight, ahoraMs } = params;
  if (inFlight || !estadoFinanciero || !configPago) return false;
  if (estadoFinanciero.aplicado || estadoFinanciero.incidencia || estadoFinanciero.tardio) return false;
  const intentoEstado = estadoFinanciero.intento?.estado;
  if (intentoEstado === "pendiente" || intentoEstado === "incierto" || intentoEstado === "aprobado_verificado") {
    return false;
  }
  if (!canPayWithConfig(configPago, estadoFinanciero, ahoraMs)) {
    return false;
  }
  return visualState === "listo" || visualState === "rechazado";
}

export function computePollDelayMs(
  res?: Pick<M08ResultadoTarjeta, "reintentarTrasMs" | "retryAfterSeconds">,
  attemptNumber = 0,
): number {
  if (res?.retryAfterSeconds && Number.isFinite(res.retryAfterSeconds) && res.retryAfterSeconds > 0) {
    return Math.min(60_000, Math.max(1000, res.retryAfterSeconds * 1000));
  }
  if (res?.reintentarTrasMs && Number.isFinite(res.reintentarTrasMs) && res.reintentarTrasMs > 0) {
    return Math.min(60_000, Math.max(1000, res.reintentarTrasMs));
  }
  // Retroceso progresivo: 2s, 4s, 8s... hasta 60s
  return Math.min(60_000, Math.max(M08_DEFAULT_POLL_MS, 2000 * Math.pow(2, Math.min(5, attemptNumber))));
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m08-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validación de destino 3DS (UX-02 / FE-M08-02):
 * En el perfil operativo exige `authorizedHosts` provistos por la política del backend;
 * si falta la política, rechaza destinos arbitrarios y mantiene el flujo en `pendiente`.
 */
export function isValid3dsUrl(
  url: string,
  authorizedHosts?: readonly string[],
  allowUnlistedPolicy = false,
): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) {
      return false;
    }
    if (!authorizedHosts || authorizedHosts.length === 0) {
      return allowUnlistedPolicy && host.includes(".");
    }
    return authorizedHosts.some((allowed) => {
      const clean = allowed.trim().toLowerCase();
      return clean.length > 0 && (host === clean || host.endsWith(`.${clean}`));
    });
  } catch {
    return false;
  }
}

export function sanitizeUiPaymentReason(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 220) return `${trimmed.slice(0, 217)}…`;
  return trimmed;
}
