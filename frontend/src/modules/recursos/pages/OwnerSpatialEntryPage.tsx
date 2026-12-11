import { useEffect, useState } from "react";
import { describeCf01Error } from "../../../shared/api/idempotency";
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
import { ownerSpatialHttpsRoute } from "../api/espacio.https.api";

const SELECTOR_LIMITE = 20;

export function OwnerSpatialEntryPage({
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

  useEffect(() => {
    setItems([]);
    setNav(null);
    setOffset(0);
    setForbidden(false);
    setErrorMsg(undefined);
  }, [identityKey]);

  useEffect(() => {
    if (status === "loading" || status === "anonymous" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setForbidden(false);
    setErrorMsg(undefined);

    listOwnerEstablishmentsHttps({ limite: SELECTOR_LIMITE, desplazamiento: offset }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setItems(res.establecimientos);
        setNav(res.navegacion);
        setLoading(false);
        req.finish();
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) {
          setLoading(false);
          req.finish();
          return;
        }
        const info = describeCf01Error(err);
        if (info.status === 403) setForbidden(true);
        else setErrorMsg(info.message);
        setLoading(false);
        req.finish();
      });

    return () => req.finish();
  }, [status, identityKey, isAuthorized, operationsSuspended, offset, reloadTick]);

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;
  if (status === "anonymous") {
    return (
      <section className="m02-glass-card">
        <h1>Configuración espacial</h1>
        <p className="m02-muted">Inicia sesión como propietario para administrar tus superficies y recursos.</p>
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
  if (!isAuthorized || forbidden) {
    return (
      <section className="m02-glass-card">
        <h1>Acceso restringido</h1>
        <p className="m02-muted">Esta sección requiere rol de propietario titular.</p>
      </section>
    );
  }

  return (
    <div className="m02-stack">
      <section className="m02-hero">
        <div className="m02-hero-copy">
          <div className="m02-eyebrow">Gestión del propietario · Configuración de canchas</div>
          <h1 className="m02-page-title">Configuración espacial</h1>
          <p className="m02-page-subtitle">Selecciona un establecimiento para consultar o proponer unidades físicas estables y asignaciones.</p>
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
        <EmptyState title="Aún no tienes establecimientos registrados." />
      )}
      {!loading && !errorMsg && items.length > 0 && (
        <section className="m02-glass-card">
          <h2>Establecimientos disponibles</h2>
          <div className="m02-grid">
            {items.map((est) => {
              const route = ownerSpatialHttpsRoute(est.establecimientoId);
              const estadoLabel = M02_ESTADOS.find((x) => x.value === est.estadoPublicacion)?.label ?? est.estadoPublicacion;
              return (
                <article key={est.establecimientoId} className="m02-card">
                  <div className="m02-row-between">
                    <span className="m02-tag">{formatM02Categoria(est.categoria)}</span>
                    <span className="m02-tag">{estadoLabel}</span>
                  </div>
                  <h3>{est.nombrePublico}</h3>
                  <p className="m02-muted">ID: {est.establecimientoId}</p>
                  <a
                    href={route}
                    className="m02-btn m02-btn-primary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(route);
                    }}
                  >
                    <M02Icon kind="dashboard" size={16} /> Gestionar espacio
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
