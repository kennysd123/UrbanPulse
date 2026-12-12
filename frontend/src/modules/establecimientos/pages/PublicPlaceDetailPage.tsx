import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatearRangoHoras } from "../../../shared/format/fechaHora";
import { getPublicEstablishmentHttps } from "../api/establecimientos.https.api";
import { CategoryPlaceholderArt, M02Icon } from "../components/M02Ui";
import { PhotoLightboxModal } from "../components/PhotoLightboxModal";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  isValidWhatsAppLink,
  type M02Ficha,
  type M02HorarioAtencion,
} from "../types/establecimiento.https";
import type { M02Fotografia } from "../types/multimedia.https";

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
  const [ficha, setFicha] = useState<M02Ficha | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [lightboxState, setLightboxState] = useState<{
    open: boolean;
    photos: M02Fotografia[];
    index: number;
    nombre: string;
  }>({ open: false, photos: [], index: 0, nombre: "" });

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

    getPublicEstablishmentHttps(id, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setFicha(res.establecimiento);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setFicha(null);
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else {
          setErrorMsg("No se pudo cargar la ficha pública en este momento.");
        }
      });

    return () => controller.abort();
  }, [id, reloadTick]);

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
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span>{errorMsg ?? "No se pudo cargar la ficha."}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      </>
    );
  }

  const validWhatsApp = mostrarContacto && isValidWhatsAppLink(ficha.enlaceWhatsApp) ? ficha.enlaceWhatsApp : undefined;
  const galleryPhotos = sortPhotosCoverFirst(ficha.fotografias);
  const coverPhoto = galleryPhotos[0];
  const coverVisible = Boolean(coverPhoto && !failedThumbIds[coverPhoto.fotografiaId]);

  const openLightbox = (photos: M02Fotografia[], index: number, nombre: string) => {
    if (photos.length === 0) return;
    setLightboxState({ open: true, photos, index, nombre });
  };

  return (
    <article aria-labelledby="ficha-title" style={{ display: "grid", gap: 18 }}>
      {backLink}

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
              // ADM01-E §8.3: altura acotada para no desplazar en exceso horarios, recursos y acciones de reserva.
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
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <span className="m02-badge is-neutral">{formatM02Categoria(ficha.categoria)}</span>
            <span className="m02-badge is-publicado">
              <M02Icon kind="check" size={14} />
              <span>Publicado</span>
            </span>
          </div>
          <h1 id="ficha-title" className="m02-page-title">{ficha.nombrePublico}</h1>
          {ficha.descripcionPublica && (
            <p style={{ margin: 0, color: "var(--m02-ink)", lineHeight: 1.5 }}>{ficha.descripcionPublica}</p>
          )}
          <p style={{ margin: 0, color: "var(--m02-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <M02Icon kind="pin" size={16} />
            <span>{ficha.ubicacion.direccionCivil} · {formatM02Distrito(ficha.ubicacion.distrito)}</span>
          </p>
        </div>
      </div>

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

      <div className="m02-two-col">
        <section className="m02-glass-card" aria-labelledby="ficha-ubicacion-title" style={{ display: "grid", gap: 8 }}>
          <h2 id="ficha-ubicacion-title" style={{ margin: 0, fontSize: "1.08rem" }}>Ubicación</h2>
          <p style={{ margin: 0 }}><strong>Distrito:</strong> {formatM02Distrito(ficha.ubicacion.distrito)}</p>
          <p style={{ margin: 0 }}><strong>Dirección:</strong> {ficha.ubicacion.direccionCivil}</p>
          {ficha.ubicacion.referencia && (
            <p style={{ margin: 0 }}><strong>Referencia:</strong> {ficha.ubicacion.referencia}</p>
          )}
          {ficha.ubicacion.coordenadas && (
            <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.9rem" }}>
              Coordenadas: {ficha.ubicacion.coordenadas.latitud}, {ficha.ubicacion.coordenadas.longitud}
            </p>
          )}
        </section>

        <section className="m02-glass-card" aria-labelledby="ficha-contacto-title" style={{ display: "grid", gap: 10 }}>
          <h2 id="ficha-contacto-title" style={{ margin: 0, fontSize: "1.08rem" }}>Contacto</h2>
          {validWhatsApp ? (
            <>
              <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                El establecimiento autorizó mostrar su enlace oficial de WhatsApp.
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

      <section className="m02-glass-card" aria-labelledby="ficha-info-title" style={{ display: "grid", gap: 12 }}>
        <h2 id="ficha-info-title" style={{ margin: 0, fontSize: "1.08rem" }}>Servicios y horarios</h2>
        <div className="m02-form-grid">
          <div>
            <strong>Servicios</strong>
            {ficha.servicios.length > 0 ? (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {ficha.servicios.map((s) => <li key={s}>{s}</li>)}
              </ul>
            ) : (
              <p className="m02-hint" style={{ margin: "6px 0 0" }}>Sin servicios registrados en esta ficha informativa.</p>
            )}
          </div>
          <div>
            <strong>Horarios de atención</strong>
            {ficha.horariosAtencion.length > 0 ? (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {ficha.horariosAtencion.map((h, idx) => (
                  <li key={`${h.dias}-${idx}`}>{formatearHorarioAtencionPublico(h)}</li>
                ))}
              </ul>
            ) : (
              <p className="m02-hint" style={{ margin: "6px 0 0" }}>Sin horarios publicados todavía.</p>
            )}
          </div>
        </div>
        {ficha.condicionesPublicas.length > 0 && (
          <div>
            <strong>Condiciones públicas</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {ficha.condicionesPublicas.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}
      </section>

      {ficha.categoria === "cancha" && (
        <section className="m02-glass-card" aria-labelledby="ficha-canchas-title" style={{ display: "grid", gap: 12 }}>
          <div>
            <h2 id="ficha-canchas-title" style={{ margin: 0, fontSize: "1.08rem" }}>
              Nuestras canchas
            </h2>
            <p className="m02-hint" style={{ margin: "4px 0 0" }}>
              Selecciona una cancha para consultar sus horarios.
            </p>
          </div>

          {ficha.recursos.length > 0 ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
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
                    }}
                  >
                    {recPhotos.length > 0 && (
                      <div style={{ display: "grid", gap: 6 }}>
                        {recCoverOk && recCover ? (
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
                        )}
                      </div>
                    )}
                    <div style={{ display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: "1rem" }}>{rec.nombre}</strong>
                      <span className="m02-badge is-neutral" style={{ justifySelf: "start" }}>
                        {rec.modalidad === "gras_sintetico" ? "Gras sintético" : rec.modalidad}
                      </span>
                    </div>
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
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="m02-alert m02-alert-info" data-testid="sin-canchas">
              <strong>No hay canchas para consultar</strong>
              <p style={{ margin: "4px 0 0", fontWeight: 500 }}>
                Este establecimiento no tiene canchas activas disponibles en este momento.
              </p>
            </div>
          )}
        </section>
      )}

      {ficha.categoria !== "cancha" && ficha.recursos.length > 0 && (
        <section className="m02-glass-card" aria-labelledby="ficha-recursos-title" style={{ display: "grid", gap: 12 }}>
          <h2 id="ficha-recursos-title" style={{ margin: 0, fontSize: "1.08rem" }}>
            {ficha.categoria === "karaoke" ? "Nuestras salas" : "Nuestros espacios"}
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
              gap: 12,
            }}
          >
            {ficha.recursos.map((rec) => {
              const recPhotos = sortPhotosCoverFirst(rec.fotografias);
              const recCover = recPhotos[0];
              const recCoverOk = Boolean(recCover && !failedThumbIds[recCover.fotografiaId]);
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
                    gap: 8,
                  }}
                >
                  {recPhotos.length > 0 && (
                    recCoverOk && recCover ? (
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
                    )
                  )}
                  <strong style={{ fontSize: "1rem" }}>{rec.nombre}</strong>
                  {rec.capacidadReferencial !== undefined && (
                    <span className="m02-hint">Capacidad referencial: {rec.capacidadReferencial} personas</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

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
