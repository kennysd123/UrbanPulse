import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFecha } from "../../../shared/format/fechaHora";
import { EmptyState, Loading } from "../../../shared/components/States";
import { getOwnerEstablishmentHttps, useIdentityIsolation } from "../../establecimientos";
import { listOwnerResourcesHttps } from "../../recursos";
import { loginRoute } from "../../usuarios";
import {
  formatPeriodoReserva,
  listEstablecimientoReservasGrasHttps,
  ownerReservasGrasEntryRoute,
  type EnfoqueReservaPropietario,
} from "../api/reservasGras.https.api";
import { ReservaResumenFinanciero } from "../components/ReservaResumenFinanciero";
import type { ReservaGrasPropietario } from "../types/reservasGras.https";
import {
  agruparReservasPorFechaUso,
  filtrarReservasPropietario,
  resolverParametrosServidorReservas,
  type FiltroEstadoFinanciero,
  type FiltroFechaModo,
} from "../utils/ownerReservasGrouping";

const PAGE_LIMIT = 20;

export function OwnerReservasGrasHttpsPage({
  establecimientoId,
  onNavigate,
  enfoque = null,
}: {
  establecimientoId: string;
  onNavigate: (to: string) => void;
  /** UX02 §8: Reserva elegida en la agenda; filtra por su fecha y su cancha y la resalta. */
  enfoque?: EnfoqueReservaPropietario | null;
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
  const [modoFecha, setModoFecha] = useState<FiltroFechaModo>(enfoque ? "fecha" : "todas");
  const [fechaEspecifica, setFechaEspecifica] = useState(enfoque?.fecha ?? "");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [filtroRecursoId, setFiltroRecursoId] = useState(enfoque?.recursoId ?? "");
  const resaltadaId = enfoque?.reservaId ?? null;
  const filaResaltada = useRef<HTMLElement | null>(null);
  const [filtroEstadoFinanciero, setFiltroEstadoFinanciero] = useState<FiltroEstadoFinanciero>("todos");

  const currentCursor = cursorHistory[cursorHistory.length - 1];
  const pageNumber = cursorHistory.length;
  const hayFiltrosActivos =
    modoFecha !== "todas" || Boolean(filtroRecursoId) || filtroEstadoFinanciero !== "todos";

  const paramsServidor = useMemo(
    () =>
      resolverParametrosServidorReservas({
        modoFecha,
        fechaEspecifica,
        desde,
        hasta,
        recursoId: filtroRecursoId,
      }),
    [modoFecha, fechaEspecifica, desde, hasta, filtroRecursoId],
  );

  // Reiniciar el cursor cuando cambian los filtros de servidor.
  useEffect(() => {
    setCursorHistory([undefined]);
  }, [paramsServidor.desde, paramsServidor.hasta, paramsServidor.recursoId]);

  const reservasFiltradas = useMemo(
    () =>
      filtrarReservasPropietario(reservas, {
        modoFecha,
        fechaEspecifica,
        desde,
        hasta,
        recursoId: filtroRecursoId,
        estadoFinanciero: filtroEstadoFinanciero,
      }),
    [reservas, modoFecha, fechaEspecifica, desde, hasta, filtroRecursoId, filtroEstadoFinanciero],
  );

  const gruposPorFecha = useMemo(() => agruparReservasPorFechaUso(reservasFiltradas), [reservasFiltradas]);
  const resaltadaVisible = Boolean(resaltadaId && reservasFiltradas.some((r) => r.reservaId === resaltadaId));

  // Lleva a la vista la Reserva elegida en la agenda una vez cargada.
  useEffect(() => {
    if (!loading && resaltadaVisible) filaResaltada.current?.scrollIntoView({ block: "center" });
  }, [loading, resaltadaVisible]);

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
    if (!paramsServidor.rangoValido) {
      setLoading(false);
      setErrorMsg(paramsServidor.motivoError ?? "Revisa el rango de fechas seleccionado.");
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    listEstablecimientoReservasGrasHttps(
      establecimientoId,
      {
        limite: PAGE_LIMIT,
        cursor: currentCursor,
        desde: paramsServidor.desde,
        hasta: paramsServidor.hasta,
        recursoId: paramsServidor.recursoId,
      },
      req.signal,
    )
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
        if (err instanceof ApiError && err.status === 400) {
          setErrorMsg("Los filtros seleccionados no son válidos (máximo 31 días y fecha inicial obligatoria).");
        } else if (err instanceof ApiError && err.status === 404) {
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
    paramsServidor,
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
          <div className="m02-eyebrow">Propietario · Reservas · página {pageNumber}</div>
          <h1 className="m02-page-title">{estNombre ?? "Reservas del establecimiento"}</h1>
          <p className="m02-page-subtitle">
            Reservas confirmadas agrupadas por fecha de uso y ordenadas por horario de inicio.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`);
            }}
          >
            Agenda operativa
          </a>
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

      {/* Los filtros permanecen visibles aunque un filtro no devuelva resultados, para poder cambiarlo o limpiarlo. */}
      {!errorMsg && (reservas.length > 0 || hayFiltrosActivos) && (
        <section className="m02-glass-card" style={{ display: "grid", gap: 12, minWidth: 0 }} aria-label="Filtros de reservas">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {(
              [
                ["todas", "Todas"],
                ["hoy", "Hoy"],
                ["manana", "Mañana"],
                ["fecha", "Fecha específica"],
                ["rango", "Rango de fechas"],
              ] as const
            ).map(([modo, label]) => (
              <button
                key={modo}
                type="button"
                className={modoFecha === modo ? "m02-btn m02-btn-primary" : "m02-btn m02-btn-secondary"}
                aria-pressed={modoFecha === modo}
                onClick={() => setModoFecha(modo)}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))" }}>
            {modoFecha === "fecha" && (
              <label style={{ display: "grid", gap: 4 }}>
                <span className="m02-hint">Fecha de uso</span>
                <input type="date" value={fechaEspecifica} onChange={(e) => setFechaEspecifica(e.target.value)} />
              </label>
            )}
            {modoFecha === "rango" && (
              <>
                <label style={{ display: "grid", gap: 4 }}>
                  <span className="m02-hint">Desde</span>
                  <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
                </label>
                <label style={{ display: "grid", gap: 4 }}>
                  <span className="m02-hint">Hasta</span>
                  <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
                </label>
              </>
            )}
            <label style={{ display: "grid", gap: 4 }}>
              <span className="m02-hint">Cancha</span>
              <select value={filtroRecursoId} onChange={(e) => setFiltroRecursoId(e.target.value)}>
                <option value="">Todas las canchas</option>
                {Array.from(resourceNames.entries()).map(([id, nombre]) => (
                  <option key={id} value={id}>
                    {nombre}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              <span className="m02-hint">Estado financiero</span>
              <select
                value={filtroEstadoFinanciero}
                onChange={(e) => setFiltroEstadoFinanciero(e.target.value as FiltroEstadoFinanciero)}
              >
                <option value="todos">Todos</option>
                <option value="pagado_total">Pago completo acreditado</option>
                <option value="con_saldo">Con saldo pendiente</option>
                <option value="no_verificable">Por verificar</option>
              </select>
            </label>
          </div>

          {hayFiltrosActivos && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="m02-hint">
                Mostrando {reservasFiltradas.length} de {reservas.length} reservas de esta página.
                {siguienteCursor ? " Existen más páginas sin cargar." : ""}
              </span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => {
                  setModoFecha("todas");
                  setFechaEspecifica("");
                  setDesde("");
                  setHasta("");
                  setFiltroRecursoId("");
                  setFiltroEstadoFinanciero("todos");
                }}
              >
                Limpiar filtros
              </button>
            </div>
          )}
        </section>
      )}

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
          {hayFiltrosActivos ? (
            <EmptyState title="Sin reservas para estos filtros">
              <p className="m02-muted" style={{ margin: 0 }}>
                No hay reservas confirmadas que coincidan con la fecha, la cancha o el estado seleccionados.
              </p>
            </EmptyState>
          ) : (
            <EmptyState title="Sin reservas registradas">
              <p className="m02-muted" style={{ margin: 0 }}>
                Este establecimiento aún no tiene reservas confirmadas para mostrar.
              </p>
            </EmptyState>
          )}
        </section>
      )}

      {!loading && !errorMsg && reservas.length > 0 && gruposPorFecha.length === 0 && (
        <section className="m02-glass-card" data-testid="owner-reservas-filter-empty">
          <EmptyState title="Sin coincidencias en esta página">
            <p className="m02-muted" style={{ margin: 0 }}>
              Ninguna reserva cargada coincide con los filtros aplicados.
              {siguienteCursor ? " Puedes cargar la siguiente página o limpiar los filtros." : ""}
            </p>
          </EmptyState>
        </section>
      )}

      {enfoque && !loading && !errorMsg && (
        <section
          className={`m02-alert ${resaltadaVisible ? "m02-alert-info" : "m02-alert-warn"}`}
          role="status"
          data-testid="owner-reservas-enfoque"
        >
          {resaltadaVisible
            ? `Reservas del ${formatearFecha(enfoque.fecha)} en ${resourceNames.get(enfoque.recursoId) ?? "la cancha seleccionada"}. La reserva elegida en la agenda aparece resaltada.`
            : "La reserva elegida en la agenda no aparece con estos filtros. Cambia o limpia los filtros para ver todas las reservas."}
        </section>
      )}

      {!loading && !errorMsg && gruposPorFecha.length > 0 && (
        <div style={{ display: "grid", gap: 16, minWidth: 0 }} data-testid="owner-reservas-list">
          {gruposPorFecha.map((grupo) => (
            <section
              key={grupo.fechaCivil}
              className="m02-glass-card"
              style={{ display: "grid", gap: 14, minWidth: 0 }}
              data-testid={`owner-reservas-grupo-${grupo.fechaCivil}`}
            >
              <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                <h2 style={{ margin: 0, fontSize: "1.08rem" }}>{grupo.titulo}</h2>
                <span className="m02-hint">
                  {grupo.reservas.length} {grupo.reservas.length === 1 ? "reserva" : "reservas"}
                </span>
              </header>
              {grupo.reservas.map((r) => {
                const { fechaLabel, horarioLabel } = formatPeriodoReserva(r.inicioUso, r.finUso);
                const recursoTitulo = resourceNames.get(r.recursoId) ?? "Reserva de cancha";
                const resaltada = r.reservaId === resaltadaId;
                return (
                  <article
                    key={r.reservaId}
                    ref={resaltada ? filaResaltada : undefined}
                    aria-current={resaltada ? "true" : undefined}
                    style={{
                      display: "grid",
                      gap: 12,
                      gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
                      paddingBottom: 14,
                      borderBottom: "1px solid var(--line)",
                      alignItems: "center",
                      minWidth: 0,
                      ...(resaltada
                        ? { outline: "2px solid var(--accent, #6d28d9)", outlineOffset: 6, borderRadius: 10, scrollMarginTop: 24 }
                        : {}),
                    }}
                    data-testid={`owner-reserva-row-${r.reservaId}`}
                  >
                    <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "1.02rem" }}>{recursoTitulo}</strong>
                        <span className="m02-badge is-ok">Confirmada</span>
                        {resaltada && (
                          <span className="m02-badge" data-testid="owner-reserva-resaltada">Elegida en la agenda</span>
                        )}
                      </div>
                      <div className="m02-hint">
                        <strong>{horarioLabel}</strong> · {fechaLabel}
                      </div>
                      <div className="m02-hint" style={{ overflowWrap: "anywhere" }}>
                        Ref. reserva: {r.reservaId}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div className="m02-hint">Cliente (referencia)</div>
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
          ))}
        </div>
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
