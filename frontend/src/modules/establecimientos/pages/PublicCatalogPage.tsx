import { useEffect, useState, type FormEvent } from "react";
import huamangaSilhouette from "../../../assets/auth/silueta-huamanga-refinada.svg";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { getPublicCatalogHttps } from "../api/establecimientos.https.api";
import { CategoryPlaceholderArt, M02Icon } from "../components/M02Ui";
import {
  formatM02Categoria,
  formatM02Distrito,
  M02_CATEGORIAS,
  M02_DISTRITOS,
  type M02Catalogo,
  type M02Categoria,
  type M02Distrito,
} from "../types/establecimiento.https";

const PAGE_LIMIT = 12;

export function PublicCatalogPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const initialParams = new URLSearchParams(location.search);
  const initialQ = initialParams.get("q")?.trim() ?? "";
  const rawCat = initialParams.get("categoria") ?? "";
  const initialCat = (["cancha", "karaoke", "salon", "recreo"].includes(rawCat) ? rawCat : "") as M02Categoria | "";

  const [qInput, setQInput] = useState(initialQ);
  const [ubicacionInput, setUbicacionInput] = useState("");
  const [categoria, setCategoria] = useState<M02Categoria | "">(initialCat);
  const [distrito, setDistrito] = useState<M02Distrito | "">("");
  // ADM01-E §8.2: en móvil los filtros secundarios se pliegan (los campos siguen montados y conservan sus valores).
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [applied, setApplied] = useState<{
    q: string;
    ubicacion: string;
    categoria: M02Categoria | "";
    distrito: M02Distrito | "";
    desplazamiento: number;
  }>({ q: initialQ, ubicacion: "", categoria: initialCat, distrito: "", desplazamiento: 0 });
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [data, setData] = useState<M02Catalogo | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(undefined);

    getPublicCatalogHttps(
      {
        q: applied.q || undefined,
        ubicacion: applied.ubicacion || undefined,
        categoria: applied.categoria || undefined,
        distrito: applied.distrito || undefined,
        limite: PAGE_LIMIT,
        desplazamiento: applied.desplazamiento,
      },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (err instanceof ApiError && err.status === 400) {
          setErrorMsg("Revisa los filtros ingresados (máximo 100 caracteres por texto).");
        } else {
          setErrorMsg("No se pudo consultar el catálogo en este momento.");
        }
      });

    return () => controller.abort();
  }, [applied, reloadTick]);

  function applyFilters(event?: FormEvent) {
    event?.preventDefault();
    setApplied({
      q: qInput.trim(),
      ubicacion: ubicacionInput.trim(),
      categoria,
      distrito,
      desplazamiento: 0,
    });
  }

  function selectCategoryPill(nextCat: M02Categoria | "") {
    setCategoria(nextCat);
    setApplied((prev) => ({
      ...prev,
      categoria: nextCat,
      desplazamiento: 0,
    }));
  }

  function clearFilters() {
    setQInput("");
    setUbicacionInput("");
    setCategoria("");
    setDistrito("");
    setApplied({ q: "", ubicacion: "", categoria: "", distrito: "", desplazamiento: 0 });
  }

  return (
    <section aria-labelledby="catalog-title">
      <div className="m02-public-hero">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 id="catalog-title" className="m02-page-title">
              Explora establecimientos <span>en Huamanga</span>
            </h1>
            <p className="m02-page-subtitle">
              Canchas, karaokes, salones y recreos publicados en UrbanPulse.
            </p>
          </div>
          <img
            src={huamangaSilhouette}
            alt=""
            width="210"
            className="catalog-hero-art"
            style={{ opacity: 0.65, pointerEvents: "none" }}
          />
        </div>

        <form onSubmit={applyFilters} style={{ marginTop: 16, display: "grid", gap: 10 }}>
          <div className="m02-form-grid">
            <div className="m02-field">
              <label className="m02-label" htmlFor="cat-q">Buscar por nombre o descripción</label>
              <input
                id="cat-q"
                className="m02-input"
                maxLength={100}
                placeholder="Ej. Cancha La Victoria"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="m02-btn m02-btn-secondary catalog-filters-toggle"
              aria-expanded={filtrosAbiertos}
              aria-controls="catalog-filtros-extra"
              onClick={() => setFiltrosAbiertos((v) => !v)}
            >
              {filtrosAbiertos ? "Ocultar filtros" : "Más filtros"}
              {!filtrosAbiertos && [ubicacionInput.trim(), distrito, categoria].filter(Boolean).length > 0
                ? ` (${[ubicacionInput.trim(), distrito, categoria].filter(Boolean).length})`
                : ""}
            </button>
            <div
              id="catalog-filtros-extra"
              className={`catalog-filters-extra${filtrosAbiertos ? " is-open" : ""}`}
            >
            <div className="m02-field">
              <label className="m02-label" htmlFor="cat-ubicacion">Ubicación (dirección o referencia)</label>
              <input
                id="cat-ubicacion"
                className="m02-input"
                maxLength={100}
                placeholder="Ej. Jr. Los Olivos o Plaza Mayor"
                value={ubicacionInput}
                onChange={(e) => setUbicacionInput(e.target.value)}
              />
            </div>
            <div className="m02-field">
              <label className="m02-label" htmlFor="cat-distrito">Distrito</label>
              <select
                id="cat-distrito"
                className="m02-select"
                value={distrito}
                onChange={(e) => setDistrito(e.target.value as M02Distrito | "")}
              >
                <option value="">Todos los distritos</option>
                {M02_DISTRITOS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
            <div className="m02-field">
              <label className="m02-label" htmlFor="cat-categoria">Categoría</label>
              <select
                id="cat-categoria"
                className="m02-select"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as M02Categoria | "")}
              >
                <option value="">Todas las categorías</option>
                {M02_CATEGORIAS.map((c) => (
                  <option key={c.value} value={c.value}>{c.plural}</option>
                ))}
              </select>
            </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <button type="submit" className="m02-btn m02-btn-primary">Aplicar filtros</button>
            <button type="button" className="m02-btn m02-btn-secondary" onClick={clearFilters}>Limpiar</button>
          </div>
        </form>

        <div className="m02-pill-row" role="group" aria-label="Filtro rápido por categoría">
          <button
            type="button"
            className={`m02-cat-pill${categoria === "" ? " is-active" : ""}`}
            onClick={() => selectCategoryPill("")}
          >
            Todos
          </button>
          {M02_CATEGORIAS.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`m02-cat-pill${categoria === c.value ? " is-active" : ""}`}
              onClick={() => selectCategoryPill(c.value)}
            >
              {c.plural}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <p style={{ margin: 0, fontWeight: 700, color: "var(--m02-ink)" }}>
          {data ? `${data.establecimientos.length} establecimientos en esta página` : "Consultando catálogo…"}
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className={`m02-btn ${viewMode === "grid" ? "m02-btn-primary" : "m02-btn-secondary"}`}
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
          >
            Cuadrícula
          </button>
          <button
            type="button"
            className={`m02-btn ${viewMode === "list" ? "m02-btn-primary" : "m02-btn-secondary"}`}
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
          >
            Lista
          </button>
        </div>
      </div>

      {loading && <Loading text="Consultando establecimientos publicados…" />}

      {!loading && errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>{errorMsg}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {!loading && !errorMsg && data && data.establecimientos.length === 0 && (
        <EmptyState title="No hay establecimientos publicados con esos criterios">
          <p>Prueba ajustando el texto de búsqueda, la ubicación, el distrito o la categoría.</p>
        </EmptyState>
      )}

      {!loading && !errorMsg && data && data.establecimientos.length > 0 && (
        <>
          <div className={`m02-catalog-grid${viewMode === "list" ? " is-list" : ""}`}>
            {data.establecimientos.map((item) => {
              const showCoverPhoto = Boolean(item.portada?.urls.miniatura) && !failedThumbIds[item.establecimientoId];
              return (
                <article key={item.establecimientoId} className="m02-glass-card m02-catalog-card">
                  <div className="m02-catalog-card-body">
                    {showCoverPhoto && item.portada ? (
                      <div
                        style={{
                          borderRadius: 14,
                          overflow: "hidden",
                          aspectRatio: "16 / 10",
                          background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
                          border: "1px solid rgba(124, 58, 237, 0.16)",
                        }}
                      >
                        <img
                          src={item.portada.urls.miniatura}
                          alt={`Foto de ${item.nombrePublico}`}
                          loading="lazy"
                          decoding="async"
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          onError={() =>
                            setFailedThumbIds((prev) => ({ ...prev, [item.establecimientoId]: true }))
                          }
                        />
                      </div>
                    ) : (
                      <CategoryPlaceholderArt categoria={item.categoria} />
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span className="m02-badge is-neutral">{formatM02Categoria(item.categoria)}</span>
                    <span className="m02-badge is-publicado">
                      <M02Icon kind="check" size={14} />
                      <span>Publicado</span>
                    </span>
                  </div>
                  <h2 className="m02-catalog-card-title">{item.nombrePublico}</h2>
                  <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: 6 }}>
                    <M02Icon kind="pin" size={15} />
                    <span>{item.ubicacion.direccionCivil} · {formatM02Distrito(item.ubicacion.distrito)}</span>
                  </p>
                  {item.descripcionPublica && (
                    <p style={{ margin: 0, color: "var(--m02-ink)", fontSize: "0.9rem", lineHeight: 1.45 }}>
                      {item.descripcionPublica}
                    </p>
                  )}
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 6 }}>
                  <a
                    href={`/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                    className="m02-btn m02-btn-secondary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                    }}
                  >
                    Ver detalle →
                  </a>
                </div>
              </article>
              );
            })}
          </div>

          <nav aria-label="Paginación del catálogo" style={{ display: "flex", justifyContent: "center", gap: 12, marginTop: 20 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={applied.desplazamiento <= 0}
              onClick={() =>
                setApplied((prev) => ({
                  ...prev,
                  desplazamiento: Math.max(0, prev.desplazamiento - PAGE_LIMIT),
                }))
              }
            >
              ← Anterior
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={!data.navegacion.hayMas || data.navegacion.siguienteDesplazamiento === null}
              onClick={() => {
                if (data.navegacion.siguienteDesplazamiento !== null) {
                  setApplied((prev) => ({
                    ...prev,
                    desplazamiento: data.navegacion.siguienteDesplazamiento ?? prev.desplazamiento + PAGE_LIMIT,
                  }));
                }
              }}
            >
              Siguiente →
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
