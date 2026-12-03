import arcoTriunfo from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import huamangaSilhouette from "../../../assets/auth/silueta-huamanga-refinada.svg";
import { CategoryIcon } from "../components/CategoryIcon";
import "../components/m02.css";
import { categories, type Category } from "../types/establecimiento";

export function HomePage() {
  return (
    <>
      <section className="hero m02-home-hero">
        <div className="m02-home-hero-grid">
          <div className="hero-content">
            <p className="hero-location"><span aria-hidden="true">●</span> Huamanga, Ayacucho</p>
            <h1>Encuentra tu<br />próximo plan<span>.</span></h1>
            <p>Explora canchas, karaokes, salones y recreos en Huamanga.</p>
            <form className="hero-search m02-home-search" action="/establecimientos">
              <label className="sr-only" htmlFor="home-search">Buscar establecimiento</label>
              <input id="home-search" name="q" type="search" placeholder="Busca por nombre o descripción" />
              <button className="button primary">Buscar <span aria-hidden="true">→</span></button>
            </form>
          </div>

          <div className="m02-home-hero-visual" aria-hidden="true">
            <img className="m02-home-hero-arch" src={arcoTriunfo} alt="" width="240" />
            <div className="m02-home-hero-badges">
              {(Object.entries(categories) as [Category, typeof categories[Category]][]).map(([id, category]) => (
                <div key={id} className="m02-home-hero-pill">
                  <CategoryIcon category={id} />
                  <span>{category.name}</span>
                </div>
              ))}
            </div>
            <img className="m02-home-hero-silhouette" src={huamangaSilhouette} alt="" />
          </div>
        </div>
      </section>

      <section className="home-categories" aria-labelledby="explorer">
        <div className="section-heading">
          <h2 id="explorer">Explora por categoría</h2>
          <a className="text-link" href="/establecimientos">Ver catálogo <span aria-hidden="true">→</span></a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.entries(categories) as [Category, typeof categories[Category]][]).map(([id, category]) => (
            <a className="category-tile m02-home-cat-tile" key={id} href={"/establecimientos?categoria=" + id}>
              <CategoryIcon category={id} />
              <span><strong>{category.name}</strong><small>{category.caption}</small></span>
              <span className="tile-arrow" aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
