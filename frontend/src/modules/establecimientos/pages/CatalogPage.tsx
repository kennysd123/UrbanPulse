import type { FormEvent } from "react";
import { EmptyState, Loading, ReadError } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import { catalogPath } from "../api/establecimientos.api";
import { PlaceCard } from "../components/PlaceCard";
import { categories, districts, type CatalogResponse } from "../types/establecimiento";

const controls = [
  { key: "q", label: "Nombre o descripción", placeholder: "Ej. salón" },
  { key: "ubicacion", label: "Dirección o referencia", placeholder: "Ej. Av. Demostración" },
  { key: "servicio", label: "Servicio", placeholder: "Ej. estacionamiento" },
] as const;

const pageSize = "12";
const filterNames = ["q", "categoria", "distrito", "ubicacion", "servicio"] as const;

function filterCatalog(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  const next = new URLSearchParams();
  for (const name of filterNames) {
    const value = String(fields.get(name) ?? "").trim();
    if (value) next.set(name, value);
  }
  location.assign(next.size ? "/establecimientos?" + next.toString() : "/establecimientos");
}

export function CatalogPage() {
  const url = new URLSearchParams(location.search);
  const filterParams = new URLSearchParams();
  for (const name of filterNames) {
    const values = url.getAll(name);
    const filtered = name === "q" && values.length === 1 && !values[0].trim() ? [] : values;
    for (const value of filtered) filterParams.append(name, value);
  }

  const limit = url.get("limite") ?? pageSize;
  const query = new URLSearchParams(filterParams);
  query.set("limite", limit);
  query.set("desplazamiento", url.get("desplazamiento") ?? "0");
  const { result, retry } = useRead<CatalogResponse>(catalogPath + "?" + query.toString());

  function pageLink(offset: number) {
    const params = new URLSearchParams(filterParams);
    if (limit !== pageSize) params.set("limite", limit);
    if (offset) params.set("desplazamiento", String(offset));
    return params.size ? "/establecimientos?" + params.toString() : "/establecimientos";
  }

  return (
    <>
      <header className="page-heading">
        <h1>Explora Huamanga</h1>
        <p>Encuentra el lugar para tu próximo plan.</p>
      </header>

      <form className="panel filter-form" onSubmit={filterCatalog} aria-label="Filtrar establecimientos">
        <div className="filter-fields">
          {controls.map(({ key, label, placeholder }) => (
            <label key={key}>{label}
              <input name={key} type="search" placeholder={placeholder} defaultValue={filterParams.get(key) ?? ""} />
            </label>
          ))}
          <label>Categoría
            <select name="categoria" defaultValue={filterParams.get("categoria") ?? ""}>
              <option value="">Todas</option>
              {Object.entries(categories).map(([id, category]) => <option value={id} key={id}>{category.name}</option>)}
            </select>
          </label>
          <label>Distrito
            <select name="distrito" defaultValue={filterParams.get("distrito") ?? ""}>
              <option value="">Todos</option>
              {Object.entries(districts).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="form-actions">
          <button className="button primary">Aplicar filtros</button>
          {filterParams.size > 0 && <a className="text-link" href="/establecimientos">Limpiar filtros</a>}
        </div>
      </form>

      <section className="results" aria-label="Resultados del catálogo">
        {result.status === "loading" && <Loading text="Cargando establecimientos…" />}
        {result.status === "error" && <ReadError error={result.error} retry={retry} />}
        {result.status === "ready" && (
          <>
            {result.data.establecimientos.length === 0 ? (
              <EmptyState title="No encontramos establecimientos">
                <p>Prueba modificando los filtros.</p>
                <a className="button secondary" href="/establecimientos">Ver todo el catálogo</a>
              </EmptyState>
            ) : (
              <>
                <p className="results-count" role="status">
                  {result.data.establecimientos.length} {result.data.establecimientos.length === 1 ? "lugar en esta página" : "lugares en esta página"}
                </p>
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {result.data.establecimientos.map((place) => <PlaceCard key={place.establecimientoId} place={place} />)}
                </div>
              </>
            )}
            <PageControls navigation={result.data.navegacion} pageLink={pageLink} />
          </>
        )}
      </section>
    </>
  );
}

function PageControls({ navigation, pageLink }: {
  navigation: CatalogResponse["navegacion"];
  pageLink: (offset: number) => string;
}) {
  const { hayMas, limite, desplazamiento, siguienteDesplazamiento, limiteNavegacionAlcanzado } = navigation;
  return (
    <>
      {(desplazamiento > 0 || (hayMas && siguienteDesplazamiento !== null)) && (
        <nav className="pagination" aria-label="Paginación del catálogo">
          {desplazamiento > 0 && <a className="button secondary" href={pageLink(Math.max(0, desplazamiento - limite))}>← Anterior</a>}
          {hayMas && siguienteDesplazamiento !== null && <a className="button secondary" href={pageLink(siguienteDesplazamiento)}>Siguiente →</a>}
        </nav>
      )}
      {limiteNavegacionAlcanzado && <p className="note">Se alcanzó el límite de navegación. Ajusta los filtros para explorar otros resultados.</p>}
    </>
  );
}
