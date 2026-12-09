import type { ReactNode } from "react";
import logo from "../../assets/brand/logo-horizontal.png";
import symbol from "../../assets/brand/simbolo.png";
import {
  accountRoute,
  loginRoute,
  SessionStatusBanner,
  useUserSession,
} from "../../modules/usuarios";
import { appProfile } from "../../shared/api/httpClient";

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
  const { status, principal } = useUserSession();
  const isHttpsProfile = appProfile === "https";
  const checkout = isHttpsProfile && path.startsWith("/operaciones-gras/");
  const isAuthenticated = status === "authenticated" && Boolean(principal);
  const isClient = Boolean(isAuthenticated && principal?.roles.includes("cliente"));
  const isOwner = Boolean(isAuthenticated && principal?.roles.includes("propietario"));
  const isAdmin = Boolean(isAuthenticated && principal?.roles.includes("administrador"));

  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className={checkout ? "site-header m08-checkout-header" : "site-header"}>
        <div className="site-width header-content">
          <a className="brand" href="/" aria-label="UrbanPulse, inicio">
            <picture>
              {checkout && <source media="(max-width: 640px)" srcSet={symbol} />}
              <img src={logo} alt="" width="156" />
            </picture>
          </a>
          <nav className="main-nav" aria-label="Navegación principal">
            <a aria-current={path === "/" ? "page" : undefined} href="/">Inicio</a>
            <a aria-current={catalogActive ? (detail ? "location" : "page") : undefined} href="/establecimientos">Explorar</a>
            {!isHttpsProfile && (
              <>
                <a className="nav-action" aria-current={eventActive ? (path === "/solicitudes/nueva" ? "page" : "location") : undefined} href="/solicitudes/nueva">Solicitar evento <span aria-hidden="true">↗</span></a>
                <a href="/propietario">Área del propietario</a>
              </>
            )}
            {isHttpsProfile && !isAuthenticated && (
              <>
                <a aria-current={path === loginRoute ? "page" : undefined} href={loginRoute}>Iniciar sesión</a>
                <a href={loginRoute}>Área del propietario</a>
              </>
            )}
            {isHttpsProfile && isAuthenticated && (
              <>
                {isClient && (
                  <a aria-current={path === "/reservas-gras" || path.startsWith("/reservas-gras/") ? "page" : undefined} href="/reservas-gras">Mis reservas</a>
                )}
                <a aria-current={path === accountRoute ? "page" : undefined} href={accountRoute}>Mi cuenta</a>
                {isOwner && (
                  <a aria-current={path.startsWith("/cuenta/establecimientos") || path === "/cuenta/reservas-gras" ? "page" : undefined} href="/cuenta/establecimientos">Área del propietario</a>
                )}
                {isAdmin && (
                  <a aria-current={path.startsWith("/admin") ? "page" : undefined} href="/admin">Panel administrativo</a>
                )}
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="contenido" className="site-width main-content" tabIndex={-1}>
        <SessionStatusBanner />
        {children}
      </main>
      <footer className="site-footer">
        <div className="site-width footer-inner"><strong>UrbanPulse</strong><span>Huamanga, Ayacucho</span></div>
      </footer>
    </>
  );
}
