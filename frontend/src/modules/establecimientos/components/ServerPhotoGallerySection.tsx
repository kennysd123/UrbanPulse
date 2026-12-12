import { useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { createIdempotencyKey } from "../../../shared/api/idempotency";
import {
  classifyMultimediaError,
  deleteOwnerPhotoHttps,
  getOwnerGalleryHttps,
  organizeOwnerGalleryHttps,
  replaceOwnerPhotoHttps,
  uploadOwnerPhotoHttps,
} from "../api/multimedia.https.api";
import type {
  M02FotografiaGaleria,
  M02Galeria,
  M02ReferenciaGaleria,
} from "../types/multimedia.https";
import {
  formatBytesNatural,
  validarArchivoFotografiaCliente,
} from "../utils/multimediaQueue";
import { ConfirmModal } from "./M02Ui";
import { PhotoLightboxModal } from "./PhotoLightboxModal";

interface ActiveQueueEntry {
  queueId: string;
  file: File;
  previewUrl: string;
  idempotencyKey: string;
  replaceFotografiaId?: string;
  status: "pendiente" | "cargando" | "error" | "incierta";
  progress: number;
  errorMessage?: string;
  retryable: boolean;
}

let nextQueueEntrySeq = 1;

function makePreviewUrl(file: File): string {
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    return URL.createObjectURL(file);
  }
  return "";
}

function revokePreviewUrl(url: string): void {
  if (url.startsWith("blob:") && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // noop
    }
  }
}

export function ServerPhotoGallerySection({
  refGaleria,
  nombreEntidad,
  soloLectura = false,
  titulo = "Fotografías",
  onAuthError,
}: {
  refGaleria: M02ReferenciaGaleria;
  nombreEntidad: string;
  soloLectura?: boolean;
  titulo?: string;
  onAuthError?: (err: unknown, isCurrent: () => boolean) => boolean;
}) {
  const addInputId = useId();
  const replaceInputId = useId();
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const queueRef = useRef<ActiveQueueEntry[]>([]);
  const processingRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [galeria, setGaleria] = useState<M02Galeria | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const [retiredReadOnly, setRetiredReadOnly] = useState(soloLectura);
  const [mutatingOrder, setMutatingOrder] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<M02FotografiaGaleria | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [queue, setQueue] = useState<ActiveQueueEntry[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    setRetiredReadOnly(soloLectura);
  }, [soloLectura]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // Revocar object URLs pendientes al desmontar
  useEffect(() => {
    return () => {
      for (const entry of queueRef.current) {
        if (entry.previewUrl) revokePreviewUrl(entry.previewUrl);
      }
    };
  }, []);

  const entidadKey =
    refGaleria.entidad === "recurso"
      ? `${refGaleria.establecimientoId}:${refGaleria.recursoId}`
      : refGaleria.establecimientoId;

  const memoRef = useMemo<M02ReferenciaGaleria>(() => {
    if (refGaleria.entidad === "recurso") {
      return {
        entidad: "recurso",
        establecimientoId: refGaleria.establecimientoId,
        recursoId: refGaleria.recursoId,
      };
    }
    return {
      entidad: "establecimiento",
      establecimientoId: refGaleria.establecimientoId,
    };
  }, [refGaleria.entidad, entidadKey]);

  const cargarGaleria = useCallback(
    async (silent = false): Promise<M02Galeria | null> => {
      if (!silent) {
        setLoading(true);
        setLoadError(undefined);
      }
      try {
        const res = await getOwnerGalleryHttps(memoRef);
        setGaleria(res);
        setLoading(false);
        return res;
      } catch (err) {
        setLoading(false);
        if (onAuthError?.(err, () => true)) return null;
        const info = classifyMultimediaError(err);
        if (info.readOnlyRetired) {
          setRetiredReadOnly(true);
        }
        setLoadError(info.message);
        return null;
      }
    },
    [memoRef, onAuthError],
  );

  useEffect(() => {
    void cargarGaleria(false);
  }, [cargarGaleria]);

  const updateQueueState = useCallback((updater: (prev: ActiveQueueEntry[]) => ActiveQueueEntry[]) => {
    setQueue((prev) => {
      const next = updater(prev);
      queueRef.current = next;
      return next;
    });
  }, []);

  const procesarCola = useCallback(
    async (onlyQueueId?: string) => {
      if (processingRef.current) return;
      processingRef.current = true;

      try {
        while (true) {
          const snapshot = queueRef.current;
          const nextEntry = snapshot.find((e) =>
            onlyQueueId
              ? e.queueId === onlyQueueId && (e.status === "pendiente" || e.retryable)
              : e.status === "pendiente",
          );
          if (!nextEntry) break;

          const knownIdsBefore = new Set((galeria?.fotografias ?? []).map((f) => f.fotografiaId));

          updateQueueState((prev) =>
            prev.map((e) =>
              e.queueId === nextEntry.queueId
                ? { ...e, status: "cargando", progress: 0, errorMessage: undefined }
                : e,
            ),
          );

          try {
            if (nextEntry.replaceFotografiaId) {
              await replaceOwnerPhotoHttps(memoRef, nextEntry.replaceFotografiaId, nextEntry.file, {
                idempotencyKey: nextEntry.idempotencyKey,
                onProgress: (pct) => {
                  updateQueueState((prev) =>
                    prev.map((e) => (e.queueId === nextEntry.queueId ? { ...e, progress: pct } : e)),
                  );
                },
              });
            } else {
              await uploadOwnerPhotoHttps(memoRef, nextEntry.file, {
                idempotencyKey: nextEntry.idempotencyKey,
                onProgress: (pct) => {
                  updateQueueState((prev) =>
                    prev.map((e) => (e.queueId === nextEntry.queueId ? { ...e, progress: pct } : e)),
                  );
                },
              });
            }

            if (nextEntry.previewUrl) revokePreviewUrl(nextEntry.previewUrl);
            updateQueueState((prev) => prev.filter((e) => e.queueId !== nextEntry.queueId));
            await cargarGaleria(true);
            setFeedback({
              kind: "ok",
              text: nextEntry.replaceFotografiaId
                ? "Fotografía reemplazada conservando su orden y portada."
                : "Fotografía cargada y optimizada correctamente.",
            });
          } catch (err) {
            if (onAuthError?.(err, () => true)) break;
            const info = classifyMultimediaError(err);

            if (info.readOnlyRetired) {
              setRetiredReadOnly(true);
            }

            if (info.confirmViaReload) {
              // 503 carga_no_confirmada o corte de red: recargar galería antes de ofrecer reintento con la misma clave.
              const refreshed = await cargarGaleria(true);
              const appeared = refreshed?.fotografias.some((f) => !knownIdsBefore.has(f.fotografiaId));
              if (appeared && !nextEntry.replaceFotografiaId) {
                if (nextEntry.previewUrl) revokePreviewUrl(nextEntry.previewUrl);
                updateQueueState((prev) => prev.filter((e) => e.queueId !== nextEntry.queueId));
                setFeedback({
                  kind: "ok",
                  text: "Confirmamos que la fotografía quedó guardada en la galería.",
                });
              } else {
                updateQueueState((prev) =>
                  prev.map((e) =>
                    e.queueId === nextEntry.queueId
                      ? {
                          ...e,
                          status: "incierta",
                          progress: 0,
                          errorMessage: info.message,
                          retryable: true,
                        }
                      : e,
                  ),
                );
              }
              if (onlyQueueId) break;
              continue;
            }

            if (info.reloadGallery) {
              await cargarGaleria(true);
            }

            updateQueueState((prev) =>
              prev.map((e) =>
                e.queueId === nextEntry.queueId
                  ? {
                      ...e,
                      status: "error",
                      progress: 0,
                      errorMessage: info.message,
                      retryable: info.retryable,
                    }
                  : e,
              ),
            );

            if (info.stopQueue) {
              setFeedback({ kind: "warn", text: info.message });
              updateQueueState((prev) =>
                prev.map((e) =>
                  e.status === "pendiente"
                    ? { ...e, status: "error", errorMessage: info.message, retryable: false }
                    : e,
                ),
              );
              break;
            }
          }

          if (onlyQueueId) break;
        }
      } finally {
        processingRef.current = false;
      }
    },
    [cargarGaleria, galeria?.fotografias, memoRef, onAuthError, updateQueueState],
  );

  function encolarArchivosNuevos(fileList: FileList | File[]) {
    if (!galeria || !galeria.habilitada || retiredReadOnly) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setFeedback(undefined);
    const ocupadasActuales =
      galeria.fotografias.length +
      queueRef.current.filter((e) => !e.replaceFotografiaId && (e.status === "pendiente" || e.status === "cargando"))
        .length;
    let cupoDisponible = Math.max(0, galeria.limites.maximoFotografias - ocupadasActuales);
    const nuevasEntradas: ActiveQueueEntry[] = [];
    let omitidasPorCupo = 0;

    for (const file of files) {
      const clientErr = validarArchivoFotografiaCliente(file, galeria.limites);
      if (clientErr) {
        nuevasEntradas.push({
          queueId: `srv_q_${nextQueueEntrySeq++}`,
          file,
          previewUrl: "",
          idempotencyKey: createIdempotencyKey(),
          status: "error",
          progress: 0,
          errorMessage: clientErr,
          retryable: false,
        });
        continue;
      }
      if (cupoDisponible <= 0) {
        omitidasPorCupo += 1;
        continue;
      }
      cupoDisponible -= 1;
      nuevasEntradas.push({
        queueId: `srv_q_${nextQueueEntrySeq++}`,
        file,
        previewUrl: makePreviewUrl(file),
        idempotencyKey: createIdempotencyKey(),
        status: "pendiente",
        progress: 0,
        retryable: true,
      });
    }

    if (omitidasPorCupo > 0) {
      setFeedback({
        kind: "warn",
        text: `Se alcanzó el límite de ${galeria.limites.maximoFotografias} fotografías (${omitidasPorCupo} ${
          omitidasPorCupo === 1 ? "archivo no añadido" : "archivos no añadidos"
        }).`,
      });
    }

    if (nuevasEntradas.length > 0) {
      updateQueueState((prev) => [...prev, ...nuevasEntradas]);
      queueMicrotask(() => {
        void procesarCola();
      });
    }
  }

  function iniciarReemplazoArchivo(fotografiaId: string, file: File) {
    if (!galeria || !galeria.habilitada || retiredReadOnly) return;
    setFeedback(undefined);
    const clientErr = validarArchivoFotografiaCliente(file, galeria.limites);
    if (clientErr) {
      setFeedback({ kind: "error", text: clientErr });
      return;
    }
    const entry: ActiveQueueEntry = {
      queueId: `srv_rep_${nextQueueEntrySeq++}`,
      file,
      previewUrl: makePreviewUrl(file),
      idempotencyKey: createIdempotencyKey(),
      replaceFotografiaId: fotografiaId,
      status: "pendiente",
      progress: 0,
      retryable: true,
    };
    updateQueueState((prev) => [...prev, entry]);
    queueMicrotask(() => {
      void procesarCola();
    });
  }

  async function handleElegirPortada(fotografiaId: string) {
    if (!galeria || mutatingOrder || retiredReadOnly) return;
    setMutatingOrder(true);
    setFeedback(undefined);
    try {
      const updated = await organizeOwnerGalleryHttps(memoRef, { portadaId: fotografiaId });
      setGaleria(updated);
      setFeedback({ kind: "ok", text: "Portada actualizada." });
    } catch (err) {
      if (onAuthError?.(err, () => true)) return;
      const info = classifyMultimediaError(err);
      if (info.readOnlyRetired) setRetiredReadOnly(true);
      if (info.reloadGallery) await cargarGaleria(true);
      setFeedback({ kind: "warn", text: info.message });
    } finally {
      setMutatingOrder(false);
    }
  }

  async function handleMoverFoto(fromIdx: number, toIdx: number) {
    if (!galeria || mutatingOrder || retiredReadOnly) return;
    const actuales = galeria.fotografias;
    if (toIdx < 0 || toIdx >= actuales.length || fromIdx === toIdx) return;
    const ids = actuales.map((f) => f.fotografiaId);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);

    setMutatingOrder(true);
    setFeedback(undefined);
    try {
      const updated = await organizeOwnerGalleryHttps(memoRef, { orden: ids });
      setGaleria(updated);
    } catch (err) {
      if (onAuthError?.(err, () => true)) return;
      const info = classifyMultimediaError(err);
      if (info.readOnlyRetired) setRetiredReadOnly(true);
      if (info.reloadGallery) await cargarGaleria(true);
      setFeedback({ kind: "warn", text: info.message });
    } finally {
      setMutatingOrder(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting || retiredReadOnly) return;
    setDeleting(true);
    setFeedback(undefined);
    try {
      const updated = await deleteOwnerPhotoHttps(memoRef, deleteTarget.fotografiaId);
      setGaleria(updated);
      setDeleteTarget(null);
      setFeedback({ kind: "ok", text: "Fotografía eliminada de la galería." });
    } catch (err) {
      setDeleteTarget(null);
      if (onAuthError?.(err, () => true)) return;
      const info = classifyMultimediaError(err);
      if (info.readOnlyRetired) setRetiredReadOnly(true);
      if (info.reloadGallery) await cargarGaleria(true);
      setFeedback({ kind: "warn", text: info.message });
    } finally {
      setDeleting(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer?.files?.length) {
      encolarArchivosNuevos(event.dataTransfer.files);
    }
  }

  const fotos = galeria?.fotografias ?? [];
  const maximo = galeria?.limites.maximoFotografias ?? (refGaleria.entidad === "establecimiento" ? 10 : 5);
  const mbMax = galeria ? Math.round((galeria.limites.bytesMaximos / (1024 * 1024)) * 10) / 10 : 5;
  const cupoLleno = fotos.length >= maximo;
  const esSoloLectura = retiredReadOnly || soloLectura;

  return (
    <section
      className="m02-glass-card"
      aria-label={titulo}
      style={{ display: "grid", gap: 14, minWidth: 0 }}
      data-testid={`adm01e-server-gallery-${refGaleria.entidad}`}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{titulo}</h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Optimizamos tus fotos automáticamente y retiramos los datos de ubicación. Las fotografías no alteran el
            estado de publicación, horarios, tarifas ni reservas.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {galeria && (
            <span className="m02-badge is-neutral" data-testid="adm01e-gallery-counter">
              {fotos.length} / {maximo}
            </span>
          )}
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minHeight: 44 }}
            disabled={loading}
            onClick={() => void cargarGaleria(false)}
          >
            Actualizar galería
          </button>
        </div>
      </div>

      {loading && <p className="m02-hint" style={{ margin: 0 }}>Cargando galería de fotografías…</p>}

      {!loading && loadError && (
        <div className="m02-alert m02-alert-error" role="alert">
          {loadError}
        </div>
      )}

      {!loading && galeria && !galeria.habilitada && (
        <div className="m02-alert m02-alert-info" role="status" data-testid="adm01e-gallery-disabled">
          La carga de fotografías no está habilitada en este momento. El resto de tus operaciones sigue funcionando con
          normalidad.
        </div>
      )}

      {!loading && galeria && esSoloLectura && (
        <div className="m02-alert m02-alert-info" role="status" data-testid="adm01e-gallery-readonly">
          Este establecimiento se encuentra retirado. Puedes consultar sus fotografías existentes en modo de solo
          lectura.
        </div>
      )}

      {feedback && (
        <div
          className={`m02-alert ${
            feedback.kind === "ok"
              ? "m02-alert-success"
              : feedback.kind === "warn"
                ? "m02-alert-warn"
                : "m02-alert-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}

      {!loading && galeria && galeria.habilitada && !esSoloLectura && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!cupoLleno) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          style={{
            border: dragActive ? "2px dashed var(--m02-violet)" : "1.5px dashed rgba(124, 58, 237, 0.36)",
            borderRadius: 14,
            padding: "14px 16px",
            background: dragActive ? "rgba(237, 233, 254, 0.55)" : "rgba(124, 58, 237, 0.03)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
            <strong style={{ fontSize: "0.93rem" }}>
              {cupoLleno
                ? `Galería completa (${maximo}/${maximo})`
                : "Añade nuevas fotografías arrastrándolas aquí o desde tu dispositivo"}
            </strong>
            <span className="m02-hint">
              JPG, PNG o WebP · Hasta {mbMax} MB por archivo · También puedes reemplazar una foto existente sin perder
              su posición.
            </span>
          </div>

          <div>
            <input
              ref={addInputRef}
              id={addInputId}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              disabled={cupoLleno}
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files) {
                  encolarArchivosNuevos(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <input
              ref={replaceInputRef}
              id={replaceInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                const targetId = replaceTargetIdRef.current;
                if (file && targetId) {
                  iniciarReemplazoArchivo(targetId, file);
                }
                replaceTargetIdRef.current = null;
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              style={{ minHeight: 44 }}
              disabled={cupoLleno}
              onClick={() => addInputRef.current?.click()}
            >
              Cargar fotografías
            </button>
          </div>
        </div>
      )}

      {queue.length > 0 && (
        <div style={{ display: "grid", gap: 8 }} aria-label="Cola de carga de fotografías">
          {queue.map((entry) => (
            <div
              key={entry.queueId}
              style={{
                border:
                  entry.status === "error"
                    ? "1px solid #fecdd3"
                    : entry.status === "incierta"
                      ? "1px solid #fde68a"
                      : "1px solid var(--m02-glass-border)",
                background: entry.status === "error" ? "#fff8f9" : "#ffffff",
                borderRadius: 12,
                padding: "10px 12px",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  {entry.previewUrl && (
                    <img
                      src={entry.previewUrl}
                      alt=""
                      aria-hidden="true"
                      style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover" }}
                    />
                  )}
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: "0.88rem", overflowWrap: "anywhere" }}>
                      {entry.replaceFotografiaId ? `Reemplazo: ${entry.file.name}` : entry.file.name}
                    </strong>
                    <span className="m02-hint">{formatBytesNatural(entry.file.size)}</span>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {entry.retryable && (entry.status === "error" || entry.status === "incierta") && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-primary m02-btn-sm"
                      style={{ minHeight: 44 }}
                      onClick={() => {
                        updateQueueState((prev) =>
                          prev.map((e) =>
                            e.queueId === entry.queueId
                              ? { ...e, status: "pendiente", errorMessage: undefined }
                              : e,
                          ),
                        );
                        queueMicrotask(() => {
                          void procesarCola(entry.queueId);
                        });
                      }}
                    >
                      Reintentar
                    </button>
                  )}
                  {entry.status !== "cargando" && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary m02-btn-sm"
                      style={{ minHeight: 44 }}
                      onClick={() => {
                        if (entry.previewUrl) revokePreviewUrl(entry.previewUrl);
                        updateQueueState((prev) => prev.filter((e) => e.queueId !== entry.queueId));
                      }}
                    >
                      Descartar
                    </button>
                  )}
                </div>
              </div>

              {entry.status === "cargando" && (
                <div style={{ display: "grid", gap: 4 }}>
                  <progress
                    value={entry.progress}
                    max={100}
                    aria-label={`Progreso de ${entry.file.name}`}
                    style={{ width: "100%", height: 10, accentColor: "#7c3aed" }}
                  />
                  <span className="m02-hint">{entry.progress}% transferido</span>
                </div>
              )}

              {entry.errorMessage && (
                <p style={{ margin: 0, fontSize: "0.84rem", color: "#9f1239", fontWeight: 600 }}>
                  {entry.errorMessage}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && galeria && fotos.length === 0 && queue.length === 0 && (
        <p className="m02-hint" style={{ margin: 0 }}>
          Aún no hay fotografías registradas en esta galería.
        </p>
      )}

      {!loading && galeria && fotos.length > 0 && (
        <ul
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fill, minmax(min(235px, 100%), 1fr))",
          }}
        >
          {fotos.map((foto, idx) => {
            const thumbFailed = !foto.contenidoDisponible || Boolean(failedThumbs[foto.urls.miniatura]);
            const replacingThis = queue.some(
              (q) => q.replaceFotografiaId === foto.fotografiaId && q.status === "cargando",
            );
            return (
              <li
                key={foto.urls.miniatura}
                style={{
                  border: foto.portada ? "2px solid var(--m02-violet)" : "1px solid var(--m02-glass-border)",
                  borderRadius: 14,
                  padding: 10,
                  background: "#ffffff",
                  display: "grid",
                  gap: 8,
                  minWidth: 0,
                }}
              >
                <button
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  aria-label={`Ampliar fotografía ${idx + 1} de ${nombreEntidad}`}
                  style={{
                    border: 0,
                    padding: 0,
                    background: "#f1f5f9",
                    borderRadius: 10,
                    overflow: "hidden",
                    cursor: "pointer",
                    height: 150,
                    width: "100%",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {thumbFailed ? (
                    <span className="m02-hint">Imagen no disponible</span>
                  ) : (
                    <img
                      src={foto.urls.miniatura}
                      alt={`Fotografía ${idx + 1} de ${nombreEntidad}`}
                      loading="lazy"
                      decoding="async"
                      style={{ width: "100%", height: 150, objectFit: "cover", display: "block" }}
                      onError={() =>
                        setFailedThumbs((prev) => ({ ...prev, [foto.urls.miniatura]: true }))
                      }
                    />
                  )}
                </button>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className="m02-hint">Posición {idx + 1}</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {foto.portada && <span className="m02-badge is-publicado">Portada</span>}
                    {replacingThis && <span className="m02-badge is-neutral">Reemplazando…</span>}
                  </div>
                </div>

                {!esSoloLectura && galeria.habilitada && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {!foto.portada && (
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary m02-btn-sm"
                          style={{ minHeight: 44 }}
                          disabled={mutatingOrder}
                          onClick={() => void handleElegirPortada(foto.fotografiaId)}
                        >
                          Portada
                        </button>
                      )}
                      {fotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="m02-btn m02-btn-secondary m02-btn-sm"
                            style={{ minWidth: 44, minHeight: 44 }}
                            disabled={mutatingOrder || idx === 0}
                            aria-label={`Mover fotografía ${idx + 1} antes`}
                            onClick={() => void handleMoverFoto(idx, idx - 1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="m02-btn m02-btn-secondary m02-btn-sm"
                            style={{ minWidth: 44, minHeight: 44 }}
                            disabled={mutatingOrder || idx === fotos.length - 1}
                            aria-label={`Mover fotografía ${idx + 1} después`}
                            onClick={() => void handleMoverFoto(idx, idx + 1)}
                          >
                            ↓
                          </button>
                        </>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        style={{ minHeight: 44 }}
                        disabled={replacingThis}
                        onClick={() => {
                          replaceTargetIdRef.current = foto.fotografiaId;
                          replaceInputRef.current?.click();
                        }}
                      >
                        Reemplazar
                      </button>
                      <button
                        type="button"
                        className="m02-btn m02-btn-danger m02-btn-sm"
                        style={{ minHeight: 44 }}
                        disabled={deleting}
                        onClick={() => setDeleteTarget(foto)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <PhotoLightboxModal
        open={lightboxIdx !== null}
        fotografias={fotos}
        initialIndex={lightboxIdx ?? 0}
        nombreEntidad={nombreEntidad}
        onClose={() => setLightboxIdx(null)}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="Eliminar fotografía"
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      >
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Confirmas eliminar esta fotografía de la galería?{" "}
          {deleteTarget?.portada
            ? "Como es la portada actual, la primera fotografía restante pasará a ser la nueva portada."
            : "Esta acción retirará la imagen del establecimiento."}
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minHeight: 44 }}
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-danger-solid"
            style={{ minHeight: 44 }}
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
          >
            {deleting ? "Eliminando…" : "Confirmar eliminación"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
