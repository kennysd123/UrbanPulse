import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
import { formatearHora } from "../../../shared/format/fechaHora";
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
  getAgendaOperativaHttps,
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
  type AgendaEntrada,
  type AgendaOperativa,
} from "../types/ocupaciones.https";
import { buildTimelineTicks, describeOccupationVisual } from "../utils/timelineLayout";
import {
  CANALES_AGENDA,
  FILTROS_ORIGEN_AGENDA,
  describirEntradaAgenda,
  duracionCivil,
  entradasEnConflicto,
  etiquetaBreveEntrada,
  explicarConflicto,
  ordenarCanchasAgenda,
  proyectarAgenda,
  rangoHorasCivil,
  type FiltroOrigenAgenda,
} from "../utils/agendaOperativa";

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

function claveEntrada(e: AgendaEntrada): string {
  return `${e.origen}:${e.reservaId ?? e.ocupacionId ?? e.recursoId}:${e.periodo.inicio}`;
}

function tipoCf01(filtro: FiltroOrigenAgenda): CF01OcupacionTipo | undefined {
  return filtro === "restriccion" || filtro === "compromiso_externo" ? filtro : undefined;
}

/** Fin exclusivo para la agenda: «…T23:59:59» cubre el día completo hasta las 00:00 del día siguiente. */
function finExclusivo(hasta: string): string {
  return hasta.endsWith("T23:59:59") ? `${addCivilDays(hasta.slice(0, 10), 1)}T00:00:00` : hasta;
}

export type DetalleReservaAgendaProps = { establecimientoId: string; reservaId: string; recursoId: string; fecha: string };

export function OwnerOccupationsHttpsPage({
  establecimientoId,
  onNavigate,
  renderDetalleReserva,
}: {
  establecimientoId: string;
  onNavigate: (to: string) => void;
  /** UX02 R3: resumen financiero de una Reserva, compuesto por la aplicación con el módulo de reservas. */
  renderDetalleReserva?: (props: DetalleReservaAgendaProps) => ReactNode;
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
  const [placeName, setPlaceName] = useState("");
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [espacio, setEspacio] = useState<CF01Espacio | null>(null);
  const [ventana, setVentana] = useState<CF01Ventana | null>(null);
  const [items, setItems] = useState<CF01OcupacionHistorica[]>([]);

  // Filters & pagination
  const defaultDay = useMemo(todayLimaDate, []);
  const [desde, setDesde] = useState(`${defaultDay}T00:00:00`);
  const [hasta, setHasta] = useState(`${defaultDay}T23:59:59`);
  const [filterRecursoId, setFilterRecursoId] = useState<string>("");
  const [filterTipo, setFilterTipo] = useState<FiltroOrigenAgenda>("");
  const [showAllRevisions, setShowAllRevisions] = useState(false);
  const [agenda, setAgenda] = useState<AgendaOperativa | null>(null);
  const [agendaError, setAgendaError] = useState<string>();
  const [seleccion, setSeleccion] = useState<AgendaEntrada | null>(null);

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
    setSeleccion(null);
    setEditingRow(null);
    setRevokingRow(null);
    setActionNotice(
      `Preparando registro en ${resourceNames[recursoId] ?? "la cancha"} · ${formatLimaDateLabel(`${day}T00:00:00`)} · ${formatearHora(`${hh}:00`)} – ${formatearHora(`${endHh}:00`)}. Revisa los datos y confirma el registro.`,
    );
    createFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  useEffect(() => {
    setVentana(null);
    setItems([]);
    setAgenda(null);
    setSeleccion(null);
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
      setLoadError("El periodo de consulta no es válido: el inicio debe ser anterior al fin.");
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
          tipo: tipoCf01(filterTipo),
          limite: 25,
        },
        req.signal,
      ),
      getAgendaOperativaHttps(establecimientoId, { desde, hasta: finExclusivo(hasta) }, req.signal)
        .then((a) => ({ a, error: undefined as string | undefined }))
        .catch((err) => {
          if (err instanceof Error && err.name === "AbortError") throw err;
          const status = (err as { status?: number }).status;
          return {
            a: null,
            error: status === 400
              ? "El calendario centralizado admite periodos de hasta 7 días. Reduce el periodo para ver reservas y ocupaciones juntas."
              : "No pudimos cargar las reservas confirmadas en el calendario. Actualiza la agenda para reintentar.",
          };
        }),
    ])
      .then(([est, resList, esp, win, ag]) => {
        if (!req.isCurrent()) return;
        setPlaceName(est.nombrePublico);
        setResources(resList.recursos);
        setEspacio(esp);
        setVentana(win);
        setItems(win.ocupaciones);
        setAgenda(ag.a);
        setAgendaError(ag.error);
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
          tipo: tipoCf01(filterTipo),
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

  // Lleva el detalle a la vista al elegir un bloque (el panel está debajo del calendario).
  useEffect(() => {
    if (!seleccion) return;
    document.querySelector("[data-testid=agenda-detalle]")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [seleccion]);

  const nombresAgenda = useMemo(() => {
    const map: Record<string, string> = { ...resourceNames };
    for (const c of agenda?.canchas ?? []) map[c.recursoId] = c.nombre;
    return map;
  }, [agenda, resourceNames]);

  // UX02 R3: columnas = todas las canchas de la agenda (también sin entradas), agrupando completa y divisiones.
  const laneResources = useMemo(() => {
    const ordenadas = agenda
      ? ordenarCanchasAgenda(agenda.canchas)
      : resources.map((r) => ({ cancha: { recursoId: r.recursoId, nombre: r.nombre, activo: true, tipo: "independiente" as const }, grupo: null }));
    const lanes = ordenadas.map(({ cancha, grupo }) => ({
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      grupo,
      sub: cancha.tipo === "completa" ? "Cancha completa" : cancha.tipo === "division" ? "División"
        : cancha.tipo === "sin_espacio" ? "Sin espacio asignado" : "Cancha independiente",
      tipo: cancha.tipo,
    }));
    return filterRecursoId ? lanes.filter((l) => l.recursoId === filterRecursoId) : lanes;
  }, [agenda, resources, filterRecursoId]);

  const agendaEntradas = useMemo(
    () => (agenda?.entradas ?? []).filter((e) => !filterTipo || e.origen === filterTipo),
    [agenda, filterTipo],
  );

  // UX02 R3: 40 px por hora en vistas de hasta 30 horas (un día = 960 px) para que cada bloque sea legible.
  const alturaCalendario = useMemo(() => {
    const a = Date.parse(`${desde}Z`);
    const b = Date.parse(`${finExclusivo(hasta)}Z`);
    const horas = Number.isFinite(a) && Number.isFinite(b) && b > a ? (b - a) / 3_600_000 : 24;
    return horas <= 30 ? Math.max(520, Math.round(horas * 40)) : 520;
  }, [desde, hasta]);

  const timelineBlocks = useMemo(
    () => proyectarAgenda(agendaEntradas, desde, hasta, laneResources.map((l) => l.recursoId)),
    [agendaEntradas, desde, hasta, laneResources],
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
        await createOccupationHttps(establecimientoId, payload.body, key);
        const alta = payload.body;
        const etiqueta = alta.tipo === "restriccion"
          ? CATEGORIAS.find((c) => c.value === alta.categoria)?.label.replace(" (requiere motivo)", "") ?? "Restricción"
          : "Alquiler fuera de UrbanPulse";
        setActionNotice(`Registrado: ${etiqueta} en ${resourceNames[payload.body.recursoId] ?? "la cancha"} · ${formatLimaDateLabel(payload.body.periodo.inicio)} · ${rangoHorasCivil(payload.body.periodo.inicio, payload.body.periodo.fin)}.`);
      } else if (payload.op === "patch") {
        await updateOccupationHttps(establecimientoId, payload.ocupacionId, payload.body, key);
        setActionNotice(`Corrección guardada: ${formatLimaDateLabel(payload.body.periodo.inicio)} · ${rangoHorasCivil(payload.body.periodo.inicio, payload.body.periodo.fin)}.`);
        setEditingRow(null);
      } else {
        await revokeOccupationHttps(establecimientoId, payload.ocupacionId, payload.body, key);
        setActionNotice("Registro revocado. El horario vuelve a quedar libre de esta ocupación.");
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
      if (info.code === "ocupacion_incompatible" && payload.op !== "revoke") {
        setActionError(await explicarRechazo(payload));
        setConflictReloadNeeded(true);
      } else {
        setActionError(info.message);
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  /** OBS-VP-11: explica el rechazo autoritativo del backend con las entradas de la agenda que coinciden. */
  async function explicarRechazo(payload: Exclude<PendingP16Payload, { op: "revoke" }>): Promise<string> {
    const { recursoId, periodo } = payload.body;
    const alta = payload.op === "create" ? payload.body : null;
    const accion = !alta ? "esta corrección"
      : alta.tipo === "compromiso_externo" ? "este alquiler"
        : ({ mantenimiento: "este mantenimiento", limpieza: "esta limpieza", reparacion: "esta reparación",
          cierre_temporal: "este cierre temporal" } as Record<string, string>)[alta.categoria] ?? "esta restricción";
    try {
      const vista = await getAgendaOperativaHttps(establecimientoId, { desde: periodo.inicio, hasta: periodo.fin });
      const nombres = Object.fromEntries(vista.canchas.map((c) => [c.recursoId, c.nombre]));
      const propia = payload.op === "patch" ? payload.ocupacionId : undefined;
      const conflictos = entradasEnConflicto(vista.entradas, recursoId, periodo.inicio, periodo.fin)
        .filter((e) => e.ocupacionId === undefined || e.ocupacionId !== propia);
      return explicarConflicto(accion, conflictos, recursoId, nombres);
    } catch {
      return explicarConflicto(accion, [], recursoId, resourceNames);
    }
  }

  function handleCreate() {
    if (pendingOp) {
      setActionError("Existe una operación pendiente con resultado incierto. Reinténtala o reconcilia antes de iniciar otra.");
      return;
    }
    const revEsp = espacio?.revisionUltima ?? espacio?.revision;
    if (!revEsp) {
      setActionError("Primero configura tus canchas en «Configuración de canchas»; después podrás registrar ocupaciones.");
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
          <div className="m02-eyebrow">Agenda operativa</div>
          <h1 className="m02-page-title">{placeName || "Agenda operativa"}</h1>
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
              <span className="cf01-status-label">Reservas externas</span>
              <div className="cf01-status-value">
                <span className={ventana.cobertura === "acreditada" ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                  {ventana.cobertura === "acreditada" ? "Información al día" : "Por actualizar"}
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
              <span className="cf01-status-label">En el calendario</span>
              <strong className="cf01-status-value">{agenda ? agendaEntradas.length : visibleItems.length}</strong>
            </div>
          </div>
        </section>
      )}

      {ventana?.cobertura === "indeterminada" && (
        <div className="cf01-alert is-warn" role="status">
          <Cf01Icon kind="info" size={18} />
          <div>
            <strong>Actualiza tu información de reservas externas:</strong> en este periodo no hay una declaración vigente sobre reservas tomadas fuera de UrbanPulse (teléfono, WhatsApp o caja), o falta la validación técnica del operador. Puedes renovarla en «Configuración de canchas». Mientras tanto no se admiten registros en el periodo no cubierto.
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
                    Reservas confirmadas, reservas temporales, mantenimientos y alquileres externos de todas tus canchas.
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
                Cancha
                <select value={filterRecursoId} onChange={(e) => setFilterRecursoId(e.target.value)}>
                  <option value="">Todas las canchas</option>
                  {resources.map((r) => (
                    <option key={r.recursoId} value={r.recursoId}>{r.nombre}</option>
                  ))}
                </select>
              </label>
              <label>
                Tipo
                <select value={filterTipo} onChange={(e) => setFilterTipo(e.target.value as FiltroOrigenAgenda)}>
                  {FILTROS_ORIGEN_AGENDA.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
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
                <span>Mostrar en la lista las versiones anteriores de cada registro</span>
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
                {agendaError && (
                  <div className="cf01-alert is-warn" role="status">
                    <Cf01Icon kind="info" size={18} />
                    <div>{agendaError}</div>
                  </div>
                )}
                {agenda && agendaEntradas.length === 0 && (
                  <div className="cf01-empty-box" role="status">
                    <p>No hay reservas ni ocupaciones registradas en este periodo.</p>
                    <p className="m02-muted">
                      Las celdas vacías no implican disponibilidad confirmada. Haz clic en cualquier hora del calendario para preparar un registro.
                    </p>
                  </div>
                )}

                <div className="cf01-timeline-scroll">
                  <div
                    className="cf01-timeline-board"
                    role="region"
                    aria-label="Calendario operativo proporcional"
                    style={{ "--cf01-track-h": `${alturaCalendario}px` } as CSSProperties}
                  >
                    <div className="cf01-timeline-axis" aria-hidden="true">
                      {timelineTicks.map((t) => (
                        <div key={t.label} className="cf01-timeline-tick" style={{ top: `${t.pct}%` }}>
                          <span>
                            {/^\d{2}:\d{2}$/.test(t.label)
                              ? formatearHora(t.label)
                              : /^\d{2}\/\d{2} \d{2}:\d{2}$/.test(t.label)
                                ? `${t.label.slice(0, 5)} ${formatearHora(t.label.slice(6))}`
                                : t.label}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div
                      className="cf01-timeline-lanes"
                      style={{ gridTemplateColumns: `repeat(${Math.max(1, laneResources.length)}, minmax(140px, 1fr))` }}
                    >
                      {laneResources.map((res) => {
                        const laneBlocks = timelineBlocks.filter((b) => b.recursoId === res.recursoId);
                        return (
                          <div
                            key={res.recursoId}
                            className={`cf01-timeline-lane${res.tipo === "division" ? " is-division" : ""}`}
                            data-testid={`agenda-columna-${res.recursoId}`}
                          >
                            <div className={`cf01-lane-header${res.grupo ? " is-grupo" : ""}`}>
                              <span style={{ lineHeight: 1.1, minWidth: 0 }}>
                                <span className="cf01-lane-name" title={res.nombre}>{res.nombre}</span>
                                <span className="cf01-lane-sub">{res.sub}</span>
                              </span>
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
                                const e = b.entrada;
                                const vis = describirEntradaAgenda(e);
                                const horas = rangoHorasCivil(e.periodo.inicio, e.periodo.fin);
                                const origenNombre = nombresAgenda[e.recursoId] ?? "otra cancha";
                                const etiqueta = b.relacionada ? `No disponible · uso compartido con ${origenNombre}` : vis.label;
                                const seleccionada = seleccion === e;
                                return (
                                  <button
                                    type="button"
                                    key={`${claveEntrada(e)}-${b.recursoId}`}
                                    className={`cf01-timeline-block ${b.relacionada ? "is-relacionada" : vis.toneClass}${seleccionada ? " is-seleccionada" : ""}`}
                                    style={{ top: `${b.topPct}%`, height: `${b.heightPct}%` }}
                                    title={`${etiqueta} · ${horas}`}
                                    aria-label={`${etiqueta}, ${res.nombre}, ${horas}. Ver detalle.`}
                                    data-testid={b.relacionada ? "agenda-bloque-relacionado" : `agenda-bloque-${e.origen}`}
                                    onClick={() => {
                                      setSeleccion(e);
                                      setEditingRow(null);
                                      setRevokingRow(null);
                                    }}
                                  >
                                    <span className="cf01-block-icon" aria-hidden="true">
                                      <Cf01Icon kind={b.relacionada ? "space" : vis.icon} size={15} />
                                    </span>
                                    <span className="cf01-block-body">
                                      <strong>{etiquetaBreveEntrada(e, b.relacionada)}</strong>
                                      <span>
                                        {horas}
                                        {b.recortada ? " · continúa fuera del periodo" : ""}
                                      </span>
                                    </span>
                                  </button>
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
                      Los alquileres fuera de UrbanPulse son registros tuyos y{" "}
                      <strong>no son reservas confirmadas de UrbanPulse</strong>. Una reserva temporal no está confirmada:
                      vence si no se paga. Los bloques rayados indican que la cancha no está disponible porque comparte
                      espacio con otra ocupada; no son reservas adicionales. Los espacios vacíos{" "}
                      <strong>no garantizan disponibilidad</strong>.
                    </div>
                  </div>
                  <ul className="cf01-legend-list">
                    <li className="cf01-legend-item is-reserva">
                      <Cf01Icon kind="coverage" size={14} />
                      <span>Reserva confirmada UrbanPulse</span>
                    </li>
                    <li className="cf01-legend-item is-retencion">
                      <Cf01Icon kind="clock" size={14} />
                      <span>Reserva temporal en curso</span>
                    </li>
                    <li className="cf01-legend-item is-relacionada">
                      <Cf01Icon kind="space" size={14} />
                      <span>Uso compartido</span>
                    </li>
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
                      <span>Otra restricción</span>
                    </li>
                  </ul>
                </div>

                {visibleItems.length > 0 && (
                  <section className="cf01-subpanel" aria-labelledby="p16-accessible-list-title">
                    <h3 id="p16-accessible-list-title" className="cf01-subhead">
                      Mantenimientos y alquileres externos registrados ({visibleItems.length})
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
                                  {o.tipo === "restriccion" ? vis.categoryLabel : `Alquiler fuera de UrbanPulse (${CANALES_AGENDA[o.canal ?? ""] ?? "otro canal"})`}
                                </span>
                              </div>
                              <div className="cf01-list-badges">
                                <span className={o.estado === "vigente" ? "cf01-badge is-ok" : "cf01-badge is-neutral"}>
                                  {o.estado === "vigente" ? "Vigente" : "Revocada"}
                                </span>
                                {!o.esRevisionActual && <span className="cf01-badge is-neutral">Versión anterior</span>}
                              </div>
                            </div>
                            <p className="m02-muted">
                              {formatLimaDateLabel(o.periodo.inicio)} · {rangoHorasCivil(o.periodo.inicio, o.periodo.fin)}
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
                                  Corregir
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
              <h2 className="cf01-card-title">
                Corregir {describeOccupationVisual(editingRow).categoryLabel.toLowerCase()} · {resourceNames[editingRow.recursoId] ?? "cancha"}
              </h2>
              <div className="cf01-form-stack" style={{ marginTop: "12px" }}>
                <div className="cf01-dt-row">
                  <CivilDateTimePicker
                    label="Nuevo inicio (hora de Lima)"
                    value={editInicio}
                    onChange={setEditInicio}
                    required
                    idPrefix="p16-edit-inicio"
                  />
                  <CivilDateTimePicker
                    label="Nuevo fin (hora de Lima)"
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
              <h2 className="cf01-card-title">
                Revocar {describeOccupationVisual(revokingRow).categoryLabel.toLowerCase()} · {resourceNames[revokingRow.recursoId] ?? "cancha"}
              </h2>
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
          {seleccion && (
            <section className="m02-glass-card cf01-card" aria-labelledby="agenda-detalle-title" data-testid="agenda-detalle">
              <div className="cf01-card-header">
                <div className="cf01-card-title-group">
                  <span className={`cf01-dot ${describirEntradaAgenda(seleccion).toneClass}`} aria-hidden="true">
                    <Cf01Icon kind={describirEntradaAgenda(seleccion).icon} size={14} />
                  </span>
                  <div>
                    <h2 id="agenda-detalle-title" className="cf01-card-title">{describirEntradaAgenda(seleccion).label}</h2>
                    <p className="cf01-card-subtitle">{nombresAgenda[seleccion.recursoId] ?? "Cancha"}</p>
                  </div>
                </div>
                <button type="button" className="m02-btn m02-btn-secondary cf01-btn-sm" onClick={() => setSeleccion(null)}>
                  Cerrar
                </button>
              </div>
              <div style={{ display: "grid", gap: 6, fontSize: ".92rem" }}>
                <div><strong>Fecha:</strong> {formatLimaDateLabel(seleccion.periodo.inicio)}</div>
                <div><strong>Horario:</strong> {rangoHorasCivil(seleccion.periodo.inicio, seleccion.periodo.fin)}</div>
                <div><strong>Duración:</strong> {duracionCivil(seleccion.periodo.inicio, seleccion.periodo.fin)}</div>
                {seleccion.origen === "reserva_urbanpulse" && (
                  <>
                    <div><strong>Estado:</strong> Confirmada · Origen: UrbanPulse</div>
                    {seleccion.reservaId && (
                      <div style={{ overflowWrap: "anywhere" }}>
                        <strong>Referencia:</strong> <code>{seleccion.reservaId}</code>
                      </div>
                    )}
                  </>
                )}
                {seleccion.origen === "retencion_temporal" && (
                  <div className="m02-muted">
                    Un cliente está completando el pago. No es una reserva confirmada
                    {seleccion.venceEn ? `; si no se confirma, el horario se libera a las ${formatearHora(new Date(seleccion.venceEn))}` : ""}.
                  </div>
                )}
                {seleccion.canal && <div><strong>Canal:</strong> {CANALES_AGENDA[seleccion.canal] ?? seleccion.canal}</div>}
                {seleccion.motivo && <div><strong>Motivo:</strong> {seleccion.motivo}</div>}
                {seleccion.canchasRelacionadas.length > 0 && (
                  <div className="m02-muted">
                    También deja sin disponibilidad a {seleccion.canchasRelacionadas.map((id) => nombresAgenda[id] ?? "otra cancha").join(", ")}
                    {" "}porque comparten espacio.
                  </div>
                )}
              </div>
              {seleccion.origen === "reserva_urbanpulse" && seleccion.reservaId && renderDetalleReserva?.({
                establecimientoId,
                reservaId: seleccion.reservaId,
                recursoId: seleccion.recursoId,
                fecha: seleccion.periodo.inicio.slice(0, 10),
              })}
              {(seleccion.origen === "restriccion" || seleccion.origen === "compromiso_externo") && (() => {
                const fila = items.find((o) => o.ocupacionId === seleccion.ocupacionId && o.esRevisionActual);
                return fila ? (
                  <div className="cf01-list-actions">
                    <button type="button" className="m02-btn m02-btn-secondary cf01-btn-sm" onClick={() => {
                      setRevokingRow(null);
                      setEditingRow(fila);
                      setEditInicio(fila.periodo.inicio);
                      setEditFin(fila.periodo.fin);
                      setEditMotivo(fila.motivo ?? "");
                    }}>
                      Corregir
                    </button>
                    <button type="button" className="m02-btn m02-btn-secondary cf01-btn-sm" onClick={() => {
                      setEditingRow(null);
                      setRevokingRow(fila);
                      setRevokeMotivo("");
                    }}>
                      Revocar
                    </button>
                  </div>
                ) : null;
              })()}
            </section>
          )}

          {pendingOp && (
            <section className="m02-glass-card cf01-alert is-warn" role="alert">
              <div>
                <h2>Hay un registro con resultado sin confirmar</h2>
                <p>{pendingOp.uncertainReason}</p>
                <details className="m02-muted">
                  <summary>Datos para soporte</summary>
                  <code>{pendingOp.idempotencyKey}</code>
                </details>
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
                Cancha <span className="cf01-req" aria-hidden="true">*</span>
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
                label="Inicio (hora de Lima)"
                value={createInicio}
                onChange={setCreateInicio}
                required
                idPrefix="p16-create-inicio"
              />

              <CivilDateTimePicker
                label="Fin (hora de Lima)"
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
