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
import {
  getSpatialConfigurationHttps,
  listOwnerResourcesHttps,
  type CF01Espacio,
  type M03Recurso,
} from "../../recursos";
import { loginRoute } from "../../usuarios";
import {
  createOccupationHttps,
  listOccupationsHttps,
  occupationsEntryHttpsRoute,
  ownerOccupationsHttpsRoute,
  revokeOccupationHttps,
  updateOccupationHttps,
} from "../api/ocupaciones.https.api";
import {
  isValidPeriodo,
  type CF01Alta,
  type CF01ExternoCanal,
  type CF01OcupacionHistorica,
  type CF01OcupacionTipo,
  type CF01RestriccionCategoria,
  type CF01Revision,
  type CF01Revocacion,
  type CF01Ventana,
} from "../types/ocupaciones.https";

const PENDING_SCOPE = "p16-ocupaciones";

type PendingP16Payload =
  | { op: "create"; body: CF01Alta }
  | { op: "patch"; ocupacionId: string; body: CF01Revision }
  | { op: "revoke"; ocupacionId: string; body: CF01Revocacion };

function todayLimaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const CATEGORIAS: { value: CF01RestriccionCategoria; label: string }[] = [
  { value: "mantenimiento", label: "Mantenimiento" },
  { value: "limpieza", label: "Limpieza" },
  { value: "reparacion", label: "Reparación" },
  { value: "cierre_temporal", label: "Cierre temporal" },
  { value: "otra", label: "Otra (requiere motivo)" },
];

const CANALES: { value: CF01ExternoCanal; label: string }[] = [
  { value: "presencial", label: "Presencial" },
  { value: "telefono", label: "Teléfono" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "otro", label: "Otro (requiere motivo)" },
];

export function OwnerOccupationsHttpsPage({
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
  const [placeName, setPlaceName] = useState(establecimientoId);
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [espacio, setEspacio] = useState<CF01Espacio | null>(null);
  const [ventana, setVentana] = useState<CF01Ventana | null>(null);
  const [items, setItems] = useState<CF01OcupacionHistorica[]>([]);

  // Filters & pagination
  const defaultDay = useMemo(todayLimaDate, []);
  const [desde, setDesde] = useState(`${defaultDay}T00:00:00`);
  const [hasta, setHasta] = useState(`${defaultDay}T23:59:59`);
  const [filterRecursoId, setFilterRecursoId] = useState<string>("");
  const [filterTipo, setFilterTipo] = useState<"" | CF01OcupacionTipo>("");
  const [showAllRevisions, setShowAllRevisions] = useState(false);
  const [showMultiCourtView, setShowMultiCourtView] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // Create form state
  const [createTipo, setCreateTipo] = useState<CF01OcupacionTipo>("restriccion");
  const [createRecursoId, setCreateRecursoId] = useState<string>("");
  const [createCategoria, setCreateCategoria] = useState<CF01RestriccionCategoria>("mantenimiento");
  const [createCanal, setCreateCanal] = useState<CF01ExternoCanal>("presencial");
  const [createInicio, setCreateInicio] = useState(`${defaultDay}T09:00:00`);
  const [createFin, setCreateFin] = useState(`${defaultDay}T10:00:00`);
  const [createMotivo, setCreateMotivo] = useState("");

  // Edit / Revoke modal-inline state
  const [editingRow, setEditingRow] = useState<CF01OcupacionHistorica | null>(null);
  const [editInicio, setEditInicio] = useState("");
  const [editFin, setEditFin] = useState("");
  const [editMotivo, setEditMotivo] = useState("");
  const [revokingRow, setRevokingRow] = useState<CF01OcupacionHistorica | null>(null);
  const [revokeMotivo, setRevokeMotivo] = useState("");

  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [conflictReloadNeeded, setConflictReloadNeeded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [pendingOp, setPendingOp] = useState<PendingIdempotentOp<PendingP16Payload> | null>(null);

  useEffect(() => {
    setVentana(null);
    setItems([]);
    setEspacio(null);
    setResources([]);
    setLoadError(undefined);
    setActionError(undefined);
    setActionNotice(undefined);
    setEditingRow(null);
    setRevokingRow(null);
    setConflictReloadNeeded(false);
    submitLock.current = false;
    setSubmitting(false);

    if (identityKey && validId) {
      setPendingOp(loadPendingOperation<PendingP16Payload>(identityKey, establecimientoId, PENDING_SCOPE));
    } else {
      setPendingOp(null);
    }
  }, [identityKey, establecimientoId, validId]);

  useEffect(() => {
    if (!validId || status === "loading" || status === "anonymous" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    if (!isValidPeriodo({ inicio: desde, fin: hasta, zona: "America/Lima" }) || desde >= hasta) {
      setLoadError("El periodo de consulta debe ser un rango válido (inicio anterior al fin) en formato YYYY-MM-DDTHH:mm:ss (America/Lima).");
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setLoadError(undefined);

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, req.signal),
      listOwnerResourcesHttps(establecimientoId, { limite: 50 }, req.signal),
      getSpatialConfigurationHttps(establecimientoId, undefined, req.signal),
      listOccupationsHttps(
        establecimientoId,
        {
          desde,
          hasta,
          recursoId: filterRecursoId || undefined,
          tipo: filterTipo || undefined,
          limite: 25,
        },
        req.signal,
      ),
    ])
      .then(([est, resList, esp, win]) => {
        if (!req.isCurrent()) return;
        setPlaceName(est.nombrePublico);
        setResources(resList.recursos);
        setEspacio(esp);
        setVentana(win);
        setItems(win.ocupaciones);
        setCreateRecursoId((prev) => prev || resList.recursos[0]?.recursoId || "");
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) {
          setLoading(false);
          return;
        }
        setLoadError(describeCf01Error(err).message);
        setLoading(false);
      });

    return () => req.finish();
  }, [validId, establecimientoId, status, identityKey, isAuthorized, operationsSuspended, desde, hasta, filterRecursoId, filterTipo, reloadTick]);

  async function handleLoadMore() {
    if (!ventana?.cursorSiguiente || loadingMore) return;
    const req = beginRequest();
    setLoadingMore(true);
    try {
      const nextWin = await listOccupationsHttps(
        establecimientoId,
        {
          desde,
          hasta,
          recursoId: filterRecursoId || undefined,
          tipo: filterTipo || undefined,
          cursor: ventana.cursorSiguiente,
          limite: 25,
        },
        req.signal,
      );
      if (!req.isCurrent()) return;
      setVentana(nextWin);
      setItems((prev) => [...prev, ...nextWin.ocupaciones]);
    } catch (err) {
      if (!req.isCurrent()) return;
      if (!handleAuthError(err, req.isCurrent)) {
        setActionError(describeCf01Error(err).message);
      }
    } finally {
      req.finish();
      setLoadingMore(false);
    }
  }

  const resourceNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of resources) map[r.recursoId] = r.nombre;
    return map;
  }, [resources]);

  const visibleItems = useMemo(
    () => (showAllRevisions ? items : items.filter((i) => i.esRevisionActual)),
    [items, showAllRevisions],
  );

  async function runMutation(payload: PendingP16Payload, key: string) {
    if (submitLock.current || !identityKey) return;
    submitLock.current = true;
    setSubmitting(true);
    setActionError(undefined);
    setActionNotice(undefined);
    setConflictReloadNeeded(false);

    try {
      if (payload.op === "create") {
        const created = await createOccupationHttps(establecimientoId, payload.body, key);
        setActionNotice(`Registro creado (${created.ocupacionId}, revisión ${created.revision}).`);
      } else if (payload.op === "patch") {
        const updated = await updateOccupationHttps(establecimientoId, payload.ocupacionId, payload.body, key);
        setActionNotice(`Corrección guardada (${updated.ocupacionId}, revisión ${updated.revision}).`);
        setEditingRow(null);
      } else {
        const revoked = await revokeOccupationHttps(establecimientoId, payload.ocupacionId, payload.body, key);
        setActionNotice(`Ocupación revocada (${revoked.ocupacionId}, revisión ${revoked.revision}).`);
        setRevokingRow(null);
      }
      clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
      setPendingOp(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      if (handleAuthError(err, () => true)) return;
      const info = describeCf01Error(err);
      if (isUncertainOutcome(err) || info.uncertain) {
        const pending: PendingIdempotentOp<PendingP16Payload> = {
          idempotencyKey: key,
          actorKey: identityKey,
          establecimientoId,
          scope: PENDING_SCOPE,
          payload,
          createdAt: new Date().toISOString(),
          uncertainReason: info.message,
        };
        savePendingOperation(pending);
        setPendingOp(pending);
      } else {
        clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
        setPendingOp(null);
        if (info.requiresReload) setConflictReloadNeeded(true);
      }
      setActionError(info.code ? `[${info.code}] ${info.message}` : info.message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function handleCreate() {
    if (pendingOp) {
      setActionError("Existe una operación pendiente con resultado incierto. Reinténtala o reconcilia antes de iniciar otra.");
      return;
    }
    const revEsp = espacio?.revisionUltima ?? espacio?.revision;
    if (!revEsp) {
      setActionError("No existe una revisión espacial registrada (revisionEspacialEsperada). Configura primero el espacio en UI-P18.");
      return;
    }
    const periodo = { inicio: createInicio.trim(), fin: createFin.trim(), zona: "America/Lima" as const };
    if (!isValidPeriodo(periodo) || periodo.inicio >= periodo.fin) {
      setActionError("Periodo inválido: usa formato YYYY-MM-DDTHH:mm:ss en America/Lima con inicio < fin.");
      return;
    }
    const motivo = createMotivo.trim();
    if ((createTipo === "restriccion" && createCategoria === "otra" && !motivo) ||
        (createTipo === "compromiso_externo" && createCanal === "otro" && !motivo)) {
      setActionError("Debes indicar el motivo operativo cuando selecciones categoría 'otra' o canal 'otro'.");
      return;
    }

    const body: CF01Alta = createTipo === "restriccion"
      ? {
          tipo: "restriccion",
          categoria: createCategoria,
          recursoId: createRecursoId,
          periodo,
          revisionEspacialEsperada: revEsp,
          ...(motivo ? { motivo } : {}),
        }
      : {
          tipo: "compromiso_externo",
          canal: createCanal,
          recursoId: createRecursoId,
          periodo,
          revisionEspacialEsperada: revEsp,
          ...(motivo ? { motivo } : {}),
        };

    void runMutation({ op: "create", body }, createIdempotencyKey());
  }

  function handlePatch() {
    if (!editingRow || pendingOp) return;
    const revEsp = espacio?.revisionUltima ?? espacio?.revision ?? editingRow.revisionEspacial;
    const periodo = { inicio: editInicio.trim(), fin: editFin.trim(), zona: "America/Lima" as const };
    const motivo = editMotivo.trim();
    if (!isValidPeriodo(periodo) || periodo.inicio >= periodo.fin || !motivo) {
      setActionError("La corrección prospectiva requiere periodo válido (America/Lima, inicio < fin) y motivo operativo.");
      return;
    }
    const body: CF01Revision = editingRow.tipo === "restriccion"
      ? {
          revisionEsperada: editingRow.revision,
          recursoId: editingRow.recursoId,
          periodo,
          revisionEspacialEsperada: revEsp,
          categoria: editingRow.categoria ?? "mantenimiento",
          motivo,
        }
      : {
          revisionEsperada: editingRow.revision,
          recursoId: editingRow.recursoId,
          periodo,
          revisionEspacialEsperada: revEsp,
          canal: editingRow.canal ?? "presencial",
          motivo,
        };
    void runMutation({ op: "patch", ocupacionId: editingRow.ocupacionId, body }, createIdempotencyKey());
  }

  function handleRevoke() {
    if (!revokingRow || pendingOp) return;
    const motivo = revokeMotivo.trim();
    if (!motivo) {
      setActionError("La revocación requiere un motivo operativo.");
      return;
    }
    void runMutation(
      { op: "revoke", ocupacionId: revokingRow.ocupacionId, body: { revisionEsperada: revokingRow.revision, motivo } },
      createIdempotencyKey(),
    );
  }

  if (!validId) {
    return (
      <section className="m02-glass-card">
        <h1>Establecimiento inválido</h1>
        <a
          href={occupationsEntryHttpsRoute}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(occupationsEntryHttpsRoute);
          }}
        >
          Volver al selector de agenda operativa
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
          <div className="m02-eyebrow">Agenda operativa · UI-P16</div>
          <h1 className="m02-page-title">{placeName}</h1>
          <p className="m02-page-subtitle">Gestiona restricciones operativas y compromisos externos en America/Lima con precisión de segundos.</p>
        </div>
        <div className="m02-row">
          <a
            href={ownerOccupationsHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              setReloadTick((t) => t + 1);
            }}
          >
            <M02Icon kind="dashboard" size={16} /> Actualizar agenda
          </a>
        </div>
      </section>

      <section className="m02-glass-card" aria-label="Filtros de consulta">
        <h2>Consulta por periodo y filtros</h2>
        <div className="m02-row" style={{ gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={{ flex: "1 1 200px" }}>
            Desde (America/Lima)
            <input type="text" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label style={{ flex: "1 1 200px" }}>
            Hasta (America/Lima)
            <input type="text" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <label style={{ flex: "1 1 180px" }}>
            Recurso
            <select value={filterRecursoId} onChange={(e) => setFilterRecursoId(e.target.value)}>
              <option value="">Todos los recursos</option>
              {resources.map((r) => (
                <option key={r.recursoId} value={r.recursoId}>{r.nombre}</option>
              ))}
            </select>
          </label>
          <label style={{ flex: "1 1 160px" }}>
            Tipo
            <select value={filterTipo} onChange={(e) => setFilterTipo(e.target.value as "" | CF01OcupacionTipo)}>
              <option value="">Todos</option>
              <option value="restriccion">Restricción operativa</option>
              <option value="compromiso_externo">Compromiso externo</option>
            </select>
          </label>
        </div>
        <div className="m02-row" style={{ marginTop: "10px", gap: "16px", flexWrap: "wrap" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <input type="checkbox" style={{ width: "auto" }} checked={showAllRevisions} onChange={(e) => setShowAllRevisions(e.target.checked)} />
            <span>Mostrar historial de revisiones anteriores</span>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <input type="checkbox" style={{ width: "auto" }} checked={showMultiCourtView} onChange={(e) => setShowMultiCourtView(e.target.checked)} />
            <span>Vista multicancha (solo datos reales)</span>
          </label>
        </div>
      </section>

      {loading && <Loading text="Consultando agenda operativa…" />}
      {!loading && loadError && (
        <section className="m02-glass-card" role="alert">
          <p>{loadError}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </section>
      )}

      {!loading && !loadError && ventana && (
        <>
          <section className="m02-glass-card">
            <div className="m02-row-between">
              <h2>Estado de cobertura y registros ({visibleItems.length})</h2>
              <span className={ventana.cobertura === "acreditada" ? "m02-tag" : "m02-tag m02-tag-warn"}>
                Cobertura: {ventana.cobertura}
              </span>
            </div>
            <p className="m02-note" style={{ marginTop: "8px" }}>
              Los compromisos externos pertenecen a la agenda privada del propietario y{" "}
              <strong>no constituyen reservas confirmadas de UrbanPulse</strong>. Una lista vacía no acredita disponibilidad libre.
            </p>
            {ventana.cobertura === "indeterminada" && (
              <p className="m02-note" role="status" style={{ background: "#fffbeb", color: "#92400e" }}>
                Cobertura indeterminada: el establecimiento no cuenta con acreditación operativa vigente para emitir nuevas escrituras ni afirmar incompatibilidades entre recursos.
              </p>
            )}

            {visibleItems.length === 0 ? (
              <p className="m02-muted">No hay ocupaciones registradas en este periodo (esto no implica disponibilidad libre).</p>
            ) : (
              <div className="m02-stack" style={{ marginTop: "12px" }}>
                {visibleItems.map((o) => (
                  <article key={`${o.ocupacionId}-${o.revision}`} className="m02-card">
                    <div className="m02-row-between">
                      <div>
                        <strong>{resourceNames[o.recursoId] ?? o.recursoId}</strong> ·{" "}
                        <span>{o.tipo === "restriccion" ? `Restricción (${o.categoria})` : `Compromiso externo (${o.canal})`}</span>
                      </div>
                      <div className="m02-row" style={{ gap: "6px" }}>
                        <span className="m02-tag">{o.estado}</span>
                        <span className="m02-tag">Rev. {o.revision}</span>
                        {o.esRevisionActual ? (
                          <span className="m02-tag">Actual</span>
                        ) : (
                          <span className="m02-tag">Histórica</span>
                        )}
                      </div>
                    </div>
                    <p className="m02-muted" style={{ marginTop: "6px" }}>
                      {o.periodo.inicio} – {o.periodo.fin} ({o.periodo.zona}) · Espacial rev. {o.revisionEspacial} · Efectiva en: {o.efectivaEn}
                    </p>
                    {o.motivo && <p>Motivo: {o.motivo}</p>}
                    {o.esRevisionActual && o.estado === "vigente" && (
                      <div className="m02-row" style={{ marginTop: "8px" }}>
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary"
                          onClick={() => {
                            setRevokingRow(null);
                            setEditingRow(o);
                            setEditInicio(o.periodo.inicio);
                            setEditFin(o.periodo.fin);
                            setEditMotivo(o.motivo ?? "");
                          }}
                        >
                          Corregir (PATCH)
                        </button>
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary"
                          onClick={() => {
                            setEditingRow(null);
                            setRevokingRow(o);
                            setRevokeMotivo("");
                          }}
                        >
                          Revocar
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {ventana.cursorSiguiente && (
              <div style={{ marginTop: "12px" }}>
                <button type="button" className="m02-btn m02-btn-secondary" disabled={loadingMore} onClick={handleLoadMore}>
                  {loadingMore ? "Cargando más…" : "Cargar más registros"}
                </button>
              </div>
            )}
          </section>

          {showMultiCourtView && (
            <section className="m02-glass-card" aria-labelledby="multicourt-title">
              <h2 id="multicourt-title">Vista multicancha (datos reales)</h2>
              {!espacio || espacio.cobertura !== "acreditada" || espacio.revision === null ? (
                <p className="m02-muted">
                  Vista multicancha sin inferencias de compatibilidad: cobertura espacial{" "}
                  <strong>{espacio?.cobertura ?? "indeterminada"}</strong> o sin revisión espacial aplicable.
                </p>
              ) : (
                <div className="m02-grid" style={{ marginTop: "10px" }}>
                  {espacio.asignaciones.map((a) => {
                    const activeForCourt = items.filter(
                      (o) => o.esRevisionActual && o.estado === "vigente" && o.recursoId === a.recursoId,
                    );
                    return (
                      <article key={a.recursoId} className="m02-card">
                        <strong>{resourceNames[a.recursoId] ?? a.recursoId}</strong>
                        <p className="m02-muted">Unidades: {a.unidades.join(", ")}</p>
                        <p className="m02-muted">Ocupaciones vigentes en ventana: {activeForCourt.length}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {pendingOp && (
            <section className="m02-glass-card" role="alert" style={{ borderColor: "#f59e0b" }}>
              <h2>Operación pendiente de confirmación (resultado incierto)</h2>
              <p>{pendingOp.uncertainReason}</p>
              <p className="m02-muted">Idempotency-Key conservada: <code>{pendingOp.idempotencyKey}</code></p>
              <div className="m02-row">
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  disabled={submitting}
                  onClick={() => void runMutation(pendingOp.payload, pendingOp.idempotencyKey)}
                >
                  {submitting ? "Reintentando…" : "Reintentar misma operación"}
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={submitting}
                  onClick={() => {
                    if (identityKey) clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
                    setPendingOp(null);
                    setActionError(undefined);
                    setReloadTick((t) => t + 1);
                  }}
                >
                  Reconciliar y recargar
                </button>
              </div>
            </section>
          )}

          {editingRow && (
            <section className="m02-glass-card" aria-label="Corregir ocupación">
              <h2>Corregir ocupación {editingRow.ocupacionId} (rev. esperada {editingRow.revision})</h2>
              <div className="m02-row" style={{ gap: "12px", flexWrap: "wrap" }}>
                <label style={{ flex: "1 1 200px" }}>
                  Nuevo inicio (America/Lima)
                  <input type="text" value={editInicio} onChange={(e) => setEditInicio(e.target.value)} />
                </label>
                <label style={{ flex: "1 1 200px" }}>
                  Nuevo fin (America/Lima)
                  <input type="text" value={editFin} onChange={(e) => setEditFin(e.target.value)} />
                </label>
                <label style={{ flex: "1 1 240px" }}>
                  Motivo de corrección (obligatorio)
                  <input type="text" value={editMotivo} onChange={(e) => setEditMotivo(e.target.value)} />
                </label>
              </div>
              <div className="m02-row" style={{ marginTop: "12px" }}>
                <button type="button" className="m02-btn m02-btn-primary" disabled={submitting || Boolean(pendingOp)} onClick={handlePatch}>
                  Guardar corrección
                </button>
                <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setEditingRow(null)}>
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {revokingRow && (
            <section className="m02-glass-card" aria-label="Revocar ocupación">
              <h2>Revocar ocupación {revokingRow.ocupacionId} (rev. esperada {revokingRow.revision})</h2>
              <label>
                Motivo de revocación (obligatorio)
                <input type="text" value={revokeMotivo} onChange={(e) => setRevokeMotivo(e.target.value)} />
              </label>
              <div className="m02-row" style={{ marginTop: "12px" }}>
                <button type="button" className="m02-btn m02-btn-primary" disabled={submitting || Boolean(pendingOp)} onClick={handleRevoke}>
                  Confirmar revocación
                </button>
                <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setRevokingRow(null)}>
                  Cancelar
                </button>
              </div>
            </section>
          )}

          <section className="m02-glass-card" aria-labelledby="p16-create-title">
            <h2 id="p16-create-title">Registrar restricción operativa o compromiso externo</h2>
            <div className="m02-row" style={{ gap: "12px", flexWrap: "wrap" }}>
              <label style={{ flex: "1 1 180px" }}>
                Tipo
                <select value={createTipo} onChange={(e) => setCreateTipo(e.target.value as CF01OcupacionTipo)}>
                  <option value="restriccion">Restricción operativa</option>
                  <option value="compromiso_externo">Compromiso externo</option>
                </select>
              </label>
              <label style={{ flex: "1 1 180px" }}>
                Recurso
                <select value={createRecursoId} onChange={(e) => setCreateRecursoId(e.target.value)}>
                  {resources.map((r) => (
                    <option key={r.recursoId} value={r.recursoId}>{r.nombre}</option>
                  ))}
                </select>
              </label>
              {createTipo === "restriccion" ? (
                <label style={{ flex: "1 1 180px" }}>
                  Categoría
                  <select value={createCategoria} onChange={(e) => setCreateCategoria(e.target.value as CF01RestriccionCategoria)}>
                    {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </label>
              ) : (
                <label style={{ flex: "1 1 180px" }}>
                  Canal
                  <select value={createCanal} onChange={(e) => setCreateCanal(e.target.value as CF01ExternoCanal)}>
                    {CANALES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </label>
              )}
              <label style={{ flex: "1 1 200px" }}>
                Inicio (YYYY-MM-DDTHH:mm:ss)
                <input type="text" value={createInicio} onChange={(e) => setCreateInicio(e.target.value)} />
              </label>
              <label style={{ flex: "1 1 200px" }}>
                Fin (YYYY-MM-DDTHH:mm:ss)
                <input type="text" value={createFin} onChange={(e) => setCreateFin(e.target.value)} />
              </label>
              <label style={{ flex: "1 1 240px" }}>
                Motivo operativo (sin datos de terceros)
                <input type="text" value={createMotivo} onChange={(e) => setCreateMotivo(e.target.value)} />
              </label>
            </div>

            {actionError && (
              <div className="m02-note" role="alert" style={{ marginTop: "12px", background: "#fef2f2", color: "#991b1b" }}>
                <p>{actionError}</p>
                {conflictReloadNeeded && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    onClick={() => {
                      setConflictReloadNeeded(false);
                      setActionError(undefined);
                      setReloadTick((t) => t + 1);
                    }}
                  >
                    Releer agenda y resolver conflicto
                  </button>
                )}
              </div>
            )}
            {actionNotice && (
              <div className="m02-note" role="status" style={{ marginTop: "12px" }}>{actionNotice}</div>
            )}

            <div style={{ marginTop: "14px" }}>
              <button
                type="button"
                className="m02-btn m02-btn-primary"
                disabled={submitting || Boolean(pendingOp) || !createRecursoId}
                onClick={handleCreate}
              >
                {submitting ? "Registrando…" : "Registrar en agenda operativa"}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
