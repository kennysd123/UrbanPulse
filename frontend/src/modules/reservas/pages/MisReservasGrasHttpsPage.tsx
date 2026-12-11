import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import { formatM02Distrito, useIdentityIsolation, type M02Distrito } from "../../establecimientos";

const formatoDistrito = (d: string) => formatM02Distrito(d as M02Distrito);
import { loginRoute } from "../../usuarios";
import {
  detalleReservaGrasRoute,
  formatPeriodoReserva,
  listMisReservasGrasHttps,
} from "../api/reservasGras.https.api";
import { ReservaResumenFinanciero } from "../components/ReservaResumenFinanciero";
import { UbicacionReserva } from "../components/UbicacionReserva";
import type { ReservaGrasCliente } from "../types/reservasGras.https";
import {
  formatDuracionReserva,
  localidadReserva,
  nombreCanchaReserva,
  referenciaCortaReserva,
} from "../utils/identificacionReserva";

const PAGE_LIMIT = 20;

export function MisReservasGrasHttpsPage({
  onNavigate,
}: {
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

  const [reservas, setReservas] = useState<ReservaGrasCliente[]>([]);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([undefined]);
  const [siguienteCursor, setSiguienteCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [ubicacionAbierta, setUbicacionAbierta] = useState<string | null>(null);

  const currentCursor = cursorHistory[cursorHistory.length - 1];
  const pageNumber = cursorHistory.length;

  useEffect(() => {
    setReservas([]);
    setCursorHistory([undefined]);
    setSiguienteCursor(null);
    setErrorMsg(null);
  }, [identityKey]);

  useEffect(() => {
    if (status === "loading" || status !== "authenticated" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setErrorMsg(null);

    listMisReservasGrasHttps({ limite: PAGE_LIMIT, cursor: currentCursor }, req.signal)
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
        if (err instanceof ApiError && err.status === 403) {
          setErrorMsg("Tu cuenta no tiene permiso de cliente para consultar reservas.");
        } else if (err instanceof ApiError && err.status === 503) {
          setErrorMsg("El servicio de reservas no está disponible temporalmente. Intenta nuevamente.");
        } else {
          setErrorMsg("No pudimos cargar tus reservas en este momento.");
        }
      });

    return () => req.finish();
  }, [status, identityKey, isAuthorized, operationsSuspended, currentCursor, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading") {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <Loading text="Verificando sesión..." />
      </div>
    );
  }

  if (status !== "authenticated") {
    return (
      <div className="site-width" style={{ paddingBlock: 28 }}>
        <div className="m02-glass-card" data-testid="mis-reservas-auth-required">
          <EmptyState title="Sesión requerida">
            <p style={{ margin: "0 0 12px" }}>
              Inicia sesión con tu cuenta de cliente para consultar tus reservas de gras confirmadas.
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
        <div className="m02-glass-card" data-testid="mis-reservas-forbidden">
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

  return (
    <div className="site-width" style={{ paddingBlock: 28, display: "grid", gap: 18, minWidth: 0 }} data-testid="mis-reservas-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Cliente</span>
          <h1 style={{ margin: "8px 0 4px", fontSize: "1.6rem" }}>Mis reservas</h1>
          <p className="m02-hint" style={{ margin: 0 }}>
            Tus reservas de canchas confirmadas{pageNumber > 1 ? ` · página ${pageNumber}` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={loading}
          >
            Actualizar vista
          </button>
        </div>
      </div>

      {loading && <Loading text="Cargando tus reservas..." />}

      {!loading && errorMsg && (
        <div className="m02-alert m02-alert-danger" role="alert" data-testid="mis-reservas-error">
          <p style={{ margin: "0 0 10px" }}>{errorMsg}</p>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {!loading && !errorMsg && reservas.length === 0 && (
        <div className="m02-glass-card" data-testid="mis-reservas-empty">
          <EmptyState title="Aún no tienes reservas de gras">
            <p style={{ margin: "0 0 12px" }}>
              Cuando cuentes con una reserva de cancha confirmada, aparecerá aquí con su horario y resumen financiero.
            </p>
            <a
              href="/establecimientos"
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/establecimientos");
              }}
            >
              Explorar canchas
            </a>
          </EmptyState>
        </div>
      )}

      {!loading && !errorMsg && reservas.length > 0 && (
        <div style={{ display: "grid", gap: 14, minWidth: 0 }} data-testid="mis-reservas-list">
          {reservas.map((r) => {
            const { fechaLabel, horarioLabel } = formatPeriodoReserva(r.inicioUso, r.finUso);
            const detailHref = detalleReservaGrasRoute(r.reservaId);
            const ident = r.identificacion ?? null;
            const est = ident?.establecimiento ?? null;
            const duracion = formatDuracionReserva(r.inicioUso, r.finUso);
            const abierta = ubicacionAbierta === r.reservaId;
            return (
              <article
                key={r.reservaId}
                className="m02-glass-card up-reserva-card"
                data-testid={`reserva-card-${r.reservaId}`}
              >
                <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <h2 style={{ margin: 0, fontSize: "1.12rem" }} data-testid="reserva-cancha">{nombreCanchaReserva(ident)}</h2>
                    <span className="m02-badge is-ok">Confirmada</span>
                  </div>
                  {est ? (
                    <div style={{ display: "grid", gap: 2, fontSize: ".92rem", minWidth: 0 }} data-testid="reserva-establecimiento">
                      <strong>{est.nombre}</strong>
                      <span className="m02-hint" style={{ overflowWrap: "anywhere" }}>
                        {est.direccion} · {localidadReserva(ident, formatoDistrito)}
                      </span>
                    </div>
                  ) : (
                    <span className="m02-hint">Datos del establecimiento no disponibles.</span>
                  )}
                  {ident?.recurso && !ident.recurso.activo && (
                    <span className="m02-hint">Esta cancha ya no está activa en el catálogo; tu reserva se conserva.</span>
                  )}
                  <div style={{ fontSize: ".95rem" }}>
                    <strong>{fechaLabel}</strong> · {horarioLabel}{duracion ? ` · ${duracion}` : ""}
                  </div>
                  <ReservaResumenFinanciero
                    totalCentimos={r.totalCentimos}
                    requeridoCentimos={r.requeridoCentimos}
                    opcion={r.opcion}
                    modalidadPago={r.modalidadPago}
                    resumenFinanciero={r.resumenFinanciero}
                    compact
                  />
                  <div className="m02-hint" style={{ fontSize: ".78rem" }} title={r.reservaId}>
                    Ref. {referenciaCortaReserva(r.reservaId)}
                  </div>
                  {abierta && <UbicacionReserva identificacion={ident} formatoDistrito={formatoDistrito} testId={`ubicacion-${r.reservaId}`} />}
                </div>

                <div className="up-reserva-card-actions">
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    aria-expanded={abierta}
                    data-testid={`ver-ubicacion-${r.reservaId}`}
                    onClick={() => setUbicacionAbierta(abierta ? null : r.reservaId)}
                  >
                    {abierta ? "Ocultar ubicación" : "Ver ubicación"}
                  </button>
                  <a
                    href={detailHref}
                    className="m02-btn m02-btn-primary"
                    data-testid={`ver-detalle-${r.reservaId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(detailHref);
                    }}
                  >
                    Ver detalle
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !errorMsg && (pageNumber > 1 || siguienteCursor !== null) && (
        <nav
          aria-label="Paginación de reservas"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
        >
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={pageNumber <= 1}
            data-testid="paginacion-anterior"
            onClick={() => setCursorHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))}
          >
            Anterior
          </button>
          <span className="m02-hint">Página {pageNumber}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={!siguienteCursor}
            data-testid="paginacion-siguiente"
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
