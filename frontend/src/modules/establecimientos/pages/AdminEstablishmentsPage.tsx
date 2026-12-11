import { useEffect, useMemo, useState, type FormEvent } from "react";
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
  M02_DISTRITOS,
  M02_ESTADOS,
  type M02Categoria,
  type M02ColeccionRevision,
  type M02Distrito,
  type M02EstadoAdministrativo,
  type M02EstadoPublicacion,
} from "../types/establecimiento.https";

const PAGE_LIMIT = 20;

function readInitialObservacionAbierta(): boolean {
  if (typeof location === "undefined") return false;
  return new URLSearchParams(location.search).get("observacion") === "abierta";
}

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
  const [qInput, setQInput] = useState("");
  const [ubicacionInput, setUbicacionInput] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [appliedUbicacion, setAppliedUbicacion] = useState("");
  const [distritoFilter, setDistritoFilter] = useState<M02Distrito | "">("");
  const [stateFilter, setStateFilter] = useState<M02EstadoPublicacion | "">("");
  const [adminStateFilter, setAdminStateFilter] = useState<M02EstadoAdministrativo | "">("");
  const [onlyOpenObs, setOnlyOpenObs] = useState<boolean>(readInitialObservacionAbierta);
  const [catFilterLocal, setCatFilterLocal] = useState<M02Categoria | "">("");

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
    setQInput("");
    setUbicacionInput("");
    setAppliedQ("");
    setAppliedUbicacion("");
    setDistritoFilter("");
    setStateFilter("");
    setAdminStateFilter("");
    setCatFilterLocal("");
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

    listAdminEstablishmentsHttps(
      {
        q: mode === "inbox" ? appliedQ || undefined : undefined,
        ubicacion: mode === "inbox" ? appliedUbicacion || undefined : undefined,
        distrito: mode === "inbox" ? distritoFilter || undefined : undefined,
        estado: mode === "inbox" ? stateFilter || undefined : undefined,
        estadoAdministrativo: mode === "inbox" ? adminStateFilter || undefined : undefined,
        observacion: mode === "inbox" && onlyOpenObs ? "abierta" : undefined,
        limite: PAGE_LIMIT,
        desplazamiento: offset,
      },
      req.signal,
    )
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
          setErrorMsg("No se pudo cargar la bandeja administrativa de establecimientos.");
        }
      })
      .finally(() => req.finish());
  }, [
    status,
    isAuthorized,
    operationsSuspended,
    identityKey,
    mode,
    appliedQ,
    appliedUbicacion,
    distritoFilter,
    stateFilter,
    adminStateFilter,
    onlyOpenObs,
    offset,
    reloadTick,
    beginRequest,
    handleAuthError,
  ]);

  const items = data?.establecimientos ?? [];
  const indicators = computeLoadedIndicators(items, data?.navegacion ?? null);

  const visibleItems = useMemo(() => {
    if (mode === "dashboard") return items.slice(0, 6);
    if (!catFilterLocal) return items;
    return items.filter((item) => item.categoria === catFilterLocal);
  }, [items, mode, catFilterLocal]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setOffset(0);
    setAppliedQ(qInput.trim().slice(0, 120));
    setAppliedUbicacion(ubicacionInput.trim().slice(0, 120));
  }

  function handleClearFilters() {
    setQInput("");
    setUbicacionInput("");
    setAppliedQ("");
    setAppliedUbicacion("");
    setDistritoFilter("");
    setStateFilter("");
    setAdminStateFilter("");
    setOnlyOpenObs(false);
    setCatFilterLocal("");
    setOffset(0);
  }

  const hasActiveFilters = Boolean(
    appliedQ || appliedUbicacion || distritoFilter || stateFilter || adminStateFilter || onlyOpenObs || catFilterLocal,
  );

  if (status === "loading") return <Loading text="Verificando sesión administrativa…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Panel administrativo</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con una cuenta de administrador acreditada para revisar establecimientos.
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
              <>
                Dashboard <span>administrativo</span>
              </>
            ) : (
              <>
                Bandeja administrativa de <span>establecimientos</span>
              </>
            )}
          </h1>
          <p className="m02-page-subtitle">
            Revisión de borradores, observaciones, publicación, suspensión reversible y retirada de establecimientos.
          </p>
        </div>
        {mode === "dashboard" && (
          <a
            href="/admin/establecimientos"
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/admin/establecimientos");
            }}
          >
            Ver bandeja completa →
          </a>
        )}
      </div>

      {data && !hasActiveFilters && (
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
        <form
          className="m02-glass-card"
          style={{ display: "grid", gap: 12 }}
          onSubmit={handleSearchSubmit}
          aria-label="Buscar y filtrar establecimientos"
        >
          <div className="m02-form-grid">
            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-q">
                Buscar por nombre o descripción
              </label>
              <input
                id="adm-q"
                type="search"
                maxLength={120}
                className="m02-input"
                placeholder="Nombre comercial o texto…"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
              />
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-ubicacion">
                Dirección o referencia
              </label>
              <input
                id="adm-ubicacion"
                type="search"
                maxLength={120}
                className="m02-input"
                placeholder="Av., Jr. o punto de referencia…"
                value={ubicacionInput}
                onChange={(e) => setUbicacionInput(e.target.value)}
              />
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-distrito">
                Distrito
              </label>
              <select
                id="adm-distrito"
                className="m02-select"
                value={distritoFilter}
                onChange={(e) => {
                  setDistritoFilter(e.target.value as M02Distrito | "");
                  setOffset(0);
                }}
              >
                <option value="">Todos los distritos</option>
                {M02_DISTRITOS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-est">
                Estado de publicación
              </label>
              <select
                id="adm-est"
                className="m02-select"
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value as M02EstadoPublicacion | "");
                  setOffset(0);
                }}
              >
                <option value="">Todos</option>
                {M02_ESTADOS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-est-admin">
                Estado administrativo
              </label>
              <select
                id="adm-est-admin"
                className="m02-select"
                value={adminStateFilter}
                onChange={(e) => {
                  setAdminStateFilter(e.target.value as M02EstadoAdministrativo | "");
                  setOffset(0);
                }}
              >
                <option value="">Todos</option>
                <option value="activo">Activos</option>
                <option value="suspendido">Suspendidos</option>
              </select>
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-cat-local">
                Categoría (en página cargada)
              </label>
              <select
                id="adm-cat-local"
                className="m02-select"
                value={catFilterLocal}
                onChange={(e) => setCatFilterLocal(e.target.value as M02Categoria | "")}
              >
                <option value="">Todas</option>
                {M02_CATEGORIAS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: "0.9rem" }}>
              <input
                type="checkbox"
                checked={onlyOpenObs}
                onChange={(e) => {
                  setOnlyOpenObs(e.target.checked);
                  setOffset(0);
                }}
              />
              <span>Mostrar solo borradores con observación abierta</span>
            </label>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="submit" className="m02-btn m02-btn-primary">
                Aplicar búsqueda
              </button>
              {hasActiveFilters && (
                <button type="button" className="m02-btn m02-btn-secondary" onClick={handleClearFilters}>
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        </form>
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
          <p>No hay registros que coincidan con los filtros seleccionados.</p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && visibleItems.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          <div className="m02-table-wrap">
            <table className="m02-table" aria-label="Bandeja administrativa de establecimientos">
              <thead>
                <tr>
                  <th>Establecimiento</th>
                  <th>Categoría</th>
                  <th>Ubicación</th>
                  <th>Titular</th>
                  <th>Publicación</th>
                  <th>Administración</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const isSuspended = item.estadoAdministrativo === "suspendido";
                  return (
                    <tr key={item.establecimientoId}>
                      <td>
                        <strong>{item.nombrePublico}</strong>
                        <div className="m02-hint">ID: {item.establecimientoId.slice(0, 12)}</div>
                      </td>
                      <td>{formatM02Categoria(item.categoria)}</td>
                      <td>
                        {item.ubicacion.direccionCivil} · {formatM02Distrito(item.ubicacion.distrito)}
                      </td>
                      <td>
                        {item.titular ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            {item.titular.usuarioId ? (
                              <a
                                href={`/admin/usuarios/${encodeURIComponent(item.titular.usuarioId)}`}
                                className="text-link"
                                onClick={(e) => {
                                  e.preventDefault();
                                  onNavigate(`/admin/usuarios/${encodeURIComponent(item.titular!.usuarioId!)}`);
                                }}
                              >
                                {item.titular.correo}
                              </a>
                            ) : (
                              <span>{item.titular.correo}</span>
                            )}
                            {item.titular.estado === "suspendida" && (
                              <span className="m02-badge is-retirado" style={{ justifySelf: "start" }}>
                                Cuenta suspendida
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="m02-hint">{item.titularidadAcreditada ? "Registrada" : "Sin registrar"}</span>
                        )}
                      </td>
                      <td>
                        <EstablishmentStatusBadge estado={item.estadoPublicacion} />
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <span className={isSuspended ? "m02-badge is-retirado" : "m02-badge is-ok"}>
                            {isSuspended ? "Suspendido" : "Activo"}
                          </span>
                          {item.observacionAbierta && (
                            <span className="m02-badge is-warn">Con observación</span>
                          )}
                        </div>
                      </td>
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
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards">
            {visibleItems.map((item) => {
              const isSuspended = item.estadoAdministrativo === "suspendido";
              return (
                <article key={item.establecimientoId} className="m02-kpi-card" style={{ gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{item.nombrePublico}</strong>
                    <EstablishmentStatusBadge estado={item.estadoPublicacion} />
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className={isSuspended ? "m02-badge is-retirado" : "m02-badge is-ok"}>
                      {isSuspended ? "Suspendido" : "Activo"}
                    </span>
                    {item.observacionAbierta && <span className="m02-badge is-warn">Con observación</span>}
                  </div>
                  <span className="m02-hint">
                    {formatM02Categoria(item.categoria)} · {item.ubicacion.direccionCivil} ·{" "}
                    {formatM02Distrito(item.ubicacion.distrito)}
                  </span>
                  <span className="m02-hint">
                    Titular: {item.titular ? item.titular.correo : item.titularidadAcreditada ? "Registrada" : "Sin registrar"}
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
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <span className="m02-hint">
              Página {Math.floor(data.navegacion.desplazamiento / Math.max(1, data.navegacion.limite || PAGE_LIMIT)) + 1}
              {data.navegacion.limiteNavegacionAlcanzado ? " · Límite de navegación alcanzado" : ""}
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
                disabled={
                  !data.navegacion.hayMas ||
                  data.navegacion.siguienteDesplazamiento === null ||
                  data.navegacion.limiteNavegacionAlcanzado
                }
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
