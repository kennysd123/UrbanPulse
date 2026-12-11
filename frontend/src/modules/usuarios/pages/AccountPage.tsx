import type { ReactNode } from "react";
import { loginRoute, registerRoute } from "../api/usuarios.api";
import { AuthIcon } from "../components/AuthIcons";
import { AuthLayout } from "../components/AuthLayout";
import { OwnerRoleRequestSection } from "../components/OwnerRoleRequestSection";
import { SessionStatusBanner } from "../components/SessionStatusBanner";
import { useUserSession } from "../hooks/useUserSession";
import type { UserRole } from "../types/session";

const roleLabels: Record<UserRole, string> = {
  cliente: "Cliente",
  propietario: "Propietario",
  administrador: "Administrador",
};

function accountInitials(principal: { correo?: string; roles: UserRole[] }): string {
  const email = principal.correo?.trim();
  if (email) {
    const local = email.split("@")[0] ?? "";
    const parts = local.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    if (local.length >= 2) {
      return local.slice(0, 2).toUpperCase();
    }
    if (local.length === 1) {
      return local.toUpperCase();
    }
  }
  if (principal.roles.includes("propietario")) return "PR";
  if (principal.roles.includes("cliente")) return "CL";
  return "UP";
}

export function AccountPage({
  onNavigate,
  renderRoleActions,
}: {
  onNavigate: (to: string) => void;
  renderRoleActions?: (roles: UserRole[]) => ReactNode;
}) {
  const {
    status,
    principal,
    registrationAvailability,
    mutating,
    logout,
    refreshSession,
  } = useUserSession();

  if (status === "loading") {
    return (
      <AuthLayout title="Mi cuenta" variant="account">
        <div className="auth-alert auth-alert-info" role="status">
          Verificando tu sesión…
        </div>
      </AuthLayout>
    );
  }

  if (status === "unavailable") {
    return (
      <AuthLayout title="Mi cuenta" variant="account">
        <div className="auth-alert auth-alert-error" role="alert">
          El servicio de identidad no está disponible en este momento.
        </div>
        <button
          type="button"
          className="auth-submit"
          style={{ marginTop: 14 }}
          onClick={() => void refreshSession()}
        >
          Reintentar verificación
        </button>
      </AuthLayout>
    );
  }

  if (status !== "authenticated" || !principal) {
    return (
      <AuthLayout title="Mi cuenta" variant="account">
        <SessionStatusBanner />
        <p className="auth-subtitle" style={{ textAlign: "center", marginInline: "auto" }}>
          Inicia sesión para gestionar tus reservas, establecimientos y accesos en UrbanPulse.
        </p>
        <div className="auth-form" style={{ marginTop: 18 }}>
          <a
            href={loginRoute}
            className="auth-submit"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            <AuthIcon name="iniciar-sesion" size={18} />
            <span>Iniciar sesión</span>
          </a>
        </div>
        {registrationAvailability === "enabled" && (
          <p className="auth-footer-switch">
            ¿No tienes una cuenta?{" "}
            <a
              href={registerRoute}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(registerRoute);
              }}
            >
              Crear una cuenta
            </a>
          </p>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Mi cuenta" subtitle="Gestiona tu acceso y accesos directos en UrbanPulse." variant="account">
      <div className="auth-account-profile" data-testid="account-profile-card">
        <div className="auth-avatar" aria-hidden="true">
          {accountInitials(principal)}
        </div>
        <div className="auth-account-meta">
          <p className="auth-account-title">
            {principal.correo ? principal.correo : "Cuenta activa en UrbanPulse"}
          </p>
          <ul className="auth-role-list" aria-label="Perfiles disponibles">
            {principal.roles.map((role) => (
              <li key={role} className="auth-role-pill">
                {roleLabels[role] ?? role}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {principal.correo && (
        <dl className="auth-account-details">
          <div>
            <dt>Correo electrónico</dt>
            <dd>{principal.correo}</dd>
          </div>
        </dl>
      )}

      {renderRoleActions && (
        <div className="auth-role-actions" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
          {renderRoleActions(principal.roles)}
        </div>
      )}

      <OwnerRoleRequestSection />

      <div className="auth-form">
        <button
          type="button"
          className="auth-submit"
          disabled={mutating}
          onClick={() => void logout()}
        >
          <span>{mutating ? "Cerrando sesión…" : "Cerrar sesión"}</span>
        </button>
      </div>
    </AuthLayout>
  );
}
