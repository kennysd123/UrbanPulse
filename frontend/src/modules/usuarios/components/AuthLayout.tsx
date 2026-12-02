import type { ReactNode } from "react";
import arcoDelTriunfo from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import logoConEslogan from "../../../assets/auth/logo-con-eslogan.png";
import ondasVioletas from "../../../assets/auth/ondas-violetas.svg";
import paisajeHuamanga from "../../../assets/auth/paisaje-huamanga-transparente.webp";
import siluetaHuamanga from "../../../assets/auth/silueta-huamanga-refinada.svg";
import { AuthIcon } from "./AuthIcons";
import "./auth.css";

export function AuthLayout({
  title,
  subtitle,
  variant = "login",
  backHref = "/",
  backLabel = "Volver al portal",
  children,
}: {
  title: string;
  subtitle?: string;
  variant?: "login" | "register" | "account";
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  const isRegister = variant === "register";

  return (
    <div className="auth-page">
      <img src={ondasVioletas} alt="" aria-hidden="true" className="auth-bg-waves" />
      <img src={paisajeHuamanga} alt="" aria-hidden="true" className="auth-bg-landscape" />
      <img
        src={arcoDelTriunfo}
        alt=""
        aria-hidden="true"
        className={isRegister ? "auth-bg-arch auth-bg-arch-muted" : "auth-bg-arch"}
      />
      <img src={siluetaHuamanga} alt="" aria-hidden="true" className="auth-bg-silhouette" />

      <header className="auth-topbar">
        <a href="/" className="auth-brand-corner" aria-label="UrbanPulse, inicio">
          <img src={logoConEslogan} alt="UrbanPulse — Descubre, Reserva, Disfruta" width="184" />
        </a>
        <a href={backHref} className="auth-mobile-back">
          <AuthIcon name="volver" size={18} />
          <span>{backLabel}</span>
        </a>
        <a href="/" className="auth-portal-link">
          Portal público <span aria-hidden="true">↗</span>
        </a>
      </header>

      <main
        id="contenido"
        tabIndex={-1}
        className={isRegister ? "auth-stage auth-stage-split" : "auth-stage"}
      >
        {isRegister && (
          <aside className="auth-promo" aria-label="Propuesta de UrbanPulse">
            <span className="auth-promo-bar" aria-hidden="true" />
            <h2>
              Descubre, reserva y disfruta{" "}
              <span className="auth-promo-accent">Huamanga</span>
            </h2>
            <p>Canchas, karaokes, salones y recreos en un solo lugar.</p>
            <img
              src={siluetaHuamanga}
              alt=""
              aria-hidden="true"
              className="auth-promo-silhouette"
            />
          </aside>
        )}

        <section className="auth-card" aria-labelledby="auth-heading">
          <header className="auth-card-header">
            <img
              src={logoConEslogan}
              alt="UrbanPulse"
              className="auth-card-logo"
              width="176"
            />
            <div className="auth-title-row">
              <h1 id="auth-heading">{title}</h1>
              <svg
                className="auth-spark"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 11L11 4M8 14L17 11M11 19L19 18"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          </header>
          {children}
        </section>
      </main>
    </div>
  );
}
