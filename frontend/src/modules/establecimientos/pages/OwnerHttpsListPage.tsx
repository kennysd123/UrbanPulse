import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { loginRoute } from "../../usuarios";
import { listOwnerEstablishmentsHttps } from "../api/establecimientos.https.api";
import { computeLoadedIndicators, EstablishmentStatusBadge, M02Icon } from "../components/M02Ui";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  type M02ColeccionPropia,
} from "../types/establecimiento.https";

const PAGE_LIMIT = 20;

export function OwnerHttpsListPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [forbidden, setForbidden] = useState(false);
  const [data, setData] = useState<M02ColeccionPropia | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setData(null);
    setErrorMsg(undefined);
    setForbidden(false);
    setOffset(0);
  }, [identityKey]);

  useEffect(() => {
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended) {
      setLoading(false);
      setData(null);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);
    setForbidden(false);

    listOwnerEstablishmentsHttps({ limite: PAGE_LIMIT, desplazamiento: offset }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setErrorMsg("No se pudo cargar tu lista de establecimientos.");
        }
      })
      .finally(() => {
        req.finish();
      });
  }, [status, isAuthorized, operationsSuspended, identityKey, offset, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Mis establecimientos</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con una cuenta de propietario acreditada para gestionar tus establecimientos.
        </p>
        <div>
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
        </div>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Tu cuenta actual no tiene permisos de propietario para consultar esta sección.
      </div>
    );
  }

  const items = data?.establecimientos ?? [];
  const indicators = computeLoadedIndicators(items, data?.navegacion ?? null);

  return (
    <section aria-labelledby="owner-list-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="owner-list-title" className="m02-page-title">
            Panel de <span>mis establecimientos</span>
          </h1>
          <p className="m02-page-subtitle">
            Administra tus borradores, publicaciones y visibilidad de contacto.
          </p>
        </div>
        <a
          href="/cuenta/establecimientos/nuevo"
          className="m02-btn m02-btn-primary"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("/cuenta/establecimientos/nuevo");
          }}
        >
          <M02Icon kind="add" size={18} />
          <span>Nuevo establecimiento</span>
        </a>
      </div>

      {data && (
        <div className="m02-kpi-grid">
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Total ({indicators.scopeLabel})</span>
            <strong className="m02-kpi-value">{indicators.totalLabel}</strong>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Borradores</span>
            <strong className="m02-kpi-value">{indicators.borradores}</strong>
            <span className="m02-kpi-note">{indicators.scopeLabel}</span>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Publicados</span>
            <strong className="m02-kpi-value">{indicators.publicados}</strong>
            <span className="m02-kpi-note">{indicators.scopeLabel}</span>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Retirados</span>
            <strong className="m02-kpi-value">{indicators.retirados}</strong>
            <span className="m02-kpi-note">{indicators.scopeLabel}</span>
          </div>
        </div>
      )}

      {loading && <Loading text="Cargando tus establecimientos…" />}

      {!loading && errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {!loading && !errorMsg && data && items.length === 0 && (
        <EmptyState title="Aún no tienes establecimientos registrados">
          <p>Crea un borrador para enviarlo a revisión administrativa.</p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && items.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          <div className="m02-table-wrap">
            <table className="m02-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Categoría</th>
                  <th>Ubicación</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.establecimientoId}>
                    <td><strong>{item.nombrePublico}</strong></td>
                    <td>{formatM02Categoria(item.categoria)}</td>
                    <td>{item.ubicacion.direccionCivil} · {formatM02Distrito(item.ubicacion.distrito)}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <EstablishmentStatusBadge estado={item.estadoPublicacion} />
                        {item.estadoAdministrativo === "suspendido" && (
                          <span className="m02-badge is-retirado">Suspendido</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <a
                          href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                          className="m02-btn m02-btn-secondary"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                          }}
                        >
                          Ver detalle
                        </a>
                        <a
                          href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`}
                          className="m02-btn m02-btn-secondary"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`);
                          }}
                        >
                          Recursos
                        </a>
                        {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && (
                          <a
                            href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`}
                            className="m02-btn m02-btn-primary"
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`);
                            }}
                          >
                            Editar
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards">
            {items.map((item) => (
              <article key={item.establecimientoId} className="m02-kpi-card" style={{ gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong>{item.nombrePublico}</strong>
                  <EstablishmentStatusBadge estado={item.estadoPublicacion} />
                </div>
                <span className="m02-hint">
                  {formatM02Categoria(item.categoria)} · {item.ubicacion.direccionCivil} ({formatM02Distrito(item.ubicacion.distrito)})
                </span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a
                    href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                    className="m02-btn m02-btn-secondary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                    }}
                  >
                    Ver detalle
                  </a>
                  <a
                    href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`}
                    className="m02-btn m02-btn-secondary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`);
                    }}
                  >
                    Recursos
                  </a>
                  {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && (
                    <a
                      href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`}
                      className="m02-btn m02-btn-primary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`);
                      }}
                    >
                      Editar
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <span className="m02-hint">
              Página {Math.floor(data.navegacion.desplazamiento / Math.max(1, data.navegacion.limite || PAGE_LIMIT)) + 1}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={offset <= 0}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_LIMIT))}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={!data.navegacion.hayMas || data.navegacion.siguienteDesplazamiento === null}
                onClick={() => {
                  if (data.navegacion.siguienteDesplazamiento !== null) {
                    setOffset(data.navegacion.siguienteDesplazamiento);
                  }
                }}
              >
                Siguiente →
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
