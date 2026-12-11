import { useOwnerEstablishmentContext } from "../context/OwnerEstablishmentContext";
import { formatM02Categoria, formatM02Distrito } from "../types/establecimiento.https";
import {
  formatEstablishmentOptionLabel,
  resolveEstablishmentSwitchTarget,
} from "../utils/ownerEstablishmentContextState";
import { CategoryIcon } from "./CategoryIcon";
import { EstablishmentStatusBadge, M02Icon } from "./M02Ui";

export function OwnerEstablishmentSelector({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    isAuthorized,
    operationsSuspended,
    items,
    navigation,
    loading,
    loadingMore,
    errorMsg,
    forbidden,
    selectedId,
    selectedEstablishment,
    selectEstablishment,
    reload,
    loadMore,
    requestGuardedNavigate,
  } = useOwnerEstablishmentContext();

  if (status !== "authenticated" || !isAuthorized || operationsSuspended || forbidden) {
    return null;
  }

  if (loading && items.length === 0) {
    return (
      <div className="up-owner-context-bar" aria-live="polite">
        <span className="up-owner-context-muted">Cargando tu negocio…</span>
      </div>
    );
  }

  if (errorMsg && items.length === 0) {
    return (
      <div className="up-owner-context-bar is-error" role="alert">
        <span>{errorMsg}</span>
        <button type="button" className="m02-btn m02-btn-secondary m02-btn-sm" onClick={reload}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!loading && items.length === 0) {
    return (
      <div className="up-owner-context-bar is-empty">
        <div className="up-owner-context-info">
          <M02Icon kind="places" size={18} />
          <span>Aún no tienes un establecimiento registrado</span>
        </div>
        <a
          href="/cuenta/establecimientos/nuevo"
          className="m02-btn m02-btn-primary m02-btn-sm"
          onClick={(e) => {
            e.preventDefault();
            requestGuardedNavigate("/cuenta/establecimientos/nuevo", onNavigate);
          }}
        >
          <M02Icon kind="add" size={16} />
          <span>Registrar establecimiento</span>
        </a>
      </div>
    );
  }

  const singleComplete =
    items.length === 1 &&
    navigation !== null &&
    navigation.desplazamiento === 0 &&
    !navigation.hayMas &&
    !navigation.limiteNavegacionAlcanzado;

  const activeItem = selectedEstablishment ?? (singleComplete ? items[0] : null);

  function handleSelectChange(nextId: string) {
    if (!nextId) return;
    const nextEst = items.find((it) => it.establecimientoId === nextId);
    if (!nextEst) return;
    const target = resolveEstablishmentSwitchTarget(currentPath, nextEst);
    requestGuardedNavigate(target, (resolvedTarget) => {
      selectEstablishment(nextEst.establecimientoId);
      if (resolvedTarget !== currentPath) {
        onNavigate(resolvedTarget);
      }
    });
  }

  return (
    <div className="up-owner-context-bar" role="region" aria-label="Establecimiento activo">
      <div className="up-owner-context-identity">
        {activeItem ? (
          <CategoryIcon category={activeItem.categoria} />
        ) : (
          <M02Icon kind="places" size={18} />
        )}
        <div className="up-owner-context-meta">
          <span className="up-owner-context-kicker">Establecimiento activo</span>
          {singleComplete && activeItem ? (
            <strong className="up-owner-context-name">
              {activeItem.nombrePublico} · {formatM02Categoria(activeItem.categoria)} ·{" "}
              {formatM02Distrito(activeItem.ubicacion.distrito)}
            </strong>
          ) : (
            <div className="up-owner-context-picker-wrap">
              <label htmlFor="up-global-establishment-select" className="sr-only">
                Establecimiento activo
              </label>
              <select
                id="up-global-establishment-select"
                className="up-owner-context-select"
                value={selectedId ?? ""}
                onChange={(e) => handleSelectChange(e.target.value)}
              >
                {!selectedId && <option value="">Selecciona un establecimiento…</option>}
                {items.map((item) => (
                  <option key={item.establecimientoId} value={item.establecimientoId}>
                    {formatEstablishmentOptionLabel(item, items)}
                  </option>
                ))}
              </select>
              {navigation?.hayMas && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={loadingMore}
                  onClick={loadMore}
                >
                  {loadingMore ? "Cargando…" : "Cargar más"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {activeItem && (
        <div className="up-owner-context-badges" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <EstablishmentStatusBadge estado={activeItem.estadoPublicacion} />
          {activeItem.estadoAdministrativo === "suspendido" && (
            <span className="m02-badge is-retirado">Suspendido</span>
          )}
        </div>
      )}
    </div>
  );
}
