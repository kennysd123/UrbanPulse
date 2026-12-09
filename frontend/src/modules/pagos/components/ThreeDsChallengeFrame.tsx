import { useEffect, useId, useRef } from "react";
import type { M08Desafio3ds } from "../types/m08Payments.types";
import { isValid3dsUrl } from "../utils/m08CheckoutState";

export function ThreeDsChallengeFrame({
  desafio,
  authorizedHosts,
  simulatedSrcDoc,
  busy,
  onVerifyResult,
}: {
  desafio: M08Desafio3ds;
  authorizedHosts?: readonly string[];
  /** Exclusivo para harness visual aislado; nunca se pasa en runtime operativo. */
  simulatedSrcDoc?: string;
  busy: boolean;
  onVerifyResult: () => void;
}) {
  const frameName = useId().replace(/:/g, "m08_3ds_");
  const formRef = useRef<HTMLFormElement | null>(null);
  const creqInputRef = useRef<HTMLInputElement | null>(null);
  const submittedRef = useRef(false);
  const validUrl = Boolean(simulatedSrcDoc) || isValid3dsUrl(desafio.url, authorizedHosts);

  useEffect(() => {
    if (!validUrl || simulatedSrcDoc || submittedRef.current) return;
    submittedRef.current = true;
    formRef.current?.submit();

    return () => {
      if (creqInputRef.current) {
        creqInputRef.current.value = "";
      }
    };
  }, [validUrl, simulatedSrcDoc, desafio.url]);

  if (!validUrl) {
    return (
      <div className="m02-alert m02-alert-info" role="status" aria-live="polite">
        La verificación 3DS está pendiente de validación de destino por el servidor. Consulta el estado de tu intento en unos instantes sin iniciar otro pago.
      </div>
    );
  }

  return (
    <section className="m08-3ds-box" aria-label="Verificación 3DS del emisor">
      <div className="m08-3ds-head">
        <strong>Verificación de seguridad del banco (3DS)</strong>
        <p className="m08-muted" style={{ margin: 0 }}>
          Completa la validación solicitada por tu emisor. La confirmación ocurre únicamente tras reconsultar al servidor.
        </p>
      </div>

      {!simulatedSrcDoc && (
        <form
          ref={formRef}
          method="POST"
          action={desafio.url}
          target={frameName}
          style={{ display: "none" }}
        >
          <input ref={creqInputRef} type="hidden" name="creq" value={desafio.creq} />
        </form>
      )}

      <iframe
        name={frameName}
        title="Desafío de seguridad 3DS"
        className="m08-3ds-iframe"
        srcDoc={simulatedSrcDoc}
        sandbox={simulatedSrcDoc ? "allow-scripts" : "allow-forms allow-scripts allow-same-origin"}
        referrerPolicy="no-referrer"
      />

      <div className="m08-actions">
        <button
          type="button"
          className="m02-btn m02-btn-primary"
          disabled={busy}
          onClick={onVerifyResult}
        >
          {busy ? "Verificando resultado…" : "Ya completé la verificación"}
        </button>
      </div>
    </section>
  );
}
