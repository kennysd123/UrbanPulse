import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatM02Categoria,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  listOwnerEstablishmentsHttps,
  M02_ESTADOS,
  M02Icon,
  useIdentityIsolation,
  type M02EstadoPublicacion,
  type M02Propia,
} from "../../establecimientos";

function formatM02Estado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}
import { loginRoute } from "../../usuarios";
import {
  describeM03ApiError,
  listOwnerResourcesHttps,
  ownerResourceDetailHttpsRoute,
  ownerResourceEditHttpsRoute,
  ownerResourceNewHttpsRoute,
  ownerResourcesHttpsRoute,
} from "../api/recursos.https.api";
import {
  formatM03Modalidad,
  formatM03Tarifa,
  M03_MODALIDADES,
  type M03Navegacion,
  type M03Recurso,
} from "../types/recurso.https";

const DEFAULT_LIMITE = 20;

export function OwnerResourcesHttpsListPage({
  establecimientoId,
  onNavigate,
}: {
  establecimientoId: string;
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

  const [establishment, setEstablishment] = useState<M02Propia | null>(null);
  const [ownedEstablishments, setOwnedEstablishments] = useState<M02Propia[]>([]);
  const [items, setItems] = useState<M03Recurso[]>([]);
  const [nav, setNav] = useState<M03Navegacion | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // Filtros locales sobre la página cargada (etiquetados explícitamente)
  const [searchLocal, setSearchLocal] = useState("");
  const [estadoLocal, setEstadoLocal] = useState<"todos" | "activo" | "inactivo">("todos");
  const [modalidadLocal, setModalidadLocal] = useState<string>("todas");

  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setOffset(0);
    setSearchLocal("");
    setEstadoLocal("todos");
    setModalidadLocal("todas");
    setItems([]);
    setNav(null);
    setEstablishment(null);
    setNotFound(false);
    setForbidden(false);
    setErrorMsg(undefined);
  }, [establecimientoId]);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      requestRef.current?.abort();
      setItems([]);
      setNav(null);
      setEstablishment(null);
      setOwnedEstablishments([]);
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId)) {
      setNotFound(true);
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
    setNotFound(false);

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, ctrl.signal),
      listOwnerResourcesHttps(establecimientoId, { limite: DEFAULT_LIMITE, desplazamiento: offset }, ctrl.signal),
      listOwnerEstablishmentsHttps({ limite: 50, desplazamiento: 0 }, ctrl.signal).catch(() => null),
    ])
      .then(([estData, resData, estListData]) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setEstablishment(estData);
        setItems(resData.recursos);
        setNav(resData.navegacion);
        if (estListData) setOwnedEstablishments(estListData.establecimientos);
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
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          return;
        }
        setErrorMsg(describeM03ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [
    status,
    isAuthorized,
    operationsSuspended,
    identityKey,
    establecimientoId,
    offset,
    reloadTick,
    beginRequest,
    handleAuthError,
  ]);

  // Conteos totales únicamente si la colección está acreditada como completa (antes de filtros locales)
  const completeCollectionCounts = useMemo(() => {
    if (!nav || nav.desplazamiento !== 0 || nav.hayMas) return null;
    const activos = items.filter((r) => r.activo).length;
    const inactivos = items.length - activos;
    return { total: items.length, activos, inactivos };
  }, [items, nav]);

  const filteredItems = useMemo(() => {
    const q = searchLocal.trim().toLowerCase();
    return items.filter((r) => {
      if (estadoLocal === "activo" && !r.activo) return false;
      if (estadoLocal === "inactivo" && r.activo) return false;
      if (modalidadLocal !== "todas" && r.modalidad !== modalidadLocal) return false;
      if (q && !r.nombre.toLowerCase().includes(q) && !r.recursoId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, searchLocal, estadoLocal, modalidadLocal]);

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>
            Inicia sesión con una cuenta de propietario acreditada para consultar el inventario de recursos.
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
            Se requiere el rol de propietario titular del establecimiento para gestionar sus recursos.
          </p>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </EmptyState>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Establecimiento no disponible">
          <p style={{ margin: "0 0 12px" }}>
            No encontramos el establecimiento solicitado dentro de tu titularidad.
          </p>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </EmptyState>
      </div>
    );
  }

  const isRetired = establishment?.estadoPublicacion === "retirado";

  return (
    <section aria-labelledby="res-list-title" style={{ display: "grid", gap: 18 }}>
      {/* Banner institucional UI-P06 V2 con Arco del Triunfo */}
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
            GESTIÓN DE RECURSOS
          </span>
          <h1 id="res-list-title" style={{ margin: 0, fontSize: "clamp(1.4rem, 2.5vw, 1.95rem)", fontWeight: 800 }}>
            Inventario de recursos
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: "0.95rem" }}>
            {establishment
              ? `${establishment.nombrePublico} · ${formatM02Categoria(establishment.categoria)} · ${formatM02Estado(establishment.estadoPublicacion)}`
              : "Consulta y gestiona las unidades operativas del establecimiento seleccionado."}
          </p>
        </div>
        <img
          src={arcoImg}
          alt=""
          aria-hidden="true"
          style={{ height: 108, width: "auto", objectFit: "contain", opacity: 0.94, pointerEvents: "none" }}
        />
      </div>

      {/* Selector de establecimiento propio y acción de alta */}
      <div
        className="m02-glass-card"
        style={{ display: "flex", flexWrap: "wrap", alignItems: "end", justifyContent: "space-between", gap: 12 }}
      >
        <div style={{ display: "grid", gap: 6, minWidth: 260, flex: "1 1 300px" }}>
          <label className="m02-label" htmlFor="res-est-selector">
            Establecimiento propio seleccionado
          </label>
          {ownedEstablishments.length > 0 ? (
            <select
              id="res-est-selector"
              className="m02-select"
              value={establecimientoId}
              onChange={(e) => onNavigate(ownerResourcesHttpsRoute(e.target.value))}
            >
              {ownedEstablishments.map((est) => (
                <option key={est.establecimientoId} value={est.establecimientoId}>
                  {est.nombrePublico} ({formatM02Categoria(est.categoria)} · {formatM02Estado(est.estadoPublicacion)})
                </option>
              ))}
            </select>
          ) : (
            <input
              id="res-est-selector"
              className="m02-input"
              readOnly
              value={establishment?.nombrePublico ?? establecimientoId}
            />
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}`}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}`);
            }}
          >
            Ver establecimiento
          </a>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
            }}
          >
            Horarios
          </a>
          {!isRetired && establishment?.categoria === "cancha" && (
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`}
              className="m02-btn m02-btn-primary"
              data-testid="ux03-unified-canchas-entry"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`);
              }}
            >
              <M02Icon kind="add" size={16} />
              <span>Registrar o configurar canchas</span>
            </a>
          )}
          {isRetired && establishment?.categoria === "cancha" && (
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`);
              }}
            >
              Configuración de canchas
            </a>
          )}
          {!isRetired && establishment?.categoria !== "cancha" && (
            <a
              href={ownerResourceNewHttpsRoute(establecimientoId)}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(ownerResourceNewHttpsRoute(establecimientoId));
              }}
            >
              <M02Icon kind="add" size={16} />
              <span>Nuevo recurso</span>
            </a>
          )}
        </div>
      </div>

      {isRetired && (
        <div className="m02-alert m02-alert-warn" role="status">
          Este establecimiento se encuentra <strong>retirado</strong>. Solo se permite consulta privada de sus
          recursos; el registro, edición y cambios de actividad están deshabilitados.
        </div>
      )}

      {/* Indicadores informativos condicionados a colección completa */}
      <div className="m02-kpi-grid">
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">En esta página</span>
          <strong className="m02-kpi-value">{items.length}</strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">
            {completeCollectionCounts ? "Recursos activos (colección completa)" : "Activos (página actual)"}
          </span>
          <strong className="m02-kpi-value">
            {completeCollectionCounts
              ? completeCollectionCounts.activos
              : items.filter((r) => r.activo).length}
          </strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">
            {completeCollectionCounts ? "Recursos inactivos (colección completa)" : "Inactivos (página actual)"}
          </span>
          <strong className="m02-kpi-value">
            {completeCollectionCounts
              ? completeCollectionCounts.inactivos
              : items.filter((r) => !r.activo).length}
          </strong>
        </div>
      </div>

      {/* Filtros locales etiquetados sobre los datos cargados */}
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <strong style={{ fontSize: "0.95rem", color: "#5B21B6" }}>
            Filtros locales sobre la página cargada
          </strong>
          <span className="m02-hint">
            Filtra únicamente los {items.length} recursos cargados en esta página (no ejecuta búsqueda global).
          </span>
        </div>

        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="res-filter-q">Buscar en página cargada</label>
            <input
              id="res-filter-q"
              className="m02-input"
              placeholder="Buscar por nombre del recurso…"
              value={searchLocal}
              onChange={(e) => setSearchLocal(e.target.value)}
            />
          </div>
          <div className="m02-field">
            <label className="m02-label" htmlFor="res-filter-estado">Estado (filtro local)</label>
            <select
              id="res-filter-estado"
              className="m02-select"
              value={estadoLocal}
              onChange={(e) => setEstadoLocal(e.target.value as "todos" | "activo" | "inactivo")}
            >
              <option value="todos">Todos en página</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </select>
          </div>
          <div className="m02-field">
            <label className="m02-label" htmlFor="res-filter-mod">Modalidad (filtro local)</label>
            <select
              id="res-filter-mod"
              className="m02-select"
              value={modalidadLocal}
              onChange={(e) => setModalidadLocal(e.target.value)}
            >
              <option value="todas">Todas en página</option>
              {M03_MODALIDADES.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <Loading text="Cargando recursos del establecimiento…" />
      ) : filteredItems.length === 0 ? (
        <div className="m02-glass-card">
          <EmptyState title={items.length === 0 ? "Sin recursos registrados" : "Sin coincidencias en esta página"}>
            <p style={{ margin: "0 0 12px" }}>
              {items.length === 0
                ? "Este establecimiento aún no tiene recursos registrados."
                : "Ningún recurso de la página actual coincide con los filtros locales aplicados."}
            </p>
            {items.length === 0 && !isRetired && (
              <a
                href={
                  establishment?.categoria === "cancha"
                    ? `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`
                    : ownerResourceNewHttpsRoute(establecimientoId)
                }
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(
                    establishment?.categoria === "cancha"
                      ? `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`
                      : ownerResourceNewHttpsRoute(establecimientoId),
                  );
                }}
              >
                {establishment?.categoria === "cancha" ? "Registrar mis canchas" : "Registrar primer recurso"}
              </a>
            )}
          </EmptyState>
        </div>
      ) : (
        <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
          {/* Tabla escritorio */}
          <div className="m02-table-wrap">
            <table className="m02-table">
              <thead>
                <tr>
                  <th>Recurso</th>
                  <th>Modalidad</th>
                  <th>Capacidad ref.</th>
                  <th>Tarifa referencial</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((r) => (
                  <tr key={r.recursoId}>
                    <td>
                      <strong>{r.nombre}</strong>
                      <div className="m02-hint">
                        {r.activo ? "Habilitado en inventario" : "Pendiente de activar o configurar"}
                      </div>
                    </td>
                    <td>{formatM03Modalidad(r.modalidad)}</td>
                    <td>{r.capacidadReferencial !== undefined ? `${r.capacidadReferencial} pers.` : "Sin especificar"}</td>
                    <td>{formatM03Tarifa(r.tarifaReferencial)}</td>
                    <td>
                      <span className={`m02-badge ${r.activo ? "is-published" : "is-draft"}`}>
                        {r.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <a
                          href={ownerResourceDetailHttpsRoute(establecimientoId, r.recursoId)}
                          className="m02-btn m02-btn-secondary"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, r.recursoId));
                          }}
                        >
                          Ver
                        </a>
                        {!isRetired && (
                          <a
                            href={ownerResourceEditHttpsRoute(establecimientoId, r.recursoId)}
                            className="m02-btn m02-btn-secondary"
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(ownerResourceEditHttpsRoute(establecimientoId, r.recursoId));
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

          {/* Tarjetas móviles */}
          <div className="m02-mobile-cards">
            {filteredItems.map((r) => (
              <article key={r.recursoId} className="m02-card" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem" }}>{r.nombre}</h3>
                    <span className="m02-hint">{formatM03Modalidad(r.modalidad)}</span>
                  </div>
                  <span className={`m02-badge ${r.activo ? "is-published" : "is-draft"}`}>
                    {r.activo ? "Activo" : "Inactivo"}
                  </span>
                </div>
                <div style={{ fontSize: "0.9rem", color: "var(--m02-muted)" }}>
                  Capacidad: {r.capacidadReferencial !== undefined ? `${r.capacidadReferencial} personas` : "Sin especificar"} ·{" "}
                  {formatM03Tarifa(r.tarifaReferencial)}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a
                    href={ownerResourceDetailHttpsRoute(establecimientoId, r.recursoId)}
                    className="m02-btn m02-btn-secondary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, r.recursoId));
                    }}
                  >
                    Ver detalle
                  </a>
                  {!isRetired && (
                    <a
                      href={ownerResourceEditHttpsRoute(establecimientoId, r.recursoId)}
                      className="m02-btn m02-btn-secondary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(ownerResourceEditHttpsRoute(establecimientoId, r.recursoId));
                      }}
                    >
                      Editar
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Paginación contractual */}
          {nav && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <span className="m02-hint">
                Mostrando desde desplazamiento {nav.desplazamiento} (límite {nav.limite})
                {nav.limiteNavegacionAlcanzado ? " · Límite de navegación contractual alcanzado" : ""}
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
