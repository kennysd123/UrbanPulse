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
 * Mock aislado exclusivamente para pruebas unitarias o sandbox local explícito.
 * NUNCA debe montarse en el perfil operativo de producción.
 */
export function createIsolatedM08MockPort(options?: {
  estado?: Partial<M08EstadoFinanciero>;
  config?: Partial<M08ConfiguracionPago>;
  vinculo?: Partial<M08VinculoFinancieroPropietario>;
  onIniciar?: (idempotencyKey: string, payload: M08BrickSubmitPayload) => Promise<M08ResultadoTarjeta>;
  onRecuperar?: (intentoId: string, callCount: number) => Promise<M08ResultadoTarjeta>;
}): M08PaymentsPort {
  const baseVence = Date.now() + 540_000;
  let recoveryCalls = 0;

  return {
    async getEstadoFinanciero(procesoId: string): Promise<M08EstadoFinanciero> {
      return {
        procesoId,
        moneda: "PEN",
        opcion: "adelanto",
        totalCentimos: 8000,
        requeridoCentimos: 2000,
        retencion: { venceEnMs: baseVence, vigente: true },
        reservaId: null,
        pagoElectronicoDisponible: true,
        intento: null,
        incidencia: false,
        aplicado: false,
        ...options?.estado,
      };
    },

    async getConfiguracionPago(): Promise<M08ConfiguracionPago> {
      return {
        publicKey: "TEST-00000000-0000-4000-8000-000000001001",
        importeCentimos: 2000,
        moneda: "PEN",
        locale: "es-PE",
        maxCuotas: 1,
        venceEnMs: baseVence,
        ...options?.config,
      };
    },

    async iniciarIntentoPago(
      _procesoId: string,
      idempotencyKey: string,
      payload: M08BrickSubmitPayload,
    ): Promise<M08ResultadoTarjeta> {
      if (options?.onIniciar) {
        return options.onIniciar(idempotencyKey, payload);
      }
      return {
        intentoId: "mock-intento-001",
        estado: "pendiente",
      };
    },

    async recuperarIntentoPago(_procesoId: string, intentoId: string): Promise<M08ResultadoTarjeta> {
      recoveryCalls += 1;
      if (options?.onRecuperar) {
        return options.onRecuperar(intentoId, recoveryCalls);
      }
      return {
        estado: "verificado",
        aplicable: true,
        reservaId: "mock-reserva-001",
      };
    },

    async confirmarReservaM05(): Promise<{ reservaId: string }> {
      return { reservaId: "mock-reserva-001" };
    },

    async getVinculoFinanciero(): Promise<M08VinculoFinancieroPropietario> {
      return {
        estado: "activo",
        version: 1,
        venceEnMs: null,
        cuenta: "4321",
        ...options?.vinculo,
      };
    },

    async iniciarVinculoOAuth(): Promise<M08InicioOAuthRespuesta> {
      return {
        urlAutorizacion: "https://sandbox.mock.invalid/oauth-isolated",
        venceEnMs: Date.now() + 300_000,
      };
    },

    async revocarVinculoFinanciero(): Promise<void> {
      return undefined;
    },
  };
}
