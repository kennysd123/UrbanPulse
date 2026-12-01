import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, catalogPath, read, writeOwner } from "../api/client";
import type { PlaceResponse } from "../api/contracts";
import {
  blocksApiPath,
  hoursApiPath,
  ownerCalendarRoute,
  resourcesApiPath,
  revisionBlocksApiPath,
  type OwnerBlock,
  type OwnerBlockDraft,
  type OwnerBlocksResponse,
  type OwnerBlocksRevisionInput,
  type OwnerBlocksRevisionResponse,
  type OwnerBusinessHours,
  type OwnerResource,
  type OwnerResourceList,
} from "../api/owner";
import { useRead } from "../api/use-read";
import { EstablishmentSelector, OwnerHeading, PrivateError, type OwnerSession } from "../components/OwnerUi";
import { EmptyState, Loading } from "../components/States";
import {
  sameBlockSet,
  summarizeBlockChanges,
  validateBlockSet,
} from "./ownerCalendarEditor";

const monthNames = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const weekdayHeaders = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const conflictMessages: Record<string, string> = {
  recurso_no_elegible: "La cancha no es elegible para edición RF09-D según el backend (409 recurso_no_elegible).",
  revision_no_determinable: "La fecha no tiene una revisión vigente única (409 revision_no_determinable).",
  revision_desactualizada: "La configuración cambió en el servidor desde tu última lectura (409 revision_desactualizada).",
  solapamiento_configuracion: "La propuesta contiene un solapamiento de bloques (409 solapamiento_configuracion).",
  compromiso_pertinente: "Un compromiso vigente impide modificar este conjunto de bloques (409 compromiso_pertinente).",
  cobertura_insuficiente: "El piloto carece de cobertura acreditada para el cambio solicitado (409 cobertura_insuficiente).",
  fuente_incoherente: "La fuente sintética no forma una vista coherente (409 fuente_incoherente).",
};

function todayLima(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function buildMonthGrid(year: number, monthIndex: number) {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;
  const cells: { date?: string; day?: number }[] = [];
  for (let i = 0; i < mondayOffset; i++) cells.push({});
  for (let day = 1; day <= daysInMonth; day++) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    cells.push({ date: `${year}-${mm}-${dd}`, day });
  }
  return cells;
}

export function OwnerCalendarPage({
  session,
  search,
  canEditBlocks = false,
}: {
  session: OwnerSession;
  search: string;
  canEditBlocks?: boolean;
}) {
  const query = new URLSearchParams(search);
  const establishmentId = query.get("establecimiento")?.trim() || "";
  const resourceParam = query.get("recurso")?.trim() || "";
  const dateParam = query.get("fecha")?.trim() || "";
  const selectedDate = isIsoDate(dateParam) ? dateParam : todayLima();

  function updateQuery(next: { establecimiento?: string; recurso?: string; fecha?: string }) {
    const params = new URLSearchParams();
    const est = next.establecimiento ?? establishmentId;
    const rec = next.recurso !== undefined ? next.recurso : resourceParam;
    const fec = next.fecha ?? selectedDate;
    if (est) params.set("establecimiento", est);
    if (rec) params.set("recurso", rec);
    if (fec) params.set("fecha", fec);
    const qs = params.toString();
    session.navigate(ownerCalendarRoute + (qs ? "?" + qs : ""));
  }

  return (
    <>
      <OwnerHeading title="Calendario del propietario">
        Consulta privada de horarios comerciales y bloques configurados por fecha civil de inicio (<code>America/Lima</code>).
      </OwnerHeading>
      {!establishmentId ? (
        <EstablishmentSelector
          session={session}
          title="Seleccionar establecimiento para el calendario"
          description="Elige un borrador o ingresa el identificador de un establecimiento propio (por ejemplo, una cancha publicada) para consultar sus horarios y bloques configurados."
          onSelect={(id) => updateQuery({ establecimiento: id, recurso: "" })}
        />
      ) : (
        <CalendarWorkspace
          session={session}
          establishmentId={establishmentId}
          resourceParam={resourceParam}
          selectedDate={selectedDate}
          canEditBlocks={canEditBlocks}
          onChangeEstablishment={() => session.navigate(ownerCalendarRoute)}
          onSelectResource={(id) => updateQuery({ recurso: id })}
          onSelectDate={(date) => updateQuery({ fecha: date })}
        />
      )}
    </>
  );
}

function CalendarWorkspace({
  session,
  establishmentId,
  resourceParam,
  selectedDate,
  canEditBlocks,
  onChangeEstablishment,
  onSelectResource,
  onSelectDate,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceParam: string;
  selectedDate: string;
  canEditBlocks: boolean;
  onChangeEstablishment: () => void;
  onSelectResource: (id: string) => void;
  onSelectDate: (date: string) => void;
}) {
  const hoursRead = useRead<OwnerBusinessHours>(hoursApiPath(establishmentId), session.bearer);
  const resourcesRead = useRead<OwnerResourceList>(resourcesApiPath(establishmentId) + "?limite=50", session.bearer);
  const publicPlaceRead = useRead<PlaceResponse>(catalogPath + "/" + encodeURIComponent(establishmentId));

  const [dirtyEditor, setDirtyEditor] = useState(false);
  const [submittingEditor, setSubmittingEditor] = useState(false);
  const [pendingNav, setPendingNav] = useState<{ label: string; run: () => void }>();

  const courts = useMemo(() => {
    if (resourcesRead.result.status !== "ready") return [];
    return resourcesRead.result.data.recursos.filter((r) => r.modalidad === "gras_sintetico");
  }, [resourcesRead.result]);

  const activeResource = useMemo(() => {
    if (!courts.length) return undefined;
    if (resourceParam) {
      const found = courts.find((c) => c.recursoId === resourceParam);
      if (found) return found;
    }
    return courts[0];
  }, [courts, resourceParam]);

  const activeResourceId = activeResource?.recursoId ?? "";

  const publicVisibility = useMemo<{ ok: boolean; reason?: string }>(() => {
    if (publicPlaceRead.result.status === "loading") {
      return { ok: false, reason: "Verificando visibilidad pública del establecimiento…" };
    }
    if (publicPlaceRead.result.status === "error") {
      const err = publicPlaceRead.result.error;
      if (err instanceof ApiError && err.status === 404) {
        return { ok: false, reason: "El establecimiento no figura publicado en el catálogo público." };
      }
      return { ok: false, reason: "No se pudo verificar la ficha pública del establecimiento." };
    }
    const visibleInPublic = publicPlaceRead.result.data.establecimiento.recursos.some(
      (r) => r.recursoId === activeResourceId,
    );
    if (!visibleInPublic) {
      return { ok: false, reason: "El recurso seleccionado no figura publicado en la ficha pública." };
    }
    return { ok: true };
  }, [publicPlaceRead.result, activeResourceId]);

  const [viewYear, viewMonthIndex] = (() => {
    const [y, m] = selectedDate.split("-").map(Number);
    return [y || 2026, (m || 1) - 1] as const;
  })();

  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: viewYear,
    month: viewMonthIndex,
  });

  useEffect(() => {
    setCursor({ year: viewYear, month: viewMonthIndex });
  }, [viewYear, viewMonthIndex]);

  function guardedNavigate(label: string, action: () => void) {
    if (submittingEditor) return;
    if (dirtyEditor) {
      setPendingNav({ label, run: action });
      return;
    }
    action();
  }

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  }

  const cells = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor.year, cursor.month]);

  return (
    <div className="owner-calendar-stack">
      <section className="panel owner-calendar-toolbar" aria-label="Filtros del calendario">
        <div className="owner-calendar-controls">
          <div>
            <span className="muted">Establecimiento</span>
            <p><strong><code>{establishmentId}</code></strong></p>
          </div>
          <label htmlFor="calendar-court-select">
            Cancha propia
            <select
              id="calendar-court-select"
              value={activeResourceId}
              disabled={!courts.length || submittingEditor}
              onChange={(e) => {
                const nextId = e.target.value;
                guardedNavigate("cambiar de cancha", () => onSelectResource(nextId));
              }}
            >
              {!courts.length && <option value="">Sin canchas compatibles (gras_sintetico)</option>}
              {courts.map((c) => (
                <option key={c.recursoId} value={c.recursoId}>
                  {c.nombre} ({c.activo ? "Activo" : "Inactivo"})
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="calendar-date-input">
            Fecha civil (America/Lima)
            <input
              id="calendar-date-input"
              type="date"
              value={selectedDate}
              disabled={submittingEditor}
              onChange={(e) => {
                const val = e.target.value;
                if (isIsoDate(val)) guardedNavigate("cambiar de fecha", () => onSelectDate(val));
              }}
            />
          </label>
          <div className="owner-actions">
            <button
              type="button"
              className="button secondary"
              disabled={submittingEditor}
              onClick={() => guardedNavigate("ir a hoy", () => onSelectDate(todayLima()))}
            >
              Hoy
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={submittingEditor}
              onClick={() => guardedNavigate("cambiar de establecimiento", onChangeEstablishment)}
            >
              Cambiar establecimiento
            </button>
          </div>
        </div>
        {pendingNav && (
          <div className="owner-notice owner-problem" role="alert">
            <p>
              Tienes cambios sin guardar en el borrador de bloques. ¿Deseas descartarlos para {pendingNav.label}?
            </p>
            <div className="owner-actions">
              <button type="button" className="button secondary" onClick={() => setPendingNav(undefined)}>
                Seguir editando
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  const action = pendingNav.run;
                  setPendingNav(undefined);
                  setDirtyEditor(false);
                  action();
                }}
              >
                Descartar borrador
              </button>
            </div>
          </div>
        )}
      </section>

      {resourcesRead.result.status === "loading" && <Loading text="Cargando recursos del establecimiento…" />}
      {resourcesRead.result.status === "error" && (
        <PrivateError
          error={resourcesRead.result.error}
          retry={resourcesRead.retry}
          session={session}
          missing="No se encontró el establecimiento o no pertenece a tu cuenta."
        />
      )}

      {resourcesRead.result.status === "ready" && (
        <div className="owner-calendar-grid-layout">
          <section className="panel" aria-label="Selector mensual de fecha civil">
            <div className="calendar-month-header">
              <button type="button" className="button secondary" onClick={() => shiftMonth(-1)} aria-label="Mes anterior">
                ←
              </button>
              <h2>{monthNames[cursor.month]} {cursor.year}</h2>
              <button type="button" className="button secondary" onClick={() => shiftMonth(1)} aria-label="Mes siguiente">
                →
              </button>
            </div>
            <div className="calendar-weekdays" role="row">
              {weekdayHeaders.map((day) => (
                <div key={day} className="calendar-weekday">{day}</div>
              ))}
            </div>
            <div className="calendar-days-grid">
              {cells.map((cell, index) => (
                cell.date ? (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={submittingEditor}
                    className={`calendar-day ${cell.date === selectedDate ? "is-selected" : ""}`}
                    aria-pressed={cell.date === selectedDate}
                    onClick={() => guardedNavigate("cambiar de fecha", () => onSelectDate(cell.date!))}
                  >
                    {cell.day}
                  </button>
                ) : (
                  <span key={`empty-${index}`} className="calendar-day is-empty" aria-hidden="true" />
                )
              ))}
            </div>
            <p className="note">
              Selecciona una fecha civil de inicio en <code>America/Lima</code> para consultar los bloques configurados. La configuración acreditada no implica disponibilidad libre.
            </p>
          </section>

          <div className="owner-calendar-side">
            <section className="panel" aria-label="Detalle de bloques configurados">
              <h2>Bloques configurados · {selectedDate}</h2>
              {!activeResource ? (
                <EmptyState title="Este establecimiento no tiene canchas propias de modalidad gras_sintetico." />
              ) : (
                <BlocksDetailPanel
                  key={`${establishmentId}|${activeResource.recursoId}|${selectedDate}`}
                  session={session}
                  establishmentId={establishmentId}
                  resource={activeResource}
                  date={selectedDate}
                  canEditBlocks={canEditBlocks}
                  publicVisibility={publicVisibility}
                  onDirtyChange={setDirtyEditor}
                  onSubmittingChange={setSubmittingEditor}
                />
              )}
            </section>

            <section className="panel" aria-label="Horarios comerciales del establecimiento">
              <h2>Horarios de atención</h2>
              {hoursRead.result.status === "loading" && <Loading text="Cargando horarios…" />}
              {hoursRead.result.status === "error" && (
                <PrivateError
                  error={hoursRead.result.error}
                  retry={hoursRead.retry}
                  session={session}
                  missing="Horarios no encontrados para este establecimiento."
                />
              )}
              {hoursRead.result.status === "ready" && (
                hoursRead.result.data.horariosAtencion.length ? (
                  <ul className="plain-list">
                    {hoursRead.result.data.horariosAtencion.map((h, i) => (
                      <li key={`${h.dias}-${i}`}>
                        <strong>{h.dias}</strong>: {h.horaApertura} – {h.horaCierre}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Sin horarios comerciales declarados.</p>
                )
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function BlocksDetailPanel({
  session,
  establishmentId,
  resource,
  date,
  canEditBlocks,
  publicVisibility,
  onDirtyChange,
  onSubmittingChange,
}: {
  session: OwnerSession;
  establishmentId: string;
  resource: OwnerResource;
  date: string;
  canEditBlocks: boolean;
  publicVisibility: { ok: boolean; reason?: string };
  onDirtyChange: (dirty: boolean) => void;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const { result, retry } = useRead<OwnerBlocksResponse>(
    blocksApiPath(establishmentId, resource.recursoId, date),
    session.bearer,
  );

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<OwnerBlockDraft[]>([]);
  const [expectedRevision, setExpectedRevision] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [postNotice, setPostNotice] = useState<string>();
  const [postError, setPostError] = useState<string>();
  const [rereadPendingAfter201, setRereadPendingAfter201] = useState<string>();
  const [uncertainOutcome, setUncertainOutcome] = useState<string>();
  const [conflictServer, setConflictServer] = useState<{
    revision: string;
    bloques: OwnerBlock[];
  }>();

  const submitLock = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    controllerRef.current?.abort();
    onDirtyChange(false);
    onSubmittingChange(false);
  }, [onDirtyChange, onSubmittingChange]);

  const data = result.status === "ready" ? result.data : undefined;

  const isDirty = useMemo(() => {
    if (!editing || !data || data.estadoConfiguracion !== "registrada") return false;
    return !sameBlockSet(
      data.bloques.map((b) => ({ inicio: b.inicio, fin: b.fin })),
      draft,
    );
  }, [editing, data, draft]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onSubmittingChange(submitting);
  }, [submitting, onSubmittingChange]);

  if (result.status === "loading") return <Loading text="Consultando bloques configurados…" />;
  if (result.status === "error") {
    return (
      <div className="owner-calendar-stack">
        {rereadPendingAfter201 && (
          <div className="owner-notice owner-problem" role="alert">
            <p>
              La revisión <code>{rereadPendingAfter201}</code> fue confirmada, pero la actualización visual está pendiente por fallo de lectura. Relee la configuración antes de realizar otro envío.
            </p>
          </div>
        )}
        <PrivateError
          error={result.error}
          retry={retry}
          session={session}
          missing="No se encontró la cancha o no pertenece al establecimiento indicado."
        />
      </div>
    );
  }

  if (!data) return null;

  if (data.estadoConfiguracion === "indeterminada") {
    const reasonText =
      data.motivo === "revisiones_multiples"
        ? "Existen múltiples revisiones registradas para esta fecha (revisiones_multiples)."
        : "No existe una configuración registrada para esta fecha (configuracion_ausente).";
    return (
      <div className="owner-notice owner-problem" role="status">
        <strong>Configuración indeterminada</strong>
        <p>{reasonText}</p>
        <p className="note">Referencia temporal: {data.referenciaTemporal}. No se habilita alta inicial desde este editor.</p>
      </div>
    );
  }

  const eligibilityReason = (() => {
    if (!canEditBlocks) return "La operación de edición RF09-D no está publicada en OpenAPI para este entorno.";
    if (!resource.activo) return "El recurso está inactivo; solo pueden editarse canchas activas.";
    if (resource.modalidad !== "gras_sintetico") return "La modalidad del recurso no es gras_sintetico.";
    if (!publicVisibility.ok) return publicVisibility.reason;
    if (!data.revisionConfiguracion || data.bloques.length === 0) {
      return "Solo pueden editarse configuraciones registradas con al menos un bloque.";
    }
    return undefined;
  })();

  function startEditing() {
    if (!data || data.estadoConfiguracion !== "registrada" || eligibilityReason) return;
    setDraft(data.bloques.map((b) => ({ inicio: { ...b.inicio }, fin: { ...b.fin } })));
    setExpectedRevision(data.revisionConfiguracion);
    setConfirmed(false);
    setConfirmCancel(false);
    setPostNotice(undefined);
    setPostError(undefined);
    setUncertainOutcome(undefined);
    setConflictServer(undefined);
    setRereadPendingAfter201(undefined);
    setEditing(true);
  }

  function finishCancel() {
    setEditing(false);
    setDraft([]);
    setConfirmed(false);
    setConfirmCancel(false);
    setPostError(undefined);
    setUncertainOutcome(undefined);
    setConflictServer(undefined);
    onDirtyChange(false);
  }

  function addBlock() {
    setDraft((prev) => [
      ...prev,
      { inicio: { fecha: date, hora: "19:00" }, fin: { fecha: date, hora: "20:00" } },
    ]);
    setConfirmed(false);
  }

  function removeBlock(index: number) {
    setDraft((prev) => prev.filter((_, i) => i !== index));
    setConfirmed(false);
  }

  function updateBlockField(index: number, field: "inicioHora" | "finFecha" | "finHora", value: string) {
    setDraft((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        if (field === "inicioHora") return { ...item, inicio: { ...item.inicio, hora: value } };
        if (field === "finFecha") return { ...item, fin: { ...item.fin, fecha: value } };
        return { ...item, fin: { ...item.fin, hora: value } };
      }),
    );
    setConfirmed(false);
  }

  async function rereadAfterUncertain() {
    if (submitLock.current) return;
    submitLock.current = true;
    const ctrl = new AbortController();
    controllerRef.current = ctrl;
    setSubmitting(true);
    try {
      const fresh = await read<OwnerBlocksResponse>(
        blocksApiPath(establishmentId, resource.recursoId, date),
        ctrl.signal,
        session.bearer,
      );
      if (ctrl.signal.aborted) return;
      if (fresh.estadoConfiguracion === "registrada") {
        if (sameBlockSet(fresh.bloques.map((b) => ({ inicio: b.inicio, fin: b.fin })), draft)) {
          setUncertainOutcome(undefined);
          setPostError(undefined);
          setPostNotice(
            `La configuración vigente (${fresh.revisionConfiguracion}) coincide con tu propuesta. Se conserva la lectura actual.`,
          );
          setEditing(false);
          retry();
        } else {
          setUncertainOutcome(undefined);
          setPostError(
            `La configuración vigente (${fresh.revisionConfiguracion}) difiere de tu borrador. Revisa las diferencias antes de intentar otro envío.`,
          );
          setConflictServer({ revision: fresh.revisionConfiguracion, bloques: fresh.bloques });
        }
      } else {
        setUncertainOutcome(undefined);
        setPostError("La configuración pasó a estado indeterminado. Relee la vista antes de continuar.");
        retry();
      }
    } catch (error) {
      if (ctrl.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        session.expired();
        return;
      }
      setPostError("No se pudo recuperar la lectura privada vigente. Reintenta releer antes de enviar.");
    } finally {
      submitLock.current = false;
      controllerRef.current = null;
      if (!ctrl.signal.aborted) setSubmitting(false);
    }
  }

  async function submitRevision() {
    if (submitLock.current || !confirmed || uncertainOutcome || conflictServer) return;
    const errors = validateBlockSet(date, draft);
    if (errors.length > 0) return;

    submitLock.current = true;
    const ctrl = new AbortController();
    controllerRef.current = ctrl;
    setSubmitting(true);
    setPostError(undefined);
    setPostNotice(undefined);

    const payload: OwnerBlocksRevisionInput = {
      fecha: date,
      revisionEsperada: expectedRevision,
      bloques: draft.map((b) => ({
        inicio: { fecha: b.inicio.fecha, hora: b.inicio.hora },
        fin: { fecha: b.fin.fecha, hora: b.fin.hora },
      })),
    };

    try {
      const saved = await writeOwner<OwnerBlocksRevisionResponse>(
        revisionBlocksApiPath(establishmentId, resource.recursoId),
        "POST",
        [200, 201],
        session.bearer,
        ctrl.signal,
        payload,
      );
      if (ctrl.signal.aborted) return;

      if (!saved.cambioAplicado) {
        setEditing(false);
        setPostNotice(
          `No hubo modificación efectiva (cambioAplicado: false). Se mantiene la revisión vigente ${saved.revisionConfiguracion}.`,
        );
        retry();
        return;
      }

      setEditing(false);
      setRereadPendingAfter201(saved.revisionConfiguracion);
      setPostNotice(`Nueva revisión ${saved.revisionConfiguracion} guardada correctamente.`);
      retry();
    } catch (error) {
      if (ctrl.signal.aborted) return;
      const status = error instanceof ApiError ? error.status : 0;
      const code = error instanceof ApiError ? error.code : undefined;

      if (status === 401) {
        session.expired();
        return;
      }
      if (status === 403) {
        setPostError("Acceso denegado (403) para editar bloques de este recurso.");
        return;
      }
      if (status === 404) {
        setPostError("Recurso o establecimiento no encontrado en tu cuenta (404).");
        return;
      }
      if (status === 400) {
        setPostError("La API rechazó la estructura civil enviada (400). Revisa los bloques del borrador.");
        return;
      }
      if (status === 409) {
        if (code === "revision_desactualizada") {
          try {
            const fresh = await read<OwnerBlocksResponse>(
              blocksApiPath(establishmentId, resource.recursoId, date),
              ctrl.signal,
              session.bearer,
            );
            if (!ctrl.signal.aborted && fresh.estadoConfiguracion === "registrada") {
              setConflictServer({ revision: fresh.revisionConfiguracion, bloques: fresh.bloques });
              setConfirmed(false);
              setPostError(conflictMessages.revision_desactualizada);
              return;
            }
          } catch (readErr) {
            if (readErr instanceof ApiError && readErr.status === 401) {
              session.expired();
              return;
            }
          }
          setPostError(
            "La configuración cambió en el servidor (409 revision_desactualizada), pero no se pudo releer la revisión vigente. Tu borrador se conserva.",
          );
          return;
        }
        setPostError(
          (code && Object.hasOwn(conflictMessages, code) ? conflictMessages[code] : undefined) ??
            "Conflicto contractual (409). Tu borrador se conserva sin cambios aplicados.",
        );
        return;
      }

      setUncertainOutcome(
        status === 503
          ? "Servicio no disponible (503). No se asume éxito ni cancelación; debes releer la configuración vigente antes de reintentar."
          : "Resultado incierto por timeout o corte de comunicación. No se asume éxito ni cancelación; relee la configuración vigente antes de reintentar.",
      );
    } finally {
      submitLock.current = false;
      controllerRef.current = null;
      if (!ctrl.signal.aborted) setSubmitting(false);
    }
  }

  const validationErrors = editing ? validateBlockSet(date, draft) : [];
  const changeSummary = editing ? summarizeBlockChanges(data.bloques, draft) : undefined;

  return (
    <>
      <div className="owner-card-top">
        <span className="status-badge status-active">Configuración registrada</span>
        <span className="draft-badge" title={`Revisión: ${data.revisionConfiguracion}`}>Revisión: {data.revisionConfiguracion}</span>
      </div>
      <p className="muted">
        Referencia temporal: <code>{data.referenciaTemporal}</code> · Solo configuración privada (no acredita disponibilidad ni ausencia de compromisos).
      </p>

      {postNotice && <p className="owner-notice" role="status">{postNotice}</p>}
      {postError && <p className="owner-notice owner-problem" role="alert">{postError}</p>}

      {!editing && (
        <>
          {data.bloques.length === 0 ? (
            <div className="owner-notice" role="status">
              <strong>Configuración registrada vacía</strong>
              <p>La revisión <code>{data.revisionConfiguracion}</code> está registrada sin bloques para {data.fecha}.</p>
            </div>
          ) : (
            <ul className="plain-list calendar-blocks-list">
              {data.bloques.map((b) => {
                const nocturnal = b.fin.fecha !== b.inicio.fecha;
                return (
                  <li key={b.bloqueId} className="calendar-block-item">
                    <div className="owner-card-top">
                      <strong>{b.inicio.hora} – {b.fin.hora}</strong>
                      {nocturnal && <span className="draft-badge">Bloque nocturno</span>}
                    </div>
                    <p>
                      Inicio: <strong>{b.inicio.fecha} {b.inicio.hora}</strong> · Fin: <strong>{b.fin.fecha} {b.fin.hora}</strong>
                    </p>
                    <p className="muted">ID bloque: <code>{b.bloqueId}</code></p>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="owner-actions">
            <button
              type="button"
              className="button primary"
              disabled={Boolean(eligibilityReason)}
              onClick={startEditing}
            >
              Editar bloques
            </button>
          </div>
          {eligibilityReason && <p className="note">{eligibilityReason}</p>}
        </>
      )}

      {editing && (
        <div className="editor-panel" aria-label="Editor de bloques horarios">
          <div className="owner-notice" role="status">
            <strong>Editando conjunto completo para {date}</strong>
            <p>
              Revisión esperada: <code>{expectedRevision}</code> · Los extremos civiles usan <code>America/Lima</code>.
              {isDirty && " Tienes cambios sin guardar."}
            </p>
          </div>

          {uncertainOutcome && (
            <div className="owner-notice owner-problem" role="alert">
              <p>{uncertainOutcome}</p>
              <button type="button" className="button secondary" disabled={submitting} onClick={rereadAfterUncertain}>
                {submitting ? "Releyendo…" : "Releer configuración vigente"}
              </button>
            </div>
          )}

          {conflictServer && (
            <div className="editor-conflict-box" role="alert">
              <h3>Comparación por revisión desactualizada (409)</h3>
              <p className="muted">
                Tu revisión esperada era <code>{expectedRevision}</code>, pero el servidor ahora tiene <code>{conflictServer.revision}</code>. Revisa antes de decidir cómo continuar.
              </p>
              <div className="editor-conflict-grid">
                <div className="editor-conflict-col">
                  <strong>Vigente en servidor ({conflictServer.revision})</strong>
                  <ul className="plain-list">
                    {conflictServer.bloques.map((b, i) => (
                      <li key={i}>{b.inicio.fecha} {b.inicio.hora} → {b.fin.fecha} {b.fin.hora}</li>
                    ))}
                  </ul>
                </div>
                <div className="editor-conflict-col">
                  <strong>Tu borrador conservado</strong>
                  <ul className="plain-list">
                    {draft.map((b, i) => (
                      <li key={i}>{b.inicio.fecha} {b.inicio.hora} → {b.fin.fecha} {b.fin.hora}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="owner-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    setExpectedRevision(conflictServer.revision);
                    setConflictServer(undefined);
                    setPostError(undefined);
                    setConfirmed(false);
                    retry();
                  }}
                >
                  Usar revisión {conflictServer.revision} y seguir editando borrador
                </button>
                <button type="button" className="button secondary" onClick={finishCancel}>
                  Descartar borrador
                </button>
              </div>
            </div>
          )}

          <div className="editor-rows">
            {draft.map((block, index) => {
              const nocturnal = block.fin.fecha !== block.inicio.fecha;
              return (
                <div key={index} className="editor-row">
                  <div className="owner-card-top">
                    <strong>Bloque {index + 1}</strong>
                    <div className="owner-actions" style={{ marginBlock: 0 }}>
                      {nocturnal && <span className="draft-badge">Bloque nocturno</span>}
                      <button
                        type="button"
                        className="button secondary"
                        disabled={submitting}
                        onClick={() => removeBlock(index)}
                      >
                        Retirar
                      </button>
                    </div>
                  </div>
                  <div className="editor-row-fields">
                    <label>
                      Inicio ({block.inicio.fecha})
                      <input
                        type="time"
                        value={block.inicio.hora}
                        disabled={submitting}
                        onChange={(e) => updateBlockField(index, "inicioHora", e.target.value)}
                      />
                    </label>
                    <label>
                      Fecha fin
                      <input
                        type="date"
                        value={block.fin.fecha}
                        disabled={submitting}
                        onChange={(e) => updateBlockField(index, "finFecha", e.target.value)}
                      />
                    </label>
                    <label>
                      Hora fin
                      <input
                        type="time"
                        value={block.fin.hora}
                        disabled={submitting}
                        onChange={(e) => updateBlockField(index, "finHora", e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="owner-actions">
            <button type="button" className="button secondary" disabled={submitting} onClick={addBlock}>
              + Agregar bloque
            </button>
          </div>

          {validationErrors.length > 0 && (
            <div className="owner-notice owner-problem" role="alert">
              <strong>Revisa las validaciones civiles:</strong>
              <ul className="plain-list">
                {validationErrors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            </div>
          )}

          {changeSummary && (
            <div className="editor-summary-box">
              <h3>Resumen de cambios</h3>
              {!changeSummary.hasChanges ? (
                <p className="muted">Sin cambios respecto a la revisión {expectedRevision}.</p>
              ) : (
                <ul className="plain-list">
                  {changeSummary.modified.map((m, i) => (
                    <li key={`m-${i}`}>
                      Modificado: {m.before.inicio.hora}–{m.before.fin.hora} ({m.before.fin.fecha}) →{" "}
                      <strong>{m.after.inicio.hora}–{m.after.fin.hora} ({m.after.fin.fecha})</strong>
                    </li>
                  ))}
                  {changeSummary.added.map((a, i) => (
                    <li key={`a-${i}`}>
                      Agregado: <strong>{a.inicio.fecha} {a.inicio.hora} – {a.fin.fecha} {a.fin.hora}</strong>
                    </li>
                  ))}
                  {changeSummary.removed.map((r, i) => (
                    <li key={`r-${i}`}>
                      Retirado: {r.inicio.fecha} {r.inicio.hora} – {r.fin.fecha} {r.fin.hora}
                    </li>
                  ))}
                </ul>
              )}
              <p className="note">
                Las validaciones locales no sustituyen las guardas de compromisos, arrastres externos, cobertura ni titularidad del backend.
              </p>
            </div>
          )}

          <label className="owner-checkbox">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={submitting || validationErrors.length > 0 || Boolean(uncertainOutcome) || Boolean(conflictServer)}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>Confirmo enviar el conjunto completo de bloques para la revisión {expectedRevision}.</span>
          </label>

          {confirmCancel && (
            <div className="owner-notice owner-problem" role="alert">
              <p>Tienes cambios sin guardar. ¿Confirmas cancelar la edición y descartar el borrador?</p>
              <div className="owner-actions">
                <button type="button" className="button secondary" onClick={() => setConfirmCancel(false)}>
                  Seguir editando
                </button>
                <button type="button" className="button primary" onClick={finishCancel}>
                  Descartar y cancelar
                </button>
              </div>
            </div>
          )}

          <div className="owner-actions">
            <button
              type="button"
              className="button primary"
              disabled={
                submitting ||
                !confirmed ||
                validationErrors.length > 0 ||
                Boolean(uncertainOutcome) ||
                Boolean(conflictServer)
              }
              onClick={submitRevision}
            >
              {submitting ? "Guardando nueva revisión…" : "Guardar nueva revisión"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={submitting}
              onClick={() => (isDirty ? setConfirmCancel(true) : finishCancel())}
            >
              Cancelar edición
            </button>
          </div>
        </div>
      )}
    </>
  );
}
