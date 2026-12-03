import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  ConfirmModal,
  formatM02Categoria,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  M02_ESTADOS,
  M02Icon,
  useIdentityIsolation,
  type M02EstadoPublicacion,
  type M02Propia,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  availabilityEntryHttpsRoute,
  describeM04ApiError,
  getOwnerScheduleHttps,
  isUncertainM04Error,
  ownerBlocksPreviewHttpsRoute,
  putOwnerScheduleHttps,
} from "../api/disponibilidad.https.api";
import {
  EXACT_HOURS_HH00,
  ISO_DAY_LABELS,
  isValidIsoDate,
  limaTodayIso,
  type M04Dia,
  type M04DiaSemana,
  type M04Horario,
} from "../types/disponibilidad.https";
import {
  cloneWeek,
  copyDayToAll,
  copyDayToWeekdays,
  createEmptyWeek,
  summarizeWeekLines,
  validateWeeklySchedule,
} from "../utils/weeklyScheduleValidator";

function formatEstado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}

function defaultWeekForAbsent(): M04Dia[] {
  return ISO_DAY_LABELS.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [{ horaApertura: "07:00", horaCierre: "23:00", diaSiguiente: false }],
  }));
}

export function OwnerScheduleHttpsPage({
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

  const [establishment, setEstablishment] = useState<M02Propia | null>(null);
  const [serverSchedule, setServerSchedule] = useState<M04Horario | null>(null);
  const [dias, setDias] = useState<M04Dia[]>(() => createEmptyWeek());
  const [vigenteDesde, setVigenteDesde] = useState<string>(() => limaTodayIso());
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const [conflictReloadable, setConflictReloadable] = useState(false);
  const [uncertainState, setUncertainState] = useState<string>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadRef = useRef<AbortController | null>(null);
  const todayLima = useMemo(() => limaTodayIso(), []);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      loadRef.current?.abort();
      setEstablishment(null);
      setServerSchedule(null);
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId)) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    loadRef.current?.abort();
    loadRef.current = ctrl;
    setLoading(true);
    setFeedback(undefined);
    setConflictReloadable(false);
    setUncertainState(undefined);
    setForbidden(false);
    setNotFound(false);

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, ctrl.signal),
      getOwnerScheduleHttps(establecimientoId, ctrl.signal).catch((err) => {
        if (err instanceof ApiError && err.code === "modalidad_incompatible") return null;
        throw err;
      }),
    ])
      .then(([estData, schedData]) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setEstablishment(estData);
        setServerSchedule(schedData);
        if (schedData) {
          if (schedData.estadoHorario === "registrado") {
            setDias(cloneWeek(schedData.dias));
            setVigenteDesde(schedData.vigenteDesde >= todayLima ? schedData.vigenteDesde : todayLima);
          } else {
            setDias(defaultWeekForAbsent());
            setVigenteDesde(todayLima);
          }
        }
      })
      .catch((err) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          return;
        }
        setFeedback({ kind: "error", text: describeM04ApiError(err) });
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [status, isAuthorized, operationsSuspended, identityKey, establecimientoId, reloadTick, todayLima, beginRequest, handleAuthError]);

  const baselineJson = useMemo(() => {
    if (!serverSchedule) return "";
    const baseDias = serverSchedule.estadoHorario === "registrado" ? serverSchedule.dias : defaultWeekForAbsent();
    const baseFecha =
      serverSchedule.estadoHorario === "registrado"
        ? serverSchedule.vigenteDesde >= todayLima
          ? serverSchedule.vigenteDesde
          : todayLima
        : todayLima;
    return JSON.stringify({ dias: baseDias, vigenteDesde: baseFecha });
  }, [serverSchedule, todayLima]);

  const isDirty = useMemo(() => {
    if (!serverSchedule) return false;
    return JSON.stringify({ dias, vigenteDesde }) !== baselineJson;
  }, [dias, vigenteDesde, baselineJson, serverSchedule]);

  const validationErrors = useMemo(() => {
    const errs = validateWeeklySchedule(dias);
    if (!isValidIsoDate(vigenteDesde)) {
      errs.unshift("La fecha de vigencia debe tener formato válido YYYY-MM-DD.");
    } else if (vigenteDesde < todayLima) {
      errs.unshift(`La fecha de vigencia (${vigenteDesde}) no puede ser anterior al día civil actual en Lima (${todayLima}).`);
    }
    return errs;
  }, [dias, vigenteDesde, todayLima]);

  const navigateSafely = (to: string) => {
    if (isDirty) {
      setLeaveTarget(to);
    } else {
      onNavigate(to);
    }
  };

  const updateDay = (dia: M04DiaSemana, updater: (prev: M04Dia) => M04Dia) => {
    setDias((prev) => prev.map((d) => (d.diaSemana === dia ? updater(d) : d)));
  };

  const handleConfirmSave = async () => {
    if (saving || operationsSuspended || !serverSchedule || validationErrors.length > 0) return;
    const revisionEsperada =
      serverSchedule.estadoHorario === "registrado" ? serverSchedule.revisionHorario : null;

    const guard = beginRequest();
    setSaving(true);
    setFeedback(undefined);
    setConflictReloadable(false);
    setUncertainState(undefined);

    try {
      const res = await putOwnerScheduleHttps(establecimientoId, {
        revisionEsperada,
        vigenteDesde,
        dias,
      });
      if (!guard.isCurrent()) return;
      setConfirmOpen(false);
      const updated = res.data;
      setServerSchedule({
        establecimientoId: updated.establecimientoId,
        referenciaTemporal: updated.referenciaTemporal,
        revisionVigente: updated.revisionVigente,
        estadoHorario: "registrado",
        estadoVigenciaUltima: updated.estadoVigenciaUltima,
        revisionHorario: updated.revisionHorario,
        vigenteDesde: updated.vigenteDesde,
        dias: updated.dias,
      });
      setDias(cloneWeek(updated.dias));
      setVigenteDesde(updated.vigenteDesde >= todayLima ? updated.vigenteDesde : todayLima);
      setFeedback({
        kind: "ok",
        text: updated.cambioAplicado
          ? `Programación semanal ${res.status === 201 ? "registrada inicialmente" : "actualizada"} (revisión ${updated.revisionHorario}, vigencia desde ${updated.vigenteDesde}).`
          : `El servidor confirmó que la programación ya coincidía con la revisión ${updated.revisionHorario} (sin cambios aplicados).`,
      });
    } catch (err) {
      if (!guard.isCurrent()) return;
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 401) {
        handleAuthError(err, guard.isCurrent);
        return;
      }
      if (isUncertainM04Error(err)) {
        try {
          const latest = await getOwnerScheduleHttps(establecimientoId);
          if (!guard.isCurrent()) return;
          setServerSchedule(latest);
          if (latest.estadoHorario === "registrado") {
            setDias(cloneWeek(latest.dias));
            setVigenteDesde(latest.vigenteDesde >= todayLima ? latest.vigenteDesde : todayLima);
          }
          setUncertainState(
            "La confirmación de guardado fue incierta. Reconsultamos el horario actual y mostramos el estado observado en el servidor (sin afirmar autoría automática de la petición interrumpida).",
          );
        } catch {
          if (!guard.isCurrent()) return;
          setUncertainState(
            "La confirmación de guardado fue incierta y no pudimos reconsultar el horario actual. No se emitieron reintentos automáticos.",
          );
        }
      } else {
        if (err instanceof ApiError && (err.code === "revision_desactualizada" || err.code === "configuracion_ya_registrada")) {
          setConflictReloadable(true);
        }
        setFeedback({ kind: "error", text: describeM04ApiError(err) });
      }
    } finally {
      if (guard.isCurrent()) setSaving(false);
    }
  };

  if (status === "loading" || loading) {
    return <Loading text="Cargando configuración semanal de horarios…" />;
  }

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>Inicia sesión con tu cuenta de propietario para gestionar horarios.</p>
          <a href={loginRoute} className="m02-btn m02-btn-primary" onClick={(e) => { e.preventDefault(); onNavigate(loginRoute); }}>
            Ir a iniciar sesión
          </a>
        </EmptyState>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Acceso restringido">
          <p style={{ margin: "0 0 12px" }}>No cuentas con permisos de propietario titular para esta operación.</p>
          <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
            Volver a disponibilidad
          </a>
        </EmptyState>
      </div>
    );
  }

  if (notFound || !establishment) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Establecimiento no disponible">
          <p style={{ margin: "0 0 12px" }}>No encontramos el establecimiento solicitado en tu titularidad.</p>
          <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
            Volver a disponibilidad
          </a>
        </EmptyState>
      </div>
    );
  }

  if (establishment.categoria !== "cancha" || !serverSchedule) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Modalidad no compatible con M04 R1">
          <p style={{ margin: "0 0 12px" }}>
            La programación semanal de 60 minutos está habilitada únicamente para establecimientos de categoría cancha.
          </p>
          <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
            Elegir otra cancha
          </a>
        </EmptyState>
      </div>
    );
  }

  const isRetired = establishment.estadoPublicacion === "retirado";
  const openDaysCount = dias.filter((d) => d.intervalos.length > 0).length;
  const confirmModeTitle =
    serverSchedule.estadoHorario === "ausente"
      ? "Confirmar alta inicial de horarios"
      : vigenteDesde > todayLima &&
          serverSchedule.estadoVigenciaUltima === "pendiente" &&
          vigenteDesde === serverSchedule.vigenteDesde
        ? "Confirmar corrección de programación futura"
        : "Confirmar nueva programación semanal";

  return (
    <section aria-labelledby="sched-title" style={{ display: "grid", gap: 18 }}>
      <div
        className="m02-hero-banner"
        style={{
          padding: "22px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          background: "linear-gradient(120deg, #5B21B6 0%, #7C3AED 55%, #A855F7 100%)",
        }}
      >
        <div style={{ display: "grid", gap: 6, maxWidth: 640, zIndex: 1 }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.04em", opacity: 0.9 }}>
            M04 · DISPONIBILIDAD · UI-P12A V2
          </span>
          <h1 id="sched-title" style={{ margin: 0, fontSize: "clamp(1.35rem, 2.5vw, 1.9rem)", fontWeight: 800 }}>
            Horarios de atención
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: "0.95rem" }}>
            {establishment.nombrePublico} · {formatM02Categoria(establishment.categoria)} ·{" "}
            {formatEstado(establishment.estadoPublicacion)}
          </p>
        </div>
        <img
          src={arcoImg}
          alt=""
          aria-hidden="true"
          style={{ height: 100, width: "auto", objectFit: "contain", opacity: 0.94, pointerEvents: "none" }}
        />
      </div>

      {/* KPIs de estado vigente y última programación registrada */}
      <div className="m02-kpi-grid">
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">Días con atención</span>
          <strong className="m02-kpi-value">{openDaysCount} / 7</strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">Duración fija de bloque</span>
          <strong className="m02-kpi-value">60 min</strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">Revisión vigente hoy</span>
          <strong style={{ fontSize: "1rem" }}>{serverSchedule.revisionVigente ?? "Sin revisión vigente"}</strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">Última programación registrada</span>
          <strong style={{ fontSize: "1rem" }}>
            {serverSchedule.estadoHorario === "ausente"
              ? "Horario ausente"
              : `${serverSchedule.estadoVigenciaUltima === "vigente" ? "Vigente" : "Programación futura"} (${serverSchedule.vigenteDesde})`}
          </strong>
          {serverSchedule.estadoHorario === "registrado" && (
            <span className="m02-hint">Revisión {serverSchedule.revisionHorario}</span>
          )}
        </div>
      </div>

      {isRetired && (
        <div className="m02-alert m02-alert-warn" role="status">
          El establecimiento está <strong>retirado</strong>. Puedes consultar el horario semanal y los bloques
          configurados en modo solo lectura; la edición está deshabilitada.
        </div>
      )}

      {serverSchedule.estadoHorario === "ausente" && (
        <div className="m02-alert m02-alert-info" role="status">
          Este establecimiento aún no tiene horario semanal registrado (estado <strong>ausente</strong>). Puedes definir
          los 7 días y guardar la programación inicial.
        </div>
      )}

      {feedback && (
        <div
          className={`m02-alert ${feedback.kind === "ok" ? "m02-alert-ok" : feedback.kind === "warn" ? "m02-alert-warn" : "m02-alert-error"}`}
          role={feedback.kind === "error" ? "alert" : "status"}
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
        >
          <span>{feedback.text}</span>
          {conflictReloadable && (
            <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
              Recargar horario actual
            </button>
          )}
        </div>
      )}

      {uncertainState && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>{uncertainState}</span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reconsultar horario
          </button>
        </div>
      )}

      {/* Editor semanal de 7 días ISO */}
      <div className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Horario semanal (America/Lima · horas exactas HH:00)</h2>
            <span className="m02-hint">
              UrbanPulse genera automáticamente bloques de 60 minutos desde este horario. No garantiza disponibilidad ni
              reservas.
            </span>
          </div>
          {!isRetired && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setDias((d) => copyDayToAll(d, 1))}
              >
                Copiar lunes a todos
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setDias((d) => copyDayToWeekdays(d, 1))}
              >
                Copiar a lunes–viernes
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={!isDirty}
                onClick={() => {
                  if (serverSchedule.estadoHorario === "registrado") {
                    setDias(cloneWeek(serverSchedule.dias));
                    setVigenteDesde(serverSchedule.vigenteDesde >= todayLima ? serverSchedule.vigenteDesde : todayLima);
                  } else {
                    setDias(defaultWeekForAbsent());
                    setVigenteDesde(todayLima);
                  }
                }}
              >
                Restablecer
              </button>
            </div>
          )}
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          {ISO_DAY_LABELS.map(({ dia, nombre }) => {
            const dayObj = dias.find((d) => d.diaSemana === dia) ?? { diaSemana: dia, intervalos: [] };
            const isOpen = dayObj.intervalos.length > 0;
            return (
              <div
                key={dia}
                className="m02-card"
                style={{ display: "grid", gap: 10, padding: "12px 14px" }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      disabled={isRetired || saving}
                      checked={isOpen}
                      style={{ width: 18, height: 18, accentColor: "#7C3AED" }}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updateDay(dia, (prev) => ({
                          ...prev,
                          intervalos: checked ? [{ horaApertura: "07:00", horaCierre: "23:00", diaSiguiente: false }] : [],
                        }));
                      }}
                    />
                    <span>{nombre}</span>
                    <span className="m02-hint">{isOpen ? "Abierto" : "Cerrado"}</span>
                  </label>

                  {isOpen && !isRetired && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary"
                      disabled={saving || dayObj.intervalos.length >= 24}
                      onClick={() =>
                        updateDay(dia, (prev) => ({
                          ...prev,
                          intervalos: [
                            ...prev.intervalos,
                            { horaApertura: "14:00", horaCierre: "22:00", diaSiguiente: false },
                          ],
                        }))
                      }
                    >
                      + Intervalo
                    </button>
                  )}
                </div>

                {isOpen && (
                  <div style={{ display: "grid", gap: 8 }}>
                    {dayObj.intervalos.map((it, idx) => (
                      <div key={idx} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <select
                          aria-label={`${nombre} intervalo ${idx + 1} apertura`}
                          className="m02-select"
                          style={{ width: "auto", minWidth: 105 }}
                          disabled={isRetired || saving}
                          value={it.horaApertura}
                          onChange={(e) =>
                            updateDay(dia, (prev) => ({
                              ...prev,
                              intervalos: prev.intervalos.map((row, i) =>
                                i === idx ? { ...row, horaApertura: e.target.value } : row,
                              ),
                            }))
                          }
                        >
                          {EXACT_HOURS_HH00.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                        <span>–</span>
                        <select
                          aria-label={`${nombre} intervalo ${idx + 1} cierre`}
                          className="m02-select"
                          style={{ width: "auto", minWidth: 105 }}
                          disabled={isRetired || saving}
                          value={it.horaCierre}
                          onChange={(e) =>
                            updateDay(dia, (prev) => ({
                              ...prev,
                              intervalos: prev.intervalos.map((row, i) =>
                                i === idx ? { ...row, horaCierre: e.target.value } : row,
                              ),
                            }))
                          }
                        >
                          {EXACT_HOURS_HH00.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.9rem" }}>
                          <input
                            type="checkbox"
                            disabled={isRetired || saving}
                            checked={it.diaSiguiente}
                            style={{ width: 16, height: 16, accentColor: "#7C3AED" }}
                            onChange={(e) =>
                              updateDay(dia, (prev) => ({
                                ...prev,
                                intervalos: prev.intervalos.map((row, i) =>
                                  i === idx ? { ...row, diaSiguiente: e.target.checked } : row,
                                ),
                              }))
                            }
                          />
                          <span>+1 día</span>
                        </label>
                        {!isRetired && dayObj.intervalos.length > 1 && (
                          <button
                            type="button"
                            className="m02-btn m02-btn-secondary"
                            aria-label={`Eliminar intervalo ${idx + 1} de ${nombre}`}
                            disabled={saving}
                            onClick={() =>
                              updateDay(dia, (prev) => ({
                                ...prev,
                                intervalos: prev.intervalos.filter((_, i) => i !== idx),
                              }))
                            }
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Vigencia civil America/Lima */}
        <div className="m02-card" style={{ display: "grid", gap: 10, padding: "14px 16px" }}>
          <label className="m02-label" htmlFor="sched-vigencia">
            ¿Desde cuándo se aplicará esta programación? (Fecha civil America/Lima)
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <input
              id="sched-vigencia"
              type="date"
              className="m02-input"
              style={{ width: "auto" }}
              min={todayLima}
              disabled={isRetired || saving}
              value={vigenteDesde}
              onChange={(e) => setVigenteDesde(e.target.value)}
            />
            <span className="m02-badge is-draft">
              {vigenteDesde > todayLima ? "Programación futura (pendiente)" : "Vigencia desde hoy"}
            </span>
          </div>
          {serverSchedule.estadoHorario === "registrado" && (
            <span className="m02-hint">
              Última revisión registrada: {serverSchedule.revisionHorario} desde {serverSchedule.vigenteDesde}.
              {serverSchedule.revisionVigente && serverSchedule.revisionVigente !== serverSchedule.revisionHorario
                ? ` Hoy rige la revisión ${serverSchedule.revisionVigente}.`
                : ""}
            </span>
          )}
        </div>

        {validationErrors.length > 0 && (
          <div className="m02-alert m02-alert-error" role="alert">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              onClick={() => navigateSafely(availabilityEntryHttpsRoute)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              onClick={() => navigateSafely(ownerBlocksPreviewHttpsRoute(establecimientoId))}
            >
              Consultar bloques
            </button>
          </div>

          {!isRetired && (
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={saving || operationsSuspended || validationErrors.length > 0}
              onClick={() => setConfirmOpen(true)}
            >
              <M02Icon kind="check" size={16} />
              <span>{saving ? "Guardando…" : "Guardar horario"}</span>
            </button>
          )}
        </div>
      </div>

      {/* UI-P12C V2: Confirmación de programación */}
      <ConfirmModal open={confirmOpen} title={confirmModeTitle} onClose={() => !saving && setConfirmOpen(false)}>
        <p style={{ margin: 0 }}>
          <strong>Establecimiento:</strong> {establishment.nombrePublico}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Fecha de vigencia:</strong> {vigenteDesde} (America/Lima) · Bloques de 60 min · {openDaysCount}/7 días
          abiertos
        </p>
        <div style={{ maxHeight: 200, overflowY: "auto", fontSize: "0.88rem", color: "var(--m02-muted)", display: "grid", gap: 4 }}>
          {summarizeWeekLines(dias).map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
        <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
          Los cambios se aplicarán según la fecha de vigencia seleccionada y la acreditación operativa vigente. La
          configuración de horarios no garantiza disponibilidad ni reservas.
        </div>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" disabled={saving} onClick={() => setConfirmOpen(false)}>
            Volver a editar
          </button>
          <button type="button" className="m02-btn m02-btn-primary" disabled={saving} onClick={() => void handleConfirmSave()}>
            {saving ? "Guardando…" : "Confirmar programación"}
          </button>
        </div>
      </ConfirmModal>

      {/* Cambios sin guardar */}
      <ConfirmModal open={leaveTarget !== null} title="Cambios sin guardar" onClose={() => setLeaveTarget(null)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Tienes modificaciones en la programación semanal sin guardar. ¿Deseas descartarlas y salir?
        </p>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setLeaveTarget(null)}>
            Permanecer aquí
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              const target = leaveTarget;
              setLeaveTarget(null);
              if (target) onNavigate(target);
            }}
          >
            Descartar cambios
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
