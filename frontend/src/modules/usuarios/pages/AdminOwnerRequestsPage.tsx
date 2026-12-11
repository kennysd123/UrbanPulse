import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatearFecha } from "../../../shared/format/fechaHora";
import {
  adminOwnerRequestDetailRoute,
  describeAdm01HttpError,
  listAdminOwnerRequestsHttps,
} from "../api/adm01Usuarios.https.api";
import { loginRoute } from "../api/usuarios.api";
import { useAdminIsolation } from "../hooks/useAdminIsolation";
import {
  formatAdm01Distrito,
  type EstadoSolicitudPropietario,
  type SolicitudesAdminLista,
} from "../types/adm01.https";

const PAGE_LIMIT = 20;

function readInitialEstadoFilter(): EstadoSolicitudPropietario | "" {
  if (typeof location === "undefined") return "";
  const val = new URLSearchParams(location.search).get("estado");
  if (val === "pendiente" || val === "aprobada" || val === "rechazada") return val;
  return "";
}

export function AdminOwnerRequestsPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useAdminIsolation("administrador");

  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [estadoFilter, setEstadoFilter] = useState<EstadoSolicitudPropietario | "">(readInitialEstadoFilter);
  const [offset, setOffset] = useState(0);

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [data, setData] = useState<SolicitudesAdminLista | null>(null);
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

    listAdminOwnerRequestsHttps(
      {
        estado: estadoFilter || undefined,
        q: appliedQuery || undefined,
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
          setErrorMsg(describeAdm01HttpError(err));
        }
      })
      .finally(() => req.finish());
  }, [
    status,
    isAuthorized,
    operationsSuspended,
    identityKey,
    estadoFilter,
    appliedQuery,
    offset,
    reloadTick,
    beginRequest,
    handleAuthError,
  ]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setOffset(0);
    setAppliedQuery(searchInput.trim().slice(0, 100));
  }

  function handleClearFilters() {
    setSearchInput("");
    setAppliedQuery("");
    setEstadoFilter("");
    setOffset(0);
  }

  if (status === "loading") return <Loading text="Verificando sesión administrativa…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Solicitudes de propietarios</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión como administrador para revisar las solicitudes del rol propietario.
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
        Acceso denegado: tu cuenta no tiene permisos administrativos para gestionar solicitudes.
      </div>
    );
  }

  const solicitudes = data?.solicitudes ?? [];
  const hasActiveFilters = Boolean(appliedQuery || estadoFilter);

  return (
    <section aria-labelledby="admin-requests-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="admin-requests-title" className="m02-page-title">
            Solicitudes de <span>propietarios</span>
          </h1>
          <p className="m02-page-subtitle">
            Revisa las solicitudes para ofrecer establecimientos en Huamanga; las pendientes se muestran primero.
          </p>
        </div>
      </div>

      <form
        className="m02-glass-card"
        style={{ display: "grid", gap: 12 }}
        onSubmit={handleSearchSubmit}
        aria-label="Buscar y filtrar solicitudes de propietarios"
      >
        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="adm-req-q">
              Buscar por correo o nombre comercial
            </label>
            <input
              id="adm-req-q"
              type="search"
              maxLength={100}
              className="m02-input"
              placeholder="Correo del solicitante o negocio…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="m02-field">
            <label className="m02-label" htmlFor="adm-req-estado">
              Estado de la solicitud
            </label>
            <select
              id="adm-req-estado"
              className="m02-select"
              value={estadoFilter}
              onChange={(e) => {
                setEstadoFilter(e.target.value as EstadoSolicitudPropietario | "");
                setOffset(0);
              }}
            >
              <option value="">Todas</option>
              <option value="pendiente">Pendientes</option>
              <option value="aprobada">Aprobadas</option>
              <option value="rechazada">Rechazadas</option>
            </select>
          </div>

          <div className="m02-field" style={{ alignSelf: "end" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="submit" className="m02-btn m02-btn-primary">
                Buscar
              </button>
              {hasActiveFilters && (
                <button type="button" className="m02-btn m02-btn-secondary" onClick={handleClearFilters}>
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {loading && <Loading text="Cargando solicitudes de propietarios…" />}

      {!loading && errorMsg && (
        <div
          className="m02-alert m02-alert-error"
          role="alert"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
        >
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {!loading && !errorMsg && data && solicitudes.length === 0 && (
        <EmptyState title="Sin solicitudes para mostrar">
          <p>
            {hasActiveFilters
              ? "No hay solicitudes que coincidan con la búsqueda o el estado seleccionado."
              : "Aún no se han recibido solicitudes para el rol propietario."}
          </p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && solicitudes.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          <div className="m02-table-wrap">
            <table className="m02-table" aria-label="Listado de solicitudes de propietarios">
              <thead>
                <tr>
                  <th>Nombre comercial</th>
                  <th>Solicitante</th>
                  <th>Distrito</th>
                  <th>Teléfono</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((sol) => (
                  <tr key={sol.solicitudId}>
                    <td>
                      <strong>{sol.nombreComercial}</strong>
                    </td>
                    <td>
                      <div>{sol.solicitante.correo}</div>
                      {sol.solicitante.estado === "suspendida" && (
                        <span className="m02-badge is-retirado" style={{ marginTop: 4 }}>
                          Cuenta suspendida
                        </span>
                      )}
                    </td>
                    <td>{formatAdm01Distrito(sol.distrito)}</td>
                    <td>{sol.telefono}</td>
                    <td>{formatearFecha(sol.creadaEn)}</td>
                    <td>
                      <span
                        className={`m02-badge ${
                          sol.estado === "aprobada"
                            ? "is-ok"
                            : sol.estado === "rechazada"
                              ? "is-retirado"
                              : "is-warn"
                        }`}
                      >
                        {sol.estado === "aprobada"
                          ? "Aprobada"
                          : sol.estado === "rechazada"
                            ? "Rechazada"
                            : "Pendiente"}
                      </span>
                    </td>
                    <td>
                      <a
                        href={adminOwnerRequestDetailRoute(sol.solicitudId)}
                        className={sol.estado === "pendiente" ? "m02-btn m02-btn-primary" : "m02-btn m02-btn-secondary"}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(adminOwnerRequestDetailRoute(sol.solicitudId));
                        }}
                      >
                        {sol.estado === "pendiente" ? "Revisar" : "Ver detalle"}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards">
            {solicitudes.map((sol) => (
              <article key={sol.solicitudId} className="m02-kpi-card" style={{ gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>{sol.nombreComercial}</strong>
                  <span
                    className={`m02-badge ${
                      sol.estado === "aprobada"
                        ? "is-ok"
                        : sol.estado === "rechazada"
                          ? "is-retirado"
                          : "is-warn"
                    }`}
                  >
                    {sol.estado === "aprobada"
                      ? "Aprobada"
                      : sol.estado === "rechazada"
                        ? "Rechazada"
                        : "Pendiente"}
                  </span>
                </div>
                <span className="m02-hint">
                  {sol.solicitante.correo} · {formatAdm01Distrito(sol.distrito)} · {sol.telefono}
                </span>
                <span className="m02-hint">Recibida el {formatearFecha(sol.creadaEn)}</span>
                <a
                  href={adminOwnerRequestDetailRoute(sol.solicitudId)}
                  className="m02-btn m02-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(adminOwnerRequestDetailRoute(sol.solicitudId));
                  }}
                >
                  {sol.estado === "pendiente" ? "Revisar solicitud" : "Ver detalle"}
                </a>
              </article>
            ))}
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
                disabled={data.navegacion.desplazamiento <= 0}
                onClick={() => setOffset(Math.max(0, data.navegacion.desplazamiento - data.navegacion.limite))}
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
