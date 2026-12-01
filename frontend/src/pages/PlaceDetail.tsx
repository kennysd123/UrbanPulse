import { catalogPath } from "../api/client";
import { categories, districts, type PlaceResponse } from "../api/contracts";
import { useRead } from "../api/use-read";
import { CategoryIcon, tariffText } from "../components/Places";
import { Loading, ReadError } from "../components/States";
import { CourtAvailabilityPanel } from "../components/CourtAvailability";

export function PlaceDetail({ id, backUrl }: { id: string; backUrl: string }) {
  const { result, retry } = useRead<PlaceResponse>(catalogPath + "/" + encodeURIComponent(id));
  const back = <a className="back-link" href={backUrl}>← Volver al catálogo</a>;

  if (result.status === "loading") return <>{back}<Loading text="Cargando la ficha…" /></>;
  if (result.status === "error") return <>{back}<ReadError error={result.error} retry={retry} missing="Establecimiento no encontrado." /></>;

  const place = result.data.establecimiento;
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
            <h2>Recursos</h2>
            {place.recursos.length ? (
              <ul className="plain-list">{place.recursos.map((resource) => (
                <li key={resource.recursoId}>
                  <strong>{resource.nombre}</strong>
                  {resource.capacidadReferencial !== undefined && <p>Capacidad referencial: {resource.capacidadReferencial} personas</p>}
                  {resource.tarifaReferencial && <p>Tarifa referencial: {tariffText(resource.tarifaReferencial)}</p>}
                </li>
              ))}</ul>
            ) : <p className="muted">Sin recursos publicados.</p>}
          </section>
          {place.categoria === "cancha" && (
            <CourtAvailabilityPanel resources={place.recursos} />
          )}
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
