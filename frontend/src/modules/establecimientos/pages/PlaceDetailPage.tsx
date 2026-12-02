import type { ReactNode } from "react";
import type { ApiDocument } from "../../../shared/api/httpClient";
import { Loading, ReadError } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import { tariffText } from "../../../shared/utils/formatters";
import { catalogPath } from "../api/establecimientos.api";
import { CategoryIcon } from "../components/CategoryIcon";
import { categories, districts, type PlaceResource, type PlaceResponse } from "../types/establecimiento";

const agendaOperation = "/api/v1/demo/canchas/{recursoId}/agenda";
const availabilityOperation = "/api/v1/demo/canchas/{recursoId}/disponibilidad";

export function PlaceDetailPage({
  id,
  backUrl,
  getCourtAgendaUrl,
  renderFallbackAvailability,
}: {
  id: string;
  backUrl: string;
  getCourtAgendaUrl: (establishmentId: string, resourceId: string) => string;
  renderFallbackAvailability?: (resources: PlaceResource[]) => ReactNode;
}) {
  const { result, retry } = useRead<PlaceResponse>(catalogPath + "/" + encodeURIComponent(id));
  const apiRead = useRead<ApiDocument>("/openapi.json");
  const back = <a className="back-link" href={backUrl}>← Volver al catálogo</a>;

  if (result.status === "loading") return <>{back}<Loading text="Cargando la ficha…" /></>;
  if (result.status === "error") return <>{back}<ReadError error={result.error} retry={retry} missing="Establecimiento no encontrado." /></>;

  const place = result.data.establecimiento;
  const paths = apiRead.result.status === "ready" ? apiRead.result.data?.paths : undefined;
  const hasR3Agenda = Boolean(paths?.[agendaOperation]?.get?.responses?.["200"]);
  const hasR2Availability = Boolean(paths?.[availabilityOperation]?.get?.responses?.["200"]);
  return (
    <>
      {back}
      <header className={"detail-hero tone-" + place.categoria}>
        <CategoryIcon category={place.categoria} variant="outline" />
        <p>{categories[place.categoria].singular} · {districts[place.ubicacion.distrito]}</p>
        <h1>{place.nombrePublico}</h1>
        {place.descripcionPublica && <p className="detail-summary">{place.descripcionPublica}</p>}
      </header>
      <div className="detail-grid">
        <div className="section-stack">
          <section className="panel">
            <h2>Servicios</h2>
            {place.servicios.length ? <ul className="chips">{place.servicios.map((service, i) => <li key={i}>{service}</li>)}</ul> : <p className="muted">Sin servicios publicados.</p>}
          </section>
          <section className="panel">
            <h2>{place.categoria === "cancha" ? "Canchas disponibles para consulta" : "Recursos"}</h2>
            {place.recursos.length ? (
              place.categoria === "cancha" ? (
                <div className="court-cards-grid">
                  {place.recursos.map((resource) => (
                    <article className="court-card" key={resource.recursoId}>
                      <h3>{resource.nombre}</h3>
                      {resource.capacidadReferencial !== undefined && (
                        <p>Capacidad referencial: {resource.capacidadReferencial} personas</p>
                      )}
                      {resource.tarifaReferencial && (
                        <p className="court-card-tariff">{tariffText(resource.tarifaReferencial)}</p>
                      )}
                      <div className="court-card-actions">
                        {hasR3Agenda ? (
                          <a
                            className="button primary"
                            href={getCourtAgendaUrl(place.establecimientoId, resource.recursoId)}
                          >
                            Ver disponibilidad
                          </a>
                        ) : (
                          <span className="muted">
                            {apiRead.result.status === "loading"
                              ? "Verificando agenda…"
                              : "Agenda R3 no habilitada en este entorno"}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <ul className="plain-list">{place.recursos.map((resource) => (
                  <li key={resource.recursoId}>
                    <strong>{resource.nombre}</strong>
                    {resource.capacidadReferencial !== undefined && <p>Capacidad referencial: {resource.capacidadReferencial} personas</p>}
                    {resource.tarifaReferencial && <p>Tarifa referencial: {tariffText(resource.tarifaReferencial)}</p>}
                  </li>
                ))}</ul>
              )
            ) : <p className="muted">Sin recursos publicados.</p>}
          </section>
          {place.categoria === "cancha" && !hasR3Agenda && hasR2Availability && renderFallbackAvailability?.(place.recursos)}
          {place.condicionesPublicas.length > 0 && (
            <section className="panel">
              <h2>Condiciones publicadas</h2>
              <ul className="bullets">{place.condicionesPublicas.map((condition, i) => <li key={i}>{condition}</li>)}</ul>
            </section>
          )}
        </div>
        <aside className="section-stack" aria-label="Ubicación, horario y tarifas">
          <section className="panel">
            <h2>Ubicación</h2>
            <p>{place.ubicacion.direccionCivil} · {districts[place.ubicacion.distrito]}</p>
            {place.ubicacion.referencia && <p className="muted">{place.ubicacion.referencia}</p>}
          </section>
          <section className="panel">
            <h2>Horarios de atención</h2>
            {place.horariosAtencion.length ? <ul className="plain-list">{place.horariosAtencion.map((hours, i) => (
              <li key={i}><strong>{hours.dias}</strong><p>{hours.horaApertura}–{hours.horaCierre}</p></li>
            ))}</ul> : <p className="muted">Sin horarios publicados.</p>}
          </section>
          {place.tarifasReferenciales.length > 0 && (
            <section className="panel">
              <h2>Tarifas referenciales</h2>
              <ul className="plain-list">{place.tarifasReferenciales.map((tariff, i) => (
                <li key={i}>{tariff.concepto}<p><strong>{tariffText(tariff)}</strong></p></li>
              ))}</ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
