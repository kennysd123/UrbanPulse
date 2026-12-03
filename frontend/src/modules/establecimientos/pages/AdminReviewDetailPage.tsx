import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { loginRoute } from "../../usuarios";
import { getAdminEstablishmentHttps, transitionAdminEstablishmentHttps } from "../api/establecimientos.https.api";
import { ConfirmModal, EstablishmentStatusBadge, M02Icon } from "../components/M02Ui";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  type M02Revision,
} from "../types/establecimiento.https";

const MOTIVO_MAX = 500;

export function AdminReviewDetailPage({
  establecimientoId,
  onNavigate,
}: {
  establecimientoId: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("administrador");

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [successMsg, setSuccessMsg] = useState<string>();
  const [item, setItem] = useState<M02Revision | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [motivo, setMotivo] = useState("");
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
    setPublishOpen(false);
    setRetireOpen(false);
    setMotivo("");
    setMotivoError(undefined);
  }, [identityKey, establecimientoId]);

  useEffect(() => {
    if (!isValidEstablishmentId(establecimientoId)) {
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

    getAdminEstablishmentHttps(establecimientoId, req.signal)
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
          setErrorMsg("No se pudo cargar la ficha de revisión.");
        }
      })
      .finally(() => req.finish());
  }, [establecimientoId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  async function executeTransition(targetState: "publicado" | "retirado") {
    if (!item || lockRef.current || submitting || operationsSuspended) return;

    const cleanMotivo = motivo.trim();
    if (targetState === "retirado") {
      const codePoints = [...cleanMotivo].length;
      if (codePoints < 1 || codePoints > MOTIVO_MAX) {
        setMotivoError("Ingresa un motivo obligatorio de 1 a 500 caracteres.");
        return;
      }
      setMotivoError(undefined);
    }

    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      const result = await transitionAdminEstablishmentHttps(
        item.establecimientoId,
        {
          estadoEsperado: item.estadoPublicacion,
          estadoPublicacion: targetState,
          ...(targetState === "retirado" ? { motivo: cleanMotivo } : {}),
        },
        req.signal,
      );
      if (!req.isCurrent()) return;
      setItem((prev) => (prev ? { ...prev, estadoPublicacion: result.estadoPublicacion } : prev));
      setPublishOpen(false);
      setRetireOpen(false);
      setMotivo("");
      setSuccessMsg(
        result.estadoPublicacion === "publicado"
          ? "El establecimiento fue publicado correctamente."
          : "El establecimiento fue retirado correctamente.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setPublishOpen(false);
      setRetireOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await getAdminEstablishmentHttps(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          setErrorMsg(
            `Conflicto 409: el estado vigente en el servidor es "${fresh.estadoPublicacion}". Revisa las acciones disponibles antes de decidir nuevamente.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("Conflicto 409 y falla al reconsultar el estado vigente.");
        }
      } else if (err instanceof ApiError && [400, 403, 404, 413, 415].includes(err.status)) {
        setErrorMsg(`No se pudo completar la transición (HTTP ${err.status}).`);
      } else {
        try {
          const observed = await getAdminEstablishmentHttps(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            `La respuesta de la transición se perdió. Estado observado actualmente en el servidor: "${observed.estadoPublicacion}". Verifica antes de tomar otra decisión.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("La respuesta de la transición se perdió y la reconsulta falló. El resultado permanece incierto.");
        }
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  if (status === "loading" || loading) return <Loading text="Cargando ficha de revisión…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Revisión del establecimiento</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>Inicia sesión como administrador para revisar este recurso.</p>
        <div>
          <a href={loginRoute} className="m02-btn m02-btn-primary" onClick={(e) => { e.preventDefault(); onNavigate(loginRoute); }}>
            Iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return <div className="m02-alert m02-alert-error" role="alert">Acceso denegado: permisos administrativos insuficientes.</div>;
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>No se encontró el establecimiento solicitado.</p>
        <div>
          <a href="/admin/establecimientos" className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate("/admin/establecimientos"); }}>
            ← Volver a la bandeja
          </a>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <span>{errorMsg ?? "Error al cargar."}</span>
        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <section aria-labelledby="admin-review-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href="/admin/establecimientos"
          className="text-link"
          onClick={(e) => { e.preventDefault(); onNavigate("/admin/establecimientos"); }}
        >
          ← Volver a la bandeja administrativa
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="admin-review-title" className="m02-page-title">{item.nombrePublico}</h1>
          <p className="m02-page-subtitle">
            {formatM02Categoria(item.categoria)} · ID: <code>{item.establecimientoId}</code>
          </p>
        </div>
        <EstablishmentStatusBadge estado={item.estadoPublicacion} />
      </div>

      {successMsg && <div className="m02-alert m02-alert-success" role="status">{successMsg}</div>}
      {errorMsg && <div className="m02-alert m02-alert-error" role="alert">{errorMsg}</div>}
      {uncertainMsg && <div className="m02-alert m02-alert-warn" role="alert">{uncertainMsg}</div>}

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Información general y ubicación</h2>
          <p style={{ margin: 0 }}><strong>Descripción:</strong> {item.descripcionPublica ?? "Sin descripción"}</p>
          <p style={{ margin: 0 }}><strong>Distrito:</strong> {formatM02Distrito(item.ubicacion.distrito)}</p>
          <p style={{ margin: 0 }}><strong>Dirección:</strong> {item.ubicacion.direccionCivil}</p>
          {item.ubicacion.referencia && <p style={{ margin: 0 }}><strong>Referencia:</strong> {item.ubicacion.referencia}</p>}
          <p style={{ margin: 0 }}>
            <strong>Titularidad registrada:</strong>{" "}
            {item.titularidadAcreditada ? "Sí" : "No"}
          </p>
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Vista previa y alcance público</h2>
          {item.estadoPublicacion === "publicado" ? (
            <>
              <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                El establecimiento está publicado y visible en el portal del cliente.
              </p>
              <a
                href={`/establecimientos/${encodeURIComponent(item.establecimientoId)}`}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/establecimientos/${encodeURIComponent(item.establecimientoId)}`);
                }}
              >
                Ver ficha pública →
              </a>
            </>
          ) : (
            <div className="m02-alert m02-alert-info">
              <strong>Vista previa privada ({item.estadoPublicacion})</strong>
              <p style={{ margin: "4px 0 0", fontWeight: 500 }}>
                Este registro no es visible en el portal público y no posee enlace público activo.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="m02-glass-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <strong>Estado actual:</strong>
          <EstablishmentStatusBadge estado={item.estadoPublicacion} />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {item.estadoPublicacion === "borrador" && (
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={submitting || operationsSuspended}
              onClick={() => setPublishOpen(true)}
            >
              <M02Icon kind="check" size={16} />
              <span>Publicar</span>
            </button>
          )}
          {item.estadoPublicacion === "publicado" && (
            <button
              type="button"
              className="m02-btn m02-btn-danger"
              disabled={submitting || operationsSuspended}
              onClick={() => setRetireOpen(true)}
            >
              <M02Icon kind="ban" size={16} />
              <span>Retirar</span>
            </button>
          )}
          {item.estadoPublicacion === "retirado" && (
            <span className="m02-hint">Registro retirado: solo consulta (sin republicación).</span>
          )}
        </div>
      </div>

      <ConfirmModal open={publishOpen} title="Confirmar publicación" onClose={() => setPublishOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas publicar este establecimiento? Será visible en el portal público tras validar su elegibilidad en el servidor.
        </p>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" disabled={submitting} onClick={() => setPublishOpen(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={submitting}
            onClick={() => void executeTransition("publicado")}
          >
            {submitting ? "Publicando…" : "Publicar"}
          </button>
        </div>
      </ConfirmModal>

      <ConfirmModal open={retireOpen} title="Confirmar retirada" onClose={() => setRetireOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas retirar este establecimiento? Dejará de mostrarse en el portal público.
        </p>
        <div className="m02-field">
          <label className="m02-label" htmlFor="retire-motivo">Motivo de retirada (obligatorio, 1–500 caracteres) *</label>
          <textarea
            id="retire-motivo"
            rows={3}
            className="m02-textarea"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
          {motivoError && <span className="m02-alert m02-alert-error">{motivoError}</span>}
        </div>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" disabled={submitting} onClick={() => setRetireOpen(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-danger-solid"
            disabled={submitting}
            onClick={() => void executeTransition("retirado")}
          >
            {submitting ? "Retirando…" : "Retirar"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
