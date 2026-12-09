import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { ConfirmModal, useIdentityIsolation } from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import { m08PaymentsHttpsApi } from "../api/m08Payments.https.api";
import type {
  M08EstadoVinculoPropietario,
  M08PaymentsPort,
  M08VinculoFinancieroPropietario,
} from "../types/m08Payments.types";
import "./m08.css";

function badgeClassForVinculo(estado: M08EstadoVinculoPropietario): string {
  switch (estado) {
    case "activo":
      return "m02-badge is-publicado";
    case "suspendido":
      return "m02-badge is-retirado";
    case "renovando":
      return "m02-badge is-neutral";
    case "sin_vinculo":
    default:
      return "m02-badge is-borrador";
  }
}

function labelForVinculo(estado: M08EstadoVinculoPropietario): string {
  switch (estado) {
    case "activo":
      return "Cuenta conectada";
    case "renovando":
      return "Actualización en curso";
    case "suspendido":
      return "Conexión suspendida";
    case "sin_vinculo":
    default:
      return "Sin conectar";
  }
}

export function OwnerVinculoFinancieroPanel({
  onNavigate,
  port = m08PaymentsHttpsApi,
}: {
  onNavigate: (to: string) => void;
  port?: M08PaymentsPort;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [vinculo, setVinculo] = useState<M08VinculoFinancieroPropietario | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (status !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    port
      .getVinculoFinanciero(req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setVinculo(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else if (err instanceof ApiError && err.status === 503) {
          setErrorMsg("Los cobros electrónicos no están habilitados en este entorno.");
        } else {
          setErrorMsg("No pudimos comprobar la conexión de cobros electrónicos.");
        }
      })
      .finally(() => req.finish());
  }, [status, isAuthorized, operationsSuspended, port, beginRequest, handleAuthError]);

  useEffect(() => {
    setVinculo(null);
    setNotFound(false);
    setErrorMsg(null);
    setDisconnectOpen(false);
    if (status !== "loading") cargar();
  }, [identityKey, status, cargar]);

  async function handleStartOAuth() {
    if (busyAction || operationsSuspended || !isAuthorized) return;
    const req = beginRequest();
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const res = await port.iniciarVinculoOAuth(req.signal);
      if (!req.isCurrent()) return;
      if (res.urlAutorizacion && res.urlAutorizacion.startsWith("https://")) {
        window.location.assign(res.urlAutorizacion);
      } else {
        setErrorMsg("La URL de autorización recibida no es válida.");
      }
    } catch (err) {
      if (!req.isCurrent()) return;
      if (handleAuthError(err, req.isCurrent)) return;
      setErrorMsg("No pudimos iniciar la conexión con Mercado Pago en este momento.");
    } finally {
      req.finish();
      setBusyAction(false);
    }
  }

  async function handleConfirmDisconnect() {
    if (busyAction || operationsSuspended || !isAuthorized) return;
    const req = beginRequest();
    setBusyAction(true);
    setErrorMsg(null);
    try {
      await port.revocarVinculoFinanciero(req.signal);
      if (!req.isCurrent()) return;
      setDisconnectOpen(false);
      cargar();
    } catch (err) {
      if (!req.isCurrent()) return;
      setDisconnectOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;
      setErrorMsg("No pudimos desconectar la cuenta en este momento.");
    } finally {
      req.finish();
      setBusyAction(false);
    }
  }

  if (status === "loading" || loading) {
    return <Loading text="Comprobando conexión de cobros electrónicos…" />;
  }

  if (status !== "authenticated" || operationsSuspended) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>
            Inicia sesión con una cuenta de propietario para administrar tus cobros electrónicos.
          </p>
          <a
            href={loginRoute}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            Ir a iniciar sesión
          </a>
        </EmptyState>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Información no disponible">
          <p style={{ margin: 0 }}>No encontramos una cuenta conectada para tus cobros electrónicos.</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <section className="m02-glass-card m08-vinculo-card" aria-label="Cobros electrónicos del propietario">
      <div className="m08-card-head">
        <div>
          <span className="m08-kicker">Cobros electrónicos</span>
          <h2 className="m08-title">Configuración de cuenta receptora</h2>
        </div>
        {vinculo && <span className={badgeClassForVinculo(vinculo.estado)}>{labelForVinculo(vinculo.estado)}</span>}
      </div>

      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert">
          {errorMsg}
        </div>
      )}

      {vinculo && (
        <div className="m08-vinculo-details">
          <p className="m08-muted" style={{ margin: 0 }}>
            {vinculo.entorno === "demostracion"
              ? "Cuenta de demostración · Sin cargos reales"
              : vinculo.estado === "activo"
              ? "Tu cuenta de Mercado Pago está conectada para recibir pagos electrónicos de tus establecimientos."
              : vinculo.estado === "suspendido"
                ? "La conexión se encuentra suspendida. Actualiza tu conexión para volver a recibir cobros electrónicos."
                : vinculo.estado === "renovando"
                  ? "Existe una actualización de conexión en curso. Completa la autorización o comprueba la conexión."
                  : "Aún no has conectado tu cuenta de Mercado Pago para cobros electrónicos."}
          </p>
          {vinculo.cuenta && (
            <p className="m08-muted" style={{ margin: 0 }}>
              Cuenta enmascarada: <strong>•••• {vinculo.cuenta}</strong>
            </p>
          )}
        </div>
      )}

      <div className="m08-actions">
        <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar} disabled={loading || busyAction}>
          Comprobar conexión
        </button>
        <button
          type="button"
          className="m02-btn m02-btn-primary"
          disabled={busyAction || vinculo?.entorno === "demostracion"}
          onClick={() => void handleStartOAuth()}
        >
          {busyAction ? "Redirigiendo…" : vinculo?.estado === "activo" ? "Actualizar conexión" : "Conectar cuenta"}
        </button>
        {vinculo && vinculo.estado !== "sin_vinculo" && (
          <button
            type="button"
            className="m02-btn m02-btn-danger"
            disabled={busyAction}
            onClick={() => setDisconnectOpen(true)}
          >
            Desconectar cuenta
          </button>
        )}
      </div>

      <ConfirmModal
        open={disconnectOpen}
        title="Confirmar desconexión de cuenta"
        onClose={() => setDisconnectOpen(false)}
      >
        <p style={{ margin: 0 }}>
          ¿Deseas desconectar tu cuenta de Mercado Pago? Dejarás de recibir nuevos cobros electrónicos hasta volver a conectarla.
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={busyAction}
            onClick={() => setDisconnectOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-danger-solid"
            disabled={busyAction}
            onClick={() => void handleConfirmDisconnect()}
          >
            {busyAction ? "Desconectando…" : "Sí, desconectar cuenta"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
