import { useState, type ReactNode } from "react";
import logo from "../../assets/auth/logo-con-eslogan.png";
import huamangaSilhouette from "../../assets/auth/silueta-huamanga-refinada.svg";
import { accountRoute, loginRoute, SessionStatusBanner, useUserSession } from "../../modules/usuarios";

export interface PortalNavItem {
  id: string;
  label: string;
  mobileLabel: string;
  href: string;
  active: boolean;
  icon: ReactNode;
}

export function PortalShellLayout({
  roleBadge,
  breadcrumb,
  navItems,
  onNavigate,
  children,
}: {
  roleBadge: string;
  breadcrumb: string;
  navItems: PortalNavItem[];
  onNavigate: (to: string) => void;
  children: ReactNode;
}) {
  const { status, principal } = useUserSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (href: string, event: React.MouseEvent) => {
    event.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(href);
  };

  return (
    <div className="up-portal-shell">
      <a className="skip-link" href="#portal-contenido">Saltar al contenido</a>

      <aside className="up-portal-sidebar" aria-label={`Navegación ${roleBadge}`}>
        <div className="up-portal-sidebar-top">
          <a href="/" className="up-portal-brand" onClick={(e) => handleLink("/", e)}>
            <img src={logo} alt="UrbanPulse" width="160" />
          </a>
          <div className="up-portal-role-pill">{roleBadge}</div>
          <nav className="up-portal-nav" aria-label="Menú lateral">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={item.active ? "up-portal-nav-link is-active" : "up-portal-nav-link"}
                onClick={(e) => handleLink(item.href, e)}
              >
                <span className="up-portal-nav-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        </div>

        <div className="up-portal-sidebar-art" aria-hidden="true">
          <img src={huamangaSilhouette} alt="" />
        </div>
      </aside>

      <div className="up-portal-main-wrap">
        <header className="up-portal-topbar">
          <div className="up-portal-topbar-left">
            <a href="/" className="up-portal-mobile-brand" onClick={(e) => handleLink("/", e)}>
              <img src={logo} alt="UrbanPulse" width="132" />
            </a>
            <span className="up-portal-breadcrumb">{breadcrumb}</span>
          </div>
          <div className="up-portal-topbar-right">
            <a
              href="/establecimientos"
              className="up-portal-chip-link"
              onClick={(e) => handleLink("/establecimientos", e)}
            >
              Portal público
            </a>
            {status === "authenticated" && principal ? (
              <a
                href={accountRoute}
                className="up-portal-chip-link"
                onClick={(e) => handleLink(accountRoute, e)}
              >
                Mi cuenta
              </a>
            ) : (
              <a
                href={loginRoute}
                className="up-portal-chip-link"
                onClick={(e) => handleLink(loginRoute, e)}
              >
                Iniciar sesión
              </a>
            )}
            <button
              type="button"
              className="up-portal-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-label="Abrir menú de navegación"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              ☰
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <nav className="up-portal-mobile-drawer" aria-label="Menú móvil">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={item.active ? "up-portal-nav-link is-active" : "up-portal-nav-link"}
                onClick={(e) => handleLink(item.href, e)}
              >
                <span className="up-portal-nav-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        )}

        <main id="portal-contenido" className="up-portal-content" tabIndex={-1}>
          <SessionStatusBanner />
          {children}
        </main>

        <nav className="up-portal-bottom-nav" aria-label="Navegación inferior móvil">
          {navItems.slice(0, 4).map((item) => (
            <a
              key={item.id}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={item.active ? "up-portal-bottom-link is-active" : "up-portal-bottom-link"}
              onClick={(e) => handleLink(item.href, e)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span>{item.mobileLabel}</span>
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}
