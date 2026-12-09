import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatCentimosSoles, M02Icon, useIdentityIsolation } from "../../establecimientos";
import { m08PaymentsHttpsApi } from "../api/m08Payments.https.api";
import type {
  M08BrickSubmitPayload,
  M08ConfiguracionPago,
  M08Desafio3ds,
  M08EstadoFinanciero,
  M08EstadoVisual,
  M08PaymentsPort,
} from "../types/m08Payments.types";
import {
  canPayWithConfig,
  canStartNewAttempt,
  computePollDelayMs,
  createIdempotencyKey,
  deriveVisualStateFromBackend,
  formatCountdownMmSs,
  isRetencionVigente,
  M08_MAX_POLL_ATTEMPTS,
  mapResultadoTarjetaToVisualState,
} from "../utils/m08CheckoutState";
import { CardPaymentBrickHost } from "./CardPaymentBrickHost";
import { ThreeDsChallengeFrame } from "./ThreeDsChallengeFrame";
import "./m08.css";

export interface M08ReservaResumenContext {
  establecimientoNombre?: string;
  recursoNombre?: string;
  fotoUrl?: string;
  fechaLabel?: string;
  horarioLabel?: string;
  duracionLabel?: string;
  disponibilidadUrl?: string;
}

function labelForEstado(estado: M08EstadoVisual): string {
  switch (estado) {
    case "preparando":
      return "Preparando pago";
    case "no_disponible":
      return "Pago no disponible";
    case "listo":
      return "Pago";
    case "procesando":
      return "Procesando";
    case "desafio":
      return "Verificación";
    case "pendiente":
      return "Verificando";
    case "incierto":
      return "En verificación";
    case "rechazado":
      return "No completado";
    case "aprobado":
      return "Pago aprobado";
    case "confirmada":
      return "Confirmada";
    case "expirada":
      return "Expirada";
    case "tardio":
      return "En revisión";
    case "incidencia":
      return "En revisión";
  }
}

export function CheckoutPagosPanel({
  procesoId,
  onNavigate,
  onReservaConfirmada,
  reservaConfirmadaId,
  reservaResumen,
  port = m08PaymentsHttpsApi,
  authorized3dsHosts,
  simulated3dsSrcDoc,
  renderBrick,
}: {
  procesoId: string;
  onNavigate: (to: string) => void;
  onReservaConfirmada?: (reservaId: string) => void;
  reservaConfirmadaId?: string;
  reservaResumen?: M08ReservaResumenContext;
  port?: M08PaymentsPort;
  authorized3dsHosts?: readonly string[];
  /** Exclusivo para harness visual aislado; nunca se pasa en runtime operativo. */
  simulated3dsSrcDoc?: string;
  renderBrick?: (props: {
    config: M08ConfiguracionPago;
    disabled: boolean;
    onSubmitToken: (payload: M08BrickSubmitPayload) => Promise<void>;
  }) => React.ReactNode;
}) {
  const {
    status: authStatus,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("cliente");

  const [loading, setLoading] = useState(true);
  const [estadoFinanciero, setEstadoFinanciero] = useState<M08EstadoFinanciero | null>(null);
  const [configPago, setConfigPago] = useState<M08ConfiguracionPago | null>(null);
  const [overrideVisual, setOverrideVisual] = useState<M08EstadoVisual | null>(null);
  const [activeDesafio, setActiveDesafio] = useState<M08Desafio3ds | null>(null);
  const [activeIntentoId, setActiveIntentoId] = useState<string | null>(null);
  const [activeReservaId, setActiveReservaId] = useState<string | null>(null);
  const [sdkNotice, setSdkNotice] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [uncertainNetwork, setUncertainNetwork] = useState(false);
  const [ahoraMs, setAhoraMs] = useState(() => Date.now());

  const inFlightRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollAttemptsRef = useRef(0);

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearPolling();
    inFlightRef.current = false;
    idempotencyKeyRef.current = null;
    pollAttemptsRef.current = 0;
    setEstadoFinanciero(null);
    setConfigPago(null);
    setOverrideVisual(null);
    setActiveDesafio(null);
    setActiveIntentoId(null);
    setActiveReservaId(null);
    setSdkNotice(null);
    setInFlight(false);
    setUncertainNetwork(false);
  }, [identityKey, procesoId, clearPolling]);

  useEffect(() => clearPolling, [clearPolling]);

  const cargarEstado = useCallback(() => {
    if (authStatus !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setSdkNotice(null);

    Promise.all([
      port.getEstadoFinanciero(procesoId, req.signal),
      port.getConfiguracionPago(procesoId, req.signal).catch((err) => {
        if (err instanceof ApiError && (err.status === 503 || err.status === 409 || err.status === 404)) {
          return null;
        }
        throw err;
      }),
    ])
      .then(([estado, config]) => {
        if (!req.isCurrent()) return;
        setEstadoFinanciero(estado);
        setConfigPago(config);
        setActiveIntentoId(estado.intento?.intentoId ?? null);
        setActiveReservaId(estado.reservaId);
        setActiveDesafio(estado.desafio ?? null);
        setUncertainNetwork(false);
        setOverrideVisual(null);
        setAhoraMs(Date.now());
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 503) {
          setSdkNotice("Los pagos electrónicos no están habilitados en este entorno.");
        } else if (err instanceof ApiError && err.status === 404) {
          setSdkNotice("No encontramos esta operación de reserva.");
        } else {
          setUncertainNetwork(true);
        }
      })
      .finally(() => req.finish());
  }, [authStatus, isAuthorized, operationsSuspended, procesoId, port, beginRequest, handleAuthError]);

  useEffect(() => {
    if (authStatus !== "loading") {
      cargarEstado();
    }
  }, [authStatus, cargarEstado]);

  // Temporizador informativo basado en venceEnMs del servidor (UX-FINAL-03)
  useEffect(() => {
    const vence = estadoFinanciero?.retencion.venceEnMs;
    if (!vence) return;
    const id = window.setInterval(() => {
      setAhoraMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [estadoFinanciero?.retencion.venceEnMs]);

  const confirmarPagoVerificado = useCallback(async (req: ReturnType<typeof beginRequest>) => {
    try {
      const confirmacion = await port.confirmarReservaM05(procesoId, req.signal);
      if (!req.isCurrent()) return;
      setActiveReservaId(confirmacion.reservaId);
      setOverrideVisual("confirmada");
      onReservaConfirmada?.(confirmacion.reservaId);
    } catch (err) {
      if (!req.isCurrent() || handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        const motivo = err.motivo ?? err.code;
        if (motivo === "RETENCION_EXPIRADA") { setOverrideVisual("tardio"); return; }
        if (motivo === "PAGO_RECHAZADO") { cargarEstado(); return; }
        if (motivo !== "PAGO_INCIERTO" && motivo !== "PAGO_EN_PROCESO") {
          setOverrideVisual("incidencia"); return;
        }
      }
      setOverrideVisual("incierto");
    }
  }, [port, procesoId, onReservaConfirmada, handleAuthError, cargarEstado]);

  const consultarRecuperacion = useCallback(
    (intentoId: string) => {
      if (inFlightRef.current || operationsSuspended || !isAuthorized) return;
      clearPolling();
      const req = beginRequest();
      inFlightRef.current = true;
      setInFlight(true);

      port
        .recuperarIntentoPago(procesoId, intentoId, req.signal)
        .then(async (res) => {
          if (!req.isCurrent()) return;
          const nextVisual = mapResultadoTarjetaToVisualState(res);
          setOverrideVisual(nextVisual);
          setUncertainNetwork(nextVisual === "incierto");
          setActiveDesafio(res.desafio ?? null);

          if (res.reservaId) {
            setActiveReservaId(res.reservaId);
            onReservaConfirmada?.(res.reservaId);
          } else if (nextVisual === "aprobado" && res.aplicable !== false) {
            await confirmarPagoVerificado(req);
          }

          if (res.estado === "rechazado") {
            idempotencyKeyRef.current = null;
            setEstadoFinanciero((prev) =>
              prev
                ? {
                    ...prev,
                    intento: { intentoId, estado: "rechazado_verificado", electronico: true },
                  }
                : prev,
            );
          }

          if (
            (nextVisual === "pendiente" || nextVisual === "incierto") &&
            pollAttemptsRef.current < M08_MAX_POLL_ATTEMPTS
          ) {
            pollAttemptsRef.current += 1;
            const delay = computePollDelayMs(res, pollAttemptsRef.current);
            pollTimerRef.current = window.setTimeout(() => {
              consultarRecuperacion(intentoId);
            }, delay);
          }
        })
        .catch((err) => {
          if (!req.isCurrent()) return;
          if (handleAuthError(err, req.isCurrent)) return;
          setUncertainNetwork(true);
          setOverrideVisual("incierto");
        })
        .finally(() => {
          req.finish();
          inFlightRef.current = false;
          setInFlight(false);
        });
    },
    [operationsSuspended, isAuthorized, clearPolling, beginRequest, port, procesoId, onReservaConfirmada, handleAuthError, confirmarPagoVerificado],
  );

  const handleBrickSubmit = useCallback(
    async (payload?: M08BrickSubmitPayload) => {
      if (inFlightRef.current || operationsSuspended || !isAuthorized) return;
      const now = Date.now();
      setAhoraMs(now);
      if (!canPayWithConfig(configPago, estadoFinanciero, now)) {
        return;
      }

      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = createIdempotencyKey();
      }
      const key = idempotencyKeyRef.current;

      const req = beginRequest();
      inFlightRef.current = true;
      setInFlight(true);
      setOverrideVisual("procesando");
      setUncertainNetwork(false);
      setSdkNotice(null);

      try {
        const res = await port.iniciarIntentoPago(procesoId, key, payload, req.signal);
        if (!req.isCurrent()) return;
        if (res.intentoId) setActiveIntentoId(res.intentoId);
        setActiveDesafio(res.desafio ?? null);
        const nextVisual = mapResultadoTarjetaToVisualState(res);
        setOverrideVisual(nextVisual);

        if (nextVisual === "aprobado" && res.aplicable !== false && !res.reservaId) {
          await confirmarPagoVerificado(req);
        }

        if ((nextVisual === "pendiente" || nextVisual === "incierto") && res.intentoId) {
          pollAttemptsRef.current = 0;
          const delay = computePollDelayMs(res, 0);
          const idForPoll = res.intentoId;
          pollTimerRef.current = window.setTimeout(() => {
            consultarRecuperacion(idForPoll);
          }, delay);
        } else if (nextVisual === "rechazado") {
          idempotencyKeyRef.current = null;
        }
      } catch (err) {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 409) {
          setOverrideVisual(null);
          cargarEstado();
        } else {
          setOverrideVisual("incierto");
          setUncertainNetwork(true);
        }
      } finally {
        req.finish();
        inFlightRef.current = false;
        setInFlight(false);
      }
    },
    [
      operationsSuspended,
      isAuthorized,
      configPago,
      estadoFinanciero,
      beginRequest,
      port,
      procesoId,
      consultarRecuperacion,
      confirmarPagoVerificado,
      handleAuthError,
      cargarEstado,
    ],
  );

  const derivedVisual = useMemo(
    () =>
      deriveVisualStateFromBackend({
        loading,
        estadoFinanciero,
        configPago,
        inFlight,
        uncertainNetwork,
        ahoraMs,
      }),
    [loading, estadoFinanciero, configPago, inFlight, uncertainNetwork, ahoraMs],
  );

  const reservaVigenteId = reservaConfirmadaId || activeReservaId;
  const visualState: M08EstadoVisual = reservaVigenteId ? "confirmada" : overrideVisual ?? derivedVisual;
  const retencionActivaAhora =
    Boolean(estadoFinanciero?.retencion.vigente) &&
    isRetencionVigente(estadoFinanciero?.retencion.venceEnMs, ahoraMs);
  const allowBrick =
    canStartNewAttempt({ visualState, estadoFinanciero, configPago, inFlight, ahoraMs }) && !inFlight;
  const saldoRestanteCentimos = estadoFinanciero
    ? Math.max(0, estadoFinanciero.totalCentimos - estadoFinanciero.requeridoCentimos)
    : 0;
  const isConfirmed = visualState === "confirmada" && Boolean(reservaVigenteId);

  if (loading && !estadoFinanciero && !reservaVigenteId) {
    return <Loading text="Preparando resumen de pago…" />;
  }

  return (
    <section className="m08-checkout-shell" aria-label="Checkout de reserva">
      {estadoFinanciero?.entorno === "demostracion" && (
        <p className="m08-demo-note">Entorno de demostración · Sin cargos reales</p>
      )}
      <nav className="m08-stepper" aria-label="Pasos de la reserva">
        <div className="m08-step is-done">
          <span className="m08-step-dot" aria-hidden="true">✓</span>
          <span className="m08-step-label">Reserva</span>
        </div>
        <div className={`m08-step-line${isConfirmed ? " is-done" : ""}`} aria-hidden="true" />
        <div className={`m08-step ${isConfirmed ? "is-done" : "is-active"}`} aria-current={isConfirmed ? undefined : "step"}>
          <span className="m08-step-dot" aria-hidden="true">{isConfirmed ? "✓" : "2"}</span>
          <span className="m08-step-label">Pago</span>
        </div>
        <div className={`m08-step-line${isConfirmed ? " is-done" : ""}`} aria-hidden="true" />
        <div className={`m08-step ${isConfirmed ? "is-done" : "is-pending"}`} aria-current={isConfirmed ? "step" : undefined}>
          <span className="m08-step-dot" aria-hidden="true">{isConfirmed ? "✓" : "3"}</span>
          <span className="m08-step-label">Confirmación</span>
        </div>
      </nav>

      {isConfirmed && reservaVigenteId ? (
        <div className="m02-glass-card m08-confirmed-card" role="status" aria-live="polite">
          <div className="m08-confirmed-check" aria-hidden="true">✓</div>
          <h2 className="m08-confirmed-title">¡Tu reserva está confirmada!</h2>
          <p className="m08-muted" style={{ margin: 0 }}>
            Tu espacio quedó reservado y listo para tu horario.
          </p>

          <div className="m08-confirmed-summary">
            {(reservaResumen?.establecimientoNombre || reservaResumen?.recursoNombre) && (
              <div className="m08-confirmed-place">
                <strong>{reservaResumen.establecimientoNombre ?? reservaResumen.recursoNombre}</strong>
                {reservaResumen.establecimientoNombre && reservaResumen.recursoNombre && (
                  <span className="m08-muted">{reservaResumen.recursoNombre}</span>
                )}
              </div>
            )}
            {(reservaResumen?.fechaLabel || reservaResumen?.horarioLabel) && (
              <p className="m08-muted" style={{ margin: 0 }}>
                {[reservaResumen.fechaLabel, reservaResumen.horarioLabel].filter(Boolean).join(" · ")}
              </p>
            )}

            {estadoFinanciero && (
              <div className="m08-amounts-list">
                <div className="m08-amount-row">
                  <span>Importe acreditado</span>
                  <strong>{formatCentimosSoles(estadoFinanciero.requeridoCentimos)}</strong>
                </div>
                {estadoFinanciero.opcion === "adelanto" && saldoRestanteCentimos > 0 && (
                  <div className="m08-amount-row">
                    <span>Saldo restante</span>
                    <strong>{formatCentimosSoles(saldoRestanteCentimos)}</strong>
                  </div>
                )}
                <div className="m08-amount-row">
                  <span>Referencia de reserva</span>
                  <code>{reservaVigenteId}</code>
                </div>
              </div>
            )}
          </div>

          <div className="m08-actions m08-actions-center">
            <a
              href={`/reservas-gras/${encodeURIComponent(reservaVigenteId)}`}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/reservas-gras/${encodeURIComponent(reservaVigenteId)}`);
              }}
            >
              Ver mi reserva
            </a>
            <a
              href="/reservas-gras"
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/reservas-gras");
              }}
            >
              Mis reservas
            </a>
          </div>
        </div>
      ) : (
        <>
          {/* Banner compacto de vencimiento (UX-FINAL-03) */}
          {estadoFinanciero && (
            <div
              className={`m08-timer-bar${retencionActivaAhora ? "" : " is-expired"}`}
              role="status"
              aria-live="polite"
            >
              <span className="m08-timer-text">
                {retencionActivaAhora
                  ? "Tu horario está reservado temporalmente"
                  : "Tu tiempo de reserva terminó"}
              </span>
              <strong className="m08-timer-clock">
                {retencionActivaAhora
                  ? formatCountdownMmSs(estadoFinanciero.retencion.venceEnMs, ahoraMs)
                  : "00:00"}
              </strong>
            </div>
          )}

          <div className="m08-checkout-grid">
            {/* Columna izquierda: Resumen de reserva (UX-FINAL-01) */}
            <aside className="m02-glass-card m08-summary-card" aria-label="Resumen de reserva">
              <div className="m08-summary-head">
                <h2 className="m08-section-title">Resumen de reserva</h2>
                <span className="m02-badge is-neutral">{labelForEstado(visualState)}</span>
              </div>

              {(reservaResumen?.establecimientoNombre || reservaResumen?.recursoNombre || reservaResumen?.fotoUrl) && (
                <div className="m08-place-row">
                  {reservaResumen.fotoUrl ? (
                    <img
                      src={reservaResumen.fotoUrl}
                      alt={reservaResumen.establecimientoNombre ?? reservaResumen.recursoNombre ?? "Establecimiento"}
                      className="m08-place-thumb"
                    />
                  ) : (
                    <div className="m08-place-thumb-fallback" aria-hidden="true">
                      <M02Icon kind="places" size={22} />
                    </div>
                  )}
                  <div className="m08-place-meta">
                    <strong>{reservaResumen.establecimientoNombre ?? "Cancha deportiva"}</strong>
                    {reservaResumen.recursoNombre && (
                      <span className="m08-muted">{reservaResumen.recursoNombre}</span>
                    )}
                  </div>
                </div>
              )}

              {(reservaResumen?.fechaLabel || reservaResumen?.horarioLabel || reservaResumen?.duracionLabel) && (
                <div className="m08-schedule-list">
                  {reservaResumen.fechaLabel && (
                    <div className="m08-schedule-row">
                      <span>Fecha</span>
                      <strong>{reservaResumen.fechaLabel}</strong>
                    </div>
                  )}
                  {reservaResumen.horarioLabel && (
                    <div className="m08-schedule-row">
                      <span>Horario</span>
                      <strong>{reservaResumen.horarioLabel}</strong>
                    </div>
                  )}
                  {reservaResumen.duracionLabel && (
                    <div className="m08-schedule-row">
                      <span>Duración</span>
                      <strong>{reservaResumen.duracionLabel}</strong>
                    </div>
                  )}
                </div>
              )}

              {estadoFinanciero && (
                <div className="m08-amounts-list">
                  <div className="m08-amount-row">
                    <span>Total de la reserva</span>
                    <strong>{formatCentimosSoles(estadoFinanciero.totalCentimos)}</strong>
                  </div>
                  {estadoFinanciero.opcion === "adelanto" && (
                    <>
                      <div className="m08-amount-row">
                        <span>Adelanto requerido</span>
                        <strong>{formatCentimosSoles(estadoFinanciero.requeridoCentimos)}</strong>
                      </div>
                      <div className="m08-amount-row">
                        <span>Saldo restante</span>
                        <strong>{formatCentimosSoles(saldoRestanteCentimos)}</strong>
                      </div>
                    </>
                  )}
                  <div className="m08-pay-now-box">
                    <span>A pagar ahora</span>
                    <strong>{formatCentimosSoles(estadoFinanciero.requeridoCentimos)}</strong>
                  </div>
                </div>
              )}
            </aside>

            {/* Columna derecha: Pago y estados (UX-FINAL-02, UX-FINAL-04) */}
            <div className="m02-glass-card m08-payment-card">
              {sdkNotice && (
                <div className="m02-alert m02-alert-info" role="status" aria-live="polite">
                  {sdkNotice}
                </div>
              )}

              {visualState === "procesando" && (
                <div className="m08-state-panel" role="status" aria-live="polite">
                  <div className="m08-spinner" aria-hidden="true" />
                  <h3 className="m08-state-title">Procesando tu pago</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Tu solicitud está siendo verificada con seguridad. Espera unos segundos.
                  </p>
                </div>
              )}

              {visualState === "pendiente" && (
                <div className="m08-state-panel" role="status" aria-live="polite">
                  <h3 className="m08-state-title">Verificando resultado</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Todavía no podemos confirmar el resultado. No necesitas volver a pagar.
                  </p>
                </div>
              )}

              {visualState === "incierto" && (
                <div className="m08-state-panel" role="status" aria-live="polite">
                  <h3 className="m08-state-title">Todavía no podemos confirmar el resultado. No vuelvas a pagar</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Estamos verificando si el cobro se completó. Usa el botón de consulta para conocer el resultado.
                  </p>
                </div>
              )}

              {visualState === "rechazado" && (
                <div className="m08-state-panel is-error" role="alert">
                  <h3 className="m08-state-title">No se pudo completar el pago</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    {allowBrick
                      ? "No se realizó ningún cargo confirmado. Puedes intentar nuevamente mientras tu horario siga reservado."
                      : "El tiempo de reserva ya no permite un nuevo intento."}
                  </p>
                </div>
              )}

              {visualState === "no_disponible" && (
                <div className="m08-state-panel" role="status">
                  <h3 className="m08-state-title">Pago electrónico no disponible</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Este establecimiento no tiene habilitado el pago electrónico en este momento.
                  </p>
                </div>
              )}

              {visualState === "expirada" && (
                <div className="m08-state-panel is-error" role="alert">
                  <h3 className="m08-state-title">Tu tiempo de reserva terminó</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    El horario ya no está retenido. Consulta nuevamente la disponibilidad para iniciar una nueva reserva.
                  </p>
                  {reservaResumen?.disponibilidadUrl && (
                    <a
                      href={reservaResumen.disponibilidadUrl}
                      className="m02-btn m02-btn-secondary"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(reservaResumen.disponibilidadUrl!);
                      }}
                    >
                      Volver a disponibilidad
                    </a>
                  )}
                </div>
              )}

              {visualState === "tardio" && (
                <div className="m08-state-panel" role="status">
                  <h3 className="m08-state-title">Tu pago está en revisión</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    El pago se registró después de vencer la retención. La reserva todavía no está confirmada y será revisada para conciliación.
                  </p>
                </div>
              )}

              {visualState === "incidencia" && (
                <div className="m08-state-panel is-error" role="alert">
                  <h3 className="m08-state-title">Tu pago está en revisión</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Detectamos una incidencia pendiente de conciliación. No realices otro intento de pago.
                  </p>
                </div>
              )}

              {visualState === "aprobado" && !activeReservaId && (
                <div className="m08-state-panel" role="status" aria-live="polite">
                  <h3 className="m08-state-title">Pago verificado, confirmando tu reserva…</h3>
                  <p className="m08-muted" style={{ margin: 0 }}>
                    Estamos confirmando la disponibilidad final con el sistema de reservas.
                  </p>
                </div>
              )}

              {visualState === "desafio" && activeDesafio && (
                <ThreeDsChallengeFrame
                  desafio={activeDesafio}
                  authorizedHosts={authorized3dsHosts}
                  simulatedSrcDoc={simulated3dsSrcDoc}
                  busy={inFlight}
                  onVerifyResult={() => {
                    if (activeIntentoId) consultarRecuperacion(activeIntentoId);
                    else cargarEstado();
                  }}
                />
              )}

              {allowBrick && configPago && (
                <div className="m08-brick-section">
                  <h3 className="m08-section-title" style={{ marginBottom: 4 }}>Método de pago</h3>
                  {configPago.modalidad === "demostracion" ? (
                    <button type="button" className="m02-btn m02-btn-primary" disabled={inFlight}
                      onClick={() => { void handleBrickSubmit(); }}>
                      Pagar {formatCentimosSoles(configPago.importeCentimos)}
                    </button>
                  ) : renderBrick ? (
                    renderBrick({ config: configPago, disabled: inFlight, onSubmitToken: handleBrickSubmit })
                  ) : (
                    <CardPaymentBrickHost
                      procesoId={procesoId}
                      config={configPago}
                      disabled={inFlight}
                      onSubmitToken={handleBrickSubmit}
                      onSdkError={(msg) => setSdkNotice(msg)}
                    />
                  )}
                </div>
              )}

              {((visualState === "pendiente" || visualState === "incierto" || visualState === "aprobado") ||
                (visualState === "expirada" && Boolean(activeIntentoId))) && (
                <div className="m08-actions">
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    disabled={inFlight}
                    onClick={() => {
                      if (activeIntentoId) consultarRecuperacion(activeIntentoId);
                      else cargarEstado();
                    }}
                  >
                    {inFlight ? "Consultando…" : "Consultar resultado ahora"}
                  </button>
                </div>
              )}

            </div>
          </div>
        </>
      )}
    </section>
  );
}
