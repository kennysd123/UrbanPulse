import { useId, useRef, useState, type DragEvent } from "react";
import type { DraftPhotoItem, M02LimitesGaleria } from "../types/multimedia.https";
import {
  eliminarArchivoBorrador,
  formatBytesNatural,
  marcarPortadaBorrador,
  prepararArchivosBorrador,
  reordenarArchivosBorrador,
} from "../utils/multimediaQueue";

export function PhotoDraftSelector({
  titulo = "Fotografías (opcional)",
  subtitulo = "Muestra tus instalaciones con fotografías reales. Optimizamos tus fotos y retiramos los datos de ubicación automáticamente.",
  items,
  limites,
  disabled = false,
  compact = false,
  onChange,
  onRetryItem,
  onSkip,
}: {
  titulo?: string;
  subtitulo?: string;
  items: DraftPhotoItem[];
  limites: M02LimitesGaleria;
  disabled?: boolean;
  compact?: boolean;
  onChange: (next: DraftPhotoItem[]) => void;
  onRetryItem?: (localId: string) => void;
  onSkip?: () => void;
}) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [quotaWarning, setQuotaWarning] = useState<string>();

  const validCount = items.filter((i) => !i.clientError).length;
  const remainingSlots = Math.max(0, limites.maximoFotografias - validCount);
  const mbMax = Math.round((limites.bytesMaximos / (1024 * 1024)) * 10) / 10;

  function addFiles(fileList: FileList | File[]) {
    if (disabled) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const { items: nextItems, descartadosPorCupo } = prepararArchivosBorrador({
      existentes: items,
      nuevos: files,
      limites,
    });
    if (descartadosPorCupo > 0) {
      setQuotaWarning(
        `Solo se admiten hasta ${limites.maximoFotografias} fotografías en esta galería (${descartadosPorCupo} ${
          descartadosPorCupo === 1 ? "archivo omitido" : "archivos omitidos"
        } por límite).`,
      );
    } else {
      setQuotaWarning(undefined);
    }
    onChange(nextItems);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (disabled) return;
    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  }

  return (
    <div
      style={{
        display: "grid",
        gap: compact ? 10 : 14,
        padding: compact ? 12 : 14,
        borderRadius: 14,
        background: "rgba(124, 58, 237, 0.04)",
        border: "1px solid var(--m02-glass-border)",
        minWidth: 0,
      }}
      data-testid="adm01e-draft-photo-selector"
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
          <strong style={{ fontSize: compact ? "0.95rem" : "1.02rem" }}>{titulo}</strong>
          <span className="m02-hint">{subtitulo}</span>
        </div>
        <span className="m02-badge is-neutral" data-testid="adm01e-draft-photo-counter">
          {validCount} / {limites.maximoFotografias}
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && remainingSlots > 0) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        style={{
          border: dragActive ? "2px dashed var(--m02-violet)" : "1.5px dashed rgba(124, 58, 237, 0.36)",
          borderRadius: 14,
          padding: compact ? "12px" : "18px 16px",
          background: dragActive ? "rgba(237, 233, 254, 0.55)" : "#ffffff",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
          <span style={{ fontWeight: 600, fontSize: "0.92rem" }}>
            {remainingSlots > 0
              ? "Arrastra tus fotografías aquí o selecciónalas desde tu dispositivo"
              : `Alcanzaste el máximo de ${limites.maximoFotografias} fotografías`}
          </span>
          <span className="m02-hint">
            Formatos JPG, PNG o WebP · Máximo {mbMax} MB por archivo · La primera foto válida será la portada si no
            eliges otra.
          </span>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            disabled={disabled || remainingSlots === 0}
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files) {
                addFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minHeight: 44 }}
            disabled={disabled || remainingSlots === 0}
            onClick={() => fileInputRef.current?.click()}
          >
            Elegir fotografías
          </button>
          {onSkip && validCount === 0 && (
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              style={{ minHeight: 44 }}
              disabled={disabled}
              onClick={onSkip}
            >
              Omitir por ahora →
            </button>
          )}
        </div>
      </div>

      {quotaWarning && (
        <div className="m02-alert m02-alert-warn" role="status">
          {quotaWarning}
        </div>
      )}

      {items.length > 0 && (
        <ul
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "grid",
            gap: 10,
            gridTemplateColumns: compact
              ? "1fr"
              : "repeat(auto-fill, minmax(min(260px, 100%), 1fr))",
          }}
        >
          {items.map((item, idx) => {
            const hasError = Boolean(item.clientError || item.serverError);
            return (
              <li
                key={item.localId}
                style={{
                  border: hasError ? "1px solid #fecdd3" : "1px solid var(--m02-glass-border)",
                  background: hasError ? "#fff8f9" : "#ffffff",
                  borderRadius: 12,
                  padding: 10,
                  display: "grid",
                  gap: 8,
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={`Vista previa de ${item.file.name}`}
                      style={{
                        width: 68,
                        height: 68,
                        borderRadius: 10,
                        objectFit: "cover",
                        flex: "0 0 auto",
                        border: "1px solid var(--m02-glass-border)",
                      }}
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      style={{
                        width: 68,
                        height: 68,
                        borderRadius: 10,
                        background: "#f1f5f9",
                        display: "grid",
                        placeItems: "center",
                        color: "var(--m02-muted)",
                        fontSize: "0.78rem",
                        flex: "0 0 auto",
                      }}
                    >
                      Sin vista
                    </div>
                  )}

                  <div style={{ display: "grid", gap: 3, minWidth: 0, flex: "1 1 auto" }}>
                    <strong
                      style={{
                        fontSize: "0.88rem",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={item.file.name}
                    >
                      {item.file.name}
                    </strong>
                    <span className="m02-hint">{formatBytesNatural(item.file.size)}</span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {item.portada && <span className="m02-badge is-publicado">Portada</span>}
                      {item.status === "cargada" && <span className="m02-badge is-ok">Cargada</span>}
                      {item.status === "cargando" && (
                        <span className="m02-badge is-neutral">Subiendo {item.progress}%</span>
                      )}
                      {item.status === "incierta" && <span className="m02-badge is-warn">Por confirmar</span>}
                    </div>
                  </div>
                </div>

                {item.status === "cargando" && (
                  <div style={{ display: "grid", gap: 4 }}>
                    <progress
                      value={item.progress}
                      max={100}
                      aria-label={`Progreso de carga de ${item.file.name}`}
                      style={{ width: "100%", height: 10, accentColor: "#7c3aed" }}
                    />
                    <span className="m02-hint">{item.progress}% transferido</span>
                  </div>
                )}

                {(item.clientError || item.serverError) && (
                  <p style={{ margin: 0, fontSize: "0.83rem", color: "#9f1239", fontWeight: 600 }}>
                    {item.clientError ?? item.serverError}
                  </p>
                )}

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {!item.clientError && !item.portada && item.status !== "cargada" && (
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        style={{ minHeight: 44 }}
                        disabled={disabled}
                        onClick={() => onChange(marcarPortadaBorrador(items, item.localId))}
                      >
                        Elegir portada
                      </button>
                    )}
                    {!item.clientError && item.status !== "cargada" && items.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary m02-btn-sm"
                          style={{ minWidth: 44, minHeight: 44 }}
                          disabled={disabled || idx === 0}
                          aria-label={`Mover ${item.file.name} una posición antes`}
                          onClick={() => onChange(reordenarArchivosBorrador(items, idx, idx - 1))}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary m02-btn-sm"
                          style={{ minWidth: 44, minHeight: 44 }}
                          disabled={disabled || idx === items.length - 1}
                          aria-label={`Mover ${item.file.name} una posición después`}
                          onClick={() => onChange(reordenarArchivosBorrador(items, idx, idx + 1))}
                        >
                          ↓
                        </button>
                      </>
                    )}
                    {onRetryItem && item.retryable && (item.status === "error" || item.status === "incierta") && (
                      <button
                        type="button"
                        className="m02-btn m02-btn-primary m02-btn-sm"
                        style={{ minHeight: 44 }}
                        disabled={disabled}
                        onClick={() => onRetryItem(item.localId)}
                      >
                        Reintentar
                      </button>
                    )}
                  </div>

                  {item.status !== "cargada" && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-danger m02-btn-sm"
                      style={{ minHeight: 44 }}
                      disabled={disabled || item.status === "cargando"}
                      aria-label={`Quitar ${item.file.name}`}
                      onClick={() => onChange(eliminarArchivoBorrador(items, item.localId))}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
