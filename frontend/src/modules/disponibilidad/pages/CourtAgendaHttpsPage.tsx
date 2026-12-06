import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  getPublicEstablishmentHttps,
  isValidEstablishmentId,
  type M02Ficha,
} from "../../establecimientos";
import {
  describeAgendaPublicaError,
  getPublicCourtAgendaHttps,
} from "../api/agendaPublica.https.api";
import { PublicAgendaBlocksGrid } from "../components/PublicAgendaBlocksGrid";
import { ComercialGrasSelectorPanel } from "../components/ComercialGrasSelectorPanel";
import {
  addCivilDaysIso,
  formatCivilDateLong,
  isValidGregorianDate,
  isValidResourceId,
  limaTodayIso,
  type AgendaGrasRespuesta,
} from "../types/agendaPublica.https";

type DateQueryState =
  | { valid: true; fecha: string; canonicalize: boolean }
  | { valid: false; raw: string };

function readFechaQuery(): DateQueryState {
  const params = new URLSearchParams(window.location.search);
  const all = params.getAll("fecha");
  if (all.length === 0) {
    return { valid: true, fecha: limaTodayIso(), canonicalize: true };
  }
  if (all.length > 1) {
    return { valid: false, raw: all.join(",") };
  }
  const val = all[0].trim();
  if (!val || !isValidGregorianDate(val)) {
    return { valid: false, raw: val };
  }
  return { valid: true, fecha: val, canonicalize: false };
}

export function CourtAgendaHttpsPage({
  establishmentId,
  resourceId,
  onNavigate,
}: {
  establishmentId: string;
  resourceId: string;
  onNavigate: (to: string) => void;
}) {
  const [dateState, setDateState] = useState<DateQueryState>(() => readFechaQuery());
  const [dateInput, setDateInput] = useState<string>(() => {
    const q = readFechaQuery();
    return q.valid ? q.fecha : "";
  });

  const [fichaLoading, setFichaLoading] = useState(true);
  const [fichaError, setFichaError] = useState<string | null>(null);
  const [fichaInaccessible, setFichaInaccessible] = useState(false);
  const [ficha, setFicha] = useState<M02Ficha | null>(null);
  const [fichaReloadTick, setFichaReloadTick] = useState(0);

  const [agendaLoading, setAgendaLoading] = useState(false);
  const [agendaError, setAgendaError] = useState<{
    kind: "not_found" | "bad_request" | "service_error" | "invalid_dto";
    title: string;
    detail: string;
  } | null>(null);
  const [agenda, setAgenda] = useState<AgendaGrasRespuesta | null>(null);
  const [agendaReloadTick, setAgendaReloadTick] = useState(0);

  const fichaGenRef = useRef(0);
  const agendaGenRef = useRef(0);
  const agendaAbortRef = useRef<AbortController | null>(null);

  const estUrl = `/establecimientos/${encodeURIComponent(establishmentId)}`;

  const syncUrlDate = useCallback(
    (nextFecha: string, replace = false) => {
      const target = `/establecimientos/${encodeURIComponent(establishmentId)}/recursos/${encodeURIComponent(resourceId)}?fecha=${encodeURIComponent(nextFecha)}`;
      if (replace) {
        window.history.replaceState(null, "", target);
      } else {
        window.history.pushState(null, "", target);
      }
      setDateState({ valid: true, fecha: nextFecha, canonicalize: false });
      setDateInput(nextFecha);
    },
    [establishmentId, resourceId],
  );

  // Sincroniza ?fecha= al montar (si falta) y ante navegación atrás/adelante
  useEffect(() => {
    const current = readFechaQuery();
    if (current.valid && current.canonicalize) {
      syncUrlDate(current.fecha, true);
    } else {
      setDateState(current);
      setDateInput(current.valid ? current.fecha : "");
    }
    const onPop = () => {
      const next = readFechaQuery();
      setDateState(next);
      setDateInput(next.valid ? next.fecha : "");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [establishmentId, resourceId, syncUrlDate]);

  // Cargar ficha pública del establecimiento y validar coherencia de contexto (OBS-M04-R2-F08)
  useEffect(() => {
    const gen = ++fichaGenRef.current;
    agendaAbortRef.current?.abort();
    agendaGenRef.current += 1;
    setAgenda(null);
    setAgendaError(null);

    if (!isValidEstablishmentId(establishmentId) || !isValidResourceId(resourceId)) {
      setFicha(null);
      setFichaLoading(false);
      setFichaInaccessible(true);
      setFichaError(null);
      return;
    }

    const ctrl = new AbortController();
    setFicha(null);
    setFichaLoading(true);
    setFichaInaccessible(false);
    setFichaError(null);

    getPublicEstablishmentHttps(establishmentId, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted || gen !== fichaGenRef.current) return;
        const est = res.establecimiento;
        if (est.establecimientoId !== establishmentId || est.categoria !== "cancha") {
          setFicha(null);
          setFichaInaccessible(true);
          setFichaLoading(false);
          return;
        }
        const match = est.recursos.find(
          (r) => r.recursoId === resourceId && r.modalidad === "gras_sintetico",
        );
        if (!match) {
          setFicha(null);
          setFichaInaccessible(true);
          setFichaLoading(false);
          return;
        }
        setFicha(est);
        setFichaLoading(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted || gen !== fichaGenRef.current) return;
        setFicha(null);
        setFichaLoading(false);
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setFichaInaccessible(true);
        } else {
          setFichaError("No se pudo cargar la información del establecimiento en este momento.");
        }
      });

    return () => ctrl.abort();
  }, [establishmentId, resourceId, fichaReloadTick]);

  const grassResources = useMemo(
    () => (ficha ? ficha.recursos.filter((r) => r.modalidad === "gras_sintetico") : []),
    [ficha],
  );

  const activeResource = useMemo(
    () => grassResources.find((r) => r.recursoId === resourceId) ?? null,
    [grassResources, resourceId],
  );

  // Consultar agenda pública (OBS-M04-R2-F05/F09/F10/F11/F12)
  useEffect(() => {
    agendaAbortRef.current?.abort();
    const gen = ++agendaGenRef.current;

    if (!ficha || !activeResource || !dateState.valid) {
      setAgenda(null);
      setAgendaError(null);
      setAgendaLoading(false);
      return;
    }

    const ctrl = new AbortController();
    agendaAbortRef.current = ctrl;
    setAgendaLoading(true);
    setAgenda(null);
    setAgendaError(null);

    getPublicCourtAgendaHttps(resourceId, dateState.fecha, ctrl.signal, establishmentId)
      .then((res) => {
        if (ctrl.signal.aborted || gen !== agendaGenRef.current) return;
        setAgenda(res);
        setAgendaLoading(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted || gen !== agendaGenRef.current) return;
        setAgenda(null);
        setAgendaLoading(false);
        setAgendaError(describeAgendaPublicaError(err));
      });

    return () => ctrl.abort();
  }, [ficha, activeResource, resourceId, establishmentId, dateState, agendaReloadTick]);

  const handleSelectCourt = (nextResourceId: string) => {
    if (!nextResourceId || nextResourceId === resourceId) return;
    const queryFecha = dateState.valid ? dateState.fecha : limaTodayIso();
    onNavigate(
      `/establecimientos/${encodeURIComponent(establishmentId)}/recursos/${encodeURIComponent(nextResourceId)}?fecha=${encodeURIComponent(queryFecha)}`,
    );
  };

  const handleDateChange = (nextVal: string) => {
    setDateInput(nextVal);
    if (isValidGregorianDate(nextVal)) {
      syncUrlDate(nextVal, false);
    } else {
      const target = `/establecimientos/${encodeURIComponent(establishmentId)}/recursos/${encodeURIComponent(resourceId)}?fecha=${encodeURIComponent(nextVal)}`;
      window.history.pushState(null, "", target);
      setDateState({ valid: false, raw: nextVal });
    }
  };

  const handleManualRefresh = () => {
    if (agendaLoading || !dateState.valid) return;
    setAgendaReloadTick((t) => t + 1);
  };

  if (fichaLoading) {
    return <Loading text="Cargando información de la cancha…" />;
  }

  if (fichaInaccessible) {
    return (
      <div className="m02-glass-card" data-testid="cancha-inaccesible">
        <EmptyState title="No encontramos esta cancha">
          <p style={{ margin: "0 0 12px" }}>
            La cancha solicitada no está disponible para consulta pública en este establecimiento.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <a
              href={estUrl}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(estUrl);
              }}
            >
              Volver al establecimiento
            </a>
            <a
              href="/establecimientos"
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/establecimientos");
              }}
            >
              Explorar catálogo
            </a>
          </div>
        </EmptyState>
      </div>
    );
  }

  if (fichaError || !ficha || !activeResource) {
    return (
      <div className="m02-alert m02-alert-error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span>{fichaError ?? "No se pudo cargar la cancha solicitada."}</span>
        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setFichaReloadTick((t) => t + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  const todayLima = limaTodayIso();

  return (
    <article aria-labelledby="agenda-page-title" style={{ display: "grid", gap: 16 }}>
      <nav aria-label="Migas de pan" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--m02-muted)" }}>
          <a
            href="/establecimientos"
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/establecimientos");
            }}
          >
            Catálogo
          </a>{" "}
          /{" "}
          <a
            href={estUrl}
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(estUrl);
            }}
          >
            {ficha.nombrePublico}
          </a>{" "}
          / <strong>{activeResource.nombre}</strong>
        </p>
        <a
          href={estUrl}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(estUrl);
          }}
        >
          ← Volver al establecimiento
        </a>
      </nav>

      <header className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
          <div>
            <span className="m02-badge is-neutral">Consulta pública · Gras sintético</span>
            <h1 id="agenda-page-title" className="m02-page-title" style={{ marginTop: 8 }}>
              Horarios de atención
            </h1>
            <p style={{ margin: "4px 0 0", color: "var(--m02-muted)" }}>
              {ficha.nombrePublico} · <strong>{activeResource.nombre}</strong>
            </p>
          </div>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={agendaLoading || !dateState.valid}
            onClick={handleManualRefresh}
          >
            {agendaLoading ? "Actualizando…" : "Actualizar horarios"}
          </button>
        </div>

        <div className="m02-form-grid" style={{ alignItems: "end" }}>
          <div>
            <label htmlFor="cancha-selector" className="m02-label">
              Cancha
            </label>
            <select
              id="cancha-selector"
              className="m02-input"
              value={resourceId}
              onChange={(e) => handleSelectCourt(e.target.value)}
            >
              {grassResources.map((r) => (
                <option key={r.recursoId} value={r.recursoId}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fecha-agenda-input" className="m02-label">
              Fecha de consulta (America/Lima)
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                id="fecha-agenda-input"
                type="date"
                className="m02-input"
                style={{ flex: "1 1 160px" }}
                value={dateInput}
                onChange={(e) => handleDateChange(e.target.value)}
              />
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={!dateState.valid}
                onClick={() => dateState.valid && syncUrlDate(addCivilDaysIso(dateState.fecha, -1), false)}
                aria-label="Día anterior"
              >
                ← Día ant.
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => syncUrlDate(todayLima, false)}
              >
                Hoy
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={!dateState.valid}
                onClick={() => dateState.valid && syncUrlDate(addCivilDaysIso(dateState.fecha, 1), false)}
                aria-label="Día siguiente"
              >
                Día sig. →
              </button>
            </div>
          </div>
        </div>

        {dateState.valid && (
          <p className="m02-hint" style={{ margin: 0 }}>
            Fecha seleccionada: <strong>{formatCivilDateLong(dateState.fecha)}</strong> ({dateState.fecha})
          </p>
        )}
      </header>

      {!dateState.valid ? (
        <div className="m02-glass-card" data-testid="fecha-invalida">
          <EmptyState title="Selecciona una fecha válida">
            <p style={{ margin: "0 0 12px" }}>
              La fecha ingresada ({dateState.raw || "vacía"}) no corresponde a una fecha civil válida.
            </p>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              onClick={() => syncUrlDate(todayLima, false)}
            >
              Consultar hoy
            </button>
          </EmptyState>
        </div>
      ) : agendaLoading ? (
        <div className="m02-glass-card" data-testid="agenda-cargando">
          <Loading text="Consultando horarios de la cancha…" />
        </div>
      ) : agendaError ? (
        <div className="m02-glass-card" data-testid={`agenda-error-${agendaError.kind}`} role="alert">
          <EmptyState title={agendaError.title}>
            <p style={{ margin: "0 0 12px" }}>{agendaError.detail}</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
              {agendaError.kind === "not_found" ? (
                <>
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    onClick={() => setFichaReloadTick((t) => t + 1)}
                  >
                    Recargar establecimiento
                  </button>
                  <a
                    href={estUrl}
                    className="m02-btn m02-btn-secondary"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(estUrl);
                    }}
                  >
                    Volver al establecimiento
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  onClick={handleManualRefresh}
                >
                  Reintentar
                </button>
              )}
            </div>
          </EmptyState>
        </div>
      ) : agenda ? (
        <>
          {agenda.estadoConfiguracion === "generada" && (
            <div
              className="m02-glass-card"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                background: "var(--lavender)",
                borderColor: "var(--brand)",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <strong style={{ color: "var(--brand-dark)" }}>Consulta precios y disponibilidad acreditada</strong>
                <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                  Arriba ves el horario referencial publicado; abajo puedes elegir tus bloques para ver el precio exacto y retener tu horario.
                </p>
              </div>
              <a href="#seleccion-comercial-gras" className="m02-btn m02-btn-primary">
                Elegir bloques y ver precio ↓
              </a>
            </div>
          )}
          <PublicAgendaBlocksGrid agenda={agenda} />
          <ComercialGrasSelectorPanel
            establishmentId={establishmentId}
            resourceId={resourceId}
            agenda={agenda}
            onNavigate={onNavigate}
          />
        </>
      ) : null}
    </article>
  );
}
