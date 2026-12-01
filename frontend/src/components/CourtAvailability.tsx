import { useState, type FormEvent } from "react";
import { availabilityOperation, availabilityPath } from "../api/client";
import type { CivilInstant, CourtAvailability, PlaceDetail } from "../api/contracts";
import { useRead } from "../api/use-read";
import { Loading, ReadError } from "./States";

type Resources = PlaceDetail["recursos"];
type ApiDocument = { paths?: Record<string, { get?: { responses?: Record<string, object> } }> };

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

const labels = {
  "compatible-segun-evidencia": "Compatible según la evidencia",
  impedido: "Impedido",
  "no-determinable": "Indeterminado",
};

export function CourtAvailabilityPanel({ resources }: { resources: Resources }) {
  const { result, retry } = useRead<ApiDocument>("/openapi.json");
  const available = result.status === "ready" &&
    Boolean(result.data?.paths?.[availabilityOperation]?.get?.responses?.["200"]);

  return (
    <section className="panel availability" aria-labelledby="availability-heading">
      <h2 id="availability-heading">Disponibilidad de cancha</h2>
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
  const [query, setQuery] = useState<{ path: string; revision: number }>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const resource = String(data.get("recurso") ?? "");
    const date = String(data.get("fecha") ?? "");
    if (!resources.some((entry) => entry.recursoId === resource) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const path = availabilityPath(resource, date);
    setQuery((current) => ({ path, revision: (current?.revision ?? 0) + 1 }));
  }

  return (
    <>
      <p className="muted">La consulta usa evidencia sintética, es informativa y no retiene bloques. Horarios de Lima.</p>
      <form className="availability-form" onSubmit={submit} onChange={() => setQuery(undefined)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="availability-resource">Cancha</label>
            <select id="availability-resource" name="recurso" required>
              {resources.map((resource) => <option key={resource.recursoId} value={resource.recursoId}>{resource.nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="availability-date">Fecha de disponibilidad</label>
            <input id="availability-date" type="date" name="fecha" min="0001-01-01" max="9999-12-31" required />
          </div>
        </div>
        <button className="button secondary">Consultar disponibilidad</button>
      </form>
      {query && <AvailabilityResult key={query.revision} path={query.path} />}
    </>
  );
}

function formatReasons(codes: string[]) {
  return codes.map((code) => Object.hasOwn(reasons, code) ? reasons[code] : "Motivo sin descripción").join(" · ");
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

function BlockTime({ instant }: { instant: CivilInstant }) {
  const { anio, mes, dia } = instant.fecha;
  const date = [String(anio).padStart(4, "0"), twoDigits(mes), twoDigits(dia)].join("-");
  const time = twoDigits(instant.hora.hora) + ":" + twoDigits(instant.hora.minuto);
  return <time dateTime={date + "T" + time}>{time} · {twoDigits(dia)}/{twoDigits(mes)}/{anio}</time>;
}

function AvailabilityResult({ path }: { path: string }) {
  const { result, retry } = useRead<CourtAvailability>(path);
  if (result.status === "loading") return <Loading text="Consultando disponibilidad…" />;
  if (result.status === "error") return (
    <ReadError error={result.error} retry={retry} missing="Cancha no encontrada o no publicada." />
  );

  const data = result.data;
  if (data.estadoConfiguracion === "no-determinable") return (
    <div className="state" role="status">
      <strong>Configuración indeterminada</strong>
      <p>{formatReasons(data.motivosNoDeterminable)}</p>
    </div>
  );
  if (data.bloques.length === 0) return (
    <div className="state" role="status">Configuración acreditada sin bloques para esta fecha.</div>
  );

  return (
    <div>
      <p className="availability-count" role="status">{data.bloques.length} {data.bloques.length === 1 ? "bloque consultado" : "bloques consultados"}</p>
      <ul className="availability-blocks" aria-label="Bloques consultados">
        {data.bloques.map(({ inicio, fin, ...block }, index) => (
          <li key={index} className="availability-block">
            <div className="availability-period">
              <BlockTime instant={inicio} /><span aria-hidden="true">→</span><BlockTime instant={fin} />
            </div>
            <strong className={"availability-status " + block.resultado}>{labels[block.resultado]}</strong>
            {block.resultado === "impedido" && <p>{formatReasons([block.motivo])}</p>}
            {block.resultado === "no-determinable" && <p>{formatReasons(block.motivos)}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
