import { useState, type FormEvent } from "react";
import type { ApiDocument } from "../../../shared/api/httpClient";
import { Loading, ReadError } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import type { CivilInstant } from "../../../shared/types/common";
import { tariffText } from "../../../shared/utils/formatters";
import type { PlaceResource } from "../../establecimientos";
import { availabilityOperation, availabilityPath } from "../api/disponibilidad.api";
import type { CourtAvailability } from "../types/disponibilidad";

type Resources = PlaceResource[];
type ResourceItem = Resources[number];

const reasons: Record<string, string> = {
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

const statusMeta = {
  "compatible-segun-evidencia": { label: "Disponible", tone: "available", detail: "Compatible según evidencia sintética" },
  impedido: { label: "No disponible", tone: "unavailable", detail: "Impedido por evidencia" },
  "no-determinable": { label: "Indeterminado", tone: "indeterminate", detail: "Sin acreditación suficiente" },
} as const;

export function CourtAvailabilityPanel({ resources }: { resources: Resources }) {
  const { result, retry } = useRead<ApiDocument>("/openapi.json");
  const available = result.status === "ready" &&
    Boolean(result.data?.paths?.[availabilityOperation]?.get?.responses?.["200"]);

  return (
    <section className="panel availability" aria-labelledby="availability-heading">
      <h2 id="availability-heading">Consultar disponibilidad</h2>
      {result.status === "loading" && <p role="status">Verificando la consulta de disponibilidad…</p>}
      {result.status === "error" && <ReadError error={result.error} retry={retry} />}
      {result.status === "ready" && !available && (
        <p>La consulta de disponibilidad aún no está habilitada.</p>
      )}
      {available && (resources.length > 0
        ? <AvailabilityForm resources={resources} />
        : <p>No hay canchas publicadas para consultar.</p>)}
    </section>
  );
}

function AvailabilityForm({ resources }: { resources: Resources }) {
  const [query, setQuery] = useState<{ path: string; resource: ResourceItem; revision: number }>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const resourceId = String(data.get("recurso") ?? "");
    const date = String(data.get("fecha") ?? "");
    const resource = resources.find((entry) => entry.recursoId === resourceId);
    if (!resource || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const path = availabilityPath(resourceId, date);
    setQuery((current) => ({ path, resource, revision: (current?.revision ?? 0) + 1 }));
  }

  return (
    <>
      <p className="muted">
        Consulta informativa con evidencia sintética (sin reserva confirmada en tiempo real ni retención de bloques). Horarios en America/Lima.
      </p>
      <form className="availability-form" onSubmit={submit} onChange={() => setQuery(undefined)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="availability-resource">Recurso / cancha</label>
            <select id="availability-resource" name="recurso" required>
              {resources.map((resource) => (
                <option key={resource.recursoId} value={resource.recursoId}>{resource.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="availability-date">Fecha</label>
            <input id="availability-date" type="date" name="fecha" min="0001-01-01" max="9999-12-31" required />
          </div>
        </div>
        <button className="button primary">Consultar disponibilidad</button>
      </form>
      {query && (
        <AvailabilityResult
          key={query.revision}
          path={query.path}
          resource={query.resource}
        />
      )}
    </>
  );
}

function formatReasons(codes: string[]) {
  return codes.map((code) => (Object.hasOwn(reasons, code) ? reasons[code] : "Motivo sin descripción")).join(" · ");
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

function formatIsoDate(date: CivilInstant["fecha"]) {
  return [String(date.anio).padStart(4, "0"), twoDigits(date.mes), twoDigits(date.dia)].join("-");
}

function formatTime(hora: CivilInstant["hora"]) {
  return twoDigits(hora.hora) + ":" + twoDigits(hora.minuto);
}

function AvailabilityResult({
  path,
  resource,
}: {
  path: string;
  resource: ResourceItem;
}) {
  const { result, retry } = useRead<CourtAvailability>(path);
  if (result.status === "loading") return <Loading text="Consultando disponibilidad…" />;
  if (result.status === "error") {
    return <ReadError error={result.error} retry={retry} missing="Cancha no encontrada o no publicada." />;
  }

  const data = result.data;
  if (data.estadoConfiguracion === "no-determinable") {
    return (
      <div className="state" role="status">
        <strong>Configuración indeterminada</strong>
        <p>{formatReasons(data.motivosNoDeterminable)}</p>
      </div>
    );
  }
  if (data.bloques.length === 0) {
    return (
      <div className="state" role="status">
        Configuración acreditada sin bloques para esta fecha.
      </div>
    );
  }

  const tariffLabel = resource.tarifaReferencial ? tariffText(resource.tarifaReferencial) : "No publicada";

  return (
    <div>
      <p className="availability-count" role="status">
        {data.bloques.length} {data.bloques.length === 1 ? "bloque consultado" : "bloques consultados"} · {resource.nombre}
      </p>
      <div className="availability-table-wrap">
        <table className="availability-table">
          <thead>
            <tr>
              <th scope="col">Hora</th>
              <th scope="col">Estado</th>
              <th scope="col">Tarifa referencial</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {data.bloques.map(({ inicio, fin, ...block }, index) => {
              const startDate = formatIsoDate(inicio.fecha);
              const endDate = formatIsoDate(fin.fecha);
              const startTime = formatTime(inicio.hora);
              const endTime = formatTime(fin.hora);
              const nocturnal = startDate !== endDate;
              const meta = statusMeta[block.resultado];
              const reasonText = block.resultado === "impedido"
                ? formatReasons([block.motivo])
                : block.resultado === "no-determinable"
                  ? formatReasons(block.motivos)
                  : meta.detail;

              return (
                <tr key={index}>
                  <td data-label="Hora" className="availability-time-cell">
                    <strong>{startTime} – {endTime}</strong>
                    {nocturnal && (
                      <span className="availability-night-tag">
                        Bloque nocturno · termina {twoDigits(fin.fecha.dia)}/{twoDigits(fin.fecha.mes)}/{fin.fecha.anio}
                      </span>
                    )}
                  </td>
                  <td data-label="Estado">
                    <span className={"availability-pill is-" + meta.tone}>{meta.label}</span>
                    <small className="availability-reason">{reasonText}</small>
                  </td>
                  <td data-label="Tarifa referencial">{tariffLabel}</td>
                  <td data-label="Acción">
                    <span className="muted availability-no-action">
                      {block.resultado === "compatible-segun-evidencia"
                        ? "Reserva directa pendiente"
                        : block.resultado === "impedido"
                          ? "No disponible"
                          : "Sin acreditación"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
