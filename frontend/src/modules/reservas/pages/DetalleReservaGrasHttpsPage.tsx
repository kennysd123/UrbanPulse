import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatCentimosSoles, formatLimaReadable, formatM02Distrito, useIdentityIsolation, type M02Distrito } from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  formatClaveBloqueLegible,
  formatPeriodoReserva,
  getDetalleReservaGrasHttps,
  misReservasGrasRoute,
} from "../api/reservasGras.https.api";
import { ReservaResumenFinanciero } from "../components/ReservaResumenFinanciero";
import { UbicacionDetalleReserva } from "../components/UbicacionDetalleReserva";
import { formatDuracionReserva, nombreCanchaReserva } from "../utils/identificacionReserva";
import type { ReservaGrasCliente } from "../types/reservasGras.https";

export function DetalleReservaGrasHttpsPage({
  reservaId,
  onNavigate,
}: {
  reservaId: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("cliente");

  const [reserva, setReserva] = useState<ReservaGrasCliente | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{ message: string; retryAfterSeconds?: number } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    setReserva(null);
    setNotFound(false);
    setErrorInfo(null);
    setCooldownSec(0);
  }, [identityKey, reservaId]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  useEffect(() => {
    if (status === "loading" || status !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setNotFound(false);
    setErrorInfo(null);

    getDetalleReservaGrasHttps(reservaId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setReserva(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) {
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setReserva(null);
        } else if (err instanceof ApiError && err.status === 403) {
          setErrorInfo({ message: "Tu cuenta no tiene permiso para consultar esta reserva." });
        } else if (err instanceof ApiError && err.status === 503) {
          const wait = err.retryAfterSeconds;
          if (wait && wait > 0) setCooldownSec(wait);
          setErrorInfo({
            message:
              "No se pudo verificar el resumen financiero en este momento. Reintenta de forma segura sin duplicar operaciones.",
            retryAfterSeconds: wait,
          });
        } else {
          setErrorInfo({ message: "No pudimos cargar el detalle de la reserva." });
        }
      });

    return () => req.finish();
  }, [status, identityKey, isAuthorized, operationsSuspended, reservaId, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading" || loading) {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <Loading text="Consultando detalle de reserva..." />
      </div>
    );
  }

  if (status !== "authenticated") {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-glass-card">
          <EmptyState title="Sesión requerida">
            <p style={{ margin: "0 0 12px" }}>
              Inicia sesión con tu cuenta de cliente para consultar el detalle de esta reserva.
            </p>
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
          </EmptyState>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-glass-card">
          <EmptyState title="Acceso restringido">
            <p style={{ margin: "0 0 12px" }}>
              Esta sección requiere rol de cliente acreditado.
            </p>
            <button type="button" className="m02-btn m02-btn-secondary" onClick={() => onNavigate("/establecimientos")}>
              Volver al catálogo
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-glass-card" data-testid="detalle-reserva-not-found">
          <EmptyState title="Reserva no encontrada">
            <p style={{ margin: "0 0 12px" }}>
              La reserva solicitada no existe o no está disponible para tu cuenta.
            </p>
            <a
              href={misReservasGrasRoute}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(misReservasGrasRoute);
              }}
            >
              Volver a Mis reservas
            </a>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (errorInfo || !reserva) {
    return (
      <div className="site-width" style={{ paddingBlock: 28, display: "grid", gap: 14 }}>
        <div className="m02-alert m02-alert-warn" role="alert" data-testid="detalle-reserva-error">
          <p style={{ margin: "0 0 8px" }}>
            <strong>{errorInfo?.message ?? "No se pudo cargar la reserva."}</strong>
          </p>
          {errorInfo?.retryAfterSeconds !== undefined && (
            <p className="m02-hint" style={{ margin: "0 0 10px" }} data-testid="retry-after-hint">
              Espera sugerida por el servidor: {errorInfo.retryAfterSeconds} s
              {cooldownSec > 0 ? ` (disponible en ${cooldownSec} s)` : ""}.
            </p>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={cooldownSec > 0}
              data-testid="detalle-reintentar"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              {cooldownSec > 0 ? `Reintentar (${cooldownSec} s)` : "Reintentar"}
            </button>
            <a
              href={misReservasGrasRoute}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(misReservasGrasRoute);
              }}
            >
              Volver a Mis reservas
            </a>
          </div>
        </div>
      </div>
    );
  }

  const { fechaLabel, horarioLabel } = formatPeriodoReserva(reserva.inicioUso, reserva.finUso);
  const ident = reserva.identificacion ?? null;
  const duracion = formatDuracionReserva(reserva.inicioUso, reserva.finUso);

  return (
    <div className="site-width" style={{ paddingBlock: 28, display: "grid", gap: 18, minWidth: 0 }} data-testid="detalle-reserva-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Cliente</span>
          <h1 style={{ margin: "8px 0 4px", fontSize: "1.6rem" }} data-testid="detalle-cancha">{nombreCanchaReserva(ident)}</h1>
          <p className="m02-hint" style={{ margin: 0 }}>
            {ident?.establecimiento ? ident.establecimiento.nombre : "Detalle de tu reserva de cancha"}
          </p>
        </div>
        <a
          href={misReservasGrasRoute}
          className="m02-btn m02-btn-secondary"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(misReservasGrasRoute);
          }}
        >
          ← Mis reservas
        </a>
      </div>

      <div
        style={{
          display: "grid",
          gap: 18,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))",
          alignItems: "start",
          minWidth: 0,
        }}
      >
        <section className="m02-glass-card" style={{ display: "grid", gap: 12, minWidth: 0 }} aria-labelledby="detalle-operativo-h2">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 id="detalle-operativo-h2" style={{ margin: 0, fontSize: "1.15rem" }}>
              Tu reserva
            </h2>
            <span className="m02-badge is-ok" data-testid="detalle-estado-reserva">Confirmada</span>
          </div>

          <div style={{ display: "grid", gap: 6, fontSize: ".95rem" }}>
            <div><strong>Fecha:</strong> {fechaLabel}</div>
            <div><strong>Horario:</strong> {horarioLabel}</div>
            {duracion && <div><strong>Duración:</strong> {duracion}</div>}
            <div><strong>Confirmada el:</strong> {formatLimaReadable(reserva.confirmadaEn)}</div>
            <div style={{ overflowWrap: "anywhere" }}>
              <strong>Referencia:</strong> <code data-testid="detalle-referencia">{reserva.reservaId}</code>
            </div>
            {ident?.recurso && !ident.recurso.activo && (
              <div className="m02-hint">Esta cancha ya no está activa en el catálogo; tu reserva se conserva.</div>
            )}
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "grid", gap: 6 }}>
            <UbicacionDetalleReserva key={reserva.reservaId} establecimientoId={reserva.establecimientoId} identificacion={ident} formatoDistrito={(d) => formatM02Distrito(d as M02Distrito)} testId="detalle-ubicacion" />
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <div className="m02-hint" style={{ marginBottom: 6 }}>Desglose de bloques</div>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: ".92rem" }}>
              {reserva.desglose.map((b) => (
                <li key={b.claveDeBloque}>
                  <strong>{formatClaveBloqueLegible(b.claveDeBloque)}</strong> ({b.franja === "nocturna" ? "tarifa nocturna" : "tarifa diurna"}) —{" "}
                  <span style={{ whiteSpace: "nowrap" }}>{formatCentimosSoles(b.tarifaCentimos)}</span>
                </li>
              ))}
            </ul>
          </div>

          <details style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--brand-dark)", fontSize: ".9rem" }}>
              Datos para soporte
            </summary>
            <div style={{ display: "grid", gap: 4, fontSize: ".85rem", marginTop: 8, overflowWrap: "anywhere" }}>
              <div><strong>Reserva:</strong> <code>{reserva.reservaId}</code></div>
              <div><strong>Proceso comercial:</strong> <code>{reserva.procesoId}</code></div>
              <div><strong>Establecimiento:</strong> <code>{reserva.establecimientoId}</code></div>
              <div><strong>Recurso:</strong> <code>{reserva.recursoId}</code></div>
              <div>
                <strong>Claves de bloque:</strong>{" "}
                <code>{reserva.clavesDeBloque.join(", ")}</code>
              </div>
            </div>
          </details>
        </section>

        <section className="m02-glass-card" style={{ display: "grid", gap: 12, minWidth: 0 }} aria-labelledby="detalle-financiero-h2">
          <h2 id="detalle-financiero-h2" style={{ margin: 0, fontSize: "1.15rem" }}>
            Resumen financiero
          </h2>
          <ReservaResumenFinanciero
            totalCentimos={reserva.totalCentimos}
            requeridoCentimos={reserva.requeridoCentimos}
            opcion={reserva.opcion}
            modalidadPago={reserva.modalidadPago}
            resumenFinanciero={reserva.resumenFinanciero}
          />
        </section>
      </div>
    </div>
  );
}
