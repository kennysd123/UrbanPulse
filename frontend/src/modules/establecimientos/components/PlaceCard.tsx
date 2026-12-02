import { tariffText } from "../../../shared/utils/formatters";
import { categories, districts, type Place } from "../types/establecimiento";
import { CategoryIcon } from "./CategoryIcon";

export function PlaceCard({ place }: { place: Place }) {
  const { categoria, establecimientoId, nombrePublico, ubicacion, descripcionPublica, tarifaDesde } = place;
  const back = location.search ? "?" + new URLSearchParams({ catalogo: location.search.slice(1) }).toString() : "";
  return (
    <article className="place-card">
      <div className={"place-banner tone-" + categoria}>
        <CategoryIcon category={categoria} variant="outline" />
        <span className="category-label">{categories[categoria].singular}</span>
      </div>
      <div className="place-body">
        <p className="place-location">{districts[ubicacion.distrito]}</p>
        <h2><a className="place-link" href={"/establecimientos/" + encodeURIComponent(establecimientoId) + back}>{nombrePublico}</a></h2>
        <p>{ubicacion.direccionCivil}</p>
        {descripcionPublica && <p>{descripcionPublica}</p>}
        <div className="place-bottom">
          {tarifaDesde && <p><span>Tarifa referencial desde</span><strong>{tariffText(tarifaDesde)}</strong></p>}
          <span className="card-arrow" aria-hidden="true">↗</span>
        </div>
      </div>
    </article>
  );
}
