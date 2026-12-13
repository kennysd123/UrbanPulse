import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  ConfirmModal,
  formatM02Categoria,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  M02_ESTADOS,
  M02Icon,
  ServerPhotoGallerySection,
  useIdentityIsolation,
  type M02EstadoPublicacion,
  type M02Propia,
} from "../../establecimientos";

function formatM02Estado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}
import { loginRoute } from "../../usuarios";
import {
  activateOwnerResourceHttps,
  deactivateOwnerResourceHttps,
  describeM03ApiError,
  getOwnerResourceHttps,
  isUncertainMutationError,
  ownerResourceEditHttpsRoute,
  ownerResourcesHttpsRoute,
} from "../api/recursos.https.api";
import {
  formatM03Modalidad,
  formatM03Tarifa,
  isValidResourceId,
  type M03Recurso,
} from "../types/recurso.https";
import { ConfiguracionComercialGrasSection } from "../components/ConfiguracionComercialGrasSection";

export function OwnerResourceHttpsDetailPage({
  establecimientoId,
  recursoId,
  onNavigate,
}: {
  establecimientoId: string;
  recursoId: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [establishment, setEstablishment] = useState<M02Propia | null>(null);
  const [resource, setResource] = useState<M03Recurso | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);

  const loadRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      loadRef.current?.abort();
      setEstablishment(null);
      setResource(null);
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId) || !isValidResourceId(recursoId)) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    loadRef.current?.abort();
    loadRef.current = ctrl;
    setLoading(true);
    setFeedback(undefined);
    setForbidden(false);
    setNotFound(false);

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, ctrl.signal),
      getOwnerResourceHttps(establecimientoId, recursoId, ctrl.signal),
    ])
      .then(([estData, resData]) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setEstablishment(estData);
        setResource(resData);
      })
      .catch((err) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          return;
        }
        setFeedback({ kind: "error", text: describeM03ApiError(err) });
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [
    status,
    isAuthorized,
    operationsSuspended,
    identityKey,
    establecimientoId,
    recursoId,
    beginRequest,
    handleAuthError,
  ]);

  const handleActivate = async () => {
    if (!resource || submitting || operationsSuspended) return;
    const guard = beginRequest();
    setSubmitting(true);
    setFeedback(undefined);
    try {
      const res = await activateOwnerResourceHttps(establecimientoId, recursoId);
      if (!guard.isCurrent()) return;
      setResource(res.recurso);
      setActivateModalOpen(false);
      setFeedback({
        kind: "ok",
        text: res.cambioAplicado
          ? "Recurso activado correctamente en el inventario. Recuerda que activar no garantiza disponibilidad ni habilita reservas automáticamente."
          : "El recurso ya figuraba activo en el servidor (sin nuevo cambio aplicado).",
      });
    } catch (err) {
      if (!guard.isCurrent()) return;
      setActivateModalOpen(false);
      if (err instanceof ApiError && err.status === 401) {
        handleAuthError(err, guard.isCurrent);
        return;
      }
      if (isUncertainMutationError(err)) {
        try {
          const latest = await getOwnerResourceHttps(establecimientoId, recursoId);
          if (!guard.isCurrent()) return;
          setResource(latest);
          setFeedback({
            kind: "warn",
            text: "La respuesta de activación fue incierta. Reconsultamos el detalle y mostramos el estado observado actualmente en el servidor (sin acreditar autoría automática de la petición interrumpida).",
          });
        } catch {
          if (!guard.isCurrent()) return;
          setFeedback({
            kind: "warn",
            text: "La respuesta de activación fue incierta y no pudimos reconsultar el detalle. No se emitieron nuevas mutaciones automáticas.",
          });
        }
      } else {
        setFeedback({ kind: "error", text: describeM03ApiError(err) });
      }
    } finally {
      if (guard.isCurrent()) setSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    if (!resource || submitting || operationsSuspended) return;
    const guard = beginRequest();
    setSubmitting(true);
    setFeedback(undefined);
    try {
      const res = await deactivateOwnerResourceHttps(establecimientoId, recursoId);
      if (!guard.isCurrent()) return;
      setResource(res.recurso);
      setDeactivateModalOpen(false);
      setFeedback({
        kind: "ok",
        text: res.cambioAplicado
          ? "Recurso desactivado."
          : "El recurso ya estaba inactivo; se conservó su estado sin aplicar cambios.",
      });
    } catch (err) {
      if (!guard.isCurrent()) return;
      setDeactivateModalOpen(false);
      if (err instanceof ApiError && err.status === 401) {
        handleAuthError(err, guard.isCurrent);
        return;
      }
      if (isUncertainMutationError(err)) {
        try {
          const latest = await getOwnerResourceHttps(establecimientoId, recursoId);
          if (!guard.isCurrent()) return;
          setResource(latest);
          setFeedback({
            kind: "warn",
            text: "La respuesta de desactivación fue incierta. Reconsultamos el detalle y mostramos el estado observado actualmente en el servidor.",
          });
        } catch {
          if (!guard.isCurrent()) return;
          setFeedback({
            kind: "warn",
            text: "La respuesta de desactivación fue incierta y no pudimos reconsultar el detalle.",
          });
        }
      } else {
        setFeedback({ kind: "error", text: describeM03ApiError(err) });
      }
    } finally {
      if (guard.isCurrent()) setSubmitting(false);
    }
  };

  if (status === "loading" || loading) return <Loading text="Cargando detalle del recurso…" />;

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>Inicia sesión con tu cuenta de propietario para consultar este recurso.</p>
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

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Acceso restringido">
          <p style={{ margin: "0 0 12px" }}>No cuentas con permisos de propietario titular para ver este recurso.</p>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </EmptyState>
      </div>
    );
  }

  if (notFound || !establishment || !resource) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Recurso no encontrado">
          <p style={{ margin: "0 0 12px" }}>No encontramos el recurso solicitado dentro de este establecimiento.</p>
          <a
            href={ownerResourcesHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ownerResourcesHttpsRoute(establecimientoId));
            }}
          >
            Volver al inventario
          </a>
        </EmptyState>
      </div>
    );
  }

  const isRetired = establishment.estadoPublicacion === "retirado";

  return (
    <section aria-labelledby="res-detail-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <span className="m02-hint">{resource.modalidad === "gras_sintetico" ? "Detalle de la cancha" : "Detalle del recurso"}</span>
          <h1 id="res-detail-title" className="m02-page-title">{resource.nombre}</h1>
          <p className="m02-page-subtitle">
            {establishment.nombrePublico} · {formatM02Categoria(establishment.categoria)} ·{" "}
            {formatM02Estado(establishment.estadoPublicacion)}
          </p>
        </div>
        <span className={`m02-badge ${resource.activo ? "is-published" : "is-draft"}`}>
          {resource.activo ? "Activo" : "Inactivo"}
        </span>
      </div>

      {isRetired && (
        <div className="m02-alert m02-alert-warn" role="status">
          El establecimiento está <strong>retirado</strong>. Solo se permite consulta privada; las acciones de edición y
          cambio de actividad no están disponibles.
        </div>
      )}

      {feedback && (
        <div
          className={`m02-alert ${
            feedback.kind === "ok"
              ? "m02-alert-ok"
              : feedback.kind === "warn"
                ? "m02-alert-warn"
                : "m02-alert-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}

      <div className="m02-glass-card" style={{ display: "grid", gap: 16 }}>
        <div className="m02-kpi-grid">
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Establecimiento</span>
            <strong style={{ fontSize: "1rem" }}>{establishment.nombrePublico}</strong>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Modalidad derivada</span>
            <strong style={{ fontSize: "1rem" }}>{formatM03Modalidad(resource.modalidad)}</strong>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Capacidad referencial</span>
            <strong style={{ fontSize: "1rem" }}>
              {resource.capacidadReferencial !== undefined ? `${resource.capacidadReferencial} personas` : "Sin especificar"}
            </strong>
          </div>
          <div className="m02-kpi-card">
            <span className="m02-kpi-label">Tarifa referencial (informativa)</span>
            <strong style={{ fontSize: "1rem" }}>{formatM03Tarifa(resource.tarifaReferencial)}</strong>
            <span className="m02-hint">
              {resource.tarifaReferencial
                ? `${resource.tarifaReferencial.concepto} · No sustituye el precio comercial de reserva`
                : "Opcional · Los precios efectivos de reserva se configuran por franja en soles (PEN)"}
            </span>
          </div>
        </div>

        {/* Acciones de detalle y actividad */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <a
              href={ownerResourcesHttpsRoute(establecimientoId)}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(ownerResourcesHttpsRoute(establecimientoId));
              }}
            >
              ← Volver al inventario
            </a>
            {resource.modalidad === "gras_sintetico" && (
              <>
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad?recursoId=${encodeURIComponent(recursoId)}`}
                  className="m02-btn m02-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(
                      `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad?recursoId=${encodeURIComponent(recursoId)}`,
                    );
                  }}
                >
                  Horario de esta cancha
                </a>
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad/bloques`}
                  className="m02-btn m02-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad/bloques`);
                  }}
                >
                  Ver bloques configurados
                </a>
              </>
            )}
            {!isRetired && (
              <a
                href={ownerResourceEditHttpsRoute(establecimientoId, recursoId)}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(ownerResourceEditHttpsRoute(establecimientoId, recursoId));
                }}
              >
                <M02Icon kind="edit" size={16} />
                <span>Editar recurso</span>
              </a>
            )}
          </div>

          {!isRetired && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {!resource.activo ? (
                <>
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    disabled={submitting || operationsSuspended}
                    onClick={() => setActivateModalOpen(true)}
                  >
                    Activar recurso
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    disabled={submitting || operationsSuspended}
                    onClick={() => setDeactivateModalOpen(true)}
                  >
                    Desactivar recurso
                  </button>
                </>
              ) : resource.modalidad === "gras_sintetico" ? (
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`}
                  className="m02-btn m02-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`);
                  }}
                >
                  Reorganizar o retirar en Configuración de canchas
                </a>
              ) : (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  aria-disabled="true"
                  disabled
                >
                  Recurso activo
                </button>
              )}
            </div>
          )}
        </div>

        {/* Orientación operativa en lenguaje natural */}
        <div
          className="m02-alert m02-alert-info"
          role="note"
          style={{ margin: 0, display: "grid", gap: 4 }}
        >
          <strong>Disponibilidad y reorganización:</strong>
          <span>
            {resource.activo
              ? "Esta cancha o unidad se encuentra activa. Para combinar canchas, separar una cancha divisible o retirar una cancha conservando su historial de reservas, utiliza la sección «Configuración de canchas»."
              : "La activación habilita el recurso en tu inventario. Recuerda configurar también tus horarios y tarifas para que pueda recibir reservas."}
          </span>
        </div>
      </div>

      {/* Modal Confirmar activación */}
      <ConfirmModal
        open={activateModalOpen}
        title="Confirmar activación"
        onClose={() => setActivateModalOpen(false)}
      >
        <p style={{ margin: 0 }}>
          ¿Deseas activar el recurso <strong>{resource.nombre}</strong>?
        </p>
        <div className="m02-alert m02-alert-info" role="note" style={{ margin: 0 }}>
          Activar el recurso lo incorpora a tu operación. Asegúrate de contar con horarios de atención y tarifas
          configuradas para recibir reservas.
        </div>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setActivateModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={submitting}
            onClick={() => void handleActivate()}
          >
            {submitting ? "Activando…" : "Confirmar activación"}
          </button>
        </div>
      </ConfirmModal>

      <ServerPhotoGallerySection
        refGaleria={{ entidad: "recurso", establecimientoId, recursoId: resource.recursoId }}
        nombreEntidad={resource.nombre}
        titulo="Fotografías del recurso"
        soloLectura={isRetired || operationsSuspended}
        onAuthError={handleAuthError}
      />

      {resource.modalidad === "gras_sintetico" && (
        <ConfiguracionComercialGrasSection
          recursoId={resource.recursoId}
          disabled={operationsSuspended}
          onAuthError={handleAuthError}
        />
      )}

      {/* Modal Confirmar desactivación (para inactivos elegibles / manejo defensivo) */}
      <ConfirmModal
        open={deactivateModalOpen}
        title="Confirmar desactivación"
        onClose={() => setDeactivateModalOpen(false)}
      >
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          El recurso ya se encuentra inactivo; confirmar enviará la solicitud al servidor preservando su registro sin
          cambios ni eliminación.
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => setDeactivateModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={submitting}
            onClick={() => void handleDeactivate()}
          >
            {submitting ? "Procesando…" : "Desactivar recurso"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
