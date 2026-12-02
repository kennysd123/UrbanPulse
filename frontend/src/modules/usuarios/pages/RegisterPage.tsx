import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { loginRoute, registerUser } from "../api/usuarios.api";
import { AuthIcon } from "../components/AuthIcons";
import { AuthLayout } from "../components/AuthLayout";
import { useUserSession } from "../hooks/useUserSession";

const EMAIL_MAX = 254;
const PASSWORD_MIN = 15;
const PASSWORD_MAX = 128;

export function RegisterPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const {
    registrationAvailability,
    recheckRegistration,
    markRegistrationDisabled,
  } = useUserSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [successMsg, setSuccessMsg] = useState<string>();
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lockRef.current || busy || cooldownLeft > 0 || registrationAvailability !== "enabled") return;

    const cleanEmail = email.trim();
    if (!cleanEmail || cleanEmail.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg("Ingresa un correo electrónico válido (máximo 254 caracteres).");
      return;
    }
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      setErrorMsg("La contraseña debe tener entre 15 y 128 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setErrorMsg(undefined);
    setSuccessMsg(undefined);
    setBusy(true);
    lockRef.current = true;

    try {
      await registerUser({ correo: cleanEmail, contrasena: password });
      setPassword("");
      setConfirmPassword("");
      setSuccessMsg(
        "Solicitud procesada. Si los datos son válidos y no existen restricciones, ya puedes intentar iniciar sesión.",
      );
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 404) {
          markRegistrationDisabled();
          setErrorMsg("El registro público dejó de estar habilitado en este entorno.");
        } else if (error.status === 400) {
          setErrorMsg("Revisa el formato del correo o la longitud de la contraseña (15 a 128 caracteres).");
        } else if (error.status === 403) {
          setErrorMsg("Acceso denegado para el registro desde este origen.");
        } else if (error.status === 429) {
          if (error.retryAfterSeconds) setCooldownLeft(error.retryAfterSeconds);
          const waitText = error.retryAfterSeconds
            ? ` Intenta nuevamente en ${error.retryAfterSeconds} segundos.`
            : " Intenta nuevamente más tarde.";
          setErrorMsg("Demasiados intentos de registro." + waitText);
        } else {
          setErrorMsg("El servicio no pudo completar el registro en este momento. Intenta más tarde.");
        }
      } else {
        setErrorMsg("No pudimos confirmar el registro por un error de red.");
      }
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Crear una cuenta"
      subtitle="Regístrate en UrbanPulse y comienza a reservar tus espacios favoritos en Huamanga."
      variant="register"
      backHref={loginRoute}
      backLabel="Iniciar sesión"
    >
      {registrationAvailability === "loading" && (
        <div className="auth-alert auth-alert-info" role="status">
          Verificando disponibilidad del registro…
        </div>
      )}

      {registrationAvailability === "disabled" && (
        <div className="auth-form">
          <div className="auth-alert auth-alert-info" role="status">
            El registro público no está habilitado en este entorno.
          </div>
          <a
            href={loginRoute}
            className="auth-submit"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            <AuthIcon name="iniciar-sesion" size={18} />
            <span>Ir a iniciar sesión</span>
          </a>
        </div>
      )}

      {registrationAvailability === "indeterminate" && (
        <div className="auth-form">
          <div className="auth-alert auth-alert-error" role="alert">
            No pudimos verificar si el registro está disponible. El envío permanece bloqueado hasta confirmar disponibilidad.
          </div>
          <button
            type="button"
            className="auth-submit"
            onClick={() => void recheckRegistration()}
          >
            Reintentar verificación
          </button>
        </div>
      )}

      {registrationAvailability === "enabled" && (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {errorMsg && (
            <div className="auth-alert auth-alert-error" role="alert">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="auth-alert auth-alert-success" role="status">
              {successMsg}{" "}
              <a
                href={loginRoute}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(loginRoute);
                }}
              >
                Iniciar sesión
              </a>
            </div>
          )}

          <div className="auth-field">
            <label className="auth-label" htmlFor="register-email">
              <AuthIcon name="correo" size={16} />
              <span>Correo electrónico</span>
            </label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon">
                <AuthIcon name="correo" size={18} />
              </span>
              <input
                id="register-email"
                name="correo"
                type="email"
                className="auth-input auth-input-no-toggle"
                placeholder="ejemplo@unsch.edu.pe"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="register-password">
              <AuthIcon name="candado" size={16} />
              <span>Contraseña</span>
            </label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon">
                <AuthIcon name="candado" size={18} />
              </span>
              <input
                id="register-password"
                name="contrasena"
                type={showPassword ? "text" : "password"}
                className="auth-input"
                placeholder="Crea una contraseña"
                autoComplete="new-password"
                minLength={PASSWORD_MIN}
                maxLength={PASSWORD_MAX}
                aria-describedby="register-password-hint"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className="auth-toggle-btn"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                <AuthIcon name={showPassword ? "ojo" : "ojo-oculto"} size={18} />
              </button>
            </div>
            <span id="register-password-hint" className="auth-hint">
              Usa entre 15 y 128 caracteres.
            </span>
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="register-confirm">
              <AuthIcon name="candado" size={16} />
              <span>Confirmar contraseña</span>
            </label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon">
                <AuthIcon name="candado" size={18} />
              </span>
              <input
                id="register-confirm"
                name="confirmarContrasena"
                type={showConfirm ? "text" : "password"}
                className="auth-input"
                placeholder="Vuelve a escribir tu contraseña"
                autoComplete="new-password"
                minLength={PASSWORD_MIN}
                maxLength={PASSWORD_MAX}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className="auth-toggle-btn"
                aria-label={showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"}
                aria-pressed={showConfirm}
                onClick={() => setShowConfirm((prev) => !prev)}
              >
                <AuthIcon name={showConfirm ? "ojo" : "ojo-oculto"} size={18} />
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit" disabled={busy || cooldownLeft > 0}>
            <AuthIcon name="crear-cuenta" size={18} />
            <span>
              {busy
                ? "Creando cuenta…"
                : cooldownLeft > 0
                  ? `Espera ${cooldownLeft} s`
                  : "Crear cuenta"}
            </span>
          </button>
        </form>
      )}

      <p className="auth-footer-switch">
        ¿Ya tienes una cuenta?{" "}
        <a
          href={loginRoute}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(loginRoute);
          }}
        >
          Iniciar sesión
        </a>
      </p>
    </AuthLayout>
  );
}
