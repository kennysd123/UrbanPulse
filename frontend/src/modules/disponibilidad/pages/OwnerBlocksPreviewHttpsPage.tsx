import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatM02Categoria,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  M02_ESTADOS,
  useIdentityIsolation,
  type M02EstadoPublicacion,
  type M02Propia,
} from "../../establecimientos";
import { listOwnerResourcesHttps, type M03Recurso } from "../../recursos";
import { loginRoute } from "../../usuarios";
import {
  availabilityEntryHttpsRoute,
  describeM04ApiError,
  getOwnerResourceBlocksHttps,
  ownerScheduleHttpsRoute,
} from "../api/disponibilidad.https.api";
import {
  addCivilDaysIso,
  isValidIsoDate,
  limaTodayIso,
  type M04Bloques,
  type M04MotivoIndeterminada,
} from "../types/disponibilidad.https";

const RESOURCE_PAGE_SIZE = 50;

function formatEstado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}

function describeIndeterminada(motivo: M04MotivoIndeterminada): { title: string; detail: string } {
  if (motivo === "horario_ausente") {
    return {
      title: "Horario semanal aún no configurado",
      detail: "Este establecimiento todavía no tiene una programación semanal registrada. Configura los horarios semanales para generar bloques.",
    };
  }
  if (motivo === "sin_revision_aplicable") {
    return {
      title: "Sin programación vigente para esta fecha",
      detail: "La programación registrada inicia en una fecha posterior a la consultada. Consulta una fecha igual o posterior al inicio de vigencia.",
    };
  }
  return {
    title: "Procedencia del recurso pendiente de acreditación técnica",
    detail:
      "Este recurso fue registrado antes de la acreditación operativa vigente y requiere validación del responsable técnico antes de generar bloques. La configuración no permite generar bloques locales alternativos.",
  };
}

export function OwnerBlocksPreviewHttpsPage({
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
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [resOffset, setResOffset] = useState(0);
  const [resourceNavigation, setResourceNavigation] = useState<
    Awaited<ReturnType<typeof listOwnerResourcesHttps>>["navegacion"] | null
  >(null);
  const nextResourceOffset = resourceNavigation?.hayMas && !resourceNavigation.limiteNavegacionAlcanzado
    ? resourceNavigation.siguienteDesplazamiento
    : null;
  const [selectedResourceId, setSelectedResourceId] = useState<string>("");
  const [fecha, setFecha] = useState<string>(() => limaTodayIso());
  const [blocksData, setBlocksData] = useState<M04Bloques | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [queryTick, setQueryTick] = useState(0);

  const initRef = useRef<AbortController | null>(null);
  const blocksRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      initRef.current?.abort();
      blocksRef.current?.abort();
      setEstablishment(null);
      setResources([]);
      setResourceNavigation(null);
      setBlocksData(null);
      setLoadingInit(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId)) {
      setNotFound(true);
      setLoadingInit(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    initRef.current?.abort();
    initRef.current = ctrl;
    setLoadingInit(true);
    setErrorMsg(undefined);
    setForbidden(false);
    setNotFound(false);

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, ctrl.signal),
      listOwnerResourcesHttps(establecimientoId, { limite: RESOURCE_PAGE_SIZE, desplazamiento: resOffset }, ctrl.signal),
    ])
      .then(([estData, resList]) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setEstablishment(estData);
        const grasResources = resList.recursos.filter((r) => r.modalidad === "gras_sintetico");
        setResources(grasResources);
        setResourceNavigation(resList.navegacion);
        setSelectedResourceId((prev) =>
          grasResources.some((r) => r.recursoId === prev) ? prev : grasResources[0]?.recursoId ?? "",
        );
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
        setErrorMsg(describeM04ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoadingInit(false);
      });

    return () => ctrl.abort();
  }, [status, isAuthorized, operationsSuspended, identityKey, establecimientoId, resOffset, beginRequest, handleAuthError]);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended || !selectedResourceId || !isValidIsoDate(fecha)) {
      blocksRef.current?.abort();
      setBlocksData(null);
      setLoadingBlocks(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    blocksRef.current?.abort();
    blocksRef.current = ctrl;
    setLoadingBlocks(true);
    setErrorMsg(undefined);

    getOwnerResourceBlocksHttps(establecimientoId, selectedResourceId, fecha, ctrl.signal)
      .then((data) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setBlocksData(data);
      })
      .catch((err) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        setBlocksData(null);
        setErrorMsg(describeM04ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoadingBlocks(false);
      });

    return () => ctrl.abort();
  }, [status, isAuthorized, operationsSuspended, identityKey, establecimientoId, selectedResourceId, fecha, queryTick, beginRequest, handleAuthError]);

  const selectedResource = useMemo(
    () => resources.find((r) => r.recursoId === selectedResourceId) ?? null,
    [resources, selectedResourceId],
  );

  if (status === "loading" || loadingInit) {
    return <Loading text="Cargando recursos y vista previa de bloques…" />;
  }

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>Inicia sesión con tu cuenta de propietario para consultar bloques.</p>
          <a href={loginRoute} className="m02-btn m02-btn-primary" onClick={(e) => { e.preventDefault(); onNavigate(loginRoute); }}>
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
          <p style={{ margin: "0 0 12px" }}>No cuentas con permisos de propietario titular para esta consulta.</p>
          <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
            Volver a disponibilidad
          </a>
        </EmptyState>
      </div>
    );
  }

  if (notFound || !establishment) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Establecimiento no encontrado">
          <p style={{ margin: "0 0 12px" }}>No encontramos el establecimiento solicitado en tu titularidad.</p>
          <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
            Volver a disponibilidad
          </a>
        </EmptyState>
      </div>
    );
  }

  const configLabel =
    blocksData?.estadoConfiguracion === "generada"
      ? "Generada"
      : blocksData?.estadoConfiguracion === "cerrada"
        ? "Cerrada"
        : blocksData?.estadoConfiguracion === "indeterminada"
          ? "Indeterminada"
          : "—";

  return (
    <section aria-labelledby="blocks-title" style={{ display: "grid", gap: 18 }}>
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
        <div style={{ display: "grid", gap: 6, maxWidth: 640, zIndex: 1 }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.04em", opacity: 0.9 }}>
            M04 · VISTA PREVIA · UI-P12B V2
          </span>
          <h1 id="blocks-title" style={{ margin: 0, fontSize: "clamp(1.35rem, 2.5vw, 1.9rem)", fontWeight: 800 }}>
            Bloques generados
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: "0.95rem" }}>
            {establishment.nombrePublico} · {formatM02Categoria(establishment.categoria)} ·{" "}
            {formatEstado(establishment.estadoPublicacion)}
          </p>
        </div>
        <img
          src={arcoImg}
          alt=""
          aria-hidden="true"
          style={{ height: 100, width: "auto", objectFit: "contain", opacity: 0.94, pointerEvents: "none" }}
        />
      </div>

      {/* Selector de recurso de gras y fecha civil */}
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="bp-recurso">Recurso de gras (activos e inactivos)</label>
            {resources.length > 0 ? (
              <select
                id="bp-recurso"
                className="m02-select"
                value={selectedResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
              >
                {resources.map((r) => (
                  <option key={r.recursoId} value={r.recursoId}>
                    {r.nombre} ({r.activo ? "Activo" : "Inactivo"})
                  </option>
                ))}
              </select>
            ) : (
              <input id="bp-recurso" className="m02-input" readOnly value="Sin canchas de gras en esta página" />
            )}
          </div>

          <div className="m02-field">
            <label className="m02-label" htmlFor="bp-fecha">Fecha civil (America/Lima)</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                aria-label="Día anterior"
                onClick={() => setFecha((f) => addCivilDaysIso(f, -1))}
              >
                ←
              </button>
              <input
                id="bp-fecha"
                type="date"
                className="m02-input"
                style={{ width: "auto" }}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                aria-label="Día siguiente"
                onClick={() => setFecha((f) => addCivilDaysIso(f, 1))}
              >
                →
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setQueryTick((t) => t + 1)}
              >
                Consultar
              </button>
            </div>
          </div>
        </div>

        {(resOffset > 0 || resourceNavigation?.hayMas || resourceNavigation?.limiteNavegacionAlcanzado) && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="m02-hint">Mostrando recursos desde desplazamiento {resOffset}.
              {resourceNavigation?.limiteNavegacionAlcanzado ? " Límite de navegación alcanzado." : ""}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={resOffset <= 0}
                onClick={() => setResOffset((o) => Math.max(0, o - (resourceNavigation?.limite ?? RESOURCE_PAGE_SIZE)))}
              >
                ← Recursos anteriores
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={nextResourceOffset === null}
                onClick={() => { if (nextResourceOffset !== null) setResOffset(nextResourceOffset); }}
              >
                Siguientes recursos →
              </button>
            </div>
          </div>
        )}

        <div>
          <a
            href={ownerScheduleHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ownerScheduleHttpsRoute(establecimientoId));
            }}
          >
            ← Volver a horarios semanales
          </a>
        </div>
      </div>

      {resources.length === 0 ? (
        <div className="m02-glass-card">
          <EmptyState title="No hay recursos de gras en esta página">
            <p style={{ margin: "0 0 12px" }}>
              {resourceNavigation?.hayMas || resourceNavigation?.limiteNavegacionAlcanzado || resOffset > 0
                ? "Esta página de inventario no contiene recursos de gras sintético. Navega entre páginas de recursos o registra uno nuevo."
                : "Registra al menos un recurso de gras en el establecimiento para consultar sus bloques generados."}
            </p>
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos`}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos`);
              }}
            >
              Ir a inventario de recursos
            </a>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="m02-kpi-grid">
            <div className="m02-kpi-card">
              <span className="m02-kpi-label">Bloques devueltos</span>
              <strong className="m02-kpi-value">{blocksData ? blocksData.bloques.length : "—"}</strong>
            </div>
            <div className="m02-kpi-card">
              <span className="m02-kpi-label">Fecha consultada</span>
              <strong style={{ fontSize: "1rem" }}>{blocksData?.fecha ?? fecha}</strong>
              <span className="m02-hint">{blocksData?.referenciaTemporal ?? "America/Lima"}</span>
            </div>
            <div className="m02-kpi-card">
              <span className="m02-kpi-label">Configuración</span>
              <strong style={{ fontSize: "1rem" }}>{configLabel}</strong>
              {selectedResource && (
                <span className="m02-hint">{selectedResource.activo ? "Recurso activo" : "Recurso inactivo"}</span>
              )}
            </div>
            <div className="m02-kpi-card">
              <span className="m02-kpi-label">Revisiones aplicables</span>
              <strong style={{ fontSize: "0.95rem" }}>
                {blocksData && blocksData.revisionesHorario.length > 0
                  ? blocksData.revisionesHorario
                      .map((rev) => `${rev.revisionHorario} (${rev.vigenteDesde})`)
                      .join(" · ")
                  : "Sin revisión aplicable"}
              </strong>
            </div>
          </div>

          {errorMsg && (
            <div className="m02-alert m02-alert-error" role="alert">
              {errorMsg}
            </div>
          )}

          {loadingBlocks ? (
            <Loading text="Consultando bloques generados…" />
          ) : blocksData?.estadoConfiguracion === "indeterminada" ? (
            <div className="m02-glass-card">
              <EmptyState title={describeIndeterminada(blocksData.motivo).title}>
                <p style={{ margin: "0 0 12px" }}>{describeIndeterminada(blocksData.motivo).detail}</p>
                {blocksData.motivo === "horario_ausente" && (
                  <a
                    href={ownerScheduleHttpsRoute(establecimientoId)}
                    className="m02-btn m02-btn-primary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(ownerScheduleHttpsRoute(establecimientoId));
                    }}
                  >
                    Configurar horario semanal
                  </a>
                )}
              </EmptyState>
            </div>
          ) : blocksData?.estadoConfiguracion === "cerrada" ? (
            <div className="m02-glass-card">
              <EmptyState title="Jornada cerrada">
                <p style={{ margin: 0 }}>
                  El establecimiento no tiene bloques configurados para la fecha {blocksData.fecha} según las revisiones
                  aplicables.
                </p>
              </EmptyState>
            </div>
          ) : blocksData ? (
            <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
                {blocksData.bloques.map((b) => {
                  const crossesMidnight = b.inicio.fecha !== b.fin.fecha;
                  return (
                    <article
                      key={b.bloqueId}
                      data-bloque-id={b.bloqueId}
                      className="m02-card"
                      style={{
                        display: "grid",
                        gap: 4,
                        padding: "12px 14px",
                        borderColor: "rgba(124, 58, 237, 0.25)",
                        background: "rgba(237, 233, 254, 0.38)",
                      }}
                    >
                      <strong style={{ color: "#5B21B6", fontSize: "1rem" }}>
                        {b.inicio.hora} – {b.fin.hora}
                      </strong>
                      <span className="m02-hint">
                        {crossesMidnight
                          ? `${b.inicio.fecha} → ${b.fin.fecha} (+1 día)`
                          : `Fecha: ${b.inicio.fecha}`}
                      </span>
                      <span style={{ fontSize: "0.84rem", color: "#0F172A" }}>Bloque configurado (60 min)</span>
                    </article>
                  );
                })}
              </div>

              <div className="m02-alert m02-alert-info" role="note" style={{ margin: 0 }}>
                Esta vista representa los bloques configurados de 60 minutos a partir del horario del establecimiento. No
                indica disponibilidad efectiva, ocupación, reservas ni retenciones.
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
