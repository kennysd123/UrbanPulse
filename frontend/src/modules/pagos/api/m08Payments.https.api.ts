import { call } from "../../../shared/api/httpClient";
import type {
  M08BrickSubmitPayload,
  M08ConfiguracionPago,
  M08EstadoFinanciero,
  M08InicioOAuthRespuesta,
  M08PaymentsPort,
  M08ResultadoTarjeta,
  M08VinculoFinancieroPropietario,
} from "../types/m08Payments.types";

/**
 * Feature flag cerrada por defecto (V14):
 * Los pagos electrónicos M08 permanecen apagados salvo habilitación explícita de entorno.
 */
export function isM08PaymentsFeatureEnabled(): boolean {
  return (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_URBANPULSE_M08_PAYMENTS_ENABLED === "true";
}

function buildSignal(signal?: AbortSignal): AbortSignal {
  return signal
    ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
    : AbortSignal.timeout(15_000);
}

/**
 * Adaptador HTTP alineado al OpenAPI definitivo de tarea 2.20 (`openapi-preferencias.ts`):
 * - GET  /api/v1/operaciones-gras/{procesoId}/estado-financiero
 * - GET  /api/v1/operaciones-gras/{procesoId}/configuracion-pago
 * - POST /api/v1/operaciones-gras/{procesoId}/intentos-pago (201 o 200 repeticion)
 * - POST /api/v1/operaciones-gras/{procesoId}/intentos-pago/{intentoId}/recuperacion
 * - POST /api/v1/operaciones-gras/{procesoId}/confirmacion (M05)
 * - GET/DELETE /api/v1/propietarios/me/vinculo-mercado-pago
 * - POST /api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones
 */
export const m08PaymentsHttpsApi: M08PaymentsPort = {
  getEstadoFinanciero(procesoId: string, signal?: AbortSignal): Promise<M08EstadoFinanciero> {
    return call<M08EstadoFinanciero>(
      `/v1/operaciones-gras/${encodeURIComponent(procesoId)}/estado-financiero`,
      200,
      {
        method: "GET",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  getConfiguracionPago(procesoId: string, signal?: AbortSignal): Promise<M08ConfiguracionPago> {
    return call<M08ConfiguracionPago>(
      `/v1/operaciones-gras/${encodeURIComponent(procesoId)}/configuracion-pago`,
      200,
      {
        method: "GET",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  iniciarIntentoPago(
    procesoId: string,
    idempotencyKey: string,
    payload: M08BrickSubmitPayload | undefined,
    signal?: AbortSignal,
  ): Promise<M08ResultadoTarjeta> {
    return call<M08ResultadoTarjeta>(
      `/v1/operaciones-gras/${encodeURIComponent(procesoId)}/intentos-pago`,
      [201, 200],
      {
        method: "POST",
        credentials: "include",
        redirect: "error",
        headers: {
          "Idempotency-Key": idempotencyKey,
          ...(payload && { "Content-Type": "application/json" }),
        },
        ...(payload && { body: JSON.stringify(payload) }),
        signal: buildSignal(signal),
      },
    );
  },

  recuperarIntentoPago(
    procesoId: string,
    intentoId: string,
    signal?: AbortSignal,
  ): Promise<M08ResultadoTarjeta> {
    return call<M08ResultadoTarjeta>(
      `/v1/operaciones-gras/${encodeURIComponent(procesoId)}/intentos-pago/${encodeURIComponent(intentoId)}/recuperacion`,
      200,
      {
        method: "POST",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  confirmarReservaM05(
    procesoId: string,
    signal?: AbortSignal,
  ): Promise<{ reservaId: string }> {
    return call<{ reservaId: string }>(
      `/v1/operaciones-gras/${encodeURIComponent(procesoId)}/confirmacion`,
      [201, 200],
      {
        method: "POST",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  getVinculoFinanciero(signal?: AbortSignal): Promise<M08VinculoFinancieroPropietario> {
    return call<M08VinculoFinancieroPropietario>(
      "/v1/propietarios/me/vinculo-mercado-pago",
      200,
      {
        method: "GET",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  iniciarVinculoOAuth(signal?: AbortSignal): Promise<M08InicioOAuthRespuesta> {
    return call<M08InicioOAuthRespuesta>(
      "/v1/propietarios/me/vinculo-mercado-pago/autorizaciones",
      201,
      {
        method: "POST",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },

  revocarVinculoFinanciero(signal?: AbortSignal): Promise<void> {
    return call<void>(
      "/v1/propietarios/me/vinculo-mercado-pago",
      204,
      {
        method: "DELETE",
        credentials: "include",
        redirect: "error",
        signal: buildSignal(signal),
      },
    );
  },
};
