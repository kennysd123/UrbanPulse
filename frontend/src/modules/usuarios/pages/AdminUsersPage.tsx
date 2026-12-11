import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatearFecha } from "../../../shared/format/fechaHora";
import {
  adminUserDetailRoute,
  describeAdm01HttpError,
  listAdminUsersHttps,
} from "../api/adm01Usuarios.https.api";
import { loginRoute } from "../api/usuarios.api";
import { useAdminIsolation } from "../hooks/useAdminIsolation";
import type { EstadoCuentaAdmin, UsuariosAdminLista } from "../types/adm01.https";
import type { UserRole } from "../types/session";

const PAGE_LIMIT = 20;

const ROLE_LABELS: Record<UserRole, string> = {
  cliente: "Cliente",
  propietario: "Propietario",
  administrador: "Administrador",
};

export function AdminUsersPage({ onNavigate }: { onNavigate: (to: string) => void }) {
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
  const [rolFilter, setRolFilter] = useState<UserRole | "">("");
  const [estadoFilter, setEstadoFilter] = useState<EstadoCuentaAdmin | "">("");
  const [offset, setOffset] = useState(0);

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [data, setData] = useState<UsuariosAdminLista | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setData(null);
    setErrorMsg(undefined);
    setForbidden(false);
    setSearchInput("");
    setAppliedQuery("");
    setRolFilter("");
    setEstadoFilter("");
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

    listAdminUsersHttps(
      {
        q: appliedQuery || undefined,
        rol: rolFilter || undefined,
        estado: estadoFilter || undefined,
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
    appliedQuery,
    rolFilter,
    estadoFilter,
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
    setRolFilter("");
    setEstadoFilter("");
    setOffset(0);
  }

  if (status === "loading") return <Loading text="Verificando sesión administrativa…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Usuarios</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con una cuenta de administrador para gestionar cuentas de usuarios.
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
        Acceso denegado: tu cuenta no tiene permisos administrativos para gestionar usuarios.
      </div>
    );
  }

  const usuarios = data?.usuarios ?? [];
  const hasActiveFilters = Boolean(appliedQuery || rolFilter || estadoFilter);

  return (
    <section aria-labelledby="admin-users-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="admin-users-title" className="m02-page-title">
            Gestión de <span>usuarios</span>
          </h1>
          <p className="m02-page-subtitle">
            Consulta cuentas registradas, verifica roles y administra su habilitación.
          </p>
        </div>
      </div>

      <form
        className="m02-glass-card"
        style={{ display: "grid", gap: 12 }}
        onSubmit={handleSearchSubmit}
        aria-label="Buscar y filtrar usuarios"
      >
        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="adm-users-q">
              Buscar por correo electrónico
            </label>
            <input
              id="adm-users-q"
              type="search"
              maxLength={100}
              className="m02-input"
              placeholder="ejemplo@correo.pe"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="m02-field">
            <label className="m02-label" htmlFor="adm-users-rol">
              Filtrar por rol
            </label>
            <select
              id="adm-users-rol"
              className="m02-select"
              value={rolFilter}
              onChange={(e) => {
                setRolFilter(e.target.value as UserRole | "");
                setOffset(0);
              }}
            >
              <option value="">Todos los roles</option>
              <option value="cliente">Cliente</option>
              <option value="propietario">Propietario</option>
              <option value="administrador">Administrador</option>
            </select>
          </div>

          <div className="m02-field">
            <label className="m02-label" htmlFor="adm-users-estado">
              Estado de cuenta
            </label>
            <select
              id="adm-users-estado"
              className="m02-select"
              value={estadoFilter}
              onChange={(e) => {
                setEstadoFilter(e.target.value as EstadoCuentaAdmin | "");
                setOffset(0);
              }}
            >
              <option value="">Todos los estados</option>
              <option value="habilitada">Habilitada</option>
              <option value="suspendida">Suspendida</option>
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

      {loading && <Loading text="Cargando cuentas de usuarios…" />}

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

      {!loading && !errorMsg && data && usuarios.length === 0 && (
        <EmptyState title="No se encontraron cuentas">
          <p>
            {hasActiveFilters
              ? "Ningún usuario coincide con la búsqueda o filtros seleccionados."
              : "Aún no hay usuarios registrados para mostrar."}
          </p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && usuarios.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          <div className="m02-table-wrap">
            <table className="m02-table" aria-label="Listado de usuarios">
              <thead>
                <tr>
                  <th>Correo</th>
                  <th>Roles</th>
                  <th>Estado</th>
                  <th>Establecimientos</th>
                  <th>Alta</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.usuarioId}>
                    <td>
                      <strong>{u.correo}</strong>
                      {u.solicitudPendiente && (
                        <div>
                          <span className="m02-badge is-warn" style={{ marginTop: 4 }}>
                            Solicitud pendiente
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {u.roles.map((rol) => (
                          <span key={rol} className="m02-badge is-neutral">
                            {ROLE_LABELS[rol] ?? rol}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={u.estado === "habilitada" ? "m02-badge is-ok" : "m02-badge is-retirado"}>
                        {u.estado === "habilitada" ? "Habilitada" : "Suspendida"}
                      </span>
                    </td>
                    <td>{u.establecimientosTitular}</td>
                    <td>{formatearFecha(u.creadaEn)}</td>
                    <td>
                      <a
                        href={adminUserDetailRoute(u.usuarioId)}
                        className="m02-btn m02-btn-secondary"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(adminUserDetailRoute(u.usuarioId));
                        }}
                      >
                        Ver detalle
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards">
            {usuarios.map((u) => (
              <article key={u.usuarioId} className="m02-kpi-card" style={{ gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>{u.correo}</strong>
                  <span className={u.estado === "habilitada" ? "m02-badge is-ok" : "m02-badge is-retirado"}>
                    {u.estado === "habilitada" ? "Habilitada" : "Suspendida"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {u.roles.map((rol) => (
                    <span key={rol} className="m02-badge is-neutral">
                      {ROLE_LABELS[rol] ?? rol}
                    </span>
                  ))}
                  {u.solicitudPendiente && <span className="m02-badge is-warn">Solicitud pendiente</span>}
                </div>
                <span className="m02-hint">
                  Alta: {formatearFecha(u.creadaEn)} · Establecimientos titulares: {u.establecimientosTitular}
                </span>
                <a
                  href={adminUserDetailRoute(u.usuarioId)}
                  className="m02-btn m02-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(adminUserDetailRoute(u.usuarioId));
                  }}
                >
                  Ver detalle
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
