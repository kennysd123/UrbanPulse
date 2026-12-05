import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/inter";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import logo from "../assets/brand/logo-horizontal.png";
import { PublicCatalogPage, PublicPlaceDetailPage, HomePage } from "../modules/establecimientos";
import { CourtAgendaHttpsPage } from "../modules/disponibilidad";
import { ChunkErrorBoundary } from "../shared/components/ChunkErrorBoundary";
import "./styles.css";

function urlActual() {
  return location.pathname + location.search;
}

function rutaAgenda(establecimientoId: string, recursoId: string) {
  return `/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(recursoId)}`;
}

function DemoPublica() {
  const [url, setUrl] = useState(urlActual);
  useEffect(() => {
    const actualizar = () => setUrl(urlActual());
    addEventListener("popstate", actualizar);
    return () => removeEventListener("popstate", actualizar);
  }, []);

  const navegar = (destino: string) => {
    if (destino !== urlActual()) history.pushState(null, "", destino);
    setUrl(urlActual());
  };

  const ruta = url.split("?")[0].replace(/\/+$/, "") || "/";
  const ficha = /^\/establecimientos\/([A-Za-z0-9_-]{1,64})$/.exec(ruta);
  const agenda = /^\/establecimientos\/([A-Za-z0-9_-]{1,64})\/recursos\/([A-Za-z0-9_-]{1,64})$/.exec(ruta);
  let contenido;
  if (ruta === "/") contenido = <HomePage />;
  else if (ruta === "/establecimientos") contenido = <PublicCatalogPage onNavigate={navegar} />;
  else if (ficha) contenido = <PublicPlaceDetailPage id={ficha[1]} onNavigate={navegar} getCourtAgendaUrl={rutaAgenda} mostrarContacto={false} />;
  else if (agenda) contenido = <CourtAgendaHttpsPage key={ruta} establishmentId={agenda[1]} resourceId={agenda[2]} onNavigate={navegar} />;
  else contenido = <h1>Página no encontrada</h1>;

  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="site-header">
        <div className="site-width header-content">
          <a className="brand" href="/" aria-label="UrbanPulse, inicio"><img src={logo} alt="" width="156" /></a>
          <nav className="main-nav" aria-label="Navegación principal">
            <a href="/" aria-current={ruta === "/" ? "page" : undefined}>Inicio</a>
            <a href="/establecimientos" aria-current={ruta === "/establecimientos" ? "page" : undefined}>Explorar</a>
          </nav>
        </div>
      </header>
      <main id="contenido" className="site-width main-content" tabIndex={-1}>
        <p>DEMO de solo lectura</p>
        <ChunkErrorBoundary resetKey={url}>{contenido}</ChunkErrorBoundary>
      </main>
      <footer className="site-footer">
        <div className="site-width footer-inner"><strong>UrbanPulse</strong><span>Huamanga, Ayacucho</span></div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<DemoPublica />);
