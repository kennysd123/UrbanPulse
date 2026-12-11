import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import {
  adminOwnerRequestsRoute,
  adminUsersRoute,
  getAdminSummaryHttps,
} from "../api/adm01Usuarios.https.api";
import { loginRoute } from "../api/usuarios.api";
import { useAdminIsolation } from "../hooks/useAdminIsolation";
import type { EstadoAcreditacionTecnica, ResumenAdmin } from "../types/adm01.https";

const ACREDITACION_LABELS: Record<
  EstadoAcreditacionTecnica,
  { label: string; badgeClass: string; detail: string }
> = {
  vigente: {
    label: "Vigente",
    badgeClass: "m02-badge is-ok",
    detail: "La instancia cuenta con acreditación operativa activa para operaciones de disponibilidad.",
  },
  ausente: {
    label: "Ausente",
    badgeClass: "m02-badge is-warn",
    detail: "Aún no se ha emitido una acreditación técnica de ámbito de instancia en el servidor.",
  },
  vencida: {
    label: "Vencida",
    badgeClass: "m02-badge is-retirado",
    detail: "La acreditación técnica de la instancia venció y requiere renovación por el operador del sistema.",
  },
  invalidada: {
    label: "Invalidada",
    badgeClass: "m02-badge is-retirado",
    detail: "La acreditación técnica quedó invalidada tras un cambio del entorno y requiere reemisión del operador.",
  },
};

const UNAVAILABLE_METRICS = [
  "Solicitudes pendientes",
  "Usuarios registrados",
  "Cuentas suspendidas",
  "Establecimientos publicados",
  "Borradores en revisión",
  "Acreditación técnica",
];

export function AdminSummaryPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useAdminIsolation("administrador");

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const [summary, setSummary] = useState<ResumenAdmin | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setSummary(null);
    setForbidden(false);
    setFailed(false);
  }, [identityKey]);

  useEffect(() => {
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended) {
      setLoading(false);
      setSummary(null);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setForbidden(false);
    setFailed(false);

    getAdminSummaryHttps(req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setSummary(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        setSummary(null);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setFailed(true);
        }
      })
      .finally(() => req.finish());
  }, [status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading") {
    return <Loading text="Verificando sesión administrativa…" />;
  }

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Panel administrativo</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con una cuenta de administrador para gestionar cuentas, solicitudes y establecimientos.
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
            Ir a iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: tu cuenta no tiene permisos de administrador para consultar el panel administrativo.
      </div>
    );
  }

  const acreditacionInfo = summary
    ? ACREDITACION_LABELS[summary.acreditacionTecnica.estado] ?? ACREDITACION_LABELS.ausente
    : null;

  return (
    <section aria-labelledby="admin-home-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="admin-home-title" className="m02-page-title">
            Inicio <span>administrativo</span>
          </h1>
          <p className="m02-page-subtitle">
            Panorama operativo en tiempo real de usuarios, solicitudes de propietarios y establecimientos en Huamanga.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {summary && (
            <span className="m02-hint">
              Consultado el {formatearFechaHora(summary.consultadoEn)}
            </span>
          )}
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={loading}
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Actualizar resumen
          </button>
        </div>
      </div>

      {loading && <Loading text="Cargando indicadores administrativos…" />}

      {!loading && failed && (
        <>
          <div
            className="m02-alert m02-alert-error"
            role="alert"
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
          >
            <span>No pudimos obtener el resumen administrativo en este momento.</span>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Reintentar consulta
            </button>
          </div>

          <div className="m02-kpi-grid" data-testid="admin-summary-unavailable">
            {UNAVAILABLE_METRICS.map((label) => (
              <div key={label} className="m02-kpi-card">
                <span className="m02-kpi-label">{label}</span>
                <strong className="m02-kpi-value" style={{ fontSize: "1.1rem", color: "var(--m02-muted)" }}>
                  No disponible
                </strong>
              </div>
            ))}
          </div>
        </>
      )}

      {!loading && summary && (
        <>
          <div className="m02-kpi-grid" data-testid="admin-summary-kpis">
            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Solicitudes de propietario pendientes</span>
              <strong className="m02-kpi-value">{summary.solicitudesPropietario.pendientes}</strong>
              <span className="m02-kpi-note">
                <a
                  href={`${adminOwnerRequestsRoute}?estado=pendiente`}
                  className="text-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`${adminOwnerRequestsRoute}?estado=pendiente`);
                  }}
                >
                  Revisar solicitudes →
                </a>
              </span>
            </article>

            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Usuarios totales</span>
              <strong className="m02-kpi-value">{summary.usuarios.total}</strong>
              <span className="m02-kpi-note">
                {summary.usuarios.habilitados} habilitados · {summary.usuarios.suspendidos} suspendidos
              </span>
            </article>

            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Perfiles con rol propietario</span>
              <strong className="m02-kpi-value">{summary.usuarios.propietarios}</strong>
              <span className="m02-kpi-note">
                Administradores: {summary.usuarios.administradores}
              </span>
            </article>

            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Establecimientos publicados</span>
              <strong className="m02-kpi-value">{summary.establecimientos.publicado}</strong>
              <span className="m02-kpi-note">
                {summary.establecimientos.borrador} en borrador · {summary.establecimientos.retirado} retirados
              </span>
            </article>

            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Establecimientos suspendidos</span>
              <strong className="m02-kpi-value">{summary.establecimientos.suspendidos}</strong>
              <span className="m02-kpi-note">Fuera del catálogo público</span>
            </article>

            <article className="m02-kpi-card">
              <span className="m02-kpi-label">Borradores con observación abierta</span>
              <strong className="m02-kpi-value">{summary.establecimientos.conObservacionAbierta}</strong>
              <span className="m02-kpi-note">
                <a
                  href="/admin/establecimientos?observacion=abierta"
                  className="text-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("/admin/establecimientos?observacion=abierta");
                  }}
                >
                  Ver observados →
                </a>
              </span>
            </article>
          </div>

          <div className="m02-two-col">
            <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Gestión cotidiana</h2>
              <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.92rem" }}>
                Accede directamente a las bandejas administrativas de UrbanPulse.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <a
                  href={adminOwnerRequestsRoute}
                  className="m02-btn m02-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(adminOwnerRequestsRoute);
                  }}
                >
                  Solicitudes de propietarios ({summary.solicitudesPropietario.pendientes} pendientes)
                </a>
                <a
                  href={adminUsersRoute}
                  className="m02-btn m02-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(adminUsersRoute);
                  }}
                >
                  Gestionar usuarios ({summary.usuarios.total})
                </a>
                <a
                  href="/admin/establecimientos"
                  className="m02-btn m02-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("/admin/establecimientos");
                  }}
                >
                  Revisar establecimientos
                </a>
              </div>
            </div>

            {acreditacionInfo && (
              <div className="m02-glass-card" style={{ display: "grid", gap: 10 }} data-testid="admin-acreditacion-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Estado técnico de la instancia</h2>
                  <span className={acreditacionInfo.badgeClass}>{acreditacionInfo.label}</span>
                </div>
                <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.9rem" }}>
                  {acreditacionInfo.detail}
                </p>
                {summary.acreditacionTecnica.venceEn && (
                  <p className="m02-hint" style={{ margin: 0 }}>
                    Vigencia registrada hasta el {formatearFechaHora(summary.acreditacionTecnica.venceEn)}.
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
