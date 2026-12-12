import { useState } from "react";
import { tariffText } from "../../../shared/utils/formatters";
import { categories, districts, type Place } from "../types/establecimiento";
import { CategoryIcon } from "./CategoryIcon";

export function PlaceCard({ place }: { place: Place }) {
  const { categoria, establecimientoId, nombrePublico, ubicacion, descripcionPublica, tarifaDesde, portada } = place;
  const [imgFailed, setImgFailed] = useState(false);
  const back = typeof location !== "undefined" && location.search
    ? "?" + new URLSearchParams({ catalogo: location.search.slice(1) }).toString()
    : "";
  const showPhoto = Boolean(portada?.urls.miniatura) && !imgFailed;
  return (
    <article className="place-card">
      <div className={"place-banner tone-" + categoria} style={showPhoto ? { padding: 0, position: "relative", overflow: "hidden" } : undefined}>
        {showPhoto && portada ? (
          <>
            <img
              src={portada.urls.miniatura}
              alt={`Foto de ${nombrePublico}`}
              loading="lazy"
              decoding="async"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              onError={() => setImgFailed(true)}
            />
            <span
              className="category-label"
              style={{
                position: "absolute",
                bottom: 8,
                left: 8,
                background: "rgba(30, 14, 62, 0.78)",
                color: "#ffffff",
                padding: "3px 10px",
                borderRadius: 999,
              }}
            >
              {categories[categoria].singular}
            </span>
          </>
        ) : (
          <>
            <CategoryIcon category={categoria} variant="outline" />
            <span className="category-label">{categories[categoria].singular}</span>
          </>
        )}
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
