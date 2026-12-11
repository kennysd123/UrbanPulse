import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import {
  adminOwnerRequestsRoute,
  adminUserDetailRoute,
  decideAdminOwnerRequestHttps,
  describeAdm01HttpError,
  getAdminOwnerRequestHttps,
  isUncertainAdm01Error,
  isValidAdm01Id,
} from "../api/adm01Usuarios.https.api";
import { loginRoute } from "../api/usuarios.api";
import { AdminActionModal } from "../components/AdminActionModal";
import { useAdminIsolation } from "../hooks/useAdminIsolation";
import { formatAdm01Distrito, type SolicitudAdmin } from "../types/adm01.https";

const MOTIVO_MAX = 500;

export function AdminOwnerRequestDetailPage({
  solicitudId,
  onNavigate,
}: {
  solicitudId: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useAdminIsolation("administrador");

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [successMsg, setSuccessMsg] = useState<string>();
  const [item, setItem] = useState<SolicitudAdmin | null>(null);

  const [decisionModal, setDecisionModal] = useState<"aprobada" | "rechazada" | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [motivoError, setMotivoError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    setItem(null);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);
    setNotFound(false);
    setForbidden(false);
    setDecisionModal(null);
    setMotivoRechazo("");
    setMotivoError(undefined);
  }, [identityKey, solicitudId]);

  useEffect(() => {
    if (!isValidAdm01Id(solicitudId)) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);
    setNotFound(false);
    setForbidden(false);

    getAdminOwnerRequestHttps(solicitudId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setItem(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setErrorMsg(describeAdm01HttpError(err));
        }
      })
      .finally(() => req.finish());
  }, [solicitudId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  async function handleConfirmDecision() {
    if (!item || !decisionModal || lockRef.current || submitting || operationsSuspended) return;

    const cleanMotivo = motivoRechazo.trim();
    if (decisionModal === "rechazada") {
      const len = [...cleanMotivo].length;
      if (len < 1 || len > MOTIVO_MAX) {
        setMotivoError("Ingresa un motivo obligatorio de rechazo de 1 a 500 caracteres.");
        return;
      }
    }
    setMotivoError(undefined);

    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      // Precisión obligatoria ADM01: al aprobar NO se envía campo motivo.
      const updated = await decideAdminOwnerRequestHttps(
        item.solicitudId,
        decisionModal === "aprobada"
          ? { estadoEsperado: "pendiente", estado: "aprobada" }
          : { estadoEsperado: "pendiente", estado: "rechazada", motivo: cleanMotivo },
        req.signal,
      );
      if (!req.isCurrent()) return;
      setItem(updated);
      setDecisionModal(null);
      setMotivoRechazo("");
      setSuccessMsg(
        updated.estado === "aprobada"
          ? "Solicitud aprobada. La cuenta solicitante recibió el rol propietario conservando su perfil de cliente."
          : "Solicitud rechazada con motivo registrado.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setDecisionModal(null);
      if (handleAuthError(err, req.isCurrent)) return;

      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await getAdminOwnerRequestHttps(item.solicitudId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          if (err.code === "cuenta_suspendida") {
            setErrorMsg(
              "No se puede aprobar una solicitud mientras la cuenta del solicitante esté suspendida. Reactiva primero la cuenta o rechaza la solicitud.",
            );
          } else {
            setErrorMsg(
              `Esta solicitud ya fue decidida con estado «${
                fresh.estado === "aprobada" ? "Aprobada" : fresh.estado === "rechazada" ? "Rechazada" : fresh.estado
              }». Se actualizaron los datos en pantalla.`,
            );
          }
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "La solicitud cambió de estado y no pudimos actualizar su detalle. Vuelve a consultar manualmente.",
          );
        }
      } else if (isUncertainAdm01Error(err)) {
        // Sin reenvío automático ante timeout, fallo de red o 503.
        try {
          const observed = await getAdminOwnerRequestHttps(item.solicitudId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            `No pudimos confirmar la respuesta de la decisión. Estado actual observado en el servidor: «${
              observed.estado === "aprobada"
                ? "Aprobada"
                : observed.estado === "rechazada"
                  ? "Rechazada"
                  : "Pendiente"
            }». Verifica antes de actuar.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado de la decisión ni reconsultar la solicitud. No se reenvió la operación automáticamente.",
          );
        }
      } else {
        setErrorMsg(describeAdm01HttpError(err));
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  if (status === "loading" || loading) return <Loading text="Cargando solicitud de propietario…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Solicitud de propietario</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión como administrador para revisar esta solicitud.
        </p>
        <div>
          <a
            href={loginRoute}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            Iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: permisos administrativos insuficientes.
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Solicitud no encontrada</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>No existe la solicitud indicada.</p>
        <div>
          <a
            href={adminOwnerRequestsRoute}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(adminOwnerRequestsRoute);
            }}
          >
            ← Volver a solicitudes
          </a>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div
        className="m02-alert m02-alert-error"
        role="alert"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <span>{errorMsg ?? "No se pudo cargar la solicitud."}</span>
        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  const applicantSuspended = item.solicitante.estado === "suspendida";

  return (
    <section aria-labelledby="admin-req-detail-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href={adminOwnerRequestsRoute}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(adminOwnerRequestsRoute);
          }}
        >
          ← Volver a solicitudes de propietarios
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="admin-req-detail-title" className="m02-page-title">
            {item.nombreComercial}
          </h1>
          <p className="m02-page-subtitle">
            Solicitud recibida el {formatearFechaHora(item.creadaEn)}
          </p>
        </div>
        <span
          className={`m02-badge ${
            item.estado === "aprobada" ? "is-ok" : item.estado === "rechazada" ? "is-retirado" : "is-warn"
          }`}
        >
          {item.estado === "aprobada" ? "Aprobada" : item.estado === "rechazada" ? "Rechazada" : "Pendiente"}
        </span>
      </div>

      {successMsg && (
        <div className="m02-alert m02-alert-success" role="status">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert">
          {errorMsg}
        </div>
      )}
      {uncertainMsg && (
        <div
          className="m02-alert m02-alert-warn"
          role="alert"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
        >
          <span>{uncertainMsg}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => {
              setUncertainMsg(undefined);
              setReloadTick((t) => t + 1);
            }}
          >
            Volver a consultar
          </button>
        </div>
      )}

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Datos del negocio propuesto</h2>
          <p style={{ margin: 0 }}>
            <strong>Nombre comercial:</strong> {item.nombreComercial}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Distrito:</strong> {formatAdm01Distrito(item.distrito)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Teléfono de contacto:</strong> {item.telefono}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Mensaje del solicitante:</strong> {item.mensaje ?? "Sin mensaje adicional"}
          </p>
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Cuenta solicitante</h2>
          <p style={{ margin: 0 }}>
            <strong>Correo:</strong> {item.solicitante.correo}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>Estado de cuenta:</strong>
            <span className={applicantSuspended ? "m02-badge is-retirado" : "m02-badge is-ok"}>
              {applicantSuspended ? "Suspendida" : "Habilitada"}
            </span>
          </div>
          <div>
            <a
              href={adminUserDetailRoute(item.solicitante.usuarioId)}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(adminUserDetailRoute(item.solicitante.usuarioId));
              }}
            >
              Ver cuenta del solicitante →
            </a>
          </div>
        </div>
      </div>

      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Decisión administrativa</h2>
        {item.estado === "pendiente" ? (
          <>
            {applicantSuspended && (
              <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
                La cuenta solicitante se encuentra suspendida. No es posible aprobar la solicitud mientras la cuenta
                esté suspendida; puedes reactivar primero la cuenta o rechazar la solicitud con motivo.
              </div>
            )}
            <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.92rem" }}>
              Al aprobar, el usuario recibirá el rol propietario sin perder su perfil de cliente. El rechazo requiere
              registrar un motivo claro para el solicitante.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="m02-btn m02-btn-primary"
                disabled={submitting || operationsSuspended || applicantSuspended}
                onClick={() => {
                  setMotivoError(undefined);
                  setDecisionModal("aprobada");
                }}
              >
                Aprobar solicitud
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-danger"
                disabled={submitting || operationsSuspended}
                onClick={() => {
                  setMotivoRechazo("");
                  setMotivoError(undefined);
                  setDecisionModal("rechazada");
                }}
              >
                Rechazar solicitud
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: "grid", gap: 6 }}>
            <p style={{ margin: 0 }}>
              <strong>Resultado:</strong>{" "}
              {item.estado === "aprobada" ? "Aprobada (rol propietario otorgado)" : "Rechazada"}
            </p>
            {item.decididaEn && (
              <p style={{ margin: 0 }}>
                <strong>Fecha de decisión:</strong> {formatearFechaHora(item.decididaEn)}
              </p>
            )}
            {item.decididaPor && (
              <p style={{ margin: 0 }}>
                <strong>Decidida por:</strong> {item.decididaPor.correo}
              </p>
            )}
            {item.motivo && (
              <p style={{ margin: 0 }}>
                <strong>Motivo de rechazo:</strong> {item.motivo}
              </p>
            )}
          </div>
        )}
      </div>

      <AdminActionModal
        open={decisionModal === "aprobada"}
        title="Confirmar aprobación de solicitud"
        description={
          <span>
            ¿Confirmas aprobar la solicitud de <strong>{item.solicitante.correo}</strong> para el negocio{" "}
            <strong>{item.nombreComercial}</strong>? Se concederá únicamente el rol <strong>propietario</strong>{" "}
            conservando sus capacidades actuales de cliente.
          </span>
        }
        requireMotivo={false}
        confirmLabel="Confirmar aprobación"
        submittingLabel="Aprobando…"
        submitting={submitting}
        onConfirm={() => void handleConfirmDecision()}
        onClose={() => setDecisionModal(null)}
      />

      <AdminActionModal
        open={decisionModal === "rechazada"}
        title="Confirmar rechazo de solicitud"
        description={
          <span>
            ¿Confirmas rechazar la solicitud de <strong>{item.solicitante.correo}</strong> para{" "}
            <strong>{item.nombreComercial}</strong>? El solicitante verá el motivo en su sección Mi cuenta y podrá
            presentar una nueva solicitud más adelante.
          </span>
        }
        requireMotivo
        motivoLabel="Motivo del rechazo (1 a 500 caracteres)"
        motivoPlaceholder="Indica qué dato falta o por qué no puede aprobarse esta solicitud…"
        motivoValue={motivoRechazo}
        motivoError={motivoError}
        onMotivoChange={setMotivoRechazo}
        confirmLabel="Rechazar solicitud"
        submittingLabel="Rechazando…"
        danger
        submitting={submitting}
        onConfirm={() => void handleConfirmDecision()}
        onClose={() => setDecisionModal(null)}
      />
    </section>
  );
}
