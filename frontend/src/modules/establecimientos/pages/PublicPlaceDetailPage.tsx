import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatearRangoHoras } from "../../../shared/format/fechaHora";
import { M02HttpError } from "../api/establecimientos.https.api";
import { CategoryPlaceholderArt, M02Icon } from "../components/M02Ui";
import { PhotoLightboxModal } from "../components/PhotoLightboxModal";
import { PublicLocationSection } from "../components/PublicLocationSection";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  isValidWhatsAppLink,
  type M02HorarioAtencion,
} from "../types/establecimiento.https";
import type { M02Fotografia } from "../types/multimedia.https";
import {
  leerFichaPublicaUx03Https,
  type Ux03Ficha,
} from "../utils/ux03EstablecimientosAdapter";
import {
  evaluarEstadoAperturaLima,
  formatearLineaDiaUx03,
} from "../utils/ux03HorarioAtencion";
import {
  construirUrlComoLlegar,
  construirUrlCompartirEstablecimiento,
  esParCoordenadasValido,
} from "../utils/ux03MapConfig";

/**
 * ADM01-E (obs. 24.1): formatea un horario público de atención en 12 h AM/PM.
 * Ejemplo: `Sábado y domingo · 7:00 AM – 1:00 AM (día siguiente)`.
 */
export function formatearHorarioAtencionPublico(h: M02HorarioAtencion): string {
  const rango = formatearRangoHoras(h.horaApertura, h.horaCierre);
  const sufijoDiaSiguiente =
    h.diaSiguiente && !rango.includes("(día siguiente)") ? " (día siguiente)" : "";
  return `${h.dias} · ${rango}${sufijoDiaSiguiente}`;
}

function sortPhotosCoverFirst(photos?: readonly M02Fotografia[]): M02Fotografia[] {
  if (!photos || photos.length === 0) return [];
  return [...photos].sort((a, b) => {
    if (a.portada !== b.portada) return a.portada ? -1 : 1;
    return a.orden - b.orden;
  });
}

function formatReferentialTariffPen(tarifa?: {
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: string;
}): string | null {
  if (!tarifa || typeof tarifa.montoCentimos !== "number") return null;
  const soles = (Math.max(0, Math.trunc(tarifa.montoCentimos)) / 100).toFixed(2);
  return `S/ ${soles} · ${tarifa.concepto}`;
}

export function PublicPlaceDetailPage({
  id,
  onNavigate,
  getCourtAgendaUrl,
  mostrarContacto = true,
}: {
  id: string;
  onNavigate: (to: string) => void;
  getCourtAgendaUrl?: (establishmentId: string, resourceId: string) => string;
  mostrarContacto?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [ficha, setFicha] = useState<Ux03Ficha | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [evalNow, setEvalNow] = useState<Date>(() => new Date());
  const [shareFeedback, setShareFeedback] = useState<{
    text: string;
    isLocalNotice?: boolean;
  } | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [lightboxState, setLightboxState] = useState<{
    open: boolean;
    photos: M02Fotografia[];
    index: number;
    nombre: string;
  }>({ open: false, photos: [], index: 0, nombre: "" });

  const reservasSectionRef = useRef<HTMLElement | null>(null);
  const loadedLimaDateRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isValidEstablishmentId(id)) {
      setLoading(false);
      setNotFound(true);
      setFicha(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(undefined);
    setShareFeedback(null);

    leerFichaPublicaUx03Https(id, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          const now = new Date();
          const ap = evaluarEstadoAperturaLima(res.establecimiento.atencionActual, now);
          loadedLimaDateRef.current = ap.fechaCivilLima;
          setEvalNow(now);
          setFicha(res.establecimiento);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setFicha(null);
        if (
          (err instanceof ApiError || err instanceof M02HttpError) &&
          (err.status === 404 || err.status === 400)
        ) {
          setNotFound(true);
        } else {
          setErrorMsg("No se pudo cargar la ficha pública en este momento.");
        }
      });

    return () => controller.abort();
  }, [id, reloadTick]);

  // Reevaluación periódica cada minuto y al recuperar foco/visibilidad (Mandato §26).
  // Si cambia el día civil en America/Lima, reconsulta la ficha autoritativa (retirando acciones ante 404).
  useEffect(() => {
    if (!ficha) return;

    const tickEvaluation = () => {
      const now = new Date();
      const nextAp = evaluarEstadoAperturaLima(ficha.atencionActual, now);
      setEvalNow(now);
      if (loadedLimaDateRef.current && nextAp.fechaCivilLima !== loadedLimaDateRef.current) {
        loadedLimaDateRef.current = nextAp.fechaCivilLima;
        setReloadTick((t) => t + 1);
      }
    };

    const intervalId = window.setInterval(tickEvaluation, 60_000);
    const onFocus = () => tickEvaluation();
    const onVisibility = () => {
      if (document.visibilityState === "visible") tickEvaluation();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ficha]);

  const apertura = useMemo(
    () => (ficha ? evaluarEstadoAperturaLima(ficha.atencionActual, evalNow) : null),
    [ficha, evalNow],
  );

  const shareInfo = useMemo(
    () => (ficha ? construirUrlCompartirEstablecimiento(ficha.establecimientoId) : null),
    [ficha],
  );

  const urlComoLlegarHero = useMemo(
    () =>
      ficha && esParCoordenadasValido(ficha.ubicacion.coordenadas)
        ? construirUrlComoLlegar(ficha.ubicacion.coordenadas)
        : null,
    [ficha],
  );

  const backLink = (
    <p style={{ margin: "0 0 14px" }}>
      <a
        href="/establecimientos"
        className="text-link"
        onClick={(e) => {
          e.preventDefault();
          onNavigate("/establecimientos");
        }}
      >
        ← Volver al catálogo
      </a>
    </p>
  );

  if (loading) {
    return (
      <>
        {backLink}
        <Loading text="Cargando ficha pública…" />
      </>
    );
  }

  if (notFound) {
    return (
      <>
        {backLink}
        <EmptyState title="Recurso no disponible">
          <p>Este establecimiento no está publicado o no se encuentra disponible.</p>
        </EmptyState>
      </>
    );
  }

  if (errorMsg || !ficha) {
    return (
      <>
        {backLink}
        <div
          className="m02-alert m02-alert-error"
          role="alert"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
        >
          <span>{errorMsg ?? "No se pudo cargar la ficha."}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      </>
    );
  }

  const validWhatsApp =
    mostrarContacto && isValidWhatsAppLink(ficha.enlaceWhatsApp) ? ficha.enlaceWhatsApp : undefined;
  const galleryPhotos = sortPhotosCoverFirst(ficha.fotografias);
  const coverPhoto = galleryPhotos[0];
  const coverVisible = Boolean(coverPhoto && !failedThumbIds[coverPhoto.fotografiaId]);

  const openLightbox = (photos: M02Fotografia[], index: number, nombre: string) => {
    if (photos.length === 0) return;
    setLightboxState({ open: true, photos, index, nombre });
  };

  const handlePrimaryReserveAction = () => {
    if (ficha.categoria === "cancha" && ficha.recursos.length === 1) {
      const rec = ficha.recursos[0]!;
      const href = getCourtAgendaUrl
        ? getCourtAgendaUrl(ficha.establecimientoId, rec.recursoId)
        : `/establecimientos/${encodeURIComponent(ficha.establecimientoId)}/recursos/${encodeURIComponent(rec.recursoId)}`;
      onNavigate(href);
      return;
    }
    reservasSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleCopyShareLink = async () => {
    if (!shareInfo) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareInfo.url);
        setShareFeedback({
          text: shareInfo.esOrigenLocal
            ? "Enlace copiado. Nota: estás en un entorno local de desarrollo; este enlace solo será accesible públicamente en el dominio comercial."
            : `Enlace público copiado: ${shareInfo.url}`,
          isLocalNotice: shareInfo.esOrigenLocal,
        });
        return;
      }
    } catch {
      // Alternativa manual visible
    }
    setShareFeedback({
      text: shareInfo.esOrigenLocal
        ? `Dirección de desarrollo (no pública fuera de este equipo): ${shareInfo.url}`
        : `Copia este enlace público: ${shareInfo.url}`,
      isLocalNotice: shareInfo.esOrigenLocal,
    });
  };

  const handleShareEstablishment = async () => {
    if (!shareInfo) return;
    const navWithShare =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { share?: (data: ShareData) => Promise<void> })
        : null;
    if (navWithShare && typeof navWithShare.share === "function") {
      try {
        await navWithShare.share({
          title: `${ficha.nombrePublico} · UrbanPulse`,
          text: `Consulta disponibilidad y reserva en ${ficha.nombrePublico} (${formatM02Distrito(ficha.ubicacion.distrito)}, Huamanga).`,
          url: shareInfo.url,
        });
        setShareFeedback({
          text: shareInfo.esOrigenLocal
            ? "Compartido desde entorno local de desarrollo (URL no accesible públicamente hasta despliegue en dominio comercial)."
            : "Enlace compartido correctamente.",
          isLocalNotice: shareInfo.esOrigenLocal,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    await handleCopyShareLink();
  };

  const lineasHorarioEstructurado =
    ficha.atencionActual && Array.isArray(ficha.atencionActual.dias) && ficha.atencionActual.dias.length === 7
      ? ficha.atencionActual.dias.map(formatearLineaDiaUx03)
      : null;

  return (
    <article aria-labelledby="ficha-title" style={{ display: "grid", gap: 18 }}>
      {backLink}

      {/* Cabecera comercial integrada con CTA principal y acciones complementarias */}
      <div className="m02-glass-card m02-two-col">
        {coverVisible && coverPhoto ? (
          <button
            type="button"
            onClick={() => openLightbox(galleryPhotos, 0, ficha.nombrePublico)}
            aria-label={`Ampliar foto principal de ${ficha.nombrePublico}`}
            style={{
              position: "relative",
              padding: 0,
              border: "1px solid rgba(124, 58, 237, 0.18)",
              borderRadius: 16,
              overflow: "hidden",
              // ADM01-E §8.3: altura acotada 16:9 uniforme
              aspectRatio: "16 / 9",
              maxHeight: "min(360px, 42vh)",
              width: "100%",
              background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
              cursor: "pointer",
            }}
          >
            <img
              src={coverPhoto.urls.principal}
              alt={`Foto principal de ${ficha.nombrePublico}`}
              decoding="async"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              onError={() =>
                setFailedThumbIds((prev) => ({ ...prev, [coverPhoto.fotografiaId]: true }))
              }
            />
            {galleryPhotos.length > 1 && (
              <span
                className="m02-badge is-neutral"
                style={{
                  position: "absolute",
                  bottom: 10,
                  right: 10,
                  background: "rgba(30, 14, 62, 0.82)",
                  color: "#ffffff",
                  borderColor: "transparent",
                }}
              >
                Ver galería ({galleryPhotos.length})
              </span>
            )}
          </button>
        ) : (
          <CategoryPlaceholderArt categoria={ficha.categoria} />
        )}

        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="m02-badge is-neutral">{formatM02Categoria(ficha.categoria)}</span>
            <span className="m02-badge is-publicado">
              <M02Icon kind="check" size={14} />
              <span>Publicado</span>
            </span>

            {apertura && (
              <span
                className={`m02-badge ${
                  apertura.estado === "abierto"
                    ? "is-publicado"
                    : apertura.estado === "cerrado"
                      ? "is-draft"
                      : "is-neutral"
                }`}
                style={{ whiteSpace: "normal", lineHeight: 1.35, display: "inline-grid", gap: 2, maxWidth: "100%" }}
                data-testid="ux03-apertura-badge"
              >
                <strong>{apertura.etiquetaPrincipal}</strong>
                <span>{[apertura.detalle, apertura.avisoProgramado].filter(Boolean).join(" · ")}</span>
              </span>
            )}
          </div>

          <h1 id="ficha-title" className="m02-page-title" style={{ margin: 0 }}>
            {ficha.nombrePublico}
          </h1>

          {ficha.descripcionPublica && (
            <p style={{ margin: 0, color: "var(--m02-ink)", lineHeight: 1.5 }}>
              {ficha.descripcionPublica}
            </p>
          )}

          <p style={{ margin: 0, color: "var(--m02-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <M02Icon kind="pin" size={16} />
            <span>
              {ficha.ubicacion.direccionCivil} · {formatM02Distrito(ficha.ubicacion.distrito)}
              {ficha.ubicacion.referencia ? ` (${ficha.ubicacion.referencia})` : ""}
            </span>
          </p>

          {/* Acción principal priorizada (Mandato §25) */}
          <div style={{ display: "grid", gap: 10, paddingTop: 4 }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              style={{ minHeight: 46, justifyContent: "center", fontSize: "0.98rem" }}
              onClick={handlePrimaryReserveAction}
              data-testid="ux03-primary-reserve-cta"
            >
              <M02Icon kind="check" size={18} />
              <span>Consultar disponibilidad y reservar</span>
            </button>

            {/* Acciones complementarias limpias: WhatsApp, Cómo llegar y Compartir */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {validWhatsApp && (
                <a
                  href={validWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="m02-btn m02-btn-secondary"
                  data-testid="ux03-hero-whatsapp-link"
                >
                  <M02Icon kind="whatsapp" size={16} />
                  <span>WhatsApp</span>
                </a>
              )}

              {urlComoLlegarHero && (
                <a
                  href={urlComoLlegarHero}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="m02-btn m02-btn-secondary"
                  data-testid="ux03-hero-como-llegar-link"
                >
                  <M02Icon kind="pin" size={16} />
                  <span>Cómo llegar</span>
                </a>
              )}

              {shareInfo && (
                <>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    onClick={() => void handleShareEstablishment()}
                    data-testid="ux03-share-btn"
                  >
                    <span>{typeof navigator.share === "function" ? "Compartir establecimiento" : "Compartir establecimiento · Copiar enlace"}</span>
                  </button>
                  {typeof navigator.share === "function" && (
                    <details>
                      <summary>Más opciones</summary>
                      <button type="button" className="m02-btn m02-btn-secondary"
                        onClick={() => void handleCopyShareLink()} data-testid="ux03-copy-share-link-btn">
                        Copiar enlace
                      </button>
                    </details>
                  )}
                </>
              )}
            </div>
          </div>

          {shareFeedback && (
            <div
              className={`m02-alert ${shareFeedback.isLocalNotice ? "m02-alert-warn" : "m02-alert-info"}`}
              role="status"
              data-testid="ux03-share-feedback"
              style={{ margin: 0, fontSize: "0.86rem" }}
            >
              {shareFeedback.text}
            </div>
          )}
        </div>
      </div>

      {/* Galería fotográfica con visor preservado */}
      {galleryPhotos.length > 0 && (
        <section className="m02-glass-card" aria-labelledby="ficha-galeria-title" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 id="ficha-galeria-title" style={{ margin: 0, fontSize: "1.08rem" }}>
              Fotografías ({galleryPhotos.length})
            </h2>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              style={{ minHeight: 44 }}
              onClick={() => openLightbox(galleryPhotos, 0, ficha.nombrePublico)}
            >
              Abrir visor
            </button>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
              gap: 10,
            }}
          >
            {galleryPhotos.map((photo, idx) => {
              const failed = Boolean(failedThumbIds[photo.fotografiaId]);
              return (
                <button
                  key={photo.fotografiaId}
                  type="button"
                  onClick={() => openLightbox(galleryPhotos, idx, ficha.nombrePublico)}
                  aria-label={`Ver fotografía ${idx + 1} de ${galleryPhotos.length} de ${ficha.nombrePublico}`}
                  style={{
                    position: "relative",
                    padding: 0,
                    minHeight: 44,
                    aspectRatio: "4 / 3",
                    borderRadius: 12,
                    overflow: "hidden",
                    border: photo.portada
                      ? "2px solid var(--m02-violet)"
                      : "1px solid var(--m02-glass-border)",
                    background: "#f8fafc",
                    cursor: "pointer",
                  }}
                >
                  {failed ? (
                    <span
                      style={{
                        display: "grid",
                        placeItems: "center",
                        width: "100%",
                        height: "100%",
                        padding: 8,
                        fontSize: "0.78rem",
                        color: "var(--m02-muted)",
                      }}
                    >
                      Fotografía no disponible
                    </span>
                  ) : (
                    <img
                      src={photo.urls.miniatura}
                      alt={`Foto ${idx + 1} de ${ficha.nombrePublico}`}
                      loading="lazy"
                      decoding="async"
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      onError={() =>
                        setFailedThumbIds((prev) => ({ ...prev, [photo.fotografiaId]: true }))
                      }
                    />
                  )}
                  {photo.portada && (
                    <span
                      className="m02-badge is-publicado"
                      style={{
                        position: "absolute",
                        top: 6,
                        left: 6,
                        fontSize: "0.7rem",
                        padding: "2px 7px",
                      }}
                    >
                      Portada
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Espacios / Canchas orientados a consultar disponibilidad y reservar */}
      <section
        ref={reservasSectionRef}
        id="ficha-reservas-section"
        className="m02-glass-card"
        aria-labelledby="ficha-canchas-title"
        style={{ display: "grid", gap: 12 }}
      >
        <div>
          <h2 id="ficha-canchas-title" style={{ margin: 0, fontSize: "1.12rem" }}>
            {ficha.categoria === "cancha"
              ? "Nuestras canchas · Disponibilidad y reserva"
              : ficha.categoria === "karaoke"
                ? "Nuestras salas · Disponibilidad y reserva"
                : "Nuestros espacios · Solicitud y disponibilidad"}
          </h2>
          <p className="m02-hint" style={{ margin: "4px 0 0" }}>
            {ficha.categoria === "cancha"
              ? "Selecciona una cancha para consultar sus horarios libres en tiempo real y reservar."
              : "Revisa las características de cada espacio para consultar disponibilidad o iniciar tu reserva."}
          </p>
        </div>

        {ficha.recursos.length > 0 ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(235px, 1fr))",
              gap: 12,
            }}
          >
            {ficha.recursos.map((rec) => {
              const agendaHref = getCourtAgendaUrl
                ? getCourtAgendaUrl(ficha.establecimientoId, rec.recursoId)
                : `/establecimientos/${encodeURIComponent(ficha.establecimientoId)}/recursos/${encodeURIComponent(rec.recursoId)}`;
              const recPhotos = sortPhotosCoverFirst(rec.fotografias);
              const recCover = recPhotos[0];
              const recCoverOk = Boolean(recCover && !failedThumbIds[recCover.fotografiaId]);
              const refTariffText = formatReferentialTariffPen(rec.tarifaReferencial);

              return (
                <div
                  key={rec.recursoId}
                  data-recurso-id={rec.recursoId}
                  style={{
                    border: "1px solid var(--m02-border)",
                    borderRadius: 12,
                    padding: 14,
                    background: "var(--m02-surface, #fff)",
                    display: "grid",
                    gap: 10,
                    alignContent: "space-between",
                  }}
                >
                  <div style={{ display: "grid", gap: 8 }}>
                    {recPhotos.length > 0 &&
                      (recCoverOk && recCover ? (
                        <button
                          type="button"
                          onClick={() => openLightbox(recPhotos, 0, rec.nombre)}
                          aria-label={`Ver fotografías de ${rec.nombre}`}
                          style={{
                            position: "relative",
                            padding: 0,
                            borderRadius: 10,
                            overflow: "hidden",
                            aspectRatio: "16 / 9",
                            border: "1px solid rgba(124, 58, 237, 0.16)",
                            background: "#f8fafc",
                            cursor: "pointer",
                          }}
                        >
                          <img
                            src={recCover.urls.miniatura}
                            alt={`Foto de ${rec.nombre}`}
                            loading="lazy"
                            decoding="async"
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                            onError={() =>
                              setFailedThumbIds((prev) => ({ ...prev, [recCover.fotografiaId]: true }))
                            }
                          />
                          {recPhotos.length > 1 && (
                            <span
                              className="m02-badge is-neutral"
                              style={{
                                position: "absolute",
                                bottom: 6,
                                right: 6,
                                fontSize: "0.72rem",
                                background: "rgba(30, 14, 62, 0.82)",
                                color: "#ffffff",
                                borderColor: "transparent",
                              }}
                            >
                              {recPhotos.length} fotos
                            </span>
                          )}
                        </button>
                      ) : (
                        <div
                          style={{
                            borderRadius: 10,
                            padding: "16px 10px",
                            textAlign: "center",
                            fontSize: "0.82rem",
                            color: "var(--m02-muted)",
                            background: "#f8fafc",
                            border: "1px dashed rgba(124, 58, 237, 0.2)",
                          }}
                        >
                          Fotografía no disponible
                        </div>
                      ))}

                    <div style={{ display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: "1rem" }}>{rec.nombre}</strong>
                      <span className="m02-badge is-neutral" style={{ justifySelf: "start" }}>
                        {rec.modalidad === "gras_sintetico" ? "Gras sintético" : rec.modalidad}
                      </span>
                      {rec.capacidadReferencial !== undefined && (
                        <span className="m02-hint">Capacidad referencial: {rec.capacidadReferencial} personas</span>
                      )}
                      {refTariffText && (
                        <span className="m02-hint">Tarifa referencial: {refTariffText}</span>
                      )}
                    </div>
                  </div>

                  {ficha.categoria === "cancha" && (
                    <a
                      href={agendaHref}
                      className="m02-btn m02-btn-primary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(agendaHref);
                      }}
                    >
                      Consultar horarios
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="m02-alert m02-alert-info" data-testid="sin-canchas">
            <strong>
              {ficha.categoria === "cancha" ? "No hay canchas para consultar" : "Sin espacios activos publicados"}
            </strong>
            <p style={{ margin: "4px 0 0", fontWeight: 500 }}>
              Este establecimiento no tiene espacios activos disponibles para mostrar en este momento.
            </p>
          </div>
        )}
      </section>

      {/* Horarios de atención con estado informativo America/Lima y servicios */}
      <section className="m02-glass-card" aria-labelledby="ficha-info-title" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <h2 id="ficha-info-title" style={{ margin: 0, fontSize: "1.08rem" }}>
            Horario de atención y servicios
          </h2>
          {apertura && (
            <span className="m02-hint" data-testid="ux03-apertura-note">
              {apertura.etiquetaPrincipal}
              {apertura.detalle ? ` · ${apertura.detalle}` : ""} · El estado de apertura es informativo y no equivale a disponibilidad libre.
            </span>
          )}
        </div>

        <div className="m02-form-grid">
          <div>
            <strong>Horarios de atención (hora de Lima)</strong>
            {lineasHorarioEstructurado ? (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }} data-testid="ux03-structured-hours-list">
                {lineasHorarioEstructurado.map((linea) => (
                  <li key={linea}>{linea}</li>
                ))}
              </ul>
            ) : ficha.horariosAtencion.length > 0 ? (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {ficha.horariosAtencion.map((h, idx) => (
                  <li key={`${h.dias}-${idx}`}>{formatearHorarioAtencionPublico(h)}</li>
                ))}
              </ul>
            ) : (
              <p className="m02-hint" style={{ margin: "6px 0 0" }}>
                Horario no informado por el establecimiento.
              </p>
            )}
          </div>

          <div>
            <strong>Servicios</strong>
            {ficha.servicios.length > 0 ? (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {ficha.servicios.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            ) : (
              <p className="m02-hint" style={{ margin: "6px 0 0" }}>
                Sin servicios adicionales informados en esta ficha.
              </p>
            )}
          </div>
        </div>

        {ficha.condicionesPublicas.length > 0 && (
          <div>
            <strong>Condiciones públicas</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {ficha.condicionesPublicas.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Ubicación con mapa diferido, Cómo llegar y Contacto autorizado */}
      <div className="m02-two-col">
        <PublicLocationSection
          nombreEstablecimiento={ficha.nombrePublico}
          ubicacion={ficha.ubicacion}
        />

        <section className="m02-glass-card" aria-labelledby="ficha-contacto-title" style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <h2 id="ficha-contacto-title" style={{ margin: 0, fontSize: "1.08rem" }}>
            Contacto directo
          </h2>
          {validWhatsApp ? (
            <>
              <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                El establecimiento autorizó mostrar su enlace oficial de WhatsApp para consultas.
              </p>
              <a
                href={validWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="m02-btn m02-btn-primary"
              >
                <M02Icon kind="whatsapp" size={18} />
                <span>Contactar por WhatsApp</span>
              </a>
            </>
          ) : (
            <div className="m02-alert m02-alert-info" data-testid="contacto-no-disponible">
              <strong>Contacto no disponible</strong>
              <p style={{ margin: "4px 0 0", fontWeight: 500 }}>
                Este establecimiento no ofrece información de contacto pública.
              </p>
            </div>
          )}
        </section>
      </div>

      <PhotoLightboxModal
        open={lightboxState.open}
        fotografias={lightboxState.photos}
        initialIndex={lightboxState.index}
        nombreEntidad={lightboxState.nombre}
        onClose={() => setLightboxState((prev) => ({ ...prev, open: false }))}
      />
    </article>
  );
}
