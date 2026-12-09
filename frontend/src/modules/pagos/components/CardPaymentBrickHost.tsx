import { useEffect, useId, useRef, useState } from "react";
import type { M08BrickSubmitPayload, M08ConfiguracionPago } from "../types/m08Payments.types";
import { getBrickAmountSoles } from "../utils/m08CheckoutState";

interface MpBrickController {
  unmount: () => void | Promise<void>;
}

interface MpSdkInstance {
  bricks: () => {
    create: (
      brickType: "cardPayment",
      containerId: string,
      settings: Record<string, unknown>,
    ) => Promise<MpBrickController>;
  };
}

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: { locale?: string }) => MpSdkInstance;
  }
}

const MP_SDK_URL = "https://sdk.mercadopago.com/js/v2";
let sdkLoadPromise: Promise<void> | null = null;

function loadOfficialMercadoPagoSdk(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("SDK disponible solo en navegador"));
  }
  if (window.MercadoPago) return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${MP_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("No se pudo cargar el SDK oficial.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = MP_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error("No se pudo cargar el SDK oficial de pagos."));
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export function CardPaymentBrickHost({
  procesoId,
  config,
  disabled,
  onSubmitToken,
  onSdkError,
}: {
  procesoId: string;
  config: M08ConfiguracionPago;
  disabled: boolean;
  onSubmitToken: (payload: M08BrickSubmitPayload) => Promise<void>;
  onSdkError: (message: string) => void;
}) {
  const reactId = useId().replace(/:/g, "");
  const containerId = `m08-card-brick-${reactId}`;
  const [sdkLoading, setSdkLoading] = useState(true);
  const controllerRef = useRef<MpBrickController | null>(null);
  const onSubmitRef = useRef(onSubmitToken);
  const onErrorRef = useRef(onSdkError);

  onSubmitRef.current = onSubmitToken;
  onErrorRef.current = onSdkError;

  useEffect(() => {
    if (disabled) return;
    let cancelled = false;
    setSdkLoading(true);

    loadOfficialMercadoPagoSdk()
      .then(async () => {
        if (cancelled || !window.MercadoPago || !config.publicKey) return;
        const mp = new window.MercadoPago(config.publicKey, { locale: config.locale });
        const bricks = mp.bricks();
        const controller = await bricks.create("cardPayment", containerId, {
          initialization: {
            amount: getBrickAmountSoles(config),
          },
          customization: {
            paymentMethods: {
              maxInstallments: config.maxCuotas,
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setSdkLoading(false);
            },
            onSubmit: async (cardFormData: Record<string, unknown>) => {
              const token = typeof cardFormData.token === "string" ? cardFormData.token : "";
              const medioPago =
                typeof cardFormData.payment_method_id === "string" ? cardFormData.payment_method_id : "";
              const emisorId =
                typeof cardFormData.issuer_id === "string" ? cardFormData.issuer_id : undefined;
              const payer = (cardFormData.payer ?? {}) as Record<string, unknown>;
              const identification = (payer.identification ?? {}) as Record<string, unknown>;
              const tipo = typeof identification.type === "string" ? identification.type : "DNI";
              const numero = typeof identification.number === "string" ? identification.number : "";

              await onSubmitRef.current({
                token,
                medioPago,
                emisorId,
                identificacion: { tipo, numero },
              });
            },
            onError: () => {
              if (!cancelled) {
                setSdkLoading(false);
                onErrorRef.current("No pudimos inicializar el formulario seguro de tarjeta. Reintenta en unos instantes.");
              }
            },
          },
        });
        if (cancelled) {
          await controller.unmount();
          return;
        }
        controllerRef.current = controller;
      })
      .catch(() => {
        if (!cancelled) {
          setSdkLoading(false);
          onErrorRef.current("No pudimos cargar el módulo seguro de pagos. Verifica tu conexión.");
        }
      });

    return () => {
      cancelled = true;
      const ctrl = controllerRef.current;
      controllerRef.current = null;
      if (ctrl) {
        void Promise.resolve(ctrl.unmount()).catch(() => undefined);
      }
    };
  }, [procesoId, config.publicKey, config.importeCentimos, config.locale, config.maxCuotas, containerId, disabled]);

  return (
    <div className="m08-brick-shell" aria-busy={sdkLoading}>
      {sdkLoading && (
        <p className="m08-muted" aria-live="polite">
          Cargando formulario seguro de tarjeta…
        </p>
      )}
      <div id={containerId} className="m08-brick-container" />
    </div>
  );
}
