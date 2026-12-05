import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { getPublicEstablishmentHttps } from "../api/establecimientos.https.api";
import { CategoryPlaceholderArt, M02Icon } from "../components/M02Ui";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  isValidWhatsAppLink,
  type M02Ficha,
} from "../types/establecimiento.https";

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

  return (
    <article aria-labelledby="ficha-title" style={{ display: "grid", gap: 18 }}>
      {backLink}

      <div className="m02-glass-card m02-two-col">
        <CategoryPlaceholderArt categoria={ficha.categoria} />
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
                  <li key={`${h.dias}-${idx}`}>{h.dias}: {h.horaApertura} – {h.horaCierre}</li>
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
    </article>
  );
}
