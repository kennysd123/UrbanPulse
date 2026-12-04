import { useEffect, useMemo, useRef, useState } from "react";
import {
  clearPendingOperation,
  createIdempotencyKey,
  describeCf01Error,
  isUncertainOutcome,
  loadPendingOperation,
  savePendingOperation,
  type PendingIdempotentOp,
} from "../../../shared/api/idempotency";
import { Loading } from "../../../shared/components/States";
import {
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  M02Icon,
  useIdentityIsolation,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  getSpatialConfigurationHttps,
  ownerSpatialHttpsRoute,
  putSpatialConfigurationHttps,
  spatialEntryHttpsRoute,
} from "../api/espacio.https.api";
import { listOwnerResourcesHttps } from "../api/recursos.https.api";
import { SpatialLayoutDiagram } from "../components/SpatialLayoutDiagram";
import {
  isValidCf01Id,
  isValidCivilSecondIso,
  type CF01Asignacion,
  type CF01Espacio,
  type CF01Propuesta,
} from "../types/espacio.https";
import type { M03Recurso } from "../types/recurso.https";

const PENDING_SCOPE = "p18-configuracion-espacial";

function defaultProspectiveLimaIso(): string {
  const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(future);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

export function OwnerSpatialConfigHttpsPage({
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

  const validId = isValidEstablishmentId(establecimientoId);
  const [placeName, setPlaceName] = useState<string>(establecimientoId);
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [espacio, setEspacio] = useState<CF01Espacio | null>(null);
  const [fechaHoraConsulta, setFechaHoraConsulta] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // Draft state for PUT /configuracion-espacial
  const [vigenciaDesde, setVigenciaDesde] = useState<string>(defaultProspectiveLimaIso);
  const [aliasInput, setAliasInput] = useState<string>("");
  const [altasUnidades, setAltasUnidades] = useState<string[]>([]);
  const [draftAssignments, setDraftAssignments] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string>();
  const [saveNotice, setSaveNotice] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  // Idempotent recovery state (503 / timeout / reload)
  const [pendingOp, setPendingOp] = useState<PendingIdempotentOp<CF01Propuesta> | null>(null);
  const [conflictReloadNeeded, setConflictReloadNeeded] = useState(false);

  // Clear state strictly when identity or establishment changes
  useEffect(() => {
    setEspacio(null);
    setResources([]);
    setLoadError(undefined);
    setFormError(undefined);
    setSaveNotice(undefined);
    setAltasUnidades([]);
    setDraftAssignments({});
    setConflictReloadNeeded(false);
    submitLock.current = false;
    setSubmitting(false);

    if (identityKey && validId) {
      setPendingOp(loadPendingOperation<CF01Propuesta>(identityKey, establecimientoId, PENDING_SCOPE));
    } else {
      setPendingOp(null);
    }
  }, [identityKey, establecimientoId, validId]);

  useEffect(() => {
    if (!validId || status === "loading" || status === "anonymous" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setLoadError(undefined);

    const consulta = fechaHoraConsulta.trim() || undefined;
    if (consulta && !isValidCivilSecondIso(consulta)) {
      setLoadError("La fecha y hora de consulta debe tener formato YYYY-MM-DDTHH:mm:ss en America/Lima.");
      setLoading(false);
      return;
    }

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, req.signal),
      listOwnerResourcesHttps(establecimientoId, { limite: 50 }, req.signal),
      getSpatialConfigurationHttps(establecimientoId, consulta, req.signal),
    ])
      .then(([est, resList, esp]) => {
        if (!req.isCurrent()) return;
        setPlaceName(est.nombrePublico);
        setResources(resList.recursos);
        setEspacio(esp);
        const initialMap: Record<string, string[]> = {};
        for (const a of esp.asignaciones) {
          initialMap[a.recursoId] = [...a.unidades];
        }
        setDraftAssignments(initialMap);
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
        setLoadError(info.message);
        setLoading(false);
        req.finish();
      });

    return () => req.finish();
  }, [validId, establecimientoId, status, identityKey, isAuthorized, operationsSuspended, fechaHoraConsulta, reloadTick]);

  const resourceNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of resources) map[r.recursoId] = r.nombre;
    return map;
  }, [resources]);

  const availableUnits = useMemo(() => {
    const existing = espacio?.unidades ?? [];
    return [...existing, ...altasUnidades.filter((a) => !existing.includes(a))];
  }, [espacio, altasUnidades]);

  function addAliasUnit() {
    const trimmed = aliasInput.trim();
    if (!isValidCf01Id(trimmed)) {
      setFormError("El alias de unidad física debe tener 1–64 caracteres alfanuméricos, guion o subrayado.");
      return;
    }
    if (availableUnits.includes(trimmed)) {
      setFormError(`La unidad o alias "${trimmed}" ya existe en la lista.`);
      return;
    }
    setFormError(undefined);
    setAltasUnidades((prev) => [...prev, trimmed]);
    setAliasInput("");
  }

  function toggleUnitAssignment(recursoId: string, unitId: string) {
    setDraftAssignments((prev) => {
      const current = prev[recursoId] ?? [];
      const next = current.includes(unitId)
        ? current.filter((u) => u !== unitId)
        : [...current, unitId];
      return { ...prev, [recursoId]: next };
    });
  }

  function buildCanonicalProposal(): CF01Propuesta | null {
    if (!espacio) return null;
    if (!isValidCivilSecondIso(vigenciaDesde.trim())) {
      setFormError("La vigencia prospectiva debe tener formato YYYY-MM-DDTHH:mm:ss en America/Lima.");
      return null;
    }
    const asignaciones: CF01Asignacion[] = [];
    for (const [recursoId, unidades] of Object.entries(draftAssignments)) {
      if (unidades.length > 0) {
        asignaciones.push({ recursoId, unidades: [...new Set(unidades)] });
      }
    }
    if (asignaciones.length === 0) {
      setFormError("Asigna al menos una unidad física a un recurso antes de guardar.");
      return null;
    }
    return {
      revisionEsperada: espacio.revisionUltima,
      vigenciaDesde: vigenciaDesde.trim(),
      altasUnidades,
      asignaciones,
    };
  }

  async function executePut(proposal: CF01Propuesta, idempotencyKey: string) {
    if (submitLock.current || !identityKey) return;
    submitLock.current = true;
    setSubmitting(true);
    setFormError(undefined);
    setSaveNotice(undefined);
    setConflictReloadNeeded(false);

    try {
      const res = await putSpatialConfigurationHttps(establecimientoId, proposal, idempotencyKey);
      clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
      setPendingOp(null);
      setAltasUnidades([]);
      setSaveNotice(
        `Configuración espacial guardada (revisión ${res.data.revision}, vigente desde ${res.data.vigenteDesde}). Unidades definitivas del servidor: ${res.data.unidades.join(", ")}.`,
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      if (handleAuthError(err, () => true)) return;
      const info = describeCf01Error(err);
      if (isUncertainOutcome(err) || info.uncertain) {
        const pending: PendingIdempotentOp<CF01Propuesta> = {
          idempotencyKey,
          actorKey: identityKey,
          establecimientoId,
          scope: PENDING_SCOPE,
          payload: proposal,
          createdAt: new Date().toISOString(),
          uncertainReason: info.message,
        };
        savePendingOperation(pending);
        setPendingOp(pending);
      } else {
        clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
        setPendingOp(null);
        if (info.requiresReload) {
          setConflictReloadNeeded(true);
        }
      }
      setFormError(info.code ? `[${info.code}] ${info.message}` : info.message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function handleSaveNewProposal() {
    if (pendingOp) {
      setFormError("Existe una operación espacial previa con resultado incierto. Reintenta esa operación o descártala tras reconciliar antes de iniciar otra.");
      return;
    }
    const proposal = buildCanonicalProposal();
    if (!proposal) return;
    const key = createIdempotencyKey();
    void executePut(proposal, key);
  }

  function handleRetryPending() {
    if (!pendingOp) return;
    void executePut(pendingOp.payload, pendingOp.idempotencyKey);
  }

  function handleDiscardPendingAfterReconcile() {
    if (!identityKey) return;
    clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
    setPendingOp(null);
    setFormError(undefined);
    setReloadTick((t) => t + 1);
  }

  if (!validId) {
    return (
      <section className="m02-glass-card">
        <h1>Establecimiento inválido</h1>
        <a
          href={spatialEntryHttpsRoute}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(spatialEntryHttpsRoute);
          }}
        >
          Volver al selector espacial
        </a>
      </section>
    );
  }

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;
  if (status === "anonymous") {
    return (
      <section className="m02-glass-card">
        <h1>Sesión requerida</h1>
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

  return (
    <div className="m02-stack">
      <section className="m02-hero">
        <div className="m02-hero-copy">
          <div className="m02-eyebrow">Configuración espacial · UI-P18</div>
          <h1 className="m02-page-title">{placeName}</h1>
          <p className="m02-page-subtitle">Administra unidades físicas estables, asignaciones simples o compuestas y revisiones prospectivas.</p>
        </div>
        <div className="m02-row">
          <a
            href={ownerSpatialHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              setReloadTick((t) => t + 1);
            }}
          >
            <M02Icon kind="dashboard" size={16} /> Actualizar lectura
          </a>
        </div>
      </section>

      {loading && <Loading text="Cargando configuración espacial…" />}

      {!loading && loadError && (
        <section className="m02-glass-card" role="alert">
          <h2>No pudimos cargar la configuración espacial</h2>
          <p>{loadError}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar consulta
          </button>
        </section>
      )}

      {!loading && espacio && (
        <>
          <section className="m02-glass-card" aria-labelledby="p18-status-title">
            <div className="m02-row-between">
              <h2 id="p18-status-title">Estado de revisión y cobertura</h2>
              <span className={espacio.cobertura === "acreditada" ? "m02-tag" : "m02-tag m02-tag-warn"}>
                Cobertura: {espacio.cobertura}
              </span>
            </div>
            <div className="m02-grid" style={{ marginTop: "12px" }}>
              <div className="m02-card" style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span className="m02-muted">Revisión aplicable ahora / consulta</span>
                <strong>{espacio.revision ?? "Ninguna aún"}</strong>
              </div>
              <div className="m02-card" style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span className="m02-muted">Última revisión registrada</span>
                <strong>{espacio.revisionUltima ?? "Sin revisiones"}</strong>
              </div>
              <div className="m02-card" style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span className="m02-muted">Vigencia actual (America/Lima)</span>
                <strong title={espacio.vigenteDesde ?? undefined}>
                  {espacio.vigenteDesde
                    ? `${new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", dateStyle: "medium", timeStyle: "medium" }).format(new Date(espacio.vigenteDesde))}`
                    : "No aplica todavía"}
                </strong>
              </div>
            </div>

            {espacio.cobertura === "indeterminada" && (
              <div className="m02-note" role="status" style={{ marginTop: "12px" }}>
                <strong>Cobertura indeterminada:</strong> el propietario no puede autoacreditarse desde esta vista. Para guardar o aplicar una nueva propuesta espacial, el operador autorizado debe emitir previamente la acreditación CF01 correspondiente.
              </div>
            )}

            <div className="m02-row" style={{ marginTop: "12px", alignItems: "flex-end", gap: "12px" }}>
              <label style={{ flex: "1 1 240px" }}>
                Consultar revisión aplicable en fechaHora civil (opcional, YYYY-MM-DDTHH:mm:ss)
                <input
                  type="text"
                  value={fechaHoraConsulta}
                  placeholder="2033-01-02T09:00:00"
                  onChange={(e) => setFechaHoraConsulta(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                Consultar instante
              </button>
              {fechaHoraConsulta && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  onClick={() => setFechaHoraConsulta("")}
                >
                  Limpiar instante
                </button>
              )}
            </div>
          </section>

          <SpatialLayoutDiagram
            unidades={availableUnits}
            asignaciones={Object.entries(draftAssignments)
              .filter(([, u]) => u.length > 0)
              .map(([recursoId, unidades]) => ({ recursoId, unidades }))}
            resourceNames={resourceNames}
          />

          {pendingOp && (
            <section className="m02-glass-card" role="alert" style={{ borderColor: "#f59e0b" }}>
              <h2>Operación pendiente de confirmación (resultado incierto)</h2>
              <p>{pendingOp.uncertainReason}</p>
              <p className="m02-muted">
                Idempotency-Key conservada: <code>{pendingOp.idempotencyKey}</code> · Vigencia:{" "}
                <code>{pendingOp.payload.vigenciaDesde}</code>
              </p>
              <div className="m02-row">
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  disabled={submitting}
                  onClick={handleRetryPending}
                >
                  {submitting ? "Reintentando…" : "Reintentar misma operación"}
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={submitting}
                  onClick={handleDiscardPendingAfterReconcile}
                >
                  Reconciliar y recargar estado
                </button>
              </div>
            </section>
          )}

          <section className="m02-glass-card" aria-labelledby="p18-editor-title">
            <h2 id="p18-editor-title">Proponer nueva revisión espacial</h2>
            <p className="m02-muted">
              Revisión esperada para escritura: <strong>{espacio.revisionUltima ?? "null (alta inicial)"}</strong>
            </p>

            <div className="m02-row" style={{ marginTop: "12px", gap: "12px", alignItems: "flex-end" }}>
              <label style={{ flex: "1 1 260px" }}>
                Vigencia prospectiva (America/Lima, YYYY-MM-DDTHH:mm:ss)
                <input
                  type="text"
                  value={vigenciaDesde}
                  onChange={(e) => setVigenciaDesde(e.target.value)}
                />
              </label>
              <label style={{ flex: "1 1 220px" }}>
                Alta de unidad física por alias local
                <input
                  type="text"
                  value={aliasInput}
                  placeholder="ej. unidad_norte"
                  onChange={(e) => setAliasInput(e.target.value)}
                />
              </label>
              <button type="button" className="m02-btn m02-btn-secondary" onClick={addAliasUnit}>
                Añadir alias
              </button>
            </div>

            {altasUnidades.length > 0 && (
              <p className="m02-muted" style={{ marginTop: "8px" }}>
                Altas pendientes (el servidor emitirá IDs opacos estables al guardar):{" "}
                <strong>{altasUnidades.join(", ")}</strong>
              </p>
            )}

            <div style={{ marginTop: "16px" }}>
              <h3>Asignación de unidades por recurso ({resources.length} recurso(s))</h3>
              {resources.length === 0 ? (
                <p className="m02-muted">No hay recursos registrados en este establecimiento.</p>
              ) : (
                <div className="m02-stack">
                  {resources.map((r) => {
                    const assigned = draftAssignments[r.recursoId] ?? [];
                    return (
                      <div key={r.recursoId} className="m02-card">
                        <div className="m02-row-between">
                          <strong>{r.nombre}</strong>
                          <span className="m02-muted">
                            {assigned.length > 1 ? "Compuesto" : assigned.length === 1 ? "Unitario" : "Sin asignar"}
                          </span>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "8px" }}>
                          {availableUnits.map((u) => (
                            <label key={u} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <input
                                type="checkbox"
                                checked={assigned.includes(u)}
                                onChange={() => toggleUnitAssignment(r.recursoId, u)}
                              />
                              <span>{u}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {formError && (
              <div className="m02-note" role="alert" style={{ marginTop: "12px", background: "#fef2f2", color: "#991b1b" }}>
                <p>{formError}</p>
                {conflictReloadNeeded && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    onClick={() => {
                      setConflictReloadNeeded(false);
                      setFormError(undefined);
                      setReloadTick((t) => t + 1);
                    }}
                  >
                    Releer configuración y resolver conflicto
                  </button>
                )}
              </div>
            )}

            {saveNotice && (
              <div className="m02-note" role="status" style={{ marginTop: "12px" }}>
                {saveNotice}
              </div>
            )}

            <div className="m02-row" style={{ marginTop: "16px" }}>
              <button
                type="button"
                className="m02-btn m02-btn-primary"
                disabled={submitting || Boolean(pendingOp) || resources.length === 0 || availableUnits.length === 0}
                onClick={handleSaveNewProposal}
              >
                {submitting ? "Guardando propuesta…" : "Guardar propuesta espacial"}
              </button>
            </div>
          </section>

          <section className="m02-glass-card" aria-labelledby="p18-history-title">
            <h2 id="p18-history-title">Historial de revisiones ({espacio.historial.length})</h2>
            {espacio.historial.length === 0 ? (
              <p className="m02-muted">Aún no existen revisiones espaciales registradas.</p>
            ) : (
              <ul className="m02-stack">
                {espacio.historial.map((h) => (
                  <li key={h.revision} className="m02-card">
                    <strong>Revisión {h.revision}</strong> · Vigente desde (UTC): {h.vigenteDesde}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
