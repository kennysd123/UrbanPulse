import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import { loginRoute } from "../../usuarios";
import { getOwnerEstablishmentHttps, revokeOwnerWhatsAppHttps } from "../api/establecimientos.https.api";
import { ConfirmModal, EstablishmentStatusBadge, M02Icon } from "../components/M02Ui";
import { PoliticaComercialGrasSection } from "../components/PoliticaComercialGrasSection";
import { ServerPhotoGallerySection } from "../components/ServerPhotoGallerySection";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  type M02Propia,
} from "../types/establecimiento.https";

export function OwnerHttpsDetailPage({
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
  } = useIdentityIsolation("propietario");

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [item, setItem] = useState<M02Propia | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    setItem(null);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setNotFound(false);
    setRevokeOpen(false);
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

    getOwnerEstablishmentHttps(establecimientoId, req.signal)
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
        } else {
          setErrorMsg("No se pudo cargar el detalle del establecimiento.");
        }
      })
      .finally(() => req.finish());
  }, [establecimientoId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  async function handleConfirmRevoke() {
    if (!item || lockRef.current || revoking || operationsSuspended) return;
    const req = beginRequest();
    lockRef.current = true;
    setRevoking(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);

    try {
      const updated = await revokeOwnerWhatsAppHttps(item.establecimientoId, req.signal);
      if (!req.isCurrent()) return;
      const fresh = await getOwnerEstablishmentHttps(item.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      setItem(fresh ?? updated);
      setRevokeOpen(false);
    } catch (err) {
      if (!req.isCurrent()) return;
      setRevokeOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await getOwnerEstablishmentHttps(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          setErrorMsg(`El estado vigente cambió a «${fresh.estadoPublicacion}». Se actualizaron las acciones.`);
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("No pudimos confirmar el estado actual del establecimiento. Vuelve a consultar manualmente.");
        }
      } else {
        try {
          const observed = await getOwnerEstablishmentHttps(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(observed);
          setUncertainMsg(
            observed.contactoWhatsApp
              ? "No pudimos confirmar la revocación y el contacto sigue figurando en el servidor."
              : "No pudimos confirmar la respuesta inicial, pero al consultar de nuevo el contacto ya no figura en el establecimiento.",
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("No pudimos confirmar el resultado de la revocación. No se reenvió automáticamente.");
        }
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setRevoking(false);
    }
  }

  if (status === "loading" || loading) return <Loading text="Cargando detalle privado…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Detalle del establecimiento</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión como propietario para consultar este recurso.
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

  if (!isAuthorized) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: se requiere rol de propietario.
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>No se encontró el establecimiento en tu cuenta.</p>
        <div>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            ← Volver a mis establecimientos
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

  const isAdminSuspended = item.estadoAdministrativo === "suspendido";
  const openObservations = (item.observaciones ?? []).filter((o) => o.estado === "abierta");
  const isPubliclyExposed =
    !isAdminSuspended &&
    item.estadoPublicacion === "publicado" &&
    Boolean(item.contactoWhatsApp?.autorizarPublicacion);

  return (
    <section aria-labelledby="owner-detail-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href="/cuenta/establecimientos"
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("/cuenta/establecimientos");
          }}
        >
          ← Volver a mis establecimientos
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="owner-detail-title" className="m02-page-title">
            {item.nombrePublico}
          </h1>
          <p className="m02-page-subtitle">
            {formatM02Categoria(item.categoria)} · Distrito de {formatM02Distrito(item.ubicacion.distrito)}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <EstablishmentStatusBadge estado={item.estadoPublicacion} />
          {isAdminSuspended && <span className="m02-badge is-retirado">Suspendido administrativamente</span>}
        </div>
      </div>

      {isAdminSuspended && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 6 }} data-testid="owner-suspended-banner">
          <strong>Tu establecimiento se encuentra suspendido temporalmente por administración.</strong>
          {item.motivoSuspension && (
            <span>
              <strong>Motivo indicado:</strong> {item.motivoSuspension}
            </span>
          )}
          <span style={{ fontWeight: 500 }}>
            Mientras permanezca suspendido no aparece en el catálogo público ni recibe nuevas reservas, pero conservas
            el acceso completo a tu panel, tu historial y tu agenda de reservas confirmadas.
          </span>
        </div>
      )}

      {openObservations.length > 0 && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 12, borderColor: "#f59e0b" }} data-testid="owner-observations-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.06rem", color: "#92400e" }}>
              Observaciones del administrador ({openObservations.length})
            </h2>
            {item.estadoPublicacion === "borrador" && (
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`);
                }}
              >
                <M02Icon kind="edit" size={16} />
                <span>Corregir ficha</span>
              </a>
            )}
          </div>
          <p className="m02-hint" style={{ margin: 0 }}>
            Revisa las siguientes indicaciones para completar la revisión administrativa de tu establecimiento:
          </p>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
            {openObservations.map((obs) => (
              <li
                key={obs.observacionId}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  display: "grid",
                  gap: 4,
                }}
              >
                <span className="m02-hint">Registrada el {formatearFechaHora(obs.creadaEn)}</span>
                <p style={{ margin: 0, color: "#78350f", fontWeight: 500, whiteSpace: "pre-wrap" }}>{obs.texto}</p>
              </li>
            ))}
          </ul>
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
          {item.ubicacion.coordenadas && (
            <p style={{ margin: 0 }}>
              <strong>Coordenadas:</strong> {item.ubicacion.coordenadas.latitud}, {item.ubicacion.coordenadas.longitud}
            </p>
          )}
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Contacto y visibilidad</h2>
          {item.contactoWhatsApp ? (
            <>
              <p style={{ margin: 0 }}>
                <strong>WhatsApp configurado:</strong> {item.contactoWhatsApp.numero}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Autorización configurada:</strong>{" "}
                {item.contactoWhatsApp.autorizarPublicacion ? "Sí" : "No"}
              </p>
            </>
          ) : (
            <p style={{ margin: 0, color: "var(--m02-muted)" }}>Sin contacto WhatsApp configurado.</p>
          )}

          <div className={`m02-alert ${isPubliclyExposed ? "m02-alert-success" : "m02-alert-info"}`}>
            {isAdminSuspended
              ? "Exposición pública efectiva: No visible temporalmente (establecimiento suspendido por administración)."
              : item.estadoPublicacion === "borrador"
                ? "Exposición pública efectiva: No visible (el establecimiento sigue en borrador)."
                : item.estadoPublicacion === "retirado"
                  ? "Exposición pública efectiva: No visible (el establecimiento fue retirado)."
                  : isPubliclyExposed
                    ? "Exposición pública efectiva: Visible en la ficha pública."
                    : "Exposición pública efectiva: No visible (contacto ausente o no autorizado)."}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {item.categoria === "cancha" ? (
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/espacio`}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/espacio`);
                }}
              >
                Configuración de canchas
              </a>
            ) : (
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/recursos`);
                }}
              >
                Gestionar recursos
              </a>
            )}
            {item.categoria === "cancha" && (
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/disponibilidad`}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/disponibilidad`);
                }}
              >
                Horarios de atención
              </a>
            )}
            {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && (
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(item.establecimientoId)}/editar`);
                }}
              >
                <M02Icon kind="edit" size={16} />
                <span>
                  {item.estadoPublicacion === "publicado" ? "Editar información pública" : "Editar establecimiento"}
                </span>
              </a>
            )}
            {item.estadoPublicacion === "publicado" && item.contactoWhatsApp && (
              <button
                type="button"
                className="m02-btn m02-btn-danger"
                disabled={revoking || operationsSuspended}
                onClick={() => setRevokeOpen(true)}
              >
                <M02Icon kind="warn" size={16} />
                <span>Revocar contacto</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <ServerPhotoGallerySection
        refGaleria={{ entidad: "establecimiento", establecimientoId: item.establecimientoId }}
        nombreEntidad={item.nombrePublico}
        titulo="Fotografías del establecimiento"
        soloLectura={item.estadoPublicacion === "retirado" || operationsSuspended}
        onAuthError={handleAuthError}
      />

      {item.categoria === "cancha" && (
        <PoliticaComercialGrasSection
          establecimientoId={item.establecimientoId}
          disabled={operationsSuspended}
          onAuthError={handleAuthError}
        />
      )}

      <ConfirmModal open={revokeOpen} title="Confirmar revocación de contacto" onClose={() => setRevokeOpen(false)}>
        <p style={{ margin: 0 }}>¿Deseas revocar la visibilidad del contacto de este establecimiento?</p>
        <div className="m02-alert m02-alert-info">
          Al revocar el contacto, el enlace de WhatsApp dejará de mostrarse en el perfil público. Esta acción no elimina
          ni retira tu establecimiento, que seguirá publicado en UrbanPulse.
        </div>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={revoking}
            onClick={() => setRevokeOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={revoking}
            onClick={() => void handleConfirmRevoke()}
          >
            {revoking ? "Revocando…" : "Confirmar revocación"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
