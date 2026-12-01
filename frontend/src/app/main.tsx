import { createRoot } from "react-dom/client";
import { Catalog } from "../pages/Catalog";
import { CourtAgenda } from "../pages/CourtAgenda";
import { EventRequest } from "../pages/EventRequest";
import { Home } from "../pages/Home";
import { PlaceDetail } from "../pages/PlaceDetail";
import { RequestDetail } from "../pages/RequestDetail";
import { OwnerPanel } from "../pages/OwnerPanel";
import logo from "../assets/brand/logo-horizontal.png";
import "../styles.css";

function segment(value: string) {
  try { return decodeURIComponent(value); }
  catch { return value; }
}

function App() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/propietario" || path.startsWith("/propietario/")) return <OwnerPanel />;
  const catalogActive = path === "/establecimientos" || path.startsWith("/establecimientos/");
  const eventActive = path.startsWith("/solicitudes/");
  const courtAgenda = path.match(/^\/establecimientos\/([^/]+)\/recursos\/([^/]+)$/);
  const detail = path.match(/^\/establecimientos\/([^/]+)$/);
  const request = path.match(/^\/solicitudes\/([^/]+)$/);
  const catalogQuery = new URLSearchParams(location.search).get("catalogo");
  const backUrl = "/establecimientos" + (catalogQuery ? "?" + new URLSearchParams(catalogQuery).toString() : "");
  let page = null;
  if (path === "/") page = <Home />;
  else if (path === "/establecimientos") page = <Catalog />;
  else if (path === "/solicitudes/nueva") page = <EventRequest />;
  else if (courtAgenda) page = <CourtAgenda establishmentId={segment(courtAgenda[1])} resourceId={segment(courtAgenda[2])} />;
  else if (detail) page = <PlaceDetail id={segment(detail[1])} backUrl={backUrl} />;
  else if (request) page = <RequestDetail id={segment(request[1])} />;
  else page = <div className="state"><h1>Página no encontrada</h1><a className="text-link" href="/">Volver al inicio</a></div>;

  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="site-header">
        <div className="site-width header-content">
          <a className="brand" href="/" aria-label="UrbanPulse, inicio">
            <img src={logo} alt="" width="156" />
          </a>
          <nav className="main-nav" aria-label="Navegación principal">
            <a aria-current={path === "/" ? "page" : undefined} href="/">Inicio</a>
            <a aria-current={catalogActive ? (detail ? "location" : "page") : undefined} href="/establecimientos">Explorar</a>
            <a className="nav-action" aria-current={eventActive ? (path === "/solicitudes/nueva" ? "page" : "location") : undefined} href="/solicitudes/nueva">Solicitar evento <span aria-hidden="true">↗</span></a>
            <a href="/propietario">Área del propietario</a>
          </nav>
        </div>
      </header>
      <main id="contenido" className="site-width main-content" tabIndex={-1}>{page}</main>
      <footer className="site-footer">
        <div className="site-width footer-inner"><strong>UrbanPulse</strong><span>Huamanga, Ayacucho</span></div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
