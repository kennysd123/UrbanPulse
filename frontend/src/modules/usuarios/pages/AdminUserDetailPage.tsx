import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFecha, formatearFechaHora } from "../../../shared/format/fechaHora";
import {
  adminOwnerRequestDetailRoute,
  adminUsersRoute,
  describeAdm01HttpError,
  getAdminUserHttps,
  isUncertainAdm01Error,
  isValidAdm01Id,
  patchAdminUserStateHttps,
} from "../api/adm01Usuarios.https.api";
import { loginRoute } from "../api/usuarios.api";
import { AdminActionModal } from "../components/AdminActionModal";
import { useAdminIsolation } from "../hooks/useAdminIsolation";
import {
  formatAdm01Distrito,
  type EstadoCuentaAdmin,
  type UsuarioAdminDetalle,
  type UsuarioEventoAdmin,
} from "../types/adm01.https";
import type { UserRole } from "../types/session";

const MOTIVO_MAX = 500;

const ROLE_LABELS: Record<UserRole, string> = {
  cliente: "Cliente",
  propietario: "Propietario",
  administrador: "Administrador",
};

const EVENT_LABELS: Record<UsuarioEventoAdmin["tipo"], string> = {
  suspension: "Suspensión de cuenta",
  reactivacion: "Reactivación de cuenta",
  rol_otorgado: "Concesión del rol propietario",
};

const PUB_LABELS: Record<"borrador" | "publicado" | "retirado", string> = {
  borrador: "Borrador",
  publicado: "Publicado",
  retirado: "Retirado",
};

export function evaluarAccionesCuentaAdmin(
  user: Pick<UsuarioAdminDetalle, "usuarioId" | "roles" | "establecimientos">,
  adminUsuarioId?: string,
): {
  isAdminAccount: boolean;
  isSelfAccount: boolean;
  canChangeState: boolean;
  publishedActiveCount: number;
} {
  const isAdminAccount = user.roles.includes("administrador");
  const isSelfAccount = Boolean(adminUsuarioId && adminUsuarioId === user.usuarioId);
  const publishedActiveCount = user.establecimientos.filter(
    (e) => e.estadoPublicacion === "publicado" && e.estadoAdministrativo === "activo",
  ).length;
  return {
    isAdminAccount,
    isSelfAccount,
    canChangeState: !isAdminAccount && !isSelfAccount,
    publishedActiveCount,
  };
}

export function AdminUserDetailPage({
  usuarioId,
  onNavigate,
}: {
  usuarioId: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    principal,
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
  const [user, setUser] = useState<UsuarioAdminDetalle | null>(null);

  const [modalTarget, setModalTarget] = useState<EstadoCuentaAdmin | null>(null);
  const [motivo, setMotivo] = useState("");
  const [motivoError, setMotivoError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    setUser(null);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);
    setNotFound(false);
    setForbidden(false);
    setModalTarget(null);
    setMotivo("");
    setMotivoError(undefined);
  }, [identityKey, usuarioId]);

  useEffect(() => {
    if (!isValidAdm01Id(usuarioId)) {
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

    getAdminUserHttps(usuarioId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setUser(res);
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
  }, [usuarioId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  async function handleConfirmStateChange() {
    if (!user || !modalTarget || lockRef.current || submitting || operationsSuspended) return;

    const cleanMotivo = motivo.trim();
    const len = [...cleanMotivo].length;
    if (len < 1 || len > MOTIVO_MAX) {
      setMotivoError("Ingresa un motivo obligatorio de 1 a 500 caracteres.");
      return;
    }
    setMotivoError(undefined);

    const req = beginRequest();
    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setSuccessMsg(undefined);

    try {
      await patchAdminUserStateHttps(
        user.usuarioId,
        {
          estadoEsperado: user.estado,
          estado: modalTarget,
          motivo: cleanMotivo,
        },
        req.signal,
      );
      if (!req.isCurrent()) return;
      const fresh = await getAdminUserHttps(user.usuarioId, req.signal);
      if (!req.isCurrent()) return;
      setUser(fresh);
      setModalTarget(null);
      setMotivo("");
      setSuccessMsg(
        modalTarget === "suspendida"
          ? "La cuenta fue suspendida y sus sesiones activas quedaron revocadas."
          : "La cuenta fue reactivada correctamente.",
      );
    } catch (err) {
      if (!req.isCurrent()) return;
      setModalTarget(null);
      if (handleAuthError(err, req.isCurrent)) return;

      if (err instanceof ApiError && err.status === 409) {
        if (err.code === "operaciones_en_curso") {
          setErrorMsg(
            "No se puede suspender esta cuenta en este momento porque existe una reserva o un pago pendiente de resolución. Inténtalo nuevamente cuando termine.",
          );
        } else {
          try {
            const fresh = await getAdminUserHttps(user.usuarioId, req.signal);
            if (!req.isCurrent()) return;
            setUser(fresh);
            setErrorMsg(
              `El estado de la cuenta cambió a «${fresh.estado === "habilitada" ? "Habilitada" : "Suspendida"}». Revisa los datos actualizados antes de tomar una nueva decisión.`,
            );
          } catch {
            if (!req.isCurrent()) return;
            setUncertainMsg(
              "No pudimos confirmar el resultado tras el cambio de estado concurrente. Vuelve a consultar la cuenta manualmente.",
            );
          }
        }
      } else if (isUncertainAdm01Error(err)) {
        // Sin reenvío automático: solo se reconsulta el estado actual del recurso.
        try {
          const observed = await getAdminUserHttps(user.usuarioId, req.signal);
          if (!req.isCurrent()) return;
          setUser(observed);
          setUncertainMsg(
            `No pudimos confirmar la respuesta de la operación. Estado actual observado en el servidor: «${
              observed.estado === "habilitada" ? "Habilitada" : "Suspendida"
            }». Verifica el historial antes de realizar otra acción.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado de la operación ni verificar el estado actual del usuario. No se reenvió la solicitud automáticamente.",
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

  if (status === "loading" || loading) return <Loading text="Cargando detalle de la cuenta…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Detalle de cuenta</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión como administrador para consultar esta cuenta.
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
        <h1 className="m02-page-title">Cuenta no encontrada</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>No existe una cuenta asociada al identificador indicado.</p>
        <div>
          <a
            href={adminUsersRoute}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(adminUsersRoute);
            }}
          >
            ← Volver a usuarios
          </a>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="m02-alert m02-alert-error"
        role="alert"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <span>{errorMsg ?? "No se pudo cargar la cuenta."}</span>
        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  const { isSelfAccount, canChangeState } = evaluarAccionesCuentaAdmin(
    user,
    principal?.usuarioId,
  );
  const publishedEstablishments = user.establecimientos.filter(
    (e) => e.estadoPublicacion === "publicado" && e.estadoAdministrativo === "activo",
  );

  return (
    <section aria-labelledby="admin-user-detail-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href={adminUsersRoute}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(adminUsersRoute);
          }}
        >
          ← Volver al listado de usuarios
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="admin-user-detail-title" className="m02-page-title">
            {user.correo}
          </h1>
          <p className="m02-page-subtitle">
            Registrada el {formatearFechaHora(user.creadaEn)}
          </p>
        </div>
        <span className={user.estado === "habilitada" ? "m02-badge is-ok" : "m02-badge is-retirado"}>
          {user.estado === "habilitada" ? "Cuenta habilitada" : "Cuenta suspendida"}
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
        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Resumen de identidad</h2>
          <p style={{ margin: 0 }}>
            <strong>Correo electrónico:</strong> {user.correo}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>Roles efectivos:</strong>
            {user.roles.map((rol) => (
              <span key={rol} className="m02-badge is-neutral">
                {ROLE_LABELS[rol] ?? rol}
              </span>
            ))}
          </div>
          <p style={{ margin: 0 }}>
            <strong>Establecimientos titulares:</strong> {user.establecimientosTitular}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Solicitud de propietario pendiente:</strong> {user.solicitudPendiente ? "Sí" : "No"}
          </p>
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Estado y acciones de acceso</h2>
          {canChangeState ? (
            <>
              <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.92rem" }}>
                {user.estado === "habilitada"
                  ? "Suspender una cuenta cierra sus sesiones actuales e impide iniciar sesión, conservando reservas, pagos, obligaciones y establecimientos."
                  : "Reactivar esta cuenta permitirá nuevamente el inicio de sesión con sus roles registrados."}
              </p>
              <div>
                {user.estado === "habilitada" ? (
                  <button
                    type="button"
                    className="m02-btn m02-btn-danger"
                    disabled={submitting || operationsSuspended}
                    onClick={() => {
                      setMotivo("");
                      setMotivoError(undefined);
                      setModalTarget("suspendida");
                    }}
                  >
                    Suspender cuenta
                  </button>
                ) : (
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    disabled={submitting || operationsSuspended}
                    onClick={() => {
                      setMotivo("");
                      setMotivoError(undefined);
                      setModalTarget("habilitada");
                    }}
                  >
                    Reactivar cuenta
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="m02-alert m02-alert-info" role="note" style={{ margin: 0 }}>
              {isSelfAccount
                ? "No puedes suspender o modificar el estado de tu propia cuenta desde el panel."
                : "Las cuentas con rol de administrador están protegidas y no admiten suspensión desde el panel web."}
            </div>
          )}
        </div>
      </div>

      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
          Establecimientos titulares ({user.establecimientos.length})
        </h2>
        {user.establecimientos.length === 0 ? (
          <p className="m02-hint" style={{ margin: 0 }}>
            Esta cuenta no registra establecimientos bajo su titularidad.
          </p>
        ) : (
          <div className="m02-table-wrap">
            <table className="m02-table" aria-label="Establecimientos del usuario">
              <thead>
                <tr>
                  <th>Nombre público</th>
                  <th>Publicación</th>
                  <th>Estado administrativo</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {user.establecimientos.map((est) => (
                  <tr key={est.establecimientoId}>
                    <td>
                      <strong>{est.nombrePublico}</strong>
                    </td>
                    <td>
                      <span
                        className={`m02-badge ${
                          est.estadoPublicacion === "publicado"
                            ? "is-publicado"
                            : est.estadoPublicacion === "retirado"
                              ? "is-retirado"
                              : "is-borrador"
                        }`}
                      >
                        {PUB_LABELS[est.estadoPublicacion] ?? est.estadoPublicacion}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          est.estadoAdministrativo === "suspendido" ? "m02-badge is-retirado" : "m02-badge is-ok"
                        }
                      >
                        {est.estadoAdministrativo === "suspendido" ? "Suspendido" : "Activo"}
                      </span>
                    </td>
                    <td>
                      <a
                        href={`/admin/establecimientos/${encodeURIComponent(est.establecimientoId)}`}
                        className="m02-btn m02-btn-secondary"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/admin/establecimientos/${encodeURIComponent(est.establecimientoId)}`);
                        }}
                      >
                        Ver establecimiento
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
            Solicitudes del rol propietario ({user.solicitudes.length})
          </h2>
          {user.solicitudes.length === 0 ? (
            <p className="m02-hint" style={{ margin: 0 }}>
              No registra solicitudes del rol propietario.
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
              {user.solicitudes.map((sol) => (
                <li
                  key={sol.solicitudId}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 14,
                    border: "1px solid var(--m02-glass-border)",
                    background: "#ffffff",
                    display: "grid",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong>{sol.nombreComercial}</strong>
                    <span
                      className={`m02-badge ${
                        sol.estado === "aprobada"
                          ? "is-ok"
                          : sol.estado === "rechazada"
                            ? "is-retirado"
                            : "is-warn"
                      }`}
                    >
                      {sol.estado === "aprobada"
                        ? "Aprobada"
                        : sol.estado === "rechazada"
                          ? "Rechazada"
                          : "Pendiente"}
                    </span>
                  </div>
                  <span className="m02-hint">
                    {formatAdm01Distrito(sol.distrito)} · {sol.telefono} · {formatearFecha(sol.creadaEn)}
                  </span>
                  {sol.motivo && (
                    <span className="m02-hint">
                      <strong>Motivo:</strong> {sol.motivo}
                    </span>
                  )}
                  <div>
                    <a
                      href={adminOwnerRequestDetailRoute(sol.solicitudId)}
                      className="text-link"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(adminOwnerRequestDetailRoute(sol.solicitudId));
                      }}
                    >
                      Abrir solicitud →
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
            Historial administrativo ({user.eventos.length})
          </h2>
          {user.eventos.length === 0 ? (
            <p className="m02-hint" style={{ margin: 0 }}>
              Sin eventos administrativos registrados en esta cuenta.
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
              {user.eventos.map((ev, idx) => (
                <li
                  key={`${ev.tipo}-${ev.fecha}-${idx}`}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 14,
                    border: "1px solid var(--m02-glass-border)",
                    background: "#ffffff",
                    display: "grid",
                    gap: 4,
                  }}
                >
                  <strong>{EVENT_LABELS[ev.tipo] ?? ev.tipo}</strong>
                  <span className="m02-hint">
                    {formatearFechaHora(ev.fecha)} · Por {ev.actor.correo}
                  </span>
                  {ev.motivo && (
                    <p style={{ margin: "2px 0 0", fontSize: "0.9rem" }}>
                      <strong>Motivo:</strong> {ev.motivo}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <AdminActionModal
        open={modalTarget !== null}
        title={modalTarget === "suspendida" ? "Confirmar suspensión de cuenta" : "Confirmar reactivación de cuenta"}
        description={
          modalTarget === "suspendida" ? (
            <span>
              ¿Confirmas suspender la cuenta <strong>{user.correo}</strong>? Sus sesiones activas se revocarán de
              inmediato y sus reservas y pagos existentes se conservarán intactos.
            </span>
          ) : (
            <span>
              ¿Confirmas reactivar la cuenta <strong>{user.correo}</strong>? Podrá volver a iniciar sesión en
              UrbanPulse.
            </span>
          )
        }
        warning={
          modalTarget === "suspendida" && publishedEstablishments.length > 0 ? (
            <span>
              <strong>Importante:</strong> esta cuenta es titular de {publishedEstablishments.length}{" "}
              {publishedEstablishments.length === 1 ? "establecimiento publicado" : "establecimientos publicados"} (
              {publishedEstablishments.map((e) => e.nombrePublico).join(", ")}). Sus establecimientos siguen publicados
              y sus reservas confirmadas se conservan; si necesitas retirarlos temporalmente del catálogo, suspende cada
              establecimiento por separado.
            </span>
          ) : undefined
        }
        requireMotivo
        motivoLabel={
          modalTarget === "suspendida"
            ? "Motivo de suspensión (1 a 500 caracteres)"
            : "Motivo de reactivación (1 a 500 caracteres)"
        }
        motivoValue={motivo}
        motivoError={motivoError}
        onMotivoChange={setMotivo}
        confirmLabel={modalTarget === "suspendida" ? "Suspender cuenta" : "Reactivar cuenta"}
        submittingLabel={modalTarget === "suspendida" ? "Suspendiendo…" : "Reactivando…"}
        danger={modalTarget === "suspendida"}
        submitting={submitting}
        onConfirm={() => void handleConfirmStateChange()}
        onClose={() => setModalTarget(null)}
      />
    </section>
  );
}
