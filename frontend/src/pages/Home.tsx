import { categories, type Category } from "../api/contracts";
import { CategoryIcon } from "../components/Places";
import pitchPhoto from "../assets/huamanga-futbol.webp";

export function Home() {
  return (
    <>
      <section className="hero">
        <img className="hero-image" src={pitchPhoto} alt="" fetchPriority="high" />
        <div className="hero-content">
          <p className="hero-location"><span aria-hidden="true">●</span> Huamanga, Ayacucho</p>
          <h1>Encuentra tu<br />próximo plan<span>.</span></h1>
          <p>Explora canchas, karaokes, salones y recreos en Huamanga.</p>
          <form className="hero-search" action="/establecimientos">
            <label className="sr-only" htmlFor="home-search">Buscar establecimiento</label>
            <input id="home-search" name="q" type="search" placeholder="Busca por nombre o descripción" />
            <button className="button primary">Buscar <span aria-hidden="true">→</span></button>
          </form>
        </div>
      </section>

      <section className="home-categories" aria-labelledby="explorer">
        <div className="section-heading">
          <h2 id="explorer">Explora por categoría</h2>
          <a className="text-link" href="/establecimientos">Ver catálogo <span aria-hidden="true">→</span></a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.entries(categories) as [Category, typeof categories[Category]][]).map(([id, category]) => (
            <a className="category-tile" key={id} href={"/establecimientos?categoria=" + id}>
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
