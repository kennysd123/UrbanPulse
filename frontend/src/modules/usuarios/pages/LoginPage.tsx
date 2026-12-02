import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { accountRoute, registerRoute } from "../api/usuarios.api";
import { AuthIcon } from "../components/AuthIcons";
import { AuthLayout } from "../components/AuthLayout";
import { SessionStatusBanner } from "../components/SessionStatusBanner";
import { useUserSession } from "../hooks/useUserSession";

const EMAIL_MAX = 254;
const PASSWORD_MIN = 15;
const PASSWORD_MAX = 128;

export function LoginPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const {
    status,
    principal,
    registrationAvailability,
    mutating,
    login,
    refreshSession,
  } = useUserSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainLogin, setUncertainLogin] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  if (status === "authenticated" && principal) {
    return (
      <AuthLayout title="Sesión activa" variant="login">
        <div className="auth-alert auth-alert-success" role="status">
          Ya tienes una sesión iniciada en UrbanPulse.
        </div>
        <div className="form-actions" style={{ marginTop: 18 }}>
          <a
            href={accountRoute}
            className="auth-submit"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(accountRoute);
            }}
          >
            Ir a mi cuenta
          </a>
        </div>
      </AuthLayout>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lockRef.current || mutating || cooldownLeft > 0) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || cleanEmail.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldError("Ingresa un correo electrónico válido (máximo 254 caracteres).");
      return;
    }
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      setFieldError("La contraseña debe tener entre 15 y 128 caracteres.");
      return;
    }

    setFieldError(undefined);
    setErrorMsg(undefined);
    setUncertainLogin(false);
    lockRef.current = true;

    try {
      await login({ correo: cleanEmail, contrasena: password });
      setPassword("");
      onNavigate(accountRoute);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 400) {
          setErrorMsg("Revisa los datos ingresados; la solicitud no es válida.");
        } else if (error.status === 401) {
          setErrorMsg("No pudimos iniciar sesión con esas credenciales.");
        } else if (error.status === 403) {
          setErrorMsg("Acceso denegado para esta operación.");
        } else if (error.status === 429) {
          if (error.retryAfterSeconds) setCooldownLeft(error.retryAfterSeconds);
          const waitText = error.retryAfterSeconds
            ? ` Intenta nuevamente en ${error.retryAfterSeconds} segundos.`
            : " Intenta nuevamente más tarde.";
          setErrorMsg("Demasiados intentos de inicio de sesión." + waitText);
        } else {
          setUncertainLogin(true);
          setErrorMsg("El servicio de identidad no pudo confirmar el inicio de sesión. Verifica el estado antes de reintentar.");
        }
      } else {
        setUncertainLogin(true);
        setErrorMsg("No pudimos confirmar si la sesión se inició. Consulta el estado antes de reintentar.");
      }
    } finally {
      lockRef.current = false;
    }
  }

  async function handleCheckSession() {
    setErrorMsg(undefined);
    const next = await refreshSession();
    if (next === "authenticated") {
      setPassword("");
      onNavigate(accountRoute);
    } else if (next === "anonymous") {
      setUncertainLogin(false);
      setErrorMsg("No hay una sesión activa registrada. Puedes intentar iniciar sesión nuevamente.");
    } else {
      setErrorMsg("El servicio de identidad sigue sin responder.");
    }
  }

  return (
    <AuthLayout title="Iniciar sesión" variant="login">
      <SessionStatusBanner />

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {errorMsg && (
          <div className="auth-alert auth-alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {fieldError && (
          <div className="auth-alert auth-alert-error" role="alert">
            {fieldError}
          </div>
        )}

        <div className="auth-field">
          <label className="auth-label" htmlFor="login-email">
            <AuthIcon name="correo" size={16} />
            <span>Correo electrónico</span>
          </label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">
              <AuthIcon name="correo" size={18} />
            </span>
            <input
              id="login-email"
              name="correo"
              type="email"
              className="auth-input auth-input-no-toggle"
              placeholder="Ingresa tu correo electrónico"
              autoComplete="email"
              maxLength={EMAIL_MAX}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={mutating}
            />
          </div>
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="login-password">
            <AuthIcon name="candado" size={16} />
            <span>Contraseña</span>
          </label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">
              <AuthIcon name="candado" size={18} />
            </span>
            <input
              id="login-password"
              name="contrasena"
              type={showPassword ? "text" : "password"}
              className="auth-input"
              placeholder="Ingresa tu contraseña"
              autoComplete="current-password"
              minLength={PASSWORD_MIN}
              maxLength={PASSWORD_MAX}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={mutating}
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
        </div>

        <button type="submit" className="auth-submit" disabled={mutating || cooldownLeft > 0}>
          <AuthIcon name="iniciar-sesion" size={18} />
          <span>
            {mutating
              ? "Iniciando sesión…"
              : cooldownLeft > 0
                ? `Espera ${cooldownLeft} s`
                : "Iniciar sesión"}
          </span>
        </button>

        {uncertainLogin && (
          <button
            type="button"
            className="button secondary"
            disabled={mutating}
            onClick={() => void handleCheckSession()}
          >
            Verificar estado de sesión
          </button>
        )}
      </form>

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
