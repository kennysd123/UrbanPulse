import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatM02Categoria,
  listOwnerEstablishmentsHttps,
  M02_ESTADOS,
  M02Icon,
  useIdentityIsolation,
  type M02EstadoPublicacion,
  type M02Navegacion,
  type M02Propia,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  describeM04ApiError,
  ownerBlocksPreviewHttpsRoute,
  ownerScheduleHttpsRoute,
} from "../api/disponibilidad.https.api";

import { isCompleteCollection, shouldRedirectToOnlyEstablishment } from "../utils/availabilityPagination";

const SELECTOR_LIMITE = 20;

function formatEstado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}

export function OwnerAvailabilityEntryPage({
  onNavigate,
}: {
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [items, setItems] = useState<M02Propia[]>([]);
  const [nav, setNav] = useState<M02Navegacion | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      requestRef.current?.abort();
      setItems([]);
      setNav(null);
      setLoading(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    requestRef.current?.abort();
    requestRef.current = ctrl;
    setLoading(true);
    setErrorMsg(undefined);
    setForbidden(false);

    listOwnerEstablishmentsHttps({ limite: SELECTOR_LIMITE, desplazamiento: offset }, ctrl.signal)
      .then((data) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        const compatible = data.establecimientos.filter((e) => e.categoria === "cancha");
        if (shouldRedirectToOnlyEstablishment(data.navegacion, compatible.length)) {
          onNavigate(ownerScheduleHttpsRoute(compatible[0].establecimientoId));
          return;
        }
        setItems(data.establecimientos);
        setNav(data.navegacion);
      })
      .catch((err) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
          return;
        }
        setErrorMsg(describeM04ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [status, isAuthorized, operationsSuspended, identityKey, offset, reloadTick, beginRequest, handleAuthError, onNavigate]);

  const compatibleItems = useMemo(
    () => items.filter((e) => e.categoria === "cancha"),
    [items],
  );

  if (status === "loading" || loading) {
    return <Loading text="Consultando tus establecimientos compatibles con M04 Gras…" />;
  }

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>
            Inicia sesión con una cuenta de propietario acreditada para configurar la disponibilidad.
          </p>
          <a
            href={loginRoute}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            Ir a iniciar sesión
          </a>
        </EmptyState>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Acceso restringido">
          <p style={{ margin: "0 0 12px" }}>
            Se requiere el rol efectivo de propietario para gestionar horarios y bloques.
          </p>
          <a
            href="/cuenta"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta");
            }}
          >
            Volver a mi cuenta
          </a>
        </EmptyState>
      </div>
    );
  }

  const isPartialPage = Boolean(nav && !isCompleteCollection(nav));
  const isCompleteEmpty = Boolean(nav && isCompleteCollection(nav) && compatibleItems.length === 0);

  return (
    <section aria-labelledby="disp-entry-title" style={{ display: "grid", gap: 18 }}>
      <div
        className="m02-hero-banner"
        style={{
          padding: "22px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          background: "linear-gradient(120deg, #5B21B6 0%, #7C3AED 55%, #A855F7 100%)",
        }}
      >
        <div style={{ display: "grid", gap: 6, maxWidth: 620, zIndex: 1 }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.04em", opacity: 0.9 }}>
            Disponibilidad de canchas de gras sintético
          </span>
          <h1 id="disp-entry-title" style={{ margin: 0, fontSize: "clamp(1.4rem, 2.5vw, 1.95rem)", fontWeight: 800 }}>
            Selecciona una cancha
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: "0.95rem" }}>
            Configura los horarios semanales de atención y consulta los bloques automáticos de 60 minutos en tus
            establecimientos de categoría cancha.
          </p>
        </div>
        <img
          src={arcoImg}
          alt=""
          aria-hidden="true"
          style={{ height: 108, width: "auto", objectFit: "contain", opacity: 0.94, pointerEvents: "none" }}
        />
      </div>

      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {isCompleteEmpty ? (
        <div className="m02-glass-card">
          <EmptyState title="No tienes establecimientos de categoría cancha registrados">
            <p style={{ margin: "0 0 12px" }}>
              La configuración semanal M04 R1 aplica a establecimientos de categoría cancha (gras sintético). Registra un
              establecimiento cancha para habilitar su programación horaria.
            </p>
            <a
              href="/cuenta/establecimientos/nuevo"
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/cuenta/establecimientos/nuevo");
              }}
            >
              <M02Icon kind="add" size={16} />
              <span>Nuevo establecimiento</span>
            </a>
          </EmptyState>
        </div>
      ) : (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          {compatibleItems.length === 0 && isPartialPage && (
            <div className="m02-alert m02-alert-warn" role="status">
              Esta página no contiene establecimientos compatibles de categoría cancha. Utiliza la paginación para
              continuar buscando en el resto de tus establecimientos.
            </div>
          )}

          {compatibleItems.length > 0 && (
            <div style={{ display: "grid", gap: 10 }}>
              {compatibleItems.map((est) => (
                <article
                  key={est.establecimientoId}
                  className="m02-card"
                  style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
                >
                  <div style={{ display: "grid", gap: 4 }}>
                    <strong style={{ fontSize: "1.02rem" }}>{est.nombrePublico}</strong>
                    <span className="m02-hint">
                      {formatM02Categoria(est.categoria)} · {formatEstado(est.estadoPublicacion)}
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <a
                      href={ownerScheduleHttpsRoute(est.establecimientoId)}
                      className="m02-btn m02-btn-primary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(ownerScheduleHttpsRoute(est.establecimientoId));
                      }}
                    >
                      Configurar horarios
                    </a>
                    <a
                      href={ownerBlocksPreviewHttpsRoute(est.establecimientoId)}
                      className="m02-btn m02-btn-secondary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(ownerBlocksPreviewHttpsRoute(est.establecimientoId));
                      }}
                    >
                      Ver bloques
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}

          {nav && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <span className="m02-hint">
                Mostrando establecimientos desde desplazamiento {nav.desplazamiento} (límite {nav.limite} ·{" "}
                {compatibleItems.length} compatibles en esta página)
                {nav.limiteNavegacionAlcanzado ? " · Límite de navegación alcanzado" : ""}
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={nav.desplazamiento <= 0}
                  onClick={() => setOffset(Math.max(0, nav.desplazamiento - nav.limite))}
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={!nav.hayMas || nav.siguienteDesplazamiento === null || nav.limiteNavegacionAlcanzado}
                  onClick={() => {
                    if (nav.siguienteDesplazamiento !== null) setOffset(nav.siguienteDesplazamiento);
                  }}
                >
                  Siguiente →
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
