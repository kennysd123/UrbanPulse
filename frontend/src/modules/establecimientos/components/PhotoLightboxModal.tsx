import { useEffect, useId, useRef, useState } from "react";
import type { M02Fotografia } from "../types/multimedia.https";

export function PhotoLightboxModal({
  open,
  fotografias,
  initialIndex = 0,
  nombreEntidad,
  onClose,
}: {
  open: boolean;
  fotografias: readonly M02Fotografia[];
  initialIndex?: number;
  nombreEntidad: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [index, setIndex] = useState(initialIndex);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  // Referencia estable: un `onClose` nuevo del padre no debe reiniciar el foco ni el atrapado del diálogo.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      const safeIdx = Math.max(0, Math.min(fotografias.length - 1, initialIndex));
      setIndex(safeIdx);
    }
  }, [open, initialIndex, fotografias.length]);

  useEffect(() => {
    if (!open || fotografias.length === 0) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const container = dialogRef.current;
    const firstBtn = container?.querySelector<HTMLElement>("button");
    (firstBtn ?? container)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key === "ArrowLeft" && fotografias.length > 1) {
        event.preventDefault();
        setIndex((prev) => (prev - 1 + fotografias.length) % fotografias.length);
        return;
      }
      if (event.key === "ArrowRight" && fotografias.length > 1) {
        event.preventDefault();
        setIndex((prev) => (prev + 1) % fotografias.length);
        return;
      }
      if (event.key === "Tab" && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            "button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!container.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, fotografias.length]);

  if (!open || fotografias.length === 0) return null;

  const safeIndex = Math.max(0, Math.min(fotografias.length - 1, index));
  const actual = fotografias[safeIndex];
  const imgUrl = actual.urls.principal;
  const imgFailed = Boolean(failedUrls[imgUrl]);

  return (
    <div
      className="m02-modal-backdrop"
      role="presentation"
      style={{ zIndex: 80, background: "rgba(15, 23, 42, 0.82)", padding: 12 }}
      onClick={onClose}
      data-testid="adm01e-lightbox"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(100%, 920px)",
          maxHeight: "94vh",
          background: "#ffffff",
          borderRadius: 20,
          padding: 16,
          display: "grid",
          gap: 12,
          boxSizing: "border-box",
          boxShadow: "0 24px 64px -16px rgba(15, 23, 42, 0.65)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: "1.05rem" }}>
              Fotografías de {nombreEntidad}
            </h2>
            <span className="m02-badge is-neutral" data-testid="adm01e-lightbox-counter">
              {safeIndex + 1} de {fotografias.length}
            </span>
            {actual.portada && <span className="m02-badge is-publicado">Portada</span>}
          </div>

          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minWidth: 44, minHeight: 44 }}
            aria-label="Cerrar visor de fotografías"
            onClick={onClose}
          >
            Cerrar ✕
          </button>
        </div>

        <div
          style={{
            background: "#f8fafc",
            borderRadius: 14,
            border: "1px solid var(--m02-glass-border)",
            minHeight: 240,
            maxHeight: "66vh",
            display: "grid",
            placeItems: "center",
            overflow: "hidden",
            padding: 8,
          }}
        >
          {imgFailed ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--m02-muted)" }}>
              Fotografía no disponible temporalmente.
            </div>
          ) : (
            <img
              src={imgUrl}
              alt={`Fotografía ${safeIndex + 1} de ${fotografias.length} de ${nombreEntidad}`}
              decoding="async"
              style={{
                maxWidth: "100%",
                maxHeight: "62vh",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                borderRadius: 10,
              }}
              onError={() => setFailedUrls((prev) => ({ ...prev, [imgUrl]: true }))}
            />
          )}
        </div>

        {fotografias.length > 1 && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              style={{ minWidth: 44, minHeight: 44 }}
              aria-label="Fotografía anterior"
              onClick={() => setIndex((prev) => (prev - 1 + fotografias.length) % fotografias.length)}
            >
              ← Anterior
            </button>
            <span className="m02-hint">Usa las teclas ← y → para cambiar de foto o Esc para cerrar.</span>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              style={{ minWidth: 44, minHeight: 44 }}
              aria-label="Fotografía siguiente"
              onClick={() => setIndex((prev) => (prev + 1) % fotografias.length)}
            >
              Siguiente →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
