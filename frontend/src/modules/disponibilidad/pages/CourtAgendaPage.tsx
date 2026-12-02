import { useEffect, useState } from "react";
import { ApiError, type ApiDocument } from "../../../shared/api/httpClient";
import { EmptyState, Loading, ReadError } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import type { CivilInstant } from "../../../shared/types/common";
import { isIsoDate, tariffText, todayLima, twoDigits } from "../../../shared/utils/formatters";
import { catalogPath, type PlaceResponse } from "../../establecimientos";
import { agendaOperation } from "../api/disponibilidad.api";
import { useAgendaFeed } from "../hooks/useAgendaFeed";
import type { RealtimeStatus } from "../hooks/useAgendaRealtime";
import type {
  AgendaBlockState,
  CourtAgendaBlock,
} from "../types/disponibilidad";

const reasonLabels: Record<string, string> = {
  "uso-incompatible": "Uso incompatible",
  "recurso-no-acreditado": "Recurso sin acreditar",
  "configuracion-desconocida": "Configuración desconocida",
  "seleccion-desactualizada": "Selección desactualizada",
  "evidencia-espacial-insuficiente": "Evidencia espacial insuficiente",
  "dependencia-fuera-del-alcance": "Dependencia fuera del alcance",
  "cobertura-de-ocupaciones-insuficiente": "Cobertura de ocupaciones insuficiente",
  "evidencia-contradictoria": "Evidencia contradictoria",
  "vision-no-coherente": "Visión de lectura no coherente",
};

const stateMeta: Record<AgendaBlockState, { label: string; tone: string }> = {
  libre: { label: "Libre", tone: "libre" },
  reservado: { label: "Reservado", tone: "reservado" },
  bloqueado: { label: "Bloqueado", tone: "bloqueado" },
  impedido: { label: "No disponible", tone: "impedido" },
  indeterminado: { label: "Por verificar", tone: "indeterminado" },
};

function formatDateObj(d: CivilInstant["fecha"]): string {
  return `${String(d.anio).padStart(4, "0")}-${twoDigits(d.mes)}-${twoDigits(d.dia)}`;
}

function formatTimeObj(h: CivilInstant["hora"]): string {
  return `${twoDigits(h.hora)}:${twoDigits(h.minuto)}`;
}

function blockKey(block: Pick<CourtAgendaBlock, "inicio" | "fin">): string {
  return `${formatDateObj(block.inicio.fecha)}T${formatTimeObj(block.inicio.hora)}|${formatDateObj(block.fin.fecha)}T${formatTimeObj(block.fin.hora)}`;
}

function formatReasons(codes: string[]): string {
  return codes.map((code) => (Object.hasOwn(reasonLabels, code) ? reasonLabels[code] : code)).join(" · ");
}

function formatConsultedAt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "short",
    timeStyle: "medium",
    hour12: false,
  }).format(parsed);
}

const realtimeMeta: Record<RealtimeStatus, { label: string; tone: string }> = {
  active: { label: "Actualización en tiempo real activa", tone: "active" },
  connecting: { label: "Reconectando…", tone: "reconnecting" },
  reconnecting: { label: "Reconectando…", tone: "reconnecting" },
  degraded: { label: "Actualización periódica", tone: "periodic" },
  disabled: { label: "Actualización periódica", tone: "periodic" },
};

export function CourtAgendaPage({ establishmentId, resourceId }: { establishmentId: string; resourceId: string }) {
  const placeRead = useRead<PlaceResponse>(catalogPath + "/" + encodeURIComponent(establishmentId));
  const apiRead = useRead<ApiDocument>("/openapi.json");
  const backUrl = "/establecimientos/" + encodeURIComponent(establishmentId);

  if (placeRead.result.status === "loading" || apiRead.result.status === "loading") {
    return (
      <>
        <a className="back-link" href={backUrl}>← Volver al establecimiento</a>
        <Loading text="Cargando información de la cancha…" />
      </>
    );
  }

  if (placeRead.result.status === "error") {
    return (
      <>
        <a className="back-link" href={backUrl}>← Volver al establecimiento</a>
        <ReadError error={placeRead.result.error} retry={placeRead.retry} missing="Establecimiento no encontrado." />
      </>
    );
  }

  if (apiRead.result.status === "error") {
    return (
      <>
        <a className="back-link" href={backUrl}>← Volver al establecimiento</a>
        <ReadError error={apiRead.result.error} retry={apiRead.retry} />
      </>
    );
  }

  const place = placeRead.result.data.establecimiento;
  const resource = place.recursos.find((r) => r.recursoId === resourceId);
  const agendaAvailable = Boolean(apiRead.result.data?.paths?.[agendaOperation]?.get?.responses?.["200"]);

  if (place.categoria !== "cancha" || !resource) {
    return (
      <>
        <a className="back-link" href={backUrl}>← Volver a {place.nombrePublico}</a>
        <EmptyState title="Cancha no encontrada en este establecimiento.">
          <p className="muted">El recurso solicitado no pertenece a este establecimiento o no corresponde a una cancha compatible.</p>
          <a className="button secondary" href={backUrl}>Volver al establecimiento</a>
        </EmptyState>
      </>
    );
  }

  if (!agendaAvailable) {
    return (
      <>
        <a className="back-link" href={backUrl}>← Volver a {place.nombrePublico}</a>
        <EmptyState title="La agenda pública R3 no está habilitada en este entorno." />
      </>
    );
  }

  return (
    <CourtAgendaWorkspace
      establishmentId={establishmentId}
      placeName={place.nombrePublico}
      resource={resource}
      backUrl={backUrl}
    />
  );
}

function CourtAgendaWorkspace({
  establishmentId,
  placeName,
  resource,
  backUrl,
}: {
  establishmentId: string;
  placeName: string;
  resource: PlaceResponse["establecimiento"]["recursos"][number];
  backUrl: string;
}) {
  const [date, setDate] = useState<string>(() => {
    const param = new URLSearchParams(location.search).get("fecha");
    return isIsoDate(param) ? param : todayLima();
  });
  const [selectedKey, setSelectedKey] = useState<string>();

  const feed = useAgendaFeed(resource.recursoId, date, true);

  function changeDate(nextDate: string) {
    if (!isIsoDate(nextDate)) return;
    setSelectedKey(undefined);
    setDate(nextDate);
    const params = new URLSearchParams(location.search);
    params.set("fecha", nextDate);
    history.replaceState(null, "", `/establecimientos/${encodeURIComponent(establishmentId)}/recursos/${encodeURIComponent(resource.recursoId)}?${params.toString()}`);
  }

  useEffect(() => {
    if (!selectedKey || feed.status !== "ready" || !feed.data || feed.data.estadoConfiguracion !== "acreditada") {
      setSelectedKey(undefined);
      return;
    }
    const stillFree = feed.data.bloques.some(
      (b) => b.estado === "libre" && blockKey(b) === selectedKey,
    );
    if (!stillFree) setSelectedKey(undefined);
  }, [feed.status, feed.data, selectedKey]);

  const selectedBlock =
    feed.status === "ready" && feed.data?.estadoConfiguracion === "acreditada"
      ? feed.data.bloques.find((b) => b.estado === "libre" && blockKey(b) === selectedKey)
      : undefined;

  const tariffLabel = resource.tarifaReferencial ? tariffText(resource.tarifaReferencial) : "No publicada";

  return (
    <div className="agenda-page">
      <a className="back-link" href={backUrl}>← Volver a {placeName}</a>

      <header className="detail-hero tone-cancha">
        <p>{placeName} · Agenda pública (America/Lima)</p>
        <h1>{resource.nombre}</h1>
        <div className="agenda-meta-row">
          {resource.capacidadReferencial !== undefined && (
            <span>Capacidad referencial: <strong>{resource.capacidadReferencial} personas</strong></span>
          )}
          <span>Tarifa referencial: <strong>{tariffLabel}</strong></span>
        </div>
      </header>

      <section className="panel demo-notice" aria-label="Aviso de datos sintéticos">
        <strong>Demostración con datos sintéticos</strong>
        <p className="muted">
          Esta agenda es informativa (<code>America/Lima</code>). No garantiza disponibilidad en tiempo real, no retiene bloques y no inicia reservas confirmadas.
        </p>
      </section>

      <section className="panel agenda-controls" aria-label="Controles de consulta">
        <div className="agenda-controls-grid">
          <label htmlFor="agenda-date">
            Fecha de consulta
            <input
              id="agenda-date"
              type="date"
              value={date}
              min="0001-01-01"
              max="9999-12-31"
              onChange={(e) => changeDate(e.target.value)}
            />
          </label>
          <div className="agenda-refresh-box">
            <button
              type="button"
              className="button secondary"
              onClick={feed.refresh}
              disabled={feed.refreshing}
            >
              {feed.refreshing ? "Actualizando…" : "Actualizar disponibilidad"}
            </button>
            <div className="agenda-status-row">
              <span
                className={"agenda-rt-badge is-" + realtimeMeta[feed.realtimeStatus].tone}
                data-realtime-status={feed.realtimeStatus}
              >
                {realtimeMeta[feed.realtimeStatus].label}
              </span>
              {feed.refreshing && (
                <span className="muted agenda-syncing-text" role="status">
                  Actualizando agenda…
                </span>
              )}
              {feed.status === "ready" && feed.data && (
                <p
                  className="muted agenda-updated-at"
                  role="status"
                  data-revision={feed.data.estadoConfiguracion === "acreditada" ? feed.data.revisionConfiguracion : undefined}
                >
                  Última consulta exitosa: <strong>{formatConsultedAt(feed.data.consultadaEn)}</strong> (America/Lima)
                </p>
              )}
            </div>
          </div>
        </div>

        <ul className="agenda-legend" aria-label="Leyenda de estados">
          {Object.entries(stateMeta).map(([key, meta]) => (
            <li key={key}>
              <span className={"agenda-pill is-" + meta.tone}>{meta.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-label="Horarios de la cancha">
        <div className="section-heading">
          <h2>Horarios para {date}</h2>
          <span className="muted">Refresco automático cada 30 s si la pestaña está visible</span>
        </div>

        {feed.status === "loading" && <Loading text="Consultando agenda de la cancha…" />}
        {feed.status === "error" && (
          <AgendaError error={feed.error} retry={feed.refresh} />
        )}

        {feed.status === "ready" && feed.data && feed.data.estadoConfiguracion === "no-determinable" && (
          <div className="state" role="status">
            <strong>Configuración indeterminada</strong>
            <p>{formatReasons(feed.data.motivosNoDeterminable)}</p>
          </div>
        )}

        {feed.status === "ready" && feed.data && feed.data.estadoConfiguracion === "acreditada" && feed.data.bloques.length === 0 && (
          <div className="state" role="status">
            <strong>Configuración acreditada sin bloques</strong>
            <p>La revisión <code>{feed.data.revisionConfiguracion}</code> no tiene bloques configurados para {feed.data.fecha}.</p>
          </div>
        )}

        {feed.status === "ready" && feed.data && feed.data.estadoConfiguracion === "acreditada" && feed.data.bloques.length > 0 && (
          <div className="availability-table-wrap">
            <table className="availability-table">
              <thead>
                <tr>
                  <th scope="col">Horario</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Tarifa referencial</th>
                  <th scope="col">Selección</th>
                </tr>
              </thead>
              <tbody>
                {feed.data.bloques.map((block) => {
                  const key = blockKey(block);
                  const startDate = formatDateObj(block.inicio.fecha);
                  const endDate = formatDateObj(block.fin.fecha);
                  const startTime = formatTimeObj(block.inicio.hora);
                  const endTime = formatTimeObj(block.fin.hora);
                  const nocturnal = startDate !== endDate;
                  const meta = stateMeta[block.estado];
                  const isFree = block.estado === "libre";
                  const isSelected = isFree && selectedKey === key;

                  const detailText =
                    block.estado === "impedido"
                      ? formatReasons([block.motivo])
                      : block.estado === "indeterminado"
                        ? formatReasons(block.motivos)
                        : undefined;

                  return (
                    <tr key={key} className={isSelected ? "agenda-row-selected" : undefined}>
                      <td data-label="Horario" className="availability-time-cell">
                        <strong>{startTime} – {endTime}</strong>
                        {nocturnal && (
                          <span className="availability-night-tag">
                            Bloque nocturno · termina {twoDigits(block.fin.fecha.dia)}/{twoDigits(block.fin.fecha.mes)}/{block.fin.fecha.anio}
                          </span>
                        )}
                      </td>
                      <td data-label="Estado">
                        <span className={"agenda-pill is-" + meta.tone}>{meta.label}</span>
                        {detailText && <small className="availability-reason">{detailText}</small>}
                      </td>
                      <td data-label="Tarifa referencial">{tariffLabel}</td>
                      <td data-label="Selección">
                        {isFree ? (
                          <button
                            type="button"
                            className={`button ${isSelected ? "primary" : "secondary"} availability-action`}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedKey(isSelected ? undefined : key)}
                          >
                            {isSelected ? "Seleccionado" : "Seleccionar"}
                          </button>
                        ) : (
                          <span className="muted availability-no-action">No seleccionable</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel agenda-summary" aria-label="Resumen de selección">
        <div>
          <h2>Selección actual</h2>
          {selectedBlock ? (
            <p>
              Bloque libre seleccionado: <strong>{formatTimeObj(selectedBlock.inicio.hora)} – {formatTimeObj(selectedBlock.fin.hora)}</strong> ({date}).
            </p>
          ) : (
            <p className="muted">Selecciona un bloque en estado Libre para previsualizarlo.</p>
          )}
          <small className="muted">
            El inicio de reserva directa de cancha permanece deshabilitado hasta contar con el contrato backend correspondiente.
          </small>
        </div>
        <button type="button" className="button primary" disabled>
          Continuar con la reserva
        </button>
      </section>
    </div>
  );
}

function AgendaError({ error, retry }: { error: unknown; retry: () => void }) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 404) {
    return (
      <div className="state state-error" role="alert">
        <p>Cancha no encontrada o no disponible para consulta pública (HTTP 404).</p>
        <button type="button" className="button secondary" onClick={retry}>Reintentar consulta</button>
      </div>
    );
  }
  if (status === 400) {
    return (
      <div className="state state-error" role="alert">
        <p>Fecha o parámetros inválidos para la consulta de agenda (HTTP 400).</p>
      </div>
    );
  }
  return <ReadError error={error} retry={retry} />;
}
