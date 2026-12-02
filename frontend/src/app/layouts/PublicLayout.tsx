import type { ReactNode } from "react";
import logo from "../../assets/brand/logo-horizontal.png";

export function PublicLayout({
  path,
  catalogActive,
  detail,
  eventActive,
  children,
}: {
  path: string;
  catalogActive: boolean;
  detail: boolean;
  eventActive: boolean;
  children: ReactNode;
}) {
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
      <main id="contenido" className="site-width main-content" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <div className="site-width footer-inner"><strong>UrbanPulse</strong><span>Huamanga, Ayacucho</span></div>
      </footer>
    </>
  );
}
