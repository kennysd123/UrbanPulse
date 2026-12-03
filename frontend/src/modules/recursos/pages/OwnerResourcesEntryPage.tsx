import { useEffect, useRef, useState } from "react";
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
import { describeM03ApiError, ownerResourcesHttpsRoute } from "../api/recursos.https.api";

const SELECTOR_LIMITE = 20;

function formatM02Estado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}

export function OwnerResourcesEntryPage({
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
        const isSingleComplete =
          data.navegacion.desplazamiento === 0 &&
          !data.navegacion.hayMas &&
          data.establecimientos.length === 1;
        if (isSingleComplete) {
          onNavigate(ownerResourcesHttpsRoute(data.establecimientos[0].establecimientoId));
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
        setErrorMsg(describeM03ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [status, isAuthorized, operationsSuspended, identityKey, offset, reloadTick, beginRequest, handleAuthError, onNavigate]);

  if (status === "loading" || loading) {
    return <Loading text="Consultando tus establecimientos autorizados…" />;
  }

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>
            Inicia sesión con una cuenta de propietario acreditada para acceder al módulo de recursos.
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
            Se requiere el rol efectivo de propietario para gestionar recursos.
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

  return (
    <section aria-labelledby="res-entry-title" style={{ display: "grid", gap: 18 }}>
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
            GESTIÓN PRIVADA DE RECURSOS · M03
          </span>
          <h1 id="res-entry-title" style={{ margin: 0, fontSize: "clamp(1.4rem, 2.5vw, 1.95rem)", fontWeight: 800 }}>
            Selecciona un establecimiento
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: "0.95rem" }}>
            El inventario de recursos está organizado por establecimiento. Elige uno para consultar o registrar sus
            unidades operativas.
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

      {items.length === 0 ? (
        <div className="m02-glass-card">
          <EmptyState title="Aún no tienes establecimientos registrados">
            <p style={{ margin: "0 0 12px" }}>
              Registra primero un establecimiento para poder crear y administrar sus recursos.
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
          <div style={{ display: "grid", gap: 10 }}>
            {items.map((est) => (
              <article
                key={est.establecimientoId}
                className="m02-card"
                style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
              >
                <div style={{ display: "grid", gap: 4 }}>
                  <strong style={{ fontSize: "1.02rem" }}>{est.nombrePublico}</strong>
                  <span className="m02-hint">
                    {formatM02Categoria(est.categoria)} · {formatM02Estado(est.estadoPublicacion)}
                  </span>
                </div>
                <a
                  href={ownerResourcesHttpsRoute(est.establecimientoId)}
                  className="m02-btn m02-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(ownerResourcesHttpsRoute(est.establecimientoId));
                  }}
                >
                  Gestionar recursos
                </a>
              </article>
            ))}
          </div>

          {nav && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <span className="m02-hint">
                Mostrando establecimientos desde desplazamiento {nav.desplazamiento} (límite {nav.limite})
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
                  disabled={!nav.hayMas || nav.siguienteDesplazamiento === null}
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
