import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { getOwnerEstablishmentHttps, useIdentityIsolation } from "../../establecimientos";
import { listOwnerResourcesHttps } from "../../recursos";
import { loginRoute } from "../../usuarios";
import {
  formatPeriodoReserva,
  listEstablecimientoReservasGrasHttps,
  ownerReservasGrasEntryRoute,
} from "../api/reservasGras.https.api";
import { ReservaResumenFinanciero } from "../components/ReservaResumenFinanciero";
import type { ReservaGrasPropietario } from "../types/reservasGras.https";

const PAGE_LIMIT = 20;

export function OwnerReservasGrasHttpsPage({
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

  const [reservas, setReservas] = useState<ReservaGrasPropietario[]>([]);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([undefined]);
  const [siguienteCursor, setSiguienteCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [estNombre, setEstNombre] = useState<string | null>(null);
  const [resourceNames, setResourceNames] = useState<Map<string, string>>(new Map());

  const currentCursor = cursorHistory[cursorHistory.length - 1];
  const pageNumber = cursorHistory.length;

  useEffect(() => {
    setReservas([]);
    setCursorHistory([undefined]);
    setSiguienteCursor(null);
    setNotFound(false);
    setErrorMsg(null);
    setEstNombre(null);
    setResourceNames(new Map());
  }, [identityKey, establecimientoId]);

  useEffect(() => {
    if (status === "loading" || status !== "authenticated" || !isAuthorized || operationsSuspended) {
      return;
    }
    const req = beginRequest();
    getOwnerEstablishmentHttps(establecimientoId, req.signal)
      .then((est) => {
        if (!req.isCurrent()) return;
        setEstNombre(est.nombrePublico);
      })
      .catch(() => {
        // Enriquecimiento opcional no bloqueante (D3).
      });
    listOwnerResourcesHttps(establecimientoId, { limite: 50, desplazamiento: 0 }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        const map = new Map<string, string>();
        for (const item of res.recursos) {
          map.set(item.recursoId, item.nombre);
        }
        setResourceNames(map);
      })
      .catch(() => {
        // Enriquecimiento opcional no bloqueante (D3).
      });
    return () => req.finish();
  }, [status, identityKey, isAuthorized, operationsSuspended, establecimientoId, beginRequest]);

  useEffect(() => {
    if (status === "loading" || status !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    listEstablecimientoReservasGrasHttps(establecimientoId, { limite: PAGE_LIMIT, cursor: currentCursor }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setReservas(res.reservas);
        setSiguienteCursor(res.siguienteCursor);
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
          setReservas([]);
        } else if (err instanceof ApiError && err.status === 403) {
          setErrorMsg("Tu cuenta no tiene permiso de propietario para consultar este establecimiento.");
        } else if (err instanceof ApiError && err.status === 503) {
          setErrorMsg("El servicio de reservas no está disponible temporalmente. Intenta nuevamente.");
        } else {
          setErrorMsg("No pudimos cargar las reservas del establecimiento.");
        }
      });

    return () => req.finish();
  }, [
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    establecimientoId,
    currentCursor,
    reloadTick,
    beginRequest,
    handleAuthError,
  ]);

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;

  if (status !== "authenticated") {
    return (
      <section className="m02-glass-card">
        <h1>Reservas del establecimiento</h1>
        <p className="m02-muted">Inicia sesión como propietario titular para consultar las reservas de este establecimiento.</p>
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
      </section>
    );
  }

  if (!isAuthorized) {
    return (
      <section className="m02-glass-card" data-testid="owner-reservas-forbidden">
        <h1>Acceso restringido</h1>
        <p className="m02-muted">Esta sección requiere rol de propietario titular.</p>
      </section>
    );
  }

  if (notFound) {
    return (
      <section className="m02-glass-card" data-testid="owner-reservas-not-found">
        <EmptyState title="Establecimiento no disponible">
          <p className="m02-muted" style={{ margin: "0 0 12px" }}>
            El establecimiento solicitado no existe o no está disponible para tu cuenta.
          </p>
          <a
            href={ownerReservasGrasEntryRoute}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ownerReservasGrasEntryRoute);
            }}
          >
            Volver a mis establecimientos
          </a>
        </EmptyState>
      </section>
    );
  }

  return (
    <div className="m02-stack" style={{ minWidth: 0 }} data-testid="owner-reservas-page">
      <section className="m02-hero">
        <div className="m02-hero-copy" style={{ minWidth: 0 }}>
          <div className="m02-eyebrow">Propietario · Reservas de gras · página {pageNumber}</div>
          <h1 className="m02-page-title">{estNombre ?? "Reservas del establecimiento"}</h1>
          <p className="m02-page-subtitle">
            Consulta de reservas confirmadas con referencia opaca del cliente. No se habilitan cancelaciones, edición ni liquidaciones.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <a
            href={ownerReservasGrasEntryRoute}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ownerReservasGrasEntryRoute);
            }}
          >
            Cambiar establecimiento
          </a>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={loading}
          >
            Actualizar
          </button>
        </div>
      </section>

      {loading && <Loading text="Cargando reservas del establecimiento…" />}

      {!loading && errorMsg && (
        <section className="m02-alert m02-alert-danger" role="alert" data-testid="owner-reservas-error">
          <p style={{ margin: "0 0 10px" }}>{errorMsg}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </section>
      )}

      {!loading && !errorMsg && reservas.length === 0 && (
        <section className="m02-glass-card" data-testid="owner-reservas-empty">
          <EmptyState title="Sin reservas de gras registradas">
            <p className="m02-muted" style={{ margin: 0 }}>
              Este establecimiento aún no tiene reservas confirmadas de gras para mostrar.
            </p>
          </EmptyState>
        </section>
      )}

      {!loading && !errorMsg && reservas.length > 0 && (
        <section className="m02-glass-card" style={{ display: "grid", gap: 14, minWidth: 0 }} data-testid="owner-reservas-list">
          {reservas.map((r) => {
            const { fechaLabel, horarioLabel } = formatPeriodoReserva(r.inicioUso, r.finUso);
            const recursoTitulo = resourceNames.get(r.recursoId) ?? "Reserva de cancha";
            return (
              <article
                key={r.reservaId}
                style={{
                  display: "grid",
                  gap: 12,
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
                  paddingBottom: 14,
                  borderBottom: "1px solid var(--line)",
                  alignItems: "center",
                  minWidth: 0,
                }}
                data-testid={`owner-reserva-row-${r.reservaId}`}
              >
                <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "1.02rem" }}>{recursoTitulo}</strong>
                    <span className="m02-badge is-ok">Confirmada</span>
                  </div>
                  <div className="m02-hint">
                    <strong>{fechaLabel}</strong> · {horarioLabel}
                  </div>
                  <div className="m02-hint" style={{ overflowWrap: "anywhere" }}>
                    Ref. reserva: {r.reservaId}
                  </div>
                </div>

                <div style={{ minWidth: 0 }}>
                  <div className="m02-hint">Cliente (referencia opaca)</div>
                  <code style={{ fontSize: ".88rem", overflowWrap: "anywhere" }} data-testid={`cliente-ref-${r.reservaId}`}>
                    {r.clienteRef}
                  </code>
                </div>

                <div style={{ minWidth: 0 }}>
                  <ReservaResumenFinanciero
                    totalCentimos={r.totalCentimos}
                    requeridoCentimos={r.requeridoCentimos}
                    opcion={r.opcion}
                    modalidadPago={r.modalidadPago}
                    resumenFinanciero={r.resumenFinanciero}
                    compact
                  />
                </div>
              </article>
            );
          })}
        </section>
      )}

      {!loading && !errorMsg && (pageNumber > 1 || siguienteCursor !== null) && (
        <nav
          aria-label="Paginación de reservas del establecimiento"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
        >
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={pageNumber <= 1}
            data-testid="owner-paginacion-anterior"
            onClick={() => setCursorHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))}
          >
            Anterior
          </button>
          <span className="m02-hint">Página {pageNumber}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={!siguienteCursor}
            data-testid="owner-paginacion-siguiente"
            onClick={() => {
              if (siguienteCursor) {
                setCursorHistory((prev) => [...prev, siguienteCursor]);
              }
            }}
          >
            Siguiente página
          </button>
        </nav>
      )}
    </div>
  );
}
