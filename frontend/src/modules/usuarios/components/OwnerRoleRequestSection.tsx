import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, appProfile } from "../../../shared/api/httpClient";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import {
  describeAdm01HttpError,
  isUncertainAdm01Error,
  listMyOwnerRoleRequestsHttps,
  postOwnerRoleRequestHttps,
} from "../api/adm01Usuarios.https.api";
import { useUserSession } from "../hooks/useUserSession";
import {
  ADM01_DISTRITOS,
  formatAdm01Distrito,
  type Adm01Distrito,
  type SolicitudPropietario,
} from "../types/adm01.https";

const NOMBRE_MAX = 120;
const MENSAJE_MAX = 500;

export function validateOwnerRoleRequestDraft(draft: {
  nombreComercial: string;
  distrito: Adm01Distrito;
  telefono: string;
  mensaje: string;
}): string | undefined {
  const nombre = draft.nombreComercial.trim();
  const nombreLen = [...nombre].length;
  if (nombreLen < 1 || nombreLen > NOMBRE_MAX) {
    return "Ingresa el nombre comercial de tu establecimiento (1 a 120 caracteres).";
  }
  if (!ADM01_DISTRITOS.some((d) => d.value === draft.distrito)) {
    return "Selecciona un distrito válido de Huamanga.";
  }
  const rawPhone = draft.telefono.trim();
  const normalizedPhone = rawPhone.replace(/[ ()-]/g, "");
  if (!/^\+[1-9][0-9]{7,14}$/.test(normalizedPhone)) {
    return "Ingresa un teléfono válido con código de país (por ejemplo, +51 966 123 456).";
  }
  const msg = draft.mensaje.trim();
  if (msg && [...msg].length > MENSAJE_MAX) {
    return "El mensaje opcional no debe superar los 500 caracteres.";
  }
  return undefined;
}

export function debeRefrescarSesionTrasAprobacion(params: {
  ultimaSolicitud: Pick<SolicitudPropietario, "solicitudId" | "estado"> | null | undefined;
  rolesSesion: readonly string[] | undefined;
  ultimaSolicitudRefrescadaId: string | null;
}): boolean {
  const { ultimaSolicitud, rolesSesion, ultimaSolicitudRefrescadaId } = params;
  if (!ultimaSolicitud || ultimaSolicitud.estado !== "aprobada") return false;
  if (rolesSesion?.includes("propietario")) return false;
  return ultimaSolicitudRefrescadaId !== ultimaSolicitud.solicitudId;
}

export function OwnerRoleRequestSection() {
  const { status, principal, refreshSession, invalidateSession } = useUserSession();

  const [loading, setLoading] = useState(true);
  const [solicitudes, setSolicitudes] = useState<SolicitudPropietario[]>([]);
  const [readError, setReadError] = useState<string>();
  const [formOpen, setFormOpen] = useState(false);

  const [nombreComercial, setNombreComercial] = useState("");
  const [distrito, setDistrito] = useState<Adm01Distrito>("ayacucho");
  const [telefono, setTelefono] = useState("+51 ");
  const [mensaje, setMensaje] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();

  const lockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const refreshedApprovalRef = useRef<string | null>(null);

  const isAuthenticated = status === "authenticated" && Boolean(principal);
  const isAdmin = Boolean(principal?.roles.includes("administrador"));
  const isOwner = Boolean(principal?.roles.includes("propietario"));

  const loadOwnRequests = useCallback(
    async (manualCheck = false) => {
      if (appProfile !== "https" || !isAuthenticated || isAdmin) {
        setLoading(false);
        return;
      }
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (manualCheck) {
        setCheckingStatus(true);
      } else {
        setLoading(true);
      }
      setReadError(undefined);

      try {
        const res = await listMyOwnerRoleRequestsHttps(ctrl.signal);
        if (ctrl.signal.aborted) return;
        setSolicitudes(res.solicitudes);
        setUncertainMsg(undefined);

        const latest = res.solicitudes[0];
        // Si la solicitud fue aprobada mientras la sesión seguía abierta sin el rol propietario, refrescar la sesión.
        if (
          debeRefrescarSesionTrasAprobacion({
            ultimaSolicitud: latest,
            rolesSesion: principal?.roles,
            ultimaSolicitudRefrescadaId: refreshedApprovalRef.current,
          })
        ) {
          refreshedApprovalRef.current = latest.solicitudId;
          await refreshSession();
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          invalidateSession();
          return;
        }
        setReadError("No pudimos consultar el estado de tu solicitud en este momento.");
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
          setCheckingStatus(false);
        }
      }
    },
    [isAuthenticated, isAdmin, principal?.roles, refreshSession, invalidateSession],
  );

  useEffect(() => {
    void loadOwnRequests(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadOwnRequests]);

  if (appProfile !== "https" || !isAuthenticated || !principal || isAdmin) {
    return null;
  }

  const latest = solicitudes[0] ?? null;

  // Cuenta que ya posee el rol propietario (incluyendo cuentas multirol cliente + propietario)
  if (isOwner) {
    if (latest?.estado === "aprobada") {
      return (
        <div
          className="auth-alert auth-alert-success"
          role="status"
          style={{ marginBottom: 16 }}
          data-testid="owner-request-approved-banner"
        >
          <strong>Perfil de propietario habilitado.</strong> Tu solicitud para «{latest.nombreComercial}» fue aprobada
          {latest.decididaEn ? ` el ${formatearFechaHora(latest.decididaEn)}` : ""}. Conservas tus accesos de cliente y
          propietario.
        </div>
      );
    }
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (lockRef.current || submitting) return;

    const validation = validateOwnerRoleRequestDraft({
      nombreComercial,
      distrito,
      telefono,
      mensaje,
    });
    if (validation) {
      setFormError(validation);
      return;
    }

    lockRef.current = true;
    setSubmitting(true);
    setFormError(undefined);
    setUncertainMsg(undefined);

    try {
      const created = await postOwnerRoleRequestHttps({
        nombreComercial,
        distrito,
        telefono,
        ...(mensaje.trim() ? { mensaje: mensaje.trim() } : {}),
      });
      setSolicitudes((prev) => [created, ...prev.filter((s) => s.solicitudId !== created.solicitudId)]);
      setFormOpen(false);
      setMensaje("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        invalidateSession();
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        if (err.code === "solicitud_pendiente") {
          setFormOpen(false);
          await loadOwnRequests(true);
        } else {
          setFormError(describeAdm01HttpError(err));
        }
      } else if (err instanceof ApiError && err.status === 403) {
        // Si ya ganó el rol propietario en otra pestaña, actualizar la sesión.
        await refreshSession();
      } else if (isUncertainAdm01Error(err)) {
        // Sin reenvío automático: volver a consultar la colección propia.
        try {
          const res = await listMyOwnerRoleRequestsHttps();
          setSolicitudes(res.solicitudes);
          if (res.solicitudes[0]?.estado === "pendiente") {
            setFormOpen(false);
          } else {
            setUncertainMsg(
              "No pudimos confirmar si tu solicitud se registró. Revisa el estado antes de volver a enviarla.",
            );
          }
        } catch {
          setUncertainMsg(
            "No pudimos confirmar el resultado de tu solicitud por un problema temporal de conexión. No vuelvas a enviarla todavía; consúltala manualmente.",
          );
        }
      } else {
        setFormError(describeAdm01HttpError(err));
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Solicitud para ofrecer establecimientos"
      style={{
        marginBottom: 18,
        padding: 16,
        borderRadius: 16,
        background: "#faf7ff",
        border: "1px solid #e2d9f5",
        display: "grid",
        gap: 12,
      }}
      data-testid="account-owner-request-section"
    >
      {loading ? (
        <p className="auth-hint" style={{ margin: 0 }} role="status">
          Consultando estado de solicitudes de propietario…
        </p>
      ) : readError ? (
        <div style={{ display: "grid", gap: 10 }}>
          <div className="auth-alert auth-alert-error" role="alert">
            {readError}
          </div>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => void loadOwnRequests(true)}
          >
            Volver a consultar
          </button>
        </div>
      ) : (
        <>
          {uncertainMsg && (
            <div className="auth-alert auth-alert-info" role="alert" style={{ display: "grid", gap: 8 }}>
              <span>{uncertainMsg}</span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={checkingStatus}
                onClick={() => void loadOwnRequests(true)}
              >
                {checkingStatus ? "Consultando…" : "Volver a consultar"}
              </button>
            </div>
          )}

          {latest?.estado === "pendiente" && (
            <div style={{ display: "grid", gap: 8 }} data-testid="owner-request-pending">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ color: "#4c1d95" }}>Solicitud en revisión</strong>
                <span className="auth-role-pill">Pendiente</span>
              </div>
              <p className="auth-hint" style={{ margin: 0 }}>
                Enviaste tu solicitud para <strong>{latest.nombreComercial}</strong> (
                {formatAdm01Distrito(latest.distrito)}) el {formatearFechaHora(latest.creadaEn)}. Cuando un
                administrador la apruebe, podrás registrar y administrar tu establecimiento sin perder tus reservas como
                cliente.
              </p>
              <div>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={checkingStatus}
                  onClick={() => void loadOwnRequests(true)}
                >
                  {checkingStatus ? "Actualizando…" : "Actualizar estado de solicitud"}
                </button>
              </div>
            </div>
          )}

          {latest?.estado === "rechazada" && (
            <div style={{ display: "grid", gap: 8 }} data-testid="owner-request-rejected">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ color: "#991b1b" }}>Última solicitud no aprobada</strong>
                <span
                  className="auth-role-pill"
                  style={{ background: "#fee2e2", color: "#991b1b" }}
                >
                  Rechazada
                </span>
              </div>
              <p className="auth-hint" style={{ margin: 0 }}>
                Negocio: <strong>{latest.nombreComercial}</strong>
                {latest.decididaEn ? ` · Revisada el ${formatearFechaHora(latest.decididaEn)}` : ""}
              </p>
              {latest.motivo && (
                <div className="auth-alert auth-alert-error" style={{ margin: 0 }}>
                  <strong>Motivo indicado por el administrador:</strong> {latest.motivo}
                </div>
              )}
              {!formOpen && (
                <div>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    style={{ width: "100%" }}
                    onClick={() => {
                      setNombreComercial(latest.nombreComercial);
                      setDistrito(latest.distrito);
                      setTelefono(latest.telefono);
                      setFormError(undefined);
                      setFormOpen(true);
                    }}
                  >
                    Quiero ofrecer mi establecimiento (nueva solicitud)
                  </button>
                </div>
              )}
            </div>
          )}

          {!latest && !formOpen && (
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "grid", gap: 4 }}>
                <strong style={{ fontSize: "0.95rem", color: "#3b0764" }}>
                  ¿Tienes una cancha, karaoke, salón o recreo en Huamanga?
                </strong>
                <span className="auth-hint">
                  Solicita el perfil de propietario conservando tu cuenta actual y tus reservas.
                </span>
              </div>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                style={{ width: "100%" }}
                onClick={() => {
                  setFormError(undefined);
                  setFormOpen(true);
                }}
              >
                Quiero ofrecer mi establecimiento
              </button>
            </div>
          )}

          {formOpen && latest?.estado !== "pendiente" && (
            <form onSubmit={(e) => void handleSubmit(e)} style={{ display: "grid", gap: 12 }} data-testid="owner-request-form">
              <strong style={{ fontSize: "0.98rem", color: "#3b0764" }}>
                Solicitud del perfil de propietario
              </strong>

              {formError && (
                <div className="auth-alert auth-alert-error" role="alert">
                  {formError}
                </div>
              )}

              <div className="m02-field">
                <label className="m02-label" htmlFor="req-nombre-comercial">
                  Nombre comercial del establecimiento *
                </label>
                <input
                  id="req-nombre-comercial"
                  type="text"
                  maxLength={NOMBRE_MAX}
                  required
                  disabled={submitting}
                  className="m02-input"
                  placeholder="Ej. Complejo Deportivo Los Andes"
                  value={nombreComercial}
                  onChange={(e) => setNombreComercial(e.target.value)}
                />
              </div>

              <div className="m02-field">
                <label className="m02-label" htmlFor="req-distrito">
                  Distrito en Huamanga *
                </label>
                <select
                  id="req-distrito"
                  disabled={submitting}
                  className="m02-select"
                  value={distrito}
                  onChange={(e) => setDistrito(e.target.value as Adm01Distrito)}
                >
                  {ADM01_DISTRITOS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="m02-field">
                <label className="m02-label" htmlFor="req-telefono">
                  Teléfono de contacto (con código +51) *
                </label>
                <input
                  id="req-telefono"
                  type="tel"
                  required
                  disabled={submitting}
                  className="m02-input"
                  placeholder="+51 966 123 456"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                />
              </div>

              <div className="m02-field">
                <label className="m02-label" htmlFor="req-mensaje">
                  Mensaje adicional (opcional)
                </label>
                <textarea
                  id="req-mensaje"
                  rows={3}
                  maxLength={MENSAJE_MAX}
                  disabled={submitting}
                  className="m02-textarea"
                  placeholder="Cuéntanos brevemente qué tipo de espacio ofreces y su ubicación referencial…"
                  value={mensaje}
                  onChange={(e) => setMensaje(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={submitting}
                  onClick={() => {
                    setFormOpen(false);
                    setFormError(undefined);
                  }}
                >
                  Cancelar
                </button>
                <button type="submit" className="m02-btn m02-btn-primary" disabled={submitting}>
                  {submitting ? "Enviando solicitud…" : "Enviar solicitud"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
