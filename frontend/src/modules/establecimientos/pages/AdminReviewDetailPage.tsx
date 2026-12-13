import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import { loginRoute } from "../../usuarios";
import {
  isUncertainM02MutationError,
  M02HttpError,
  patchAdminEstablishmentAdminStateHttps,
  postAdminEstablishmentObservationHttps,
  transitionAdminEstablishmentHttps,
} from "../api/establecimientos.https.api";
import { ConfirmModal, EstablishmentStatusBadge, M02Icon } from "../components/M02Ui";
import { PhotoLightboxModal } from "../components/PhotoLightboxModal";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  type M02EstadoAdministrativo,
} from "../types/establecimiento.https";
import {
  describirErrorEdicionEstablecimiento,
  leerRevisionAdminUx03Https,
  resolverCorreccion,
  type Ux03Revision,
} from "../utils/ux03EstablecimientosAdapter";
import { construirUrlComoLlegar, esParCoordenadasValido } from "../utils/ux03MapConfig";

const MOTIVO_MAX = 500;
const OBSERVACION_MAX = 1000;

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
  const [item, setItem] = useState<Ux03Revision | null>(null);

  const [publishOpen, setPublishOpen] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [adminStateModal, setAdminStateModal] = useState<M02EstadoAdministrativo | null>(null);
  const [geoDecisionModal, setGeoDecisionModal] = useState<"aprobada" | "rechazada" | null>(null);
  const [geoMotivo, setGeoMotivo] = useState("");
  const [geoMotivoError, setGeoMotivoError] = useState<string>();

  const [motivo, setMotivo] = useState("");
  const [motivoError, setMotivoError] = useState<string>();
  const [obsText, setObsText] = useState("");
  const [obsError, setObsError] = useState<string>();

  const [submitting, setSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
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
    setAdminStateModal(null);
    setGeoDecisionModal(null);
    setGeoMotivo("");
    setGeoMotivoError(undefined);
    setMotivo("");
    setMotivoError(undefined);
    setObsText("");
    setObsError(undefined);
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

    leerRevisionAdminUx03Https(establecimientoId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setItem(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if ((err instanceof ApiError || err instanceof M02HttpError) && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else if ((err instanceof ApiError || err instanceof M02HttpError) && err.status === 403) {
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
      const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      if (fresh) {
        setItem(fresh);
      } else {
        setItem((prev) => (prev ? { ...prev, estadoPublicacion: result.estadoPublicacion } : prev));
      }
      setPublishOpen(false);
      setRetireOpen(false);
      setMotivo("");
      setSuccessMsg(
        result.estadoPublicacion === "publicado"
          ? "El establecimiento fue publicado correctamente y sus observaciones abiertas quedaron cerradas."
          : "El establecimiento fue retirado correctamente.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setPublishOpen(false);
      setRetireOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          if (err.code === "establecimiento_suspendido") {
            setErrorMsg(
              "No se puede publicar este establecimiento mientras esté suspendido administrativamente. Reactívalo primero.",
            );
          } else {
            setErrorMsg(
              `No se pudo completar la acción porque el estado vigente en el servidor es «${fresh.estadoPublicacion}» o existen compromisos incompatibles. Revisa los datos actualizados.`,
            );
          }
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos verificar el estado actual del establecimiento tras el conflicto. Vuelve a consultar manualmente.",
          );
        }
      } else if (err instanceof ApiError && [400, 403, 404, 413, 415].includes(err.status)) {
        setErrorMsg(`No se pudo completar la transición (HTTP ${err.status}).`);
      } else {
        try {
          const observed = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            `No pudimos confirmar la respuesta de la transición. Estado observado actualmente en el servidor: «${observed.estadoPublicacion}». Verifica antes de tomar otra decisión.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado de la transición ni reconsultar el establecimiento. No se reenvió la operación automáticamente.",
          );
        }
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  async function executeAdminStateChange() {
    if (!item || !adminStateModal || lockRef.current || submitting || operationsSuspended) return;

    const cleanMotivo = motivo.trim();
    const len = [...cleanMotivo].length;
    if (len < 1 || len > MOTIVO_MAX) {
      setMotivoError("Ingresa un motivo obligatorio de 1 a 500 caracteres.");
      return;
    }
    setMotivoError(undefined);

    const currentAdminState: M02EstadoAdministrativo = item.estadoAdministrativo ?? "activo";
    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      const result = await patchAdminEstablishmentAdminStateHttps(
        item.establecimientoId,
        {
          estadoEsperado: currentAdminState,
          estado: adminStateModal,
          motivo: cleanMotivo,
        },
        req.signal,
      );
      if (!req.isCurrent()) return;
      const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      if (fresh) {
        setItem(fresh);
      } else {
        setItem((prev) =>
          prev
            ? {
                ...prev,
                estadoAdministrativo: result.estadoAdministrativo,
                administracion: { estado: result.estadoAdministrativo, motivo: cleanMotivo },
              }
            : prev,
        );
      }
      setAdminStateModal(null);
      setMotivo("");
      setSuccessMsg(
        result.estadoAdministrativo === "suspendido"
          ? `Establecimiento suspendido administrativamente. Las reservas confirmadas se mantienen (${result.reservasConfirmadasFuturas} ${
              result.reservasConfirmadasFuturas === 1 ? "reserva confirmada futura" : "reservas confirmadas futuras"
            }).`
          : "Establecimiento reactivado administrativamente.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setAdminStateModal(null);
      if (handleAuthError(err, req.isCurrent)) return;

      if (err instanceof ApiError && err.status === 409) {
        if (err.code === "operaciones_en_curso") {
          setErrorMsg(
            "No se puede suspender este establecimiento en este momento porque existe una reserva o un pago pendiente de resolución. Inténtalo nuevamente cuando termine.",
          );
        } else {
          try {
            const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
            if (!req.isCurrent()) return;
            setItem(fresh);
            setErrorMsg(
              err.code === "establecimiento_retirado"
                ? "El establecimiento se encuentra retirado y ya no admite suspensión ni reactivación."
                : `El estado administrativo cambió en el servidor a «${
                    fresh.estadoAdministrativo === "suspendido" ? "Suspendido" : "Activo"
                  }». Revisa los datos actualizados antes de decidir nuevamente.`,
            );
          } catch {
            if (!req.isCurrent()) return;
            setUncertainMsg(
              "No pudimos actualizar el estado administrativo tras el conflicto. Vuelve a consultar manualmente.",
            );
          }
        }
      } else if (isUncertainM02MutationError(err)) {
        try {
          const observed = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            `No pudimos confirmar la respuesta. Estado administrativo observado actualmente en el servidor: «${
              observed.estadoAdministrativo === "suspendido" ? "Suspendido" : "Activo"
            }». Verifica antes de actuar.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado ni reconsultar el establecimiento. No se reenvió la operación automáticamente.",
          );
        }
      } else {
        setErrorMsg("No se pudo actualizar el estado administrativo del establecimiento.");
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleSubmitObservation(e: FormEvent) {
    e.preventDefault();
    if (!item || lockRef.current || submitting || operationsSuspended) return;

    const clean = obsText.trim();
    const len = [...clean].length;
    if (len < 1 || len > OBSERVACION_MAX) {
      setObsError("Escribe una observación de 1 a 1000 caracteres.");
      return;
    }
    setObsError(undefined);

    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      await postAdminEstablishmentObservationHttps(item.establecimientoId, clean, req.signal);
      if (!req.isCurrent()) return;
      const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
      if (!req.isCurrent()) return;
      setItem(fresh);
      setObsText("");
      setSuccessMsg("Observación registrada para el propietario titular.");
    } catch (err) {
      if (!req.isCurrent()) return;
      if (handleAuthError(err, req.isCurrent)) return;

      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          setErrorMsg("Solo se pueden registrar observaciones sobre establecimientos en estado borrador.");
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("No pudimos reconsultar la ficha tras el rechazo de la observación.");
        }
      } else if (isUncertainM02MutationError(err)) {
        try {
          const observed = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            "No pudimos confirmar la respuesta al registrar la observación. Revisa la lista de observaciones actualizadas antes de enviarla otra vez.",
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar si la observación se guardó ni reconsultar la ficha. No se reenvió automáticamente.",
          );
        }
      } else {
        setErrorMsg("No se pudo registrar la observación administrativa.");
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  async function executeGeoCorrectionDecision() {
    if (!item || !item.correccionUbicacion || !geoDecisionModal || lockRef.current || submitting || operationsSuspended) {
      return;
    }
    const solicitud = item.correccionUbicacion;
    if (solicitud.estado !== "pendiente") {
      setErrorMsg("Esta solicitud de corrección geográfica ya fue resuelta.");
      setGeoDecisionModal(null);
      return;
    }

    const cleanMotivo = geoMotivo.trim();
    const len = [...cleanMotivo].length;
    if (len < 1 || len > MOTIVO_MAX) {
      setGeoMotivoError("Ingresa un motivo obligatorio de 1 a 500 caracteres.");
      return;
    }
    setGeoMotivoError(undefined);

    const decisionSolicitada = geoDecisionModal;
    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      const updated = await resolverCorreccion(
        item.establecimientoId,
        solicitud.solicitudId,
        {
          versionEsperada: item.versionEdicion ?? 1,
          estadoEsperado: "pendiente",
          decision: decisionSolicitada,
          motivo: cleanMotivo,
        },
        req.signal,
      );
      if (!req.isCurrent()) return;
      const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      setItem(fresh ?? updated);
      setGeoDecisionModal(null);
      setGeoMotivo("");
      setSuccessMsg(
        decisionSolicitada === "aprobada"
          ? "Corrección geográfica aprobada y aplicada como nueva ubicación vigente del establecimiento."
          : "Solicitud de corrección geográfica rechazada. Se conservó intacta la ubicación pública vigente.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setGeoDecisionModal(null);
      if (handleAuthError(err, req.isCurrent)) return;

      if ((err instanceof M02HttpError || err instanceof ApiError) && err.status === 409) {
        try {
          const fresh = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          setErrorMsg(describirErrorEdicionEstablecimiento(err));
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos verificar el estado actual de la solicitud tras el conflicto. Vuelve a consultar manualmente.",
          );
        }
      } else if (isUncertainM02MutationError(err)) {
        try {
          const observed = await leerRevisionAdminUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          const estadoObs = observed.correccionUbicacion?.estado ?? "sin solicitud activa";
          setUncertainMsg(
            `No pudimos confirmar la respuesta de la decisión geográfica. Estado observado en el servidor: «${estadoObs}». Verifica antes de tomar otra acción.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado de la decisión geográfica ni reconsultar la ficha. No se reenvió automáticamente.",
          );
        }
      } else {
        setErrorMsg(describirErrorEdicionEstablecimiento(err));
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
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión como administrador para revisar este recurso.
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
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>No se encontró el establecimiento solicitado.</p>
        <div>
          <a
            href="/admin/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/admin/establecimientos");
            }}
          >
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

  const currentAdminState: M02EstadoAdministrativo = item.estadoAdministrativo ?? "activo";
  const isAdminSuspended = currentAdminState === "suspendido";
  const observaciones = item.observaciones ?? [];
  const fotosRevision = [...(item.fotografias ?? [])].sort((a, b) => {
    if (a.portada !== b.portada) return a.portada ? -1 : 1;
    return a.orden - b.orden;
  });

  return (
    <section aria-labelledby="admin-review-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href="/admin/establecimientos"
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("/admin/establecimientos");
          }}
        >
          ← Volver a la bandeja administrativa
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="admin-review-title" className="m02-page-title">
            {item.nombrePublico}
          </h1>
          <p className="m02-page-subtitle">
            {formatM02Categoria(item.categoria)}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <EstablishmentStatusBadge estado={item.estadoPublicacion} />
          <span className={isAdminSuspended ? "m02-badge is-retirado" : "m02-badge is-ok"}>
            {isAdminSuspended ? "Suspendido administrativamente" : "Activo administrativamente"}
          </span>
        </div>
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
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Información general y ubicación</h2>
          <p style={{ margin: 0 }}>
            <strong>Descripción:</strong> {item.descripcionPublica ?? "Sin descripción"}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Distrito:</strong> {formatM02Distrito(item.ubicacion.distrito)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Dirección:</strong> {item.ubicacion.direccionCivil}
          </p>
          {item.ubicacion.referencia && (
            <p style={{ margin: 0 }}>
              <strong>Referencia:</strong> {item.ubicacion.referencia}
            </p>
          )}
          <div style={{ paddingTop: 8, borderTop: "1px solid var(--m02-glass-border)", display: "grid", gap: 6 }}>
            <h3 style={{ margin: 0, fontSize: "0.98rem" }}>Información del titular</h3>
            {item.titular ? (
              <>
                <p style={{ margin: 0 }}>
                  <strong>Correo del titular:</strong> {item.titular.correo}
                </p>
                {item.titular.estado && (
                  <p style={{ margin: 0 }}>
                    <strong>Estado de cuenta del titular:</strong>{" "}
                    <span className={item.titular.estado === "suspendida" ? "m02-badge is-retirado" : "m02-badge is-ok"}>
                      {item.titular.estado === "suspendida" ? "Suspendida" : "Habilitada"}
                    </span>
                  </p>
                )}
                {item.titular.usuarioId && (
                  <div>
                    <a
                      href={`/admin/usuarios/${encodeURIComponent(item.titular.usuarioId)}`}
                      className="text-link"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/admin/usuarios/${encodeURIComponent(item.titular!.usuarioId!)}`);
                      }}
                    >
                      Ver cuenta del titular →
                    </a>
                  </div>
                )}
              </>
            ) : (
              <p style={{ margin: 0 }}>
                <strong>Titularidad registrada:</strong> {item.titularidadAcreditada ? "Sí" : "No"}
              </p>
            )}
            {/* ADM01-E §8.5: el identificador interno queda como dato secundario de soporte, fuera del encabezado. */}
            <p className="m02-muted" style={{ margin: 0, fontSize: "0.82rem" }}>
              Referencia interna: <code>{item.establecimientoId}</code>
            </p>
          </div>
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Alcance público y estado administrativo</h2>
          {isAdminSuspended ? (
            <div className="m02-alert m02-alert-warn">
              <strong>Establecimiento suspendido administrativamente</strong>
              <p style={{ margin: "4px 0 0", fontWeight: 500 }}>
                Mientras esté suspendido no aparece en el catálogo público ni admite nuevas reservas. Las reservas
                confirmadas se mantienen y el propietario conserva el acceso a su panel y su agenda.
              </p>
              {item.administracion?.motivo && (
                <p style={{ margin: "6px 0 0", fontWeight: 500 }}>
                  <strong>Motivo:</strong> {item.administracion.motivo}
                </p>
              )}
              {item.administracion?.desde && (
                <p style={{ margin: "4px 0 0", fontSize: "0.85rem" }}>
                  Desde el {formatearFechaHora(item.administracion.desde)}
                </p>
              )}
            </div>
          ) : item.estadoPublicacion === "publicado" ? (
            <>
              <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                El establecimiento está publicado, activo administrativamente y visible en el portal del cliente.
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

      <div
        className="m02-glass-card"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <strong>Acciones administrativas:</strong>
          <EstablishmentStatusBadge estado={item.estadoPublicacion} />
          <span className={isAdminSuspended ? "m02-badge is-retirado" : "m02-badge is-ok"}>
            {isAdminSuspended ? "Suspendido" : "Activo"}
          </span>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {item.estadoPublicacion === "borrador" && (
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={submitting || operationsSuspended || isAdminSuspended}
              title={isAdminSuspended ? "Reactiva el establecimiento antes de publicarlo" : undefined}
              onClick={() => setPublishOpen(true)}
            >
              <M02Icon kind="check" size={16} />
              <span>Publicar</span>
            </button>
          )}

          {item.estadoPublicacion !== "retirado" && (
            <button
              type="button"
              className={isAdminSuspended ? "m02-btn m02-btn-primary" : "m02-btn m02-btn-secondary"}
              disabled={submitting || operationsSuspended}
              onClick={() => {
                setMotivo("");
                setMotivoError(undefined);
                setAdminStateModal(isAdminSuspended ? "activo" : "suspendido");
              }}
            >
              <span>{isAdminSuspended ? "Reactivar establecimiento" : "Suspender establecimiento"}</span>
            </button>
          )}

          {item.estadoPublicacion === "publicado" && (
            <button
              type="button"
              className="m02-btn m02-btn-danger"
              disabled={submitting || operationsSuspended}
              onClick={() => {
                setMotivo("");
                setMotivoError(undefined);
                setRetireOpen(true);
              }}
            >
              <M02Icon kind="ban" size={16} />
              <span>Retirar definitivamente</span>
            </button>
          )}

          {item.estadoPublicacion === "retirado" && (
            <span className="m02-hint">Registro retirado: solo consulta (sin republicación ni suspensión).</span>
          )}
        </div>
      </div>

      {/* Revisión administrativa de corrección geográfica (Mandato §28 · R1.1) */}
      {item.correccionUbicacion && (() => {
        const corr = item.correccionUbicacion;
        const prop = corr.ubicacion;
        const coordsVigentes = esParCoordenadasValido(item.ubicacion.coordenadas)
          ? item.ubicacion.coordenadas
          : null;
        const coordsPropuestas = esParCoordenadasValido(prop.coordenadas)
          ? prop.coordenadas
          : null;
        const urlMapaVigente = construirUrlComoLlegar(coordsVigentes);
        const urlMapaPropuesta = construirUrlComoLlegar(coordsPropuestas);
        const esPendiente = corr.estado === "pendiente";

        return (
          <div
            className="m02-glass-card"
            style={{
              display: "grid",
              gap: 14,
              border: esPendiente
                ? "2px solid rgba(124, 58, 237, 0.35)"
                : "1px solid var(--m02-glass-border)",
            }}
            data-testid="ux03-admin-geo-correction-section"
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
                  Revisión de corrección geográfica
                </h2>
                <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                  Compara la ubicación pública vigente frente a la propuesta del propietario titular antes de aprobar o rechazar.
                </p>
              </div>
              <span
                className={`m02-badge ${
                  corr.estado === "aprobada"
                    ? "is-ok"
                    : corr.estado === "rechazada" || corr.estado === "invalidada"
                      ? "is-retirado"
                      : "is-warn"
                }`}
                data-testid="ux03-admin-geo-status-badge"
              >
                {corr.estado === "pendiente"
                  ? "Pendiente de revisión"
                  : corr.estado === "aprobada"
                    ? "Aprobada"
                    : corr.estado === "rechazada"
                      ? "Rechazada"
                      : "Invalidada"}
              </span>
            </div>

            <div className="m02-two-col">
              {/* Ubicación vigente */}
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: "#ffffff",
                  border: "1px solid var(--m02-glass-border)",
                  display: "grid",
                  gap: 6,
                  alignContent: "start",
                }}
                data-testid="ux03-admin-geo-current"
              >
                <strong style={{ color: "var(--m02-muted)", fontSize: "0.85rem", textTransform: "uppercase" }}>
                  Ubicación vigente
                </strong>
                <p style={{ margin: 0 }}>
                  <strong>Distrito:</strong> {formatM02Distrito(item.ubicacion.distrito)}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Dirección actual:</strong> {item.ubicacion.direccionCivil}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Referencia actual:</strong> {item.ubicacion.referencia || "Sin referencia"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Coordenadas actuales:</strong>{" "}
                  {coordsVigentes
                    ? `${coordsVigentes.latitud.toFixed(6)}, ${coordsVigentes.longitud.toFixed(6)}`
                    : "Sin ubicación exacta confirmada"}
                </p>
                {urlMapaVigente && (
                  <div>
                    <a
                      href={urlMapaVigente}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link"
                    >
                      Abrir ubicación vigente en Google Maps ↗
                    </a>
                  </div>
                )}
              </div>

              {/* Ubicación propuesta */}
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: "#faf7ff",
                  border: "1px solid rgba(124, 58, 237, 0.28)",
                  display: "grid",
                  gap: 6,
                  alignContent: "start",
                }}
                data-testid="ux03-admin-geo-proposed"
              >
                <strong style={{ color: "#5b21b6", fontSize: "0.85rem", textTransform: "uppercase" }}>
                  Ubicación propuesta
                </strong>
                <p style={{ margin: 0 }}>
                  <strong>Distrito propuesto:</strong> {formatM02Distrito(prop.distrito)}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Dirección propuesta:</strong> {prop.direccionCivil}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Referencia propuesta:</strong> {prop.referencia || "Sin referencia"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Coordenadas propuestas:</strong>{" "}
                  {coordsPropuestas
                    ? `${coordsPropuestas.latitud.toFixed(6)}, ${coordsPropuestas.longitud.toFixed(6)} (${
                        prop.ubicacionConfirmada ? "Entrada confirmada" : "Sin confirmar"
                      })`
                    : "Sin coordenadas propuestas"}
                </p>
                {urlMapaPropuesta && (
                  <div>
                    <a
                      href={urlMapaPropuesta}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link"
                    >
                      Abrir ubicación propuesta en Google Maps ↗
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: "#f8fafc",
                border: "1px solid var(--m02-glass-border)",
                display: "grid",
                gap: 4,
              }}
            >
              <strong>Motivo declarado por el propietario:</strong>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{corr.motivo}</p>
              {corr.motivoDecision && (
                <p style={{ margin: "6px 0 0", color: "var(--m02-muted)" }}>
                  <strong>Motivo de la resolución administrativa:</strong> {corr.motivoDecision}
                </p>
              )}
            </div>

            {esPendiente && item.estadoPublicacion !== "retirado" && (
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="m02-btn m02-btn-danger"
                  disabled={submitting || operationsSuspended}
                  onClick={() => {
                    setGeoMotivo("");
                    setGeoMotivoError(undefined);
                    setGeoDecisionModal("rechazada");
                  }}
                  data-testid="ux03-admin-reject-geo-btn"
                >
                  Rechazar corrección
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  disabled={submitting || operationsSuspended || isAdminSuspended}
                  title={
                    isAdminSuspended
                      ? "Reactiva administrativamente el establecimiento antes de aprobar cambios públicos"
                      : undefined
                  }
                  onClick={() => {
                    setGeoMotivo("");
                    setGeoMotivoError(undefined);
                    setGeoDecisionModal("aprobada");
                  }}
                  data-testid="ux03-admin-approve-geo-btn"
                >
                  <M02Icon kind="check" size={16} />
                  <span>Aprobar corrección</span>
                </button>
              </div>
            )}
          </div>
        );
      })()}

      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }} data-testid="admin-review-photos">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
              Fotografías del establecimiento ({fotosRevision.length})
            </h2>
            <p className="m02-hint" style={{ margin: "4px 0 0" }}>
              Vista administrativa de solo lectura. Si alguna imagen requiere corrección, indícalo mediante una
              observación para el propietario.
            </p>
          </div>
          {fotosRevision.length > 0 && (
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              style={{ minHeight: 44 }}
              onClick={() => {
                setLightboxIndex(0);
                setLightboxOpen(true);
              }}
            >
              Ampliar fotografías
            </button>
          )}
        </div>

        {fotosRevision.length === 0 ? (
          <p className="m02-hint" style={{ margin: 0 }}>
            Este establecimiento aún no tiene fotografías registradas.
          </p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
              gap: 10,
            }}
          >
            {fotosRevision.map((foto, idx) => {
              const failed = Boolean(failedThumbIds[foto.fotografiaId]);
              return (
                <button
                  key={foto.fotografiaId}
                  type="button"
                  onClick={() => {
                    setLightboxIndex(idx);
                    setLightboxOpen(true);
                  }}
                  aria-label={`Ampliar fotografía ${idx + 1} de ${fotosRevision.length}`}
                  style={{
                    position: "relative",
                    padding: 0,
                    minHeight: 44,
                    aspectRatio: "4 / 3",
                    borderRadius: 12,
                    overflow: "hidden",
                    border: foto.portada
                      ? "2px solid var(--m02-violet)"
                      : "1px solid var(--m02-glass-border)",
                    background: "#f8fafc",
                    cursor: "pointer",
                  }}
                >
                  {failed ? (
                    <span
                      style={{
                        display: "grid",
                        placeItems: "center",
                        width: "100%",
                        height: "100%",
                        padding: 8,
                        fontSize: "0.78rem",
                        color: "var(--m02-muted)",
                      }}
                    >
                      Imagen no disponible
                    </span>
                  ) : (
                    <img
                      src={foto.urls.miniatura}
                      alt={`Fotografía ${idx + 1} de ${item.nombrePublico}`}
                      loading="lazy"
                      decoding="async"
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      onError={() =>
                        setFailedThumbIds((prev) => ({ ...prev, [foto.fotografiaId]: true }))
                      }
                    />
                  )}
                  {foto.portada && (
                    <span
                      className="m02-badge is-publicado"
                      style={{ position: "absolute", top: 6, left: 6, fontSize: "0.7rem", padding: "2px 7px" }}
                    >
                      Portada
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PhotoLightboxModal
        open={lightboxOpen}
        fotografias={fotosRevision}
        initialIndex={lightboxIndex}
        nombreEntidad={item.nombrePublico}
        onClose={() => setLightboxOpen(false)}
      />

      <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
            Observaciones para el propietario ({observaciones.length})
          </h2>
          <p className="m02-hint" style={{ margin: "4px 0 0" }}>
            {item.estadoPublicacion === "borrador"
              ? "Indica al titular qué datos debe completar o corregir antes de publicar. Al publicar el establecimiento, las observaciones abiertas se marcan como atendidas."
              : "Las observaciones nuevas solo se registran mientras el establecimiento está en borrador."}
          </p>
        </div>

        {item.estadoPublicacion === "borrador" && (
          <form onSubmit={(e) => void handleSubmitObservation(e)} style={{ display: "grid", gap: 10 }}>
            <div className="m02-field">
              <label className="m02-label" htmlFor="adm-obs-texto">
                Nueva observación administrativa (1 a 1000 caracteres)
              </label>
              <textarea
                id="adm-obs-texto"
                rows={3}
                className="m02-textarea"
                placeholder="Ej. Precisa la referencia de ubicación para facilitar la llegada de los clientes…"
                disabled={submitting || operationsSuspended}
                value={obsText}
                onChange={(e) => setObsText(e.target.value)}
              />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span className="m02-hint">El propietario verá esta observación en su panel.</span>
                <span className="m02-hint">{[...obsText.trim()].length} / 1000</span>
              </div>
              {obsError && (
                <div className="m02-alert m02-alert-error" role="alert" style={{ margin: 0 }}>
                  {obsError}
                </div>
              )}
            </div>
            <div>
              <button
                type="submit"
                className="m02-btn m02-btn-secondary"
                disabled={submitting || operationsSuspended}
              >
                {submitting ? "Registrando…" : "Enviar observación"}
              </button>
            </div>
          </form>
        )}

        {observaciones.length === 0 ? (
          <p className="m02-hint" style={{ margin: 0 }}>
            No hay observaciones registradas para este establecimiento.
          </p>
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
            {observaciones.map((obs) => (
              <li
                key={obs.observacionId}
                style={{
                  padding: "12px 14px",
                  borderRadius: 14,
                  border: "1px solid var(--m02-glass-border)",
                  background: "#ffffff",
                  display: "grid",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className="m02-hint">
                    {formatearFechaHora(obs.creadaEn)} · Por {obs.autor.correo}
                  </span>
                  <span className={obs.estado === "abierta" ? "m02-badge is-warn" : "m02-badge is-ok"}>
                    {obs.estado === "abierta" ? "Abierta" : "Atendida"}
                  </span>
                </div>
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{obs.texto}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal open={publishOpen} title="Confirmar publicación" onClose={() => setPublishOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas publicar este establecimiento? Será visible en el portal público y se cerrarán las observaciones
          abiertas que tuviera en borrador.
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setPublishOpen(false)}
          >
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

      <ConfirmModal
        open={adminStateModal !== null}
        title={
          adminStateModal === "suspendido"
            ? "Confirmar suspensión del establecimiento"
            : "Confirmar reactivación del establecimiento"
        }
        onClose={() => setAdminStateModal(null)}
      >
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          {adminStateModal === "suspendido"
            ? "¿Deseas suspender temporalmente este establecimiento? Dejará de aparecer en el catálogo público y no admitirá nuevas reservas mientras esté suspendido."
            : "¿Deseas reactivar este establecimiento? Recuperará su estado administrativo activo."}
        </p>
        {adminStateModal === "suspendido" && (
          <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
            <strong>Las reservas confirmadas se mantienen.</strong> El propietario conservará el acceso a su panel, su
            historial y su agenda operativa. Si existen reservas o pagos en proceso de confirmación, la suspensión no
            podrá aplicarse hasta que concluyan; no se cancelan pagos ni se liberan reservas en curso.
          </div>
        )}
        <div className="m02-field">
          <label className="m02-label" htmlFor="admin-state-motivo">
            Motivo {adminStateModal === "suspendido" ? "de suspensión" : "de reactivación"} (obligatorio, 1–500
            caracteres) *
          </label>
          <textarea
            id="admin-state-motivo"
            rows={3}
            className="m02-textarea"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
          {motivoError && <span className="m02-alert m02-alert-error">{motivoError}</span>}
        </div>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setAdminStateModal(null)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={adminStateModal === "suspendido" ? "m02-btn m02-btn-danger-solid" : "m02-btn m02-btn-primary"}
            disabled={submitting}
            onClick={() => void executeAdminStateChange()}
          >
            {submitting
              ? adminStateModal === "suspendido"
                ? "Suspendiendo…"
                : "Reactivando…"
              : adminStateModal === "suspendido"
                ? "Suspender establecimiento"
                : "Reactivar establecimiento"}
          </button>
        </div>
      </ConfirmModal>

      <ConfirmModal open={retireOpen} title="Confirmar retirada definitiva" onClose={() => setRetireOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas retirar definitivamente este establecimiento? Esta acción es permanente y no admite republicación.
        </p>
        <div className="m02-field">
          <label className="m02-label" htmlFor="retire-motivo">
            Motivo de retirada (obligatorio, 1–500 caracteres) *
          </label>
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
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setRetireOpen(false)}
          >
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

      <ConfirmModal
        open={geoDecisionModal !== null}
        title={
          geoDecisionModal === "aprobada"
            ? "Aprobar corrección geográfica"
            : "Rechazar corrección geográfica"
        }
        onClose={() => !submitting && setGeoDecisionModal(null)}
      >
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          {geoDecisionModal === "aprobada"
            ? "La ubicación propuesta sustituirá a la ubicación pública vigente únicamente tras recibir confirmación del servidor."
            : "Se rechazará la solicitud y la ficha pública conservará su ubicación vigente."}
        </p>
        <div className="m02-field">
          <label className="m02-label" htmlFor="admin-geo-motivo">
            Motivo de la decisión (obligatorio, 1–500 caracteres) *
          </label>
          <textarea
            id="admin-geo-motivo"
            rows={3}
            className="m02-textarea"
            placeholder={
              geoDecisionModal === "aprobada"
                ? "Ej. Dirección y coordenadas coherentes con la referencia del local…"
                : "Ej. La referencia no coincide con la vía indicada en el distrito…"
            }
            value={geoMotivo}
            onChange={(e) => setGeoMotivo(e.target.value)}
            data-testid="ux03-admin-geo-motivo-input"
          />
          {geoMotivoError && <span className="m02-alert m02-alert-error">{geoMotivoError}</span>}
        </div>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setGeoDecisionModal(null)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={
              geoDecisionModal === "aprobada"
                ? "m02-btn m02-btn-primary"
                : "m02-btn m02-btn-danger-solid"
            }
            disabled={submitting}
            onClick={() => void executeGeoCorrectionDecision()}
            data-testid="ux03-admin-geo-confirm-btn"
          >
            {submitting
              ? "Procesando…"
              : geoDecisionModal === "aprobada"
                ? "Confirmar aprobación"
                : "Confirmar rechazo"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
