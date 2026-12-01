import { useEffect, useMemo, useState } from "react";
import {
  blocksApiPath,
  hoursApiPath,
  ownerCalendarRoute,
  resourcesApiPath,
  type OwnerBlocksResponse,
  type OwnerBusinessHours,
  type OwnerResourceList,
} from "../api/owner";
import { useRead } from "../api/use-read";
import { EstablishmentSelector, OwnerHeading, PrivateError, type OwnerSession } from "../components/OwnerUi";
import { EmptyState, Loading } from "../components/States";

const monthNames = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const weekdayHeaders = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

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

export function OwnerCalendarPage({ session, search }: { session: OwnerSession; search: string }) {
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
        Consulta privada de horarios comerciales y bloques configurados por fecha civil de inicio (<code>America/Lima</code> · solo lectura).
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
  onChangeEstablishment,
  onSelectResource,
  onSelectDate,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceParam: string;
  selectedDate: string;
  onChangeEstablishment: () => void;
  onSelectResource: (id: string) => void;
  onSelectDate: (date: string) => void;
}) {
  const hoursRead = useRead<OwnerBusinessHours>(hoursApiPath(establishmentId), session.bearer);
  const resourcesRead = useRead<OwnerResourceList>(resourcesApiPath(establishmentId) + "?limite=50", session.bearer);

  const courts = useMemo(() => {
    if (resourcesRead.result.status !== "ready") return [];
    return resourcesRead.result.data.recursos.filter(
      (r) => r.modalidad === "gras_sintetico" || r.modalidad === "cancha",
    );
  }, [resourcesRead.result]);

  const activeResourceId = useMemo(() => {
    if (!courts.length) return "";
    if (resourceParam && courts.some((c) => c.recursoId === resourceParam)) return resourceParam;
    return courts[0].recursoId;
  }, [courts, resourceParam]);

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
              disabled={!courts.length}
              onChange={(e) => onSelectResource(e.target.value)}
            >
              {!courts.length && <option value="">Sin canchas compatibles</option>}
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
              onChange={(e) => {
                if (isIsoDate(e.target.value)) onSelectDate(e.target.value);
              }}
            />
          </label>
          <div className="owner-actions">
            <button type="button" className="button secondary" onClick={() => onSelectDate(todayLima())}>
              Hoy
            </button>
            <button type="button" className="button secondary" onClick={onChangeEstablishment}>
              Cambiar establecimiento
            </button>
          </div>
        </div>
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
                    className={`calendar-day ${cell.date === selectedDate ? "is-selected" : ""}`}
                    aria-pressed={cell.date === selectedDate}
                    onClick={() => onSelectDate(cell.date!)}
                  >
                    {cell.day}
                  </button>
                ) : (
                  <span key={`empty-${index}`} className="calendar-day is-empty" aria-hidden="true" />
                )
              ))}
            </div>
            <p className="note">
              Selecciona una fecha civil de inicio en <code>America/Lima</code> para consultar los bloques configurados. Este selector no muestra ocupación ni disponibilidad.
            </p>
          </section>

          <div className="owner-calendar-side">
            <section className="panel" aria-label="Detalle de bloques configurados">
              <h2>Bloques configurados · {selectedDate}</h2>
              {!activeResourceId ? (
                <EmptyState title="Este establecimiento no tiene canchas propias registradas." />
              ) : (
                <BlocksDetailPanel
                  session={session}
                  establishmentId={establishmentId}
                  resourceId={activeResourceId}
                  date={selectedDate}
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
  resourceId,
  date,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceId: string;
  date: string;
}) {
  const { result, retry } = useRead<OwnerBlocksResponse>(
    blocksApiPath(establishmentId, resourceId, date),
    session.bearer,
  );

  if (result.status === "loading") return <Loading text="Consultando bloques configurados…" />;
  if (result.status === "error") {
    return (
      <PrivateError
        error={result.error}
        retry={retry}
        session={session}
        missing="No se encontró la cancha o no pertenece al establecimiento indicado."
      />
    );
  }

  const data = result.data;

  if (data.estadoConfiguracion === "indeterminada") {
    const reasonText =
      data.motivo === "revisiones_multiples"
        ? "Existen múltiples revisiones registradas para esta fecha (revisiones_multiples)."
        : "No existe una configuración registrada para esta fecha (configuracion_ausente).";
    return (
      <div className="owner-notice owner-problem" role="status">
        <strong>Configuración indeterminada</strong>
        <p>{reasonText}</p>
        <p className="note">Referencia temporal: {data.referenciaTemporal}.</p>
      </div>
    );
  }

  return (
    <>
      <div className="owner-card-top">
        <span className="status-badge status-active">Configuración registrada</span>
        <span className="draft-badge">Revisión: {data.revisionConfiguracion}</span>
      </div>
      <p className="muted">
        Referencia temporal: <code>{data.referenciaTemporal}</code> · Solo configuración privada (no acredita disponibilidad ni ocupación).
      </p>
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
    </>
  );
}
