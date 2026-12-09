import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export { isM08PaymentsFeatureEnabled, m08PaymentsHttpsApi } from "./api/m08Payments.https.api";
export type {
  M08BrickSubmitPayload,
  M08ConfiguracionPago,
  M08EstadoFinanciero,
  M08EstadoIntento,
  M08EstadoVinculoPropietario,
  M08EstadoVisual,
  M08PaymentsPort,
  M08VinculoFinancieroPropietario,
} from "./types/m08Payments.types";
export {
  canMountCardBrick,
  canStartNewAttempt,
  computePollDelayMs,
  createIdempotencyKey,
  deriveVisualStateFromBackend,
  formatCountdownMmSs,
  getBrickAmountSoles,
  isRetencionVigente,
  isValid3dsUrl,
  mapResultadoTarjetaToVisualState,
} from "./utils/m08CheckoutState";

export const CheckoutPagosPanel = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./components/CheckoutPagosPanel").then((m) => ({ default: m.CheckoutPagosPanel })))
  : () => null;

export const OwnerVinculoFinancieroPanel = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() =>
      import("./components/OwnerVinculoFinancieroPanel").then((m) => ({
        default: m.OwnerVinculoFinancieroPanel,
      })),
    )
  : () => null;
