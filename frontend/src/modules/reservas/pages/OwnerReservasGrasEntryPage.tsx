import { useEffect, useState } from "react";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatM02Categoria,
  listOwnerEstablishmentsHttps,
  M02_ESTADOS,
  M02Icon,
  useIdentityIsolation,
  type M02Navegacion,
  type M02Propia,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import { ownerReservasGrasRoute } from "../api/reservasGras.https.api";

const SELECTOR_LIMITE = 20;

export function OwnerReservasGrasEntryPage({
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
  const [errorMsg, setErrorMsg] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setItems([]);
    setNav(null);
    setOffset(0);
    setErrorMsg(undefined);
  }, [identityKey]);

  useEffect(() => {
    if (status === "loading" || status === "anonymous" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);

    listOwnerEstablishmentsHttps({ limite: SELECTOR_LIMITE, desplazamiento: offset }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setItems(res.establecimientos);
        setNav(res.navegacion);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) {
          setLoading(false);
          return;
        }
        setErrorMsg("No pudimos cargar tus establecimientos.");
        setLoading(false);
      });

    return () => req.finish();
  }, [status, identityKey, isAuthorized, operationsSuspended, offset, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;
  if (status === "anonymous") {
    return (
      <section className="m02-glass-card">
        <h1>Reservas de gras</h1>
        <p className="m02-muted">Inicia sesión como propietario para consultar las reservas confirmadas de tus establecimientos.</p>
        <a
          href={loginRoute}
          className="m02-btn m02-btn-primary"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(loginRoute);
          }}
        >
          Iniciar sesión
        </a>
      </section>
    );
  }
  if (!isAuthorized) {
    return (
      <section className="m02-glass-card">
        <h1>Acceso restringido</h1>
        <p className="m02-muted">Esta sección requiere rol de propietario titular.</p>
      </section>
    );
  }

  return (
    <div className="m02-stack" data-testid="owner-reservas-entry">
      <section className="m02-hero">
        <div className="m02-hero-copy">
          <div className="m02-eyebrow">Gestión del propietario · Reservas</div>
          <h1 className="m02-page-title">Reservas de gras</h1>
          <p className="m02-page-subtitle">Selecciona un establecimiento autorizado para consultar sus reservas confirmadas.</p>
        </div>
      </section>

      {loading && <Loading text="Cargando tus establecimientos…" />}
      {!loading && errorMsg && (
        <section className="m02-glass-card" role="alert">
          <p>{errorMsg}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </section>
      )}
      {!loading && !errorMsg && items.length === 0 && (
        <section className="m02-glass-card">
          <EmptyState title="Aún no tienes establecimientos registrados">
            <p className="m02-muted">Registra un establecimiento antes de consultar reservas.</p>
            <a
              href="/cuenta/establecimientos/nuevo"
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/cuenta/establecimientos/nuevo");
              }}
            >
              Nuevo establecimiento
            </a>
          </EmptyState>
        </section>
      )}
      {!loading && !errorMsg && items.length > 0 && (
        <section className="m02-glass-card">
          <h2>Establecimientos disponibles</h2>
          <div className="m02-grid">
            {items.map((est) => {
              const href = ownerReservasGrasRoute(est.establecimientoId);
              const estadoLabel =
                M02_ESTADOS.find((x) => x.value === est.estadoPublicacion)?.label ?? est.estadoPublicacion;
              const estadoBadgeClass =
                est.estadoPublicacion === "publicado"
                  ? "is-publicado"
                  : est.estadoPublicacion === "borrador"
                    ? "is-borrador"
                    : "is-retirado";
              return (
                <article
                  key={est.establecimientoId}
                  className="m02-card"
                  style={{ display: "grid", gap: 10, alignContent: "space-between" }}
                >
                  <div style={{ display: "grid", gap: 8 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="m02-badge is-neutral">
                        <M02Icon kind="places" size={14} />
                        <span>{formatM02Categoria(est.categoria)}</span>
                      </span>
                      <span className={`m02-badge ${estadoBadgeClass}`}>{estadoLabel}</span>
                    </div>
                    <h3 style={{ margin: "2px 0 0", fontSize: "1.15rem" }}>{est.nombrePublico}</h3>
                    <p className="m02-muted" style={{ margin: 0, fontSize: ".78rem", overflowWrap: "anywhere" }}>
                      Ref.: {est.establecimientoId}
                    </p>
                  </div>
                  <a
                    href={href}
                    className="m02-btn m02-btn-primary"
                    data-testid={`owner-reservas-open-${est.establecimientoId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(href);
                    }}
                  >
                    <M02Icon kind="dashboard" size={16} />
                    <span>Ver reservas</span>
                  </a>
                </article>
              );
            })}
          </div>
          {nav && (nav.desplazamiento > 0 || nav.hayMas) && (
            <div className="m02-row" style={{ marginTop: "16px" }}>
              {nav.desplazamiento > 0 && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  onClick={() => setOffset(Math.max(0, nav.desplazamiento - nav.limite))}
                >
                  ← Anterior
                </button>
              )}
              {nav.hayMas && nav.siguienteDesplazamiento !== null && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  onClick={() => setOffset(nav.siguienteDesplazamiento!)}
                >
                  Siguiente →
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
