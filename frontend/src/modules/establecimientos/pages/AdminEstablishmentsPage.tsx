import { useEffect, useMemo, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { loginRoute } from "../../usuarios";
import { listAdminEstablishmentsHttps } from "../api/establecimientos.https.api";
import { computeLoadedIndicators, EstablishmentStatusBadge } from "../components/M02Ui";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  M02_CATEGORIAS,
  M02_ESTADOS,
  type M02Categoria,
  type M02ColeccionRevision,
  type M02EstadoPublicacion,
} from "../types/establecimiento.https";

const PAGE_LIMIT = 20;

export function AdminEstablishmentsPage({
  mode,
  onNavigate,
}: {
  mode: "dashboard" | "inbox";
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("administrador");

  const [offset, setOffset] = useState(0);
  const [searchLocal, setSearchLocal] = useState("");
  const [catFilter, setCatFilter] = useState<M02Categoria | "">("");
  const [stateFilter, setStateFilter] = useState<M02EstadoPublicacion | "">("");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [data, setData] = useState<M02ColeccionRevision | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setData(null);
    setErrorMsg(undefined);
    setForbidden(false);
    setOffset(0);
    setSearchLocal("");
    setCatFilter("");
    setStateFilter("");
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

    listAdminEstablishmentsHttps({ limite: PAGE_LIMIT, desplazamiento: offset }, req.signal)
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
          setErrorMsg("No se pudo cargar la bandeja administrativa.");
        }
      })
      .finally(() => req.finish());
  }, [status, isAuthorized, operationsSuspended, identityKey, offset, reloadTick, beginRequest, handleAuthError]);

  const items = data?.establecimientos ?? [];
  const indicators = computeLoadedIndicators(items, data?.navegacion ?? null);

  const visibleItems = useMemo(() => {
    if (mode === "dashboard") return items.slice(0, 6);
    const q = searchLocal.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter && item.categoria !== catFilter) return false;
      if (stateFilter && item.estadoPublicacion !== stateFilter) return false;
      if (
        q &&
        !item.nombrePublico.toLowerCase().includes(q) &&
        !item.establecimientoId.toLowerCase().includes(q) &&
        !item.ubicacion.direccionCivil.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, mode, searchLocal, catFilter, stateFilter]);

  if (status === "loading") return <Loading text="Verificando sesión administrativa…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Panel administrativo</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con una cuenta de administrador acreditada para revisar establecimientos.
        </p>
        <div>
          <a href={loginRoute} className="m02-btn m02-btn-primary" onClick={(e) => { e.preventDefault(); onNavigate(loginRoute); }}>
            Ir a iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: tu cuenta no tiene permisos administrativos para esta operación.
      </div>
    );
  }

  return (
    <section aria-labelledby="admin-page-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="admin-page-title" className="m02-page-title">
            {mode === "dashboard" ? (
              <>Dashboard <span>administrativo</span></>
            ) : (
              <>Bandeja administrativa de <span>establecimientos</span></>
            )}
          </h1>
          <p className="m02-page-subtitle">
            Gestión operativa de establecimientos: revisión, publicación y retirada.
          </p>
        </div>
        {mode === "dashboard" && (
          <a
            href="/admin/establecimientos"
            className="m02-btn m02-btn-primary"
            onClick={(e) => { e.preventDefault(); onNavigate("/admin/establecimientos"); }}
          >
            Ver bandeja completa →
          </a>
        )}
      </div>

      {data && (
        <div className="m02-kpi-grid">
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Total de establecimientos</span>
            <strong
              className="m02-kpi-value"
              style={indicators.isCompleteCollection ? undefined : { fontSize: "1.1rem", color: "var(--m02-muted)" }}
            >
              {indicators.isCompleteCollection ? items.length : "No disponible"}
            </strong>
            <span className="m02-kpi-note">
              {indicators.isCompleteCollection ? "Colección completa" : `Resultados cargados: ${items.length}`}
            </span>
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

      {mode === "inbox" && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <div className="m02-form-grid">
            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-q">Buscar</label>
              <input
                id="adm-q"
                className="m02-input"
                placeholder="Nombre, ID o dirección…"
                value={searchLocal}
                onChange={(e) => setSearchLocal(e.target.value)}
              />
            </div>
            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-cat">Categoría</label>
              <select
                id="adm-cat"
                className="m02-select"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as M02Categoria | "")}
              >
                <option value="">Todas</option>
                {M02_CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-est">Estado</label>
              <select
                id="adm-est"
                className="m02-select"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value as M02EstadoPublicacion | "")}
              >
                <option value="">Todos</option>
                {M02_ESTADOS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>
          <span className="m02-hint">
            Filtros locales sobre los {items.length} resultados cargados en la página actual (mostrando {visibleItems.length}).
          </span>
        </div>
      )}

      {loading && <Loading text="Cargando establecimientos para revisión…" />}

      {!loading && errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {!loading && !errorMsg && data && visibleItems.length === 0 && (
        <EmptyState title="Sin establecimientos para mostrar">
          <p>No hay registros que coincidan en los resultados cargados.</p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && visibleItems.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          <div className="m02-table-wrap">
            <table className="m02-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Establecimiento</th>
                  <th>Categoría</th>
                  <th>Ubicación</th>
                  <th>Titularidad</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => (
                  <tr key={item.establecimientoId}>
                    <td><code>{item.establecimientoId.slice(0, 12)}</code></td>
                    <td><strong>{item.nombrePublico}</strong></td>
                    <td>{formatM02Categoria(item.categoria)}</td>
                    <td>{item.ubicacion.direccionCivil} · {formatM02Distrito(item.ubicacion.distrito)}</td>
                    <td>{item.titularidadAcreditada ? "Registrada" : "Sin registrar"}</td>
                    <td><EstablishmentStatusBadge estado={item.estadoPublicacion} /></td>
                    <td>
                      <a
                        href={`/admin/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                        className="m02-btn m02-btn-primary"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/admin/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                        }}
                      >
                        Revisar
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards">
            {visibleItems.map((item) => (
              <article key={item.establecimientoId} className="m02-kpi-card" style={{ gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong>{item.nombrePublico}</strong>
                  <EstablishmentStatusBadge estado={item.estadoPublicacion} />
                </div>
                <span className="m02-hint">
                  {formatM02Categoria(item.categoria)} · {item.ubicacion.direccionCivil} · Titularidad: {item.titularidadAcreditada ? "Registrada" : "Sin registrar"}
                </span>
                <a
                  href={`/admin/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                  className="m02-btn m02-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/admin/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                  }}
                >
                  Revisar
                </a>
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
