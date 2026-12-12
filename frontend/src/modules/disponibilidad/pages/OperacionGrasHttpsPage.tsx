import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFecha, formatearRangoHoras } from "../../../shared/format/fechaHora";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatCentimosSoles,
  formatLimaReadable,
  formatModalidadPagoLabel,
  getPublicEstablishmentHttps,
  useIdentityIsolation,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import { getPublicCourtAgendaHttps } from "../api/agendaPublica.https.api";
import {
  getOperacionGrasHttps,
  parseClaveBloque,
  type OperacionGrasRespuesta,
} from "../api/operacionesGras.https.api";

function formatRemaining(venceEnIso: string, nowMs: number): string {
  const diff = Date.parse(venceEnIso) - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return "00:00 (vencimiento alcanzado; reconciliando)";
  const totalSec = Math.floor(diff / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function OperacionGrasHttpsPage({
  procesoId,
  onNavigate,
  renderCheckoutPanel,
}: {
  procesoId: string;
  onNavigate: (to: string) => void;
  renderCheckoutPanel?: (
    op: OperacionGrasRespuesta,
    onReload: () => void,
    resumen: { fechaLabel?: string; horarioLabel?: string; duracionLabel?: string;
      establecimientoNombre?: string; recursoNombre?: string; disponibilidadUrl?: string },
  ) => ReactNode;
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
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [op, setOp] = useState<OperacionGrasRespuesta | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const reconciledZeroRef = useRef(false);
  const [ficha, setFicha] = useState<{ establecimientoNombre: string; recursoNombre?: string;
    disponibilidadUrl: string } | null>(null);
  const primeraClave = op?.clavesDeBloque[0];
  useEffect(() => {
    setFicha(null);
    const bloque = primeraClave && parseClaveBloque(primeraClave);
    if (!renderCheckoutPanel || !bloque) return;
    const ctrl = new AbortController();
    getPublicCourtAgendaHttps(bloque.recursoId, bloque.fecha, ctrl.signal)
      .then(agenda => getPublicEstablishmentHttps(agenda.establecimientoId, ctrl.signal))
      .then(({ establecimiento }) => {
        if (ctrl.signal.aborted) return;
        setFicha({
          establecimientoNombre: establecimiento.nombrePublico,
          recursoNombre: establecimiento.recursos.find(r => r.recursoId === bloque.recursoId)?.nombre,
          disponibilidadUrl: `/establecimientos/${encodeURIComponent(establecimiento.establecimientoId)}/recursos/${encodeURIComponent(bloque.recursoId)}?fecha=${bloque.fecha}`,
        });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [primeraClave, renderCheckoutPanel]);

  useEffect(() => {
    setOp(null);
    setNotFound(false);
    setErrorMsg(null);
  }, [identityKey, procesoId]);

  const cargar = useCallback(() => {
    if (authStatus !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    getOperacionGrasHttps(procesoId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setOp(res);
        setNowMs(Date.now());
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) {
          setErrorMsg("Tu sesión no es válida o expiró. Inicia sesión nuevamente.");
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setOp(null);
        } else if (err instanceof ApiError && err.status === 403) {
          setErrorMsg("Tu cuenta no tiene permiso para consultar esta operación.");
        } else {
          setErrorMsg("No se pudo consultar el estado de la operación comercial.");
        }
      });

    return () => req.finish();
  }, [procesoId, authStatus, isAuthorized, operationsSuspended, beginRequest, handleAuthError]);

  useEffect(() => {
    if (authStatus === "loading") return;
    return cargar();
  }, [authStatus, cargar]);

  useEffect(() => {
    if (!op || op.estado !== "retenida") return;
    reconciledZeroRef.current = false;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (Date.parse(op.venceEn) <= t && !reconciledZeroRef.current) {
        reconciledZeroRef.current = true;
        cargar();
      }
    }, 1000);

    const onFocusOrOnline = () => cargar();
    window.addEventListener("focus", onFocusOrOnline);
    window.addEventListener("online", onFocusOrOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocusOrOnline);
      window.removeEventListener("online", onFocusOrOnline);
    };
  }, [op, cargar]);

  if (authStatus === "loading" || loading) {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <Loading text="Consultando operación comercial..." />
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-glass-card">
          <EmptyState title="Sesión requerida">
            <p style={{ margin: "0 0 12px" }}>
              Inicia sesión con tu cuenta de cliente para consultar el seguimiento de esta operación.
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
              Esta sección requiere rol de cliente para consultar operaciones comerciales de gras.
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
        <div className="m02-glass-card" data-testid="operacion-gras-not-found">
          <EmptyState title="Operación no encontrada">
            <p style={{ margin: "0 0 12px" }}>
              La operación solicitada no existe o no está disponible para tu cuenta.
            </p>
            <button type="button" className="m02-btn m02-btn-secondary" onClick={() => onNavigate("/establecimientos")}>
              Volver al catálogo
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (errorMsg || !op) {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-alert m02-alert-danger" role="alert">
          <p style={{ margin: "0 0 10px" }}>{errorMsg ?? "No se pudo cargar la operación."}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const isRetenida = op.estado === "retenida";
  const isExpirada = op.estado === "expirada";
  const isConfirmada = op.estado === "confirmada";
  const hasReservaAutorizada = isConfirmada && typeof op.reservaId === "string" && op.reservaId.trim().length > 0;
  const isInconsistente = isConfirmada && !hasReservaAutorizada;
  const estadoTexto = isRetenida
    ? "Retención activa"
    : isExpirada
      ? "Expirada"
      : isConfirmada
        ? "Confirmada"
        : "Estado no reconocido";

  const badgeClass = hasReservaAutorizada || isRetenida ? "is-ok" : "is-warn";

  const firstParsed = op.desglose[0] ? parseClaveBloque(op.desglose[0].claveDeBloque) : null;
  const lastParsed = op.desglose[op.desglose.length - 1]
    ? parseClaveBloque(op.desglose[op.desglose.length - 1].claveDeBloque)
    : null;
  // Presentación es-PE en 12 horas (UX02 · A3); la referencia civil sigue siendo America/Lima.
  const fechaLabel = firstParsed ? formatearFecha(firstParsed.fecha) : undefined;
  const horarioLabel =
    firstParsed && lastParsed
      ? `${formatearRangoHoras(
          `${String(firstParsed.hora).padStart(2, "0")}:00`,
          `${String(lastParsed.hora + 1).padStart(2, "0")}:00`,
        )} · hora de Lima`
      : undefined;
  const horarioResumen = fechaLabel && horarioLabel ? `${fechaLabel} · ${horarioLabel}` : null;

  if (renderCheckoutPanel && (isRetenida || isExpirada || hasReservaAutorizada)) {
    return (
      <div className="m08-operation" data-testid="operacion-gras-detail">
        <h1>{hasReservaAutorizada ? "Tu reserva" : "Completar reserva"}</h1>
        {renderCheckoutPanel(op, cargar, {
          ...ficha,
          fechaLabel,
          horarioLabel,
          duracionLabel: op.clavesDeBloque.length ? `${op.clavesDeBloque.length} h` : undefined,
        })}
      </div>
    );
  }

  return (
    <div className="site-width" style={{ paddingBlock: 28, display: "grid", gap: 18, minWidth: 0 }} data-testid="operacion-gras-detail">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Seguimiento de operación comercial</span>
          <h1 style={{ margin: "8px 0 4px", fontSize: "1.55rem" }}>
            {isConfirmada ? "Reserva confirmada" : "Retención temporal de cancha"}
          </h1>
          <p className="m02-hint" style={{ margin: 0 }}>
            {isConfirmada
              ? "Tu operación comercial ya cuenta con una reserva confirmada."
              : "Resumen informado por UrbanPulse."}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className={`m02-badge ${badgeClass}`} data-testid="operacion-estado-badge">
            {estadoTexto}
          </span>
          {!isConfirmada && (
            <span className="m02-badge is-neutral">Obligación inicial: {op.estadoObligacion}</span>
          )}
          {hasReservaAutorizada && op.reservaId && (
            <a
              href={`/reservas-gras/${encodeURIComponent(op.reservaId)}`}
              className="m02-btn m02-btn-primary"
              data-testid="operacion-ver-reserva"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/reservas-gras/${encodeURIComponent(op.reservaId!)}`);
              }}
            >
              Ver mi reserva
            </a>
          )}
          <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar}>
            Actualizar estado
          </button>
        </div>
      </div>

      {isRetenida && (
        <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
          <strong>Tienes una reserva pendiente de pago.</strong> El horario está reservado temporalmente para ti; la reserva se confirma solo cuando el pago requerido se verifica. Esta pantalla no realiza ningún cobro por sí misma.
        </div>
      )}
      {isExpirada && (
        <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
          <strong>El horario reservado temporalmente ha vencido.</strong> No se confirmó una reserva; puedes volver a «Horarios y tarifas» para elegir un horario disponible.
        </div>
      )}
      {(isInconsistente || (!isRetenida && !isExpirada && !isConfirmada)) && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ margin: 0 }}>
          <strong>Estamos verificando el estado de tu reserva.</strong> Aún no podemos mostrar acciones seguras. Usa «Actualizar estado» en unos segundos.
        </div>
      )}

      <div
        className="m02-glass-card"
        style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(210px, 100%), 1fr))" }}
      >
        {horarioResumen && (
          <div>
            <div className="m02-hint">Fecha y horario</div>
            <strong>{horarioResumen}</strong>
          </div>
        )}
        <div>
          <div className="m02-hint">Importe requerido ({op.opcion === "adelanto" ? "adelanto" : "pago total"})</div>
          <strong style={{ fontSize: "1.25rem", whiteSpace: "nowrap" }}>{formatCentimosSoles(op.requeridoCentimos)}</strong>
        </div>
        <div>
          <div className="m02-hint">Total</div>
          <strong style={{ whiteSpace: "nowrap" }}>{formatCentimosSoles(op.totalCentimos)}</strong>
          <div className="m02-hint">Modalidad: {formatModalidadPagoLabel(op.modalidadPago)}</div>
        </div>
        {!isConfirmada && (
          <div>
            <div className="m02-hint">Vigencia de la retención</div>
            <strong>{formatLimaReadable(op.venceEn)}</strong>
            {isRetenida && (
              <div className="m02-hint" data-testid="operacion-countdown">
                Tiempo restante: <strong>{formatRemaining(op.venceEn, nowMs)}</strong>
              </div>
            )}
          </div>
        )}
        <div>
          <div className="m02-hint">Registrada el</div>
          <strong>{formatLimaReadable(op.adquiridaEn)}</strong>
        </div>
      </div>

      <div className="m02-glass-card" style={{ display: "grid", gap: 12, minWidth: 0 }}>
        <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Horario y desglose seleccionado</h2>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: ".94rem", display: "grid", gap: 6 }}>
          {op.desglose.map((d) => {
            const parsed = parseClaveBloque(d.claveDeBloque);
            const horaIni = parsed ? `${String(parsed.hora).padStart(2, "0")}:00` : d.claveDeBloque;
            const horaFin = parsed
              ? parsed.hora === 23
                ? "24:00"
                : `${String(parsed.hora + 1).padStart(2, "0")}:00`
              : "";
            const label = parsed ? `${formatearFecha(parsed.fecha)} · ${formatearRangoHoras(horaIni, horaFin)}` : d.claveDeBloque;
            return (
              <li key={d.claveDeBloque}>
                <strong>{label}</strong> ({d.franja}) — {formatCentimosSoles(d.tarifaCentimos)}
              </li>
            );
          })}
        </ul>

        <details style={{ marginTop: 6, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--brand-dark)", fontSize: ".9rem" }}>
            Ver identificadores técnicos y diagnóstico
          </summary>
          <div style={{ display: "grid", gap: 6, fontSize: ".85rem", marginTop: 10, overflowWrap: "anywhere" }}>
            <div><strong>Proceso:</strong> <code>{op.procesoId}</code></div>
            <div><strong>Retención:</strong> <code>{op.retencionId}</code></div>
            {hasReservaAutorizada && op.reservaId && (
              <div><strong>Reserva:</strong> <code>{op.reservaId}</code></div>
            )}
            {isConfirmada && (
              <div><strong>Vigencia original de retención:</strong> {formatLimaReadable(op.venceEn)}</div>
            )}
            <div><strong>Obligación inicial (histórica):</strong> <code>{op.obligacionId}</code></div>
            <div><strong>Operación financiera:</strong> <code>{op.operacionId}</code></div>
            <div><strong>Versión de condiciones:</strong> <code>{op.condicionesVersion}</code></div>
          </div>
        </details>
      </div>

      {renderCheckoutPanel
        ? renderCheckoutPanel(op, cargar, {
            fechaLabel,
            horarioLabel,
            duracionLabel: op.clavesDeBloque.length > 0 ? `${op.clavesDeBloque.length} h` : undefined,
          })
        : null}
    </div>
  );
}
