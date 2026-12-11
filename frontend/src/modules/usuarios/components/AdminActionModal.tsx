import { useEffect, useId, useRef, type ReactNode } from "react";

export function AdminActionModal({
  open,
  title,
  description,
  warning,
  requireMotivo = false,
  motivoLabel = "Motivo (obligatorio, 1 a 500 caracteres)",
  motivoPlaceholder = "Describe brevemente la razón de esta decisión…",
  motivoValue = "",
  motivoError,
  onMotivoChange,
  confirmLabel,
  submittingLabel,
  danger = false,
  submitting = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  warning?: ReactNode;
  requireMotivo?: boolean;
  motivoLabel?: string;
  motivoPlaceholder?: string;
  motivoValue?: string;
  motivoError?: string;
  onMotivoChange?: (next: string) => void;
  confirmLabel: string;
  submittingLabel: string;
  danger?: boolean;
  submitting?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const motivoId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = dialogRef.current;
    const focusable = target?.querySelector<HTMLElement>("textarea, input, button, [tabindex]:not([tabindex='-1'])");
    (focusable ?? target)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, submitting, onClose]);

  if (!open) return null;

  const codePointCount = [...motivoValue.trim()].length;

  return (
    <div
      className="m02-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="m02-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ maxWidth: "100%", boxSizing: "border-box" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} style={{ margin: 0, fontSize: "1.15rem" }}>
          {title}
        </h2>

        <div style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.93rem", lineHeight: 1.5 }}>
          {description}
        </div>

        {warning && (
          <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
            {warning}
          </div>
        )}

        {requireMotivo && onMotivoChange && (
          <div className="m02-field">
            <label className="m02-label" htmlFor={motivoId}>
              {motivoLabel} *
            </label>
            <textarea
              id={motivoId}
              rows={3}
              className="m02-textarea"
              placeholder={motivoPlaceholder}
              disabled={submitting}
              value={motivoValue}
              onChange={(e) => onMotivoChange(e.target.value)}
            />
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span className="m02-hint">Quedará registrado en el historial administrativo.</span>
              <span className="m02-hint">{codePointCount} / 500</span>
            </div>
            {motivoError && (
              <div className="m02-alert m02-alert-error" role="alert" style={{ margin: 0 }}>
                {motivoError}
              </div>
            )}
          </div>
        )}

        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={danger ? "m02-btn m02-btn-danger-solid" : "m02-btn m02-btn-primary"}
            disabled={submitting}
            onClick={onConfirm}
          >
            {submitting ? submittingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
