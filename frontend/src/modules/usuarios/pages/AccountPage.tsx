import type { ReactNode } from "react";
import { loginRoute, registerRoute } from "../api/usuarios.api";
import { AuthIcon } from "../components/AuthIcons";
import { AuthLayout } from "../components/AuthLayout";
import { SessionStatusBanner } from "../components/SessionStatusBanner";
import { useUserSession } from "../hooks/useUserSession";
import type { UserRole } from "../types/session";

const roleLabels: Record<UserRole, string> = {
  cliente: "Cliente",
  propietario: "Propietario",
  administrador: "Administrador",
};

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
          Inicia sesión para consultar tu identificador y roles acreditados en UrbanPulse.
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
    <AuthLayout title="Mi cuenta" subtitle="Principal verificado en la sesión actual." variant="account">
      <dl className="auth-account-details">
        <div>
          <dt>Identificador de usuario</dt>
          <dd><code>{principal.usuarioId}</code></dd>
        </div>
        <div>
          <dt>Roles acreditados</dt>
          <dd>
            <ul className="auth-role-list">
              {principal.roles.map((role) => (
                <li key={role} className="auth-role-pill">
                  {roleLabels[role] ?? role}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      {renderRoleActions && (
        <div className="auth-role-actions" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
          {renderRoleActions(principal.roles)}
        </div>
      )}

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
