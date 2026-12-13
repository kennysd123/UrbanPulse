import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import { loginRoute } from "../../usuarios";
import { revokeOwnerWhatsAppHttps } from "../api/establecimientos.https.api";
import { ConfirmModal, EstablishmentStatusBadge, M02Icon } from "../components/M02Ui";
import { PoliticaComercialGrasSection } from "../components/PoliticaComercialGrasSection";
import { ServerPhotoGallerySection } from "../components/ServerPhotoGallerySection";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
} from "../types/establecimiento.https";
import {
  consultarFuentesGuiaPreparacion,
  derivarGuiaPreparacionEstablecimiento,
  leerEstablecimientoPropioUx03Https,
  type EstadoItemGuiaPreparacion,
  type FuentesGuiaPreparacion,
  type Ux03Propia,
} from "../utils/ux03EstablecimientosAdapter";
import { describirEstadoWhatsApp } from "../utils/ux03WhatsApp";

function badgeClassForPrepState(estado: EstadoItemGuiaPreparacion): string {
  switch (estado) {
    case "completado":
      return "m02-badge is-ok";
    case "pendiente":
      return "m02-badge is-warn";
    case "requiere_revision":
      return "m02-badge is-borrador";
    case "bloqueado":
      return "m02-badge is-retirado";
    case "opcional":
    default:
      return "m02-badge is-neutral";
  }
}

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
  const [item, setItem] = useState<Ux03Propia | null>(null);
  const [prepSources, setPrepSources] = useState<FuentesGuiaPreparacion | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    setItem(null);
    setPrepSources(null);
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

    leerEstablecimientoPropioUx03Https(establecimientoId, req.signal)
      .then(async (res) => {
        if (!req.isCurrent()) return;
        setItem(res);
        setLoading(false);
        setPrepLoading(true);
        const fuentes = await consultarFuentesGuiaPreparacion(res, req.signal);
        if (!req.isCurrent()) return;
        setPrepSources(fuentes);
        setPrepLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        setPrepLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else {
          setErrorMsg("No se pudo cargar el detalle del establecimiento.");
        }
      })
      .finally(() => req.finish());
  }, [establecimientoId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  const guiaPreparacion = useMemo(
    () => (prepSources ? derivarGuiaPreparacionEstablecimiento(prepSources) : null),
    [prepSources],
  );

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
      const fresh = await leerEstablecimientoPropioUx03Https(item.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      const nextItem = fresh ?? (updated as Ux03Propia);
      setItem(nextItem);
      setPrepSources((prev) => (prev ? { ...prev, establecimiento: nextItem } : prev));
      setRevokeOpen(false);
    } catch (err) {
      if (!req.isCurrent()) return;
      setRevokeOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await leerEstablecimientoPropioUx03Https(item.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setItem(fresh);
          setErrorMsg(`El estado vigente cambió a «${fresh.estadoPublicacion}». Se actualizaron las acciones.`);
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("No pudimos confirmar el estado actual del establecimiento. Vuelve a consultar manualmente.");
        }
      } else {
        try {
          const observed = await leerEstablecimientoPropioUx03Https(item.establecimientoId, req.signal);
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
  const waStatus = describirEstadoWhatsApp(item.contactoWhatsApp, item.estadoPublicacion, isAdminSuspended);
  const idEnc = encodeURIComponent(item.establecimientoId);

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
          {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && (
            <a
              href={`/cuenta/establecimientos/${idEnc}/editar`}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${idEnc}/editar`);
              }}
            >
              <M02Icon kind="edit" size={16} />
              <span>Editar establecimiento</span>
            </a>
          )}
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
                href={`/cuenta/establecimientos/${idEnc}/editar`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${idEnc}/editar`);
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

      {/* GUÍA INTEGRADA DE PREPARACIÓN DEL ESTABLECIMIENTO (Mandato §17 · D-UX03-06) */}
      <section
        className="m02-glass-card"
        aria-labelledby="ux03-prep-guide-title"
        style={{ display: "grid", gap: 14 }}
        data-testid="ux03-establishment-prep-guide"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "grid", gap: 4 }}>
            <h2 id="ux03-prep-guide-title" style={{ margin: 0, fontSize: "1.18rem" }}>
              Prepara tu establecimiento para recibir reservas.
            </h2>
            <p className="m02-hint" style={{ margin: 0 }}>
              Consulta qué pasos ya están listos, cuáles son opcionales y qué necesitas completar según el estado real de tu establecimiento.
            </p>
          </div>
          <button
            type="button"
            className="m02-btn m02-btn-secondary m02-btn-sm"
            disabled={prepLoading}
            onClick={() => setReloadTick((t) => t + 1)}
          >
            {prepLoading ? "Actualizando…" : "Actualizar estado"}
          </button>
        </div>

        {prepSources && prepSources.erroresLectura.length > 0 && (
          <div
            className="m02-alert m02-alert-warn"
            role="status"
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
          >
            <span>
              No pudimos consultar temporalmente: {prepSources.erroresLectura.join(", ")}. Puedes reintentar la lectura.
            </span>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Reintentar lectura
            </button>
          </div>
        )}

        {guiaPreparacion ? (
          <>
            <div className="ux03-prep-grid">
              {guiaPreparacion.items.map((paso) => (
                <article
                  key={paso.clave}
                  className="ux03-prep-card"
                  data-testid={`ux03-prep-item-${paso.clave}`}
                >
                  <div style={{ display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "0.96rem" }}>{paso.titulo}</strong>
                      <span className={badgeClassForPrepState(paso.estado)}>{paso.etiquetaEstado}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--m02-muted)", lineHeight: 1.45 }}>
                      {paso.resumen}
                    </p>
                  </div>
                  {paso.accionLabel && paso.accionRuta && (
                    <div>
                      <a
                        href={paso.accionRuta}
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        style={{ minHeight: 40 }}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(paso.accionRuta!);
                        }}
                      >
                        {paso.accionLabel} →
                      </a>
                    </div>
                  )}
                </article>
              ))}
            </div>
            <p className="m02-hint" style={{ margin: 0 }}>
              {guiaPreparacion.notaSeparacionPublicacionYReservas}
            </p>
          </>
        ) : (
          <p className="m02-hint" style={{ margin: 0 }}>
            Consultando condiciones actuales de preparación…
          </p>
        )}
      </section>

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Información general y ubicación</h2>
            {item.estadoPublicacion !== "retirado" && !isAdminSuspended && (
              <a
                href={`/cuenta/establecimientos/${idEnc}/editar?seccion=ubicacion`}
                className="text-link"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${idEnc}/editar?seccion=ubicacion`);
                }}
              >
                Editar ubicación →
              </a>
            )}
          </div>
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
          <p style={{ margin: 0 }}>
            <strong>Ubicación en mapa:</strong>{" "}
            {item.ubicacion.coordenadas
              ? item.ubicacionConfirmada
                ? "Entrada confirmada para clientes"
                : "Registrada previamente sin confirmación de entrada"
              : "Sin marcador en mapa (opcional)"}
          </p>

          {item.correccionUbicacion && (
            <div
              className={`m02-alert ${
                item.correccionUbicacion.estado === "pendiente"
                  ? "m02-alert-info"
                  : item.correccionUbicacion.estado === "aprobada"
                    ? "m02-alert-success"
                    : "m02-alert-warn"
              }`}
              style={{ display: "grid", gap: 4 }}
              data-testid="owner-detail-correction-summary"
            >
              <strong>
                Corrección geográfica ({item.correccionUbicacion.estado}):
              </strong>
              <span>
                Propuesta: {item.correccionUbicacion.ubicacion.direccionCivil} ·{" "}
                {formatM02Distrito(item.correccionUbicacion.ubicacion.distrito)}
              </span>
              <span>Motivo: {item.correccionUbicacion.motivo}</span>
              {item.correccionUbicacion.motivoDecision && (
                <span>Decisión administrativa: {item.correccionUbicacion.motivoDecision}</span>
              )}
            </div>
          )}
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Contacto por WhatsApp y accesos rápidos</h2>
            <span
              className={
                waStatus.estado === "activado"
                  ? "m02-badge is-ok"
                  : waStatus.estado === "desactivado"
                    ? "m02-badge is-warn"
                    : "m02-badge is-neutral"
              }
            >
              {waStatus.titulo}
            </span>
          </div>

          {item.contactoWhatsApp ? (
            <p style={{ margin: 0 }}>
              <strong>Número registrado:</strong> {item.contactoWhatsApp.numero}
            </p>
          ) : (
            <p style={{ margin: 0, color: "var(--m02-muted)" }}>Sin número de WhatsApp activo.</p>
          )}

          <div className={`m02-alert ${waStatus.estado === "activado" && !isAdminSuspended && item.estadoPublicacion === "publicado" ? "m02-alert-success" : "m02-alert-info"}`}>
            {waStatus.detalle}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {item.categoria === "cancha" ? (
              <a
                href={`/cuenta/establecimientos/${idEnc}/espacio`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${idEnc}/espacio`);
                }}
              >
                Mis canchas y tarifas
              </a>
            ) : (
              <a
                href={`/cuenta/establecimientos/${idEnc}/recursos`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${idEnc}/recursos`);
                }}
              >
                Gestionar recursos
              </a>
            )}
            <a
              href={
                item.categoria === "cancha"
                  ? `/cuenta/establecimientos/${idEnc}/disponibilidad`
                  : `/cuenta/establecimientos/${idEnc}/editar?seccion=horarios`
              }
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(
                  item.categoria === "cancha"
                    ? `/cuenta/establecimientos/${idEnc}/disponibilidad`
                    : `/cuenta/establecimientos/${idEnc}/editar?seccion=horarios`,
                );
              }}
            >
              Horarios de atención
            </a>
            {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && (
              <a
                href={`/cuenta/establecimientos/${idEnc}/editar?seccion=contacto`}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${idEnc}/editar?seccion=contacto`);
                }}
              >
                <M02Icon kind="whatsapp" size={16} />
                <span>Configurar WhatsApp</span>
              </a>
            )}
            {(item.estadoPublicacion === "borrador" || item.estadoPublicacion === "publicado") && item.contactoWhatsApp && (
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
        <p style={{ margin: 0 }}>¿Deseas revocar y eliminar el contacto de WhatsApp de este establecimiento?</p>
        <div className="m02-alert m02-alert-info">
          Al revocar el contacto, el enlace de WhatsApp se eliminará y dejará de mostrarse en el perfil público. Si solo deseas ocultarlo temporalmente sin borrar el número, edita la sección Contacto y usa «Desactivar WhatsApp».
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
