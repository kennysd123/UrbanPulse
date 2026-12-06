import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  formatCentimosSoles,
  formatLimaReadable,
  formatModalidadPagoLabel,
} from "../../establecimientos";
import { loginRoute, useUserSession } from "../../usuarios";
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
}: {
  procesoId: string;
  onNavigate: (to: string) => void;
}) {
  const { status: authStatus } = useUserSession();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [op, setOp] = useState<OperacionGrasRespuesta | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const genRef = useRef(0);
  const reconciledZeroRef = useRef(false);

  const cargar = useCallback(() => {
    if (authStatus !== "authenticated") {
      setLoading(false);
      return;
    }
    const gen = ++genRef.current;
    const ctrl = new AbortController();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    getOperacionGrasHttps(procesoId, ctrl.signal)
      .then((res) => {
        if (gen !== genRef.current) return;
        setOp(res);
        setNowMs(Date.now());
        setLoading(false);
      })
      .catch((err) => {
        if (gen !== genRef.current) return;
        setLoading(false);
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setOp(null);
        } else if (err instanceof ApiError && err.status === 401) {
          setErrorMsg("Tu sesión no es válida o expiró. Inicia sesión nuevamente.");
        } else {
          setErrorMsg("No se pudo consultar el estado de la operación comercial.");
        }
      });

    return () => ctrl.abort();
  }, [procesoId, authStatus]);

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
        <Loading text="Consultando retención temporal..." />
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
          {errorMsg ?? "No se pudo cargar la operación."}
        </div>
      </div>
    );
  }

  const estadoTexto = op.estado === "retenida" ? "Retención activa" : op.estado === "expirada" ? "Expirada" : op.estado;

  return (
    <div className="site-width" style={{ paddingBlock: 28, display: "grid", gap: 18, minWidth: 0 }} data-testid="operacion-gras-detail">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Seguimiento de operación comercial</span>
          <h1 style={{ margin: "8px 0 4px", fontSize: "1.55rem" }}>Retención temporal de cancha</h1>
          <p className="m02-hint" style={{ margin: 0 }}>
            Resumen confirmado por UrbanPulse.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className={`m02-badge ${op.estado === "retenida" ? "is-ok" : "is-warn"}`}>
            Estado: {estadoTexto}
          </span>
          <span className="m02-badge is-warn">Obligación: {op.estadoObligacion}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar}>
            Actualizar estado
          </button>
        </div>
      </div>

      <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
        <strong>Aviso importante:</strong> Esta operación no confirma una reserva ni realiza ningún cobro. Mantiene únicamente una retención temporal sujeta a la obligación pendiente.
      </div>

      <div
        className="m02-glass-card"
        style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(210px, 100%), 1fr))" }}
      >
        <div>
          <div className="m02-hint">Importe requerido ({op.opcion === "adelanto" ? "adelanto" : "pago total"})</div>
          <strong style={{ fontSize: "1.25rem" }}>{formatCentimosSoles(op.requeridoCentimos)}</strong>
        </div>
        <div>
          <div className="m02-hint">Total acordado</div>
          <strong>{formatCentimosSoles(op.totalCentimos)}</strong>
          <div className="m02-hint">Modalidad: {formatModalidadPagoLabel(op.modalidadPago)}</div>
        </div>
        <div>
          <div className="m02-hint">Vigencia de la retención</div>
          <strong>{formatLimaReadable(op.venceEn)}</strong>
          {op.estado === "retenida" && (
            <div className="m02-hint">Tiempo restante: <strong>{formatRemaining(op.venceEn, nowMs)}</strong></div>
          )}
        </div>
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
            const horaFin = parsed ? `${String((parsed.hora + 1) % 24).padStart(2, "0")}:00` : "";
            const label = parsed ? `${parsed.fecha} · ${horaIni}–${horaFin}` : d.claveDeBloque;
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
            <div><strong>Obligación pendiente:</strong> <code>{op.obligacionId}</code></div>
            <div><strong>Operación financiera:</strong> <code>{op.operacionId}</code></div>
            <div><strong>Versión de condiciones:</strong> <code>{op.condicionesVersion}</code></div>
          </div>
        </details>
      </div>
    </div>
  );
}
