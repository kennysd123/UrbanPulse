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
import { Cf01Icon, CivilDateTimePicker } from "../../../shared/components/Cf01Ui";
import "../../../shared/components/cf01.css";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora, formatearHora } from "../../../shared/format/fechaHora";
import { formatLimaDateLabel } from "../../../shared/utils/civilDateTime";
import {
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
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
import {
  buildTimelineTicks,
  describeOccupationVisual,
  projectOccupationsToTimeline,
} from "../utils/timelineLayout";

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

function addCivilDays(dateStr: string, delta: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayLimaDate();
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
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

  // Edit / Revoke inline state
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
  const createFormRef = useRef<HTMLElement>(null);
  const [pendingOp, setPendingOp] = useState<PendingIdempotentOp<PendingP16Payload> | null>(null);

  function shiftConsultedDay(delta: number) {
    const baseDay = desde.slice(0, 10);
    const nextDay = addCivilDays(baseDay, delta);
    setDesde(`${nextDay}T00:00:00`);
    setHasta(`${nextDay}T23:59:59`);
  }

  function resetConsultedToday() {
    const today = todayLimaDate();
    setDesde(`${today}T00:00:00`);
    setHasta(`${today}T23:59:59`);
  }

  function handleSelectHourSlot(recursoId: string, hour: number) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(desde.slice(0, 10)) ? desde.slice(0, 10) : defaultDay;
    const hh = String(hour).padStart(2, "0");
    const nextHour = hour + 1;
    const endDay = nextHour >= 24 ? addCivilDays(day, 1) : day;
    const endHh = String(nextHour % 24).padStart(2, "0");
    setCreateRecursoId(recursoId);
    setCreateInicio(`${day}T${hh}:00:00`);
    setCreateFin(`${endDay}T${endHh}:00:00`);
    setActionError(undefined);
    setActionNotice(
      `Horario ${formatearHora(`${hh}:00`)} – ${formatearHora(`${endHh}:00`)} preseleccionado para ${resourceNames[recursoId] ?? "el recurso"}. Revisa los datos y confirma el registro.`,
    );
    createFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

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

  const timelineTicks = useMemo(
    () => buildTimelineTicks(desde, hasta),
    [desde, hasta],
  );

  const timelineBlocks = useMemo(
    () => projectOccupationsToTimeline(visibleItems, desde, hasta),
    [visibleItems, desde, hasta],
  );

  const laneResources = useMemo(() => {
    if (filterRecursoId) {
      return resources.filter((r) => r.recursoId === filterRecursoId);
    }
    if (showMultiCourtView && resources.length > 0) {
      return resources;
    }
    const idsInItems = [...new Set(visibleItems.map((i) => i.recursoId))];
    if (idsInItems.length > 0) {
      return idsInItems.map((id) => ({
        recursoId: id,
        nombre: resourceNames[id] ?? id,
      }));
    }
    return resources.slice(0, 1);
  }, [filterRecursoId, showMultiCourtView, resources, visibleItems, resourceNames]);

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
      setActionError("Ingresa una fecha y hora de inicio anterior a la de fin.");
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
      setActionError("La corrección requiere un periodo válido (inicio anterior al fin) y motivo.");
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

  const consultedRangeLabel =
    desde.slice(0, 10) === hasta.slice(0, 10)
      ? formatLimaDateLabel(desde)
      : `${formatLimaDateLabel(desde)} – ${formatLimaDateLabel(hasta)}`;

  return (
    <div className="cf01-page">
      <header className="cf01-page-header">
        <div>
          <div className="m02-eyebrow">Agenda operativa · UI-P16</div>
          <h1 className="m02-page-title">{placeName}</h1>
          <p className="m02-page-subtitle">
            Administra bloqueos de horario y compromisos externos de tus canchas.
          </p>
        </div>
        <div className="cf01-header-actions">
          <a
            href={ownerOccupationsHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              setReloadTick((t) => t + 1);
            }}
          >
            <Cf01Icon kind="refresh" size={16} />
            <span>Actualizar agenda</span>
          </a>
        </div>
      </header>

      {ventana && (
        <section className="cf01-status-strip" aria-label="Resumen de agenda consultada">
          <div className="cf01-status-cell">
            <span className="cf01-status-icon" aria-hidden="true">
              <Cf01Icon kind="coverage" size={18} />
            </span>
            <div>
              <span className="cf01-status-label">Cobertura</span>
              <div className="cf01-status-value">
                <span className={ventana.cobertura === "acreditada" ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                  {ventana.cobertura}
                </span>
              </div>
            </div>
          </div>

          <div className="cf01-status-cell">
            <span className="cf01-status-icon" aria-hidden="true">
              <Cf01Icon kind="calendar" size={18} />
            </span>
            <div>
              <span className="cf01-status-label">Periodo consultado</span>
              <strong className="cf01-status-value" title={`${desde} – ${hasta}`}>{consultedRangeLabel}</strong>
            </div>
          </div>

          <div className="cf01-status-cell">
            <span className="cf01-status-icon" aria-hidden="true">
              <Cf01Icon kind="space" size={18} />
            </span>
            <div>
              <span className="cf01-status-label">Registros visibles</span>
              <strong className="cf01-status-value">{visibleItems.length}</strong>
            </div>
          </div>
        </section>
      )}

      {ventana?.cobertura === "indeterminada" && (
        <div className="cf01-alert is-warn" role="status">
          <Cf01Icon kind="info" size={18} />
          <div>
            <strong>Cobertura indeterminada en este periodo:</strong> no hay una declaración tuya sobre compromisos externos vigente para todo el periodo, o falta la validación técnica del operador. Registra o renueva tu declaración en Configuración de canchas. Mientras tanto, no se admiten registros fuera del periodo cubierto ni se afirman incompatibilidades entre canchas.
          </div>
        </div>
      )}

      <div className="cf01-two-col cf01-two-col-agenda">
        <div className="cf01-col-main">
          <section className="m02-glass-card cf01-card" aria-labelledby="p16-timeline-title">
            <div className="cf01-card-header">
              <div className="cf01-card-title-group">
                <span className="cf01-card-icon" aria-hidden="true">
                  <Cf01Icon kind="calendar" size={20} />
                </span>
                <div>
                  <h2 id="p16-timeline-title" className="cf01-card-title">Agenda operativa</h2>
                  <p className="cf01-card-subtitle">
                    Visualiza las ocupaciones reales dentro de la ventana consultada.
                  </p>
                </div>
              </div>
              <div className="cf01-date-nav" role="group" aria-label="Navegación por fechas">
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary cf01-btn-sm"
                  onClick={() => shiftConsultedDay(-1)}
                >
                  ← Día anterior
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary cf01-btn-sm"
                  onClick={resetConsultedToday}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary cf01-btn-sm"
                  onClick={() => shiftConsultedDay(1)}
                >
                  Día siguiente →
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-primary cf01-btn-sm"
                  onClick={() => setReloadTick((t) => t + 1)}
                >
                  <Cf01Icon kind="refresh" size={15} />
                  <span>Actualizar agenda</span>
                </button>
              </div>
            </div>

            <div className="cf01-filter-grid" aria-label="Filtros de consulta">
              <CivilDateTimePicker
                label="Desde"
                value={desde}
                onChange={setDesde}
                idPrefix="p16-desde"
              />
              <CivilDateTimePicker
                label="Hasta"
                value={hasta}
                onChange={setHasta}
                idPrefix="p16-hasta"
              />
              <label>
                Recurso
                <select value={filterRecursoId} onChange={(e) => setFilterRecursoId(e.target.value)}>
                  <option value="">Todos los recursos</option>
                  {resources.map((r) => (
                    <option key={r.recursoId} value={r.recursoId}>{r.nombre}</option>
                  ))}
                </select>
              </label>
              <label>
                Tipo
                <select value={filterTipo} onChange={(e) => setFilterTipo(e.target.value as "" | CF01OcupacionTipo)}>
                  <option value="">Todos los tipos</option>
                  <option value="restriccion">Restricción operativa</option>
                  <option value="compromiso_externo">Alquiler fuera de UrbanPulse</option>
                </select>
              </label>
            </div>

            <div className="cf01-filter-toggles">
              <label className="cf01-inline-check">
                <input
                  type="checkbox"
                  checked={showAllRevisions}
                  onChange={(e) => setShowAllRevisions(e.target.checked)}
                />
                <span>Mostrar historial de revisiones anteriores</span>
              </label>
              <label className="cf01-inline-check">
                <input
                  type="checkbox"
                  checked={showMultiCourtView}
                  onChange={(e) => setShowMultiCourtView(e.target.checked)}
                />
                <span>Vista multirrecurso (solo datos reales)</span>
              </label>
            </div>

            {loading && <Loading text="Consultando agenda operativa…" />}

            {!loading && loadError && (
              <div className="cf01-alert is-error" role="alert">
                <div>
                  <p>{loadError}</p>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    style={{ marginTop: "8px" }}
                    onClick={() => setReloadTick((t) => t + 1)}
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            )}

            {!loading && !loadError && ventana && (
              <>
                {visibleItems.length === 0 && (
                  <div className="cf01-empty-box" role="status">
                    <p>No hay ocupaciones registradas en este periodo.</p>
                    <p className="m02-muted">
                      Las celdas vacías no implican disponibilidad confirmada. Haz clic en cualquier hora del calendario para preparar un registro.
                    </p>
                  </div>
                )}

                <div className="cf01-timeline-scroll">
                  <div className="cf01-timeline-board" role="region" aria-label="Calendario operativo proporcional">
                    <div className="cf01-timeline-axis" aria-hidden="true">
                      {timelineTicks.map((t) => (
                        <div key={t.label} className="cf01-timeline-tick" style={{ top: `${t.pct}%` }}>
                          <span>{/^\d{2}:\d{2}$/.test(t.label) ? formatearHora(t.label) : t.label}</span>
                        </div>
                      ))}
                    </div>

                    <div
                      className="cf01-timeline-lanes"
                      style={{ gridTemplateColumns: `repeat(${Math.max(1, laneResources.length)}, minmax(150px, 1fr))` }}
                    >
                      {laneResources.map((res) => {
                        const laneBlocks = timelineBlocks.filter((b) =>
                          laneResources.length === 1 ? true : b.ocupacion.recursoId === res.recursoId,
                        );
                        return (
                          <div key={res.recursoId} className="cf01-timeline-lane">
                            <div className="cf01-lane-header">
                              <Cf01Icon kind="space" size={16} />
                              <span>{res.nombre}</span>
                            </div>
                            <div className="cf01-lane-track">
                              <div className="cf01-lane-slots" role="group" aria-label={`Horas seleccionables para ${res.nombre}`}>
                                {Array.from({ length: 24 }, (_, hour) => {
                                  const hh = String(hour).padStart(2, "0");
                                  return (
                                    <button
                                      key={hour}
                                      type="button"
                                      className="cf01-hour-slot"
                                      aria-label={`Seleccionar ${formatearHora(`${hh}:00`)} en ${res.nombre}`}
                                      onClick={() => handleSelectHourSlot(res.recursoId, hour)}
                                    >
                                      + {formatearHora(`${hh}:00`)}
                                    </button>
                                  );
                                })}
                              </div>
                              {laneBlocks.map((b) => {
                                const o = b.ocupacion;
                                const timeRange = `${o.periodo.inicio.slice(11)} – ${o.periodo.fin.slice(11)}`;
                                return (
                                  <div
                                    key={`${o.ocupacionId}-${o.revision}`}
                                    className={`cf01-timeline-block ${b.toneClass}${o.estado === "revocada" ? " is-revoked" : ""}`}
                                    style={{ top: `${b.topPct}%`, height: `${b.heightPct}%` }}
                                    title={`${b.categoryLabel} · ${resourceNames[o.recursoId] ?? o.recursoId} · ${o.periodo.inicio} – ${o.periodo.fin} (${o.periodo.zona})`}
                                  >
                                    <span className="cf01-block-icon" aria-hidden="true">
                                      <Cf01Icon kind={b.icon} size={15} />
                                    </span>
                                    <div className="cf01-block-body">
                                      <strong>{b.categoryLabel}</strong>
                                      <span>
                                        {timeRange}
                                        {b.crossesMidnight ? " (cruza medianoche)" : ""}
                                        {(b.clippedStart || b.clippedEnd) ? " · recortado" : ""}
                                      </span>
                                      {laneResources.length === 1 && resources.length > 1 && (
                                        <small>{resourceNames[o.recursoId] ?? o.recursoId}</small>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="cf01-legend-bar" aria-label="Leyenda de categorías y advertencia">
                  <div className="cf01-alert is-info">
                    <Cf01Icon kind="info" size={18} />
                    <div>
                      Los compromisos externos pertenecen a la agenda privada del propietario y{" "}
                      <strong>no constituyen reservas confirmadas de UrbanPulse</strong>. Los espacios vacíos{" "}
                      <strong>no acreditan disponibilidad libre</strong>.
                    </div>
                  </div>
                  <ul className="cf01-legend-list">
                    <li className="cf01-legend-item is-mantenimiento">
                      <Cf01Icon kind="maintenance" size={14} />
                      <span>Mantenimiento</span>
                    </li>
                    <li className="cf01-legend-item is-compromiso">
                      <Cf01Icon kind="commitment" size={14} />
                      <span>Alquiler fuera de UrbanPulse</span>
                    </li>
                    <li className="cf01-legend-item is-limpieza">
                      <Cf01Icon kind="cleaning" size={14} />
                      <span>Limpieza</span>
                    </li>
                    <li className="cf01-legend-item is-reparacion">
                      <Cf01Icon kind="repair" size={14} />
                      <span>Reparación</span>
                    </li>
                    <li className="cf01-legend-item is-cierre">
                      <Cf01Icon kind="closure" size={14} />
                      <span>Cierre temporal</span>
                    </li>
                    <li className="cf01-legend-item is-otra">
                      <Cf01Icon kind="other" size={14} />
                      <span>Otra</span>
                    </li>
                  </ul>
                </div>

                {showMultiCourtView && (
                  <section className="cf01-subpanel" aria-labelledby="multicourt-title">
                    <h3 id="multicourt-title" className="cf01-subhead">Resumen multirrecurso (datos reales)</h3>
                    {!espacio || espacio.cobertura !== "acreditada" || espacio.revision === null ? (
                      <p className="m02-muted">
                        Vista multirrecurso sin inferencias de compatibilidad: cobertura espacial{" "}
                        <strong>{espacio?.cobertura ?? "indeterminada"}</strong> o sin revisión espacial aplicable.
                      </p>
                    ) : (
                      <div className="cf01-multicourt-grid">
                        {espacio.asignaciones.map((a) => {
                          const activeForCourt = items.filter(
                            (o) => o.esRevisionActual && o.estado === "vigente" && o.recursoId === a.recursoId,
                          );
                          return (
                            <article key={a.recursoId} className="cf01-assignment-card">
                              <strong>{resourceNames[a.recursoId] ?? a.recursoId}</strong>
                              <p className="m02-muted">Unidades: {a.unidades.length}</p>
                              <p className="m02-muted">Ocupaciones vigentes en ventana: {activeForCourt.length}</p>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {visibleItems.length > 0 && (
                  <section className="cf01-subpanel" aria-labelledby="p16-accessible-list-title">
                    <h3 id="p16-accessible-list-title" className="cf01-subhead">
                      Lista accesible de registros ({visibleItems.length})
                    </h3>
                    <div className="cf01-list-stack">
                      {visibleItems.map((o) => {
                        const vis = describeOccupationVisual(o);
                        return (
                          <article key={`${o.ocupacionId}-${o.revision}`} className="cf01-list-item">
                            <div className="cf01-list-head">
                              <div className="cf01-list-title">
                                <span className={`cf01-dot ${vis.toneClass}`} aria-hidden="true">
                                  <Cf01Icon kind={vis.icon} size={14} />
                                </span>
                                <strong>{resourceNames[o.recursoId] ?? o.recursoId}</strong>
                                <span>
                                  {o.tipo === "restriccion" ? `Restricción (${vis.categoryLabel})` : `Compromiso externo (${o.canal})`}
                                </span>
                              </div>
                              <div className="cf01-list-badges">
                                <span className={o.estado === "vigente" ? "cf01-badge is-ok" : "cf01-badge is-neutral"}>
                                  {o.estado}
                                </span>
                                <span className="cf01-badge is-neutral">Rev. {o.revision}</span>
                                <span className="cf01-badge is-neutral">{o.esRevisionActual ? "Actual" : "Histórica"}</span>
                              </div>
                            </div>
                            <p className="m02-muted">
                              {formatearFechaHora(o.periodo.inicio)} – {formatearFechaHora(o.periodo.fin)}
                            </p>
                            {o.motivo && <p className="cf01-motivo-line">Motivo: {o.motivo}</p>}
                            {o.esRevisionActual && o.estado === "vigente" && (
                              <div className="cf01-list-actions">
                                <button
                                  type="button"
                                  className="m02-btn m02-btn-secondary cf01-btn-sm"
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
                                  className="m02-btn m02-btn-secondary cf01-btn-sm"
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
                        );
                      })}
                    </div>
                  </section>
                )}

                {ventana.cursorSiguiente && (
                  <div style={{ marginTop: "12px" }}>
                    <button type="button" className="m02-btn m02-btn-secondary" disabled={loadingMore} onClick={handleLoadMore}>
                      {loadingMore ? "Cargando más…" : "Cargar más registros"}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {editingRow && (
            <section className="m02-glass-card cf01-card" aria-label="Corregir ocupación">
              <h2 className="cf01-card-title">Corregir ocupación (rev. esperada {editingRow.revision})</h2>
              <div className="cf01-form-stack" style={{ marginTop: "12px" }}>
                <div className="cf01-dt-row">
                  <CivilDateTimePicker
                    label="Nuevo inicio (America/Lima)"
                    value={editInicio}
                    onChange={setEditInicio}
                    required
                    idPrefix="p16-edit-inicio"
                  />
                  <CivilDateTimePicker
                    label="Nuevo fin (America/Lima)"
                    value={editFin}
                    onChange={setEditFin}
                    required
                    idPrefix="p16-edit-fin"
                  />
                </div>
                <label>
                  Motivo de corrección (obligatorio)
                  <input type="text" value={editMotivo} onChange={(e) => setEditMotivo(e.target.value)} />
                </label>
                <div className="m02-row">
                  <button type="button" className="m02-btn m02-btn-primary" disabled={submitting || Boolean(pendingOp)} onClick={handlePatch}>
                    Guardar corrección
                  </button>
                  <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setEditingRow(null)}>
                    Cancelar
                  </button>
                </div>
              </div>
            </section>
          )}

          {revokingRow && (
            <section className="m02-glass-card cf01-card" aria-label="Revocar ocupación">
              <h2 className="cf01-card-title">Revocar ocupación (rev. esperada {revokingRow.revision})</h2>
              <div className="cf01-form-stack" style={{ marginTop: "12px" }}>
                <label>
                  Motivo de revocación (obligatorio)
                  <input type="text" value={revokeMotivo} onChange={(e) => setRevokeMotivo(e.target.value)} />
                </label>
                <div className="m02-row">
                  <button type="button" className="m02-btn m02-btn-primary" disabled={submitting || Boolean(pendingOp)} onClick={handleRevoke}>
                    Confirmar revocación
                  </button>
                  <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setRevokingRow(null)}>
                    Cancelar
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="cf01-col-side">
          {pendingOp && (
            <section className="m02-glass-card cf01-alert is-warn" role="alert">
              <div>
                <h2>Operación pendiente (resultado incierto)</h2>
                <p>{pendingOp.uncertainReason}</p>
                <p className="m02-muted">Idempotency-Key: <code>{pendingOp.idempotencyKey}</code></p>
                <div className="m02-row" style={{ marginTop: "10px" }}>
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary cf01-btn-sm"
                    disabled={submitting}
                    onClick={() => void runMutation(pendingOp.payload, pendingOp.idempotencyKey)}
                  >
                    {submitting ? "Reintentando…" : "Reintentar misma operación"}
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary cf01-btn-sm"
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
              </div>
            </section>
          )}

          <section ref={createFormRef} className="m02-glass-card cf01-card" aria-labelledby="p16-create-title">
            <div className="cf01-card-header">
              <div className="cf01-card-title-group">
                <span className="cf01-card-icon" aria-hidden="true">
                  <Cf01Icon kind="plus" size={20} />
                </span>
                <div>
                  <h2 id="p16-create-title" className="cf01-card-title">Registrar ocupación</h2>
                  <p className="cf01-card-subtitle">
                    Agrega una restricción operativa o un alquiler fuera de UrbanPulse.
                  </p>
                </div>
              </div>
            </div>

            <div className="cf01-form-stack">
              <label>
                Tipo <span className="cf01-req" aria-hidden="true">*</span>
                <select value={createTipo} onChange={(e) => setCreateTipo(e.target.value as CF01OcupacionTipo)}>
                  <option value="restriccion">Restricción operativa</option>
                  <option value="compromiso_externo">Alquiler fuera de UrbanPulse</option>
                </select>
              </label>

              <label>
                Recurso <span className="cf01-req" aria-hidden="true">*</span>
                <select value={createRecursoId} onChange={(e) => setCreateRecursoId(e.target.value)}>
                  {resources.map((r) => (
                    <option key={r.recursoId} value={r.recursoId}>{r.nombre}</option>
                  ))}
                </select>
              </label>

              {createTipo === "restriccion" ? (
                <label>
                  Categoría <span className="cf01-req" aria-hidden="true">*</span>
                  <select value={createCategoria} onChange={(e) => setCreateCategoria(e.target.value as CF01RestriccionCategoria)}>
                    {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </label>
              ) : (
                <label>
                  Canal <span className="cf01-req" aria-hidden="true">*</span>
                  <select value={createCanal} onChange={(e) => setCreateCanal(e.target.value as CF01ExternoCanal)}>
                    {CANALES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </label>
              )}

              <CivilDateTimePicker
                label="Inicio (America/Lima)"
                value={createInicio}
                onChange={setCreateInicio}
                required
                idPrefix="p16-create-inicio"
              />

              <CivilDateTimePicker
                label="Fin (America/Lima)"
                value={createFin}
                onChange={setCreateFin}
                required
                idPrefix="p16-create-fin"
              />

              <label>
                Motivo operativo (sin datos de terceros)
                <textarea
                  rows={3}
                  value={createMotivo}
                  placeholder="Describe brevemente el motivo operativo…"
                  onChange={(e) => setCreateMotivo(e.target.value)}
                />
                <span className="cf01-char-count">{createMotivo.length} caracteres</span>
              </label>

              {actionError && (
                <div className="cf01-alert is-error" role="alert">
                  <div>
                    <p>{actionError}</p>
                    {conflictReloadNeeded && (
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary"
                        style={{ marginTop: "8px" }}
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
                </div>
              )}

              {actionNotice && (
                <div className="cf01-alert is-ok" role="status">
                  {actionNotice}
                </div>
              )}

              <button
                type="button"
                className="m02-btn m02-btn-primary cf01-btn-full"
                disabled={submitting || Boolean(pendingOp) || !createRecursoId}
                onClick={handleCreate}
              >
                <Cf01Icon kind="calendar" size={16} />
                <span>{submitting ? "Registrando…" : "Registrar en agenda operativa"}</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
