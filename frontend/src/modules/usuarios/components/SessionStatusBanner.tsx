import { loginRoute } from "../api/usuarios.api";
import { useUserSession } from "../hooks/useUserSession";

export function SessionStatusBanner() {
  const { notice, mutating, logout, refreshSession, clearNotice } = useUserSession();

  if (notice === "none") return null;

  if (notice === "logout_uncertain") {
    return (
      <div className="session-banner session-banner-warn" role="alert">
        <div>
          <strong>Cierre de sesión sin confirmación</strong>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            No pudimos confirmar la revocación en el servidor. Ocultamos tus datos privados por seguridad.
          </p>
        </div>
        <div className="session-banner-actions">
          <button
            type="button"
            className="button primary"
            disabled={mutating}
            onClick={() => void logout()}
          >
            Reintentar cierre
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={mutating}
            onClick={() => void refreshSession()}
          >
            Verificar estado
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="session-banner" role="status">
      <div>
        <strong>
          {notice === "expired"
            ? "Tu sesión ya no está vigente"
            : "Has cerrado sesión"}
        </strong>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          {notice === "expired"
            ? "Vuelve a iniciar sesión para recuperar el acceso a tu cuenta."
            : "Puedes volver a iniciar sesión cuando lo necesites."}
        </p>
      </div>
      <div className="session-banner-actions">
        <a href={loginRoute} className="button primary">
          Iniciar sesión
        </a>
        <button type="button" className="button secondary" onClick={clearNotice}>
          Ocultar
        </button>
      </div>
    </div>
  );
}
