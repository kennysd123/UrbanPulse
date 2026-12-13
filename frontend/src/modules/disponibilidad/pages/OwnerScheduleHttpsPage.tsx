import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFecha, formatearHora } from "../../../shared/format/fechaHora";
import { ownerOccupationsHttpsRoute } from "../api/ocupaciones.https.api";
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
import {
  ConflictosCompromisosPanel,
  type ADM01DetalleConflictos,
} from "../../recursos";
import { loginRoute } from "../../usuarios";
import {
  availabilityEntryHttpsRoute,
  describeM04ApiError,
  getOwnerScheduleHttps,
  isUncertainM04Error,
  M04ScheduleConflictError,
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
import { IndividualCanchaScheduleSection } from "../components/IndividualCanchaScheduleSection";

function formatEstado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}

function defaultWeekForAbsent(): M04Dia[] {
  return ISO_DAY_LABELS.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [{ horaApertura: "07:00", horaCierre: "23:00", diaSiguiente: false }],
  }));
}

function siguienteDiaCivil(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Horas de atención de la semana como «día|hora desde la apertura del día» (0–47; el cruce de medianoche suma 24). */
function horasSemana(dias: readonly M04Dia[]): Set<string> {
  const horas = new Set<string>();
  for (const dia of dias) {
    for (const intervalo of dia.intervalos) {
      const inicio = Number(intervalo.horaApertura.slice(0, 2));
      const fin = Number(intervalo.horaCierre.slice(0, 2)) + (intervalo.diaSiguiente ? 24 : 0);
      for (let h = inicio; h < fin; h++) horas.add(`${dia.diaSemana}|${h}`);
    }
  }
  return horas;
}

/**
 * ADM01 (D-07): las horas que abre un cambio de horario no quedan cubiertas por la manifestación anterior del
 * propietario; se informa para que la renueve en «Configuración de canchas» antes de esperar reservas en ellas.
 */
function abreHorasNuevas(anterior: readonly M04Dia[], nuevo: readonly M04Dia[]): boolean {
  const previas = horasSemana(anterior);
  return [...horasSemana(nuevo)].some((hora) => !previas.has(hora));
}

/**
 * UX02 R3 (OBS-VP-02): fecha mínima de vigencia que acepta M04. Sin horario, desde hoy; con un horario registrado,
 * desde mañana y nunca antes de una programación futura ya registrada (regla vigente de `gestion-horario-m04`).
 */
function vigenciaMinima(horario: M04Horario | null, hoy: string): string {
  if (!horario || horario.estadoHorario !== "registrado") return hoy;
  const manana = siguienteDiaCivil(hoy);
  return horario.vigenteDesde > manana ? horario.vigenteDesde : manana;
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
  const [verAgenda, setVerAgenda] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const [conflictosHorario, setConflictosHorario] = useState<ADM01DetalleConflictos | null>(null);
  const [conflictReloadable, setConflictReloadable] = useState(false);
  const [uncertainState, setUncertainState] = useState<string>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadRef = useRef<AbortController | null>(null);
  const generalEditorRef = useRef<HTMLDivElement | null>(null);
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
    setConflictosHorario(null);
    setVerAgenda(false);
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
            setVigenteDesde(vigenciaMinima(schedData, todayLima));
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
    const baseFecha = vigenciaMinima(serverSchedule, todayLima);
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
    } else if (vigenteDesde < vigenciaMinima(serverSchedule, todayLima)) {
      const minima = vigenciaMinima(serverSchedule, todayLima);
      errs.unshift(serverSchedule?.estadoHorario === "registrado"
        ? `Los cambios de un horario ya registrado se aplican desde el ${formatearFecha(minima)} como pronto. Elige esa fecha o una posterior.`
        : `La fecha de inicio no puede ser anterior a hoy (${formatearFecha(todayLima)}).`);
    }
    return errs;
  }, [dias, vigenteDesde, todayLima, serverSchedule]);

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

  const ejecutarGuardadoHorario = async (vigenciaObjetivo: string) => {
    if (saving || operationsSuspended || !serverSchedule) return;
    const errs = validateWeeklySchedule(dias);
    if (!isValidIsoDate(vigenciaObjetivo) || vigenciaObjetivo < vigenciaMinima(serverSchedule, todayLima)) {
      return;
    }
    if (errs.length > 0) return;

    const revisionEsperada =
      serverSchedule.estadoHorario === "registrado" ? serverSchedule.revisionHorario : null;

    const guard = beginRequest();
    setSaving(true);
    setFeedback(undefined);
    setConflictosHorario(null);
    setVerAgenda(false);
    setConflictReloadable(false);
    setUncertainState(undefined);

    try {
      const res = await putOwnerScheduleHttps(establecimientoId, {
        revisionEsperada,
        vigenteDesde: vigenciaObjetivo,
        dias,
      });
      if (!guard.isCurrent()) return;
      setConfirmOpen(false);
      const updated = res.data;
      const horasNuevas =
        serverSchedule.estadoHorario === "registrado" &&
        updated.cambioAplicado &&
        abreHorasNuevas(serverSchedule.dias, updated.dias);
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
      setVigenteDesde(updated.vigenteDesde > siguienteDiaCivil(todayLima) ? updated.vigenteDesde : siguienteDiaCivil(todayLima));
      setFeedback({
        kind: "ok",
        text: updated.cambioAplicado
          ? `Horario semanal ${res.status === 201 ? "registrado" : "actualizado"}, vigente desde ${formatearFecha(updated.vigenteDesde)}.` +
            (horasNuevas
              ? " El cambio abre horas nuevas: renueva tu manifestación de compromisos externos en «Configuración de canchas» para que esas horas puedan reservarse."
              : "")
          : "El horario ya era igual al registrado; no hubo cambios.",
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
            setVigenteDesde(vigenciaMinima(latest, todayLima));
          }
          setUncertainState(
            "No pudimos confirmar el resultado de inmediato. Consultamos nuevamente tu horario y mostramos el estado actual registrado.",
          );
        } catch {
          if (!guard.isCurrent()) return;
          setUncertainState(
            "No pudimos confirmar el resultado. Vuelve a consultar el horario actual antes de intentar otro cambio.",
          );
        }
      } else {
        if (err instanceof ApiError && (err.code === "revision_desactualizada" || err.code === "configuracion_ya_registrada")) {
          setConflictReloadable(true);
        }
        if (err instanceof M04ScheduleConflictError && err.code === "horario_incompatible") {
          setConflictosHorario(
            err.detalleConflictos ?? {
              conflictos: [],
              totalConflictos: 0,
              hayMasConflictos: false,
            },
          );
          setVerAgenda(true);
        } else {
          setVerAgenda(false);
        }
        setFeedback({ kind: "error", text: describeM04ApiError(err) });
      }
    } finally {
      if (guard.isCurrent()) setSaving(false);
    }
  };

  const handleConfirmSave = async () => {
    if (validationErrors.length > 0) return;
    await ejecutarGuardadoHorario(vigenteDesde);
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
        <EmptyState title="Horario informativo de atención">
          <p style={{ margin: "0 0 12px" }}>
            Para establecimientos de {formatM02Categoria(establishment.categoria).toLowerCase()}, el horario semanal informativo de atención se gestiona desde la sección <strong>Horarios</strong> de la edición del establecimiento.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/editar?seccion=horarios`}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/editar?seccion=horarios`);
              }}
            >
              Configurar horario de atención
            </a>
            <a href={availabilityEntryHttpsRoute} className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate(availabilityEntryHttpsRoute); }}>
              Elegir otra cancha
            </a>
          </div>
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
            Disponibilidad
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
          <span className="m02-kpi-label">Horario vigente hoy</span>
          <strong style={{ fontSize: "1rem" }}>{serverSchedule.revisionVigente ? "Registrado" : "Sin horario vigente"}</strong>
        </div>
        <div className="m02-kpi-card">
          <span className="m02-kpi-label">Última programación registrada</span>
          <strong style={{ fontSize: "1rem" }}>
            {serverSchedule.estadoHorario === "ausente"
              ? "Horario ausente"
              : `${serverSchedule.estadoVigenciaUltima === "vigente" ? "Vigente" : "Programación futura"} desde ${formatearFecha(serverSchedule.vigenteDesde)}`}
          </strong>
        </div>
      </div>

      {establishment.estadoAdministrativo === "suspendido" && (
        <div className="m02-alert m02-alert-warn" role="status" data-testid="adm01-sched-suspension-banner">
          <div>
            <strong>Establecimiento suspendido temporalmente por la administración.</strong>{" "}
            Mientras dure la suspensión no aparece en el catálogo público; tus reservas confirmadas y tu agenda privada se mantienen.
            {establishment.motivoSuspension ? ` Motivo informado: «${establishment.motivoSuspension}».` : ""}
          </div>
        </div>
      )}

      {isRetired && (
        <div className="m02-alert m02-alert-warn" role="status">
          El establecimiento está <strong>retirado</strong>. Puedes consultar el horario semanal y los bloques
          configurados en modo solo lectura; la edición está deshabilitada.
        </div>
      )}

      {serverSchedule.estadoHorario === "ausente" && (
        <div className="m02-alert m02-alert-info" role="status">
          Este establecimiento aún no tiene horario semanal registrado. Puedes definir los 7 días y guardar la
          programación inicial.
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
          {verAgenda && feedback.kind === "error" && (
            <a
              href={ownerOccupationsHttpsRoute(establecimientoId)}
              className="m02-btn m02-btn-secondary"
              data-testid="horario-ver-agenda"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(ownerOccupationsHttpsRoute(establecimientoId));
              }}
            >
              Revisar horarios ocupados
            </a>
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

      {conflictosHorario && (
        <ConflictosCompromisosPanel
          titulo="Reservas u ocupaciones afectadas por el nuevo horario"
          explicacion="El horario propuesto dejaría fuera estos compromisos ya registrados. Tus cambios siguen en pantalla: puedes ajustar las horas, elegir otra fecha o aplicar desde la vigencia sugerida."
          detalle={conflictosHorario}
          modoVigencia="fecha"
          aplicando={saving}
          onConfirmarVigenciaSugerida={(fechaSugerida) => {
            setVigenteDesde(fechaSugerida);
            void ejecutarGuardadoHorario(fechaSugerida);
          }}
        />
      )}

      {/* Editor semanal de 7 días ISO */}
      <div ref={generalEditorRef} className="m02-glass-card" style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Horario general de atención (hora de Lima, formato 12 h AM/PM)</h2>
            <span className="m02-hint">
              Define cuándo abre el establecimiento. Debajo podrás ajustar horarios individuales por cancha. No genera disponibilidad ficticia ni garantiza reservas.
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
                Aplicar a días laborables
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() =>
                  setDias((prev) => {
                    const sab = prev.find((d) => d.diaSemana === 6);
                    if (!sab) return prev;
                    return prev.map((d) =>
                      d.diaSemana === 7
                        ? { ...d, intervalos: sab.intervalos.map((x) => ({ ...x })) }
                        : d,
                    );
                  })
                }
              >
                Aplicar al fin de semana
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() =>
                  setDias(
                    ISO_DAY_LABELS.map(({ dia }) => ({
                      diaSemana: dia,
                      intervalos: [
                        { horaApertura: "00:00", horaCierre: "12:00", diaSiguiente: false },
                        { horaApertura: "12:00", horaCierre: "00:00", diaSiguiente: true },
                      ],
                    })),
                  )
                }
              >
                Atención continua (24 h)
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={!isDirty}
                onClick={() => {
                  setConflictosHorario(null);
                  setFeedback(undefined);
                  if (serverSchedule.estadoHorario === "registrado") {
                    setDias(cloneWeek(serverSchedule.dias));
                    setVigenteDesde(vigenciaMinima(serverSchedule, todayLima));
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
                            <option key={h} value={h}>{formatearHora(h)}</option>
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
                            <option key={h} value={h}>{formatearHora(h)}</option>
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
                          <span>del día siguiente</span>
                        </label>
                        {it.diaSiguiente && (
                          <span className="m02-badge is-neutral">
                            {nombre} · {formatearHora(it.horaApertura)} – {formatearHora(it.horaCierre)} del día siguiente
                          </span>
                        )}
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
            ¿Desde qué fecha se aplicará este horario?
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <input
              id="sched-vigencia"
              type="date"
              className="m02-input"
              style={{ width: "auto" }}
              min={vigenciaMinima(serverSchedule, todayLima)}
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
              Último cambio registrado: rige desde {formatearFecha(serverSchedule.vigenteDesde)}.
              {serverSchedule.revisionVigente && serverSchedule.revisionVigente !== serverSchedule.revisionHorario
                ? " Hasta entonces se mantiene el horario anterior."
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

      {/* Horarios individuales y compartidos por cancha (Mandato §14 y §15) */}
      <IndividualCanchaScheduleSection
        establecimientoId={establecimientoId}
        serverSchedule={serverSchedule}
        generalDraftDias={dias}
        disabled={isRetired || operationsSuspended}
        isSessionActive={() => status === "authenticated" && isAuthorized && !operationsSuspended}
        onAuthError={handleAuthError}
        onScrollToGeneral={() => {
          generalEditorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

      {/* UI-P12C V2: Confirmación de programación */}
      <ConfirmModal open={confirmOpen} title={confirmModeTitle} onClose={() => !saving && setConfirmOpen(false)}>
        <p style={{ margin: 0 }}>
          <strong>Establecimiento:</strong> {establishment.nombrePublico}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Fecha de vigencia:</strong> {formatearFecha(vigenteDesde)} · Bloques de 1 hora · {openDaysCount}/7 días
          abiertos
        </p>
        <div style={{ maxHeight: 200, overflowY: "auto", fontSize: "0.88rem", color: "var(--m02-muted)", display: "grid", gap: 4 }}>
          {summarizeWeekLines(dias).map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
        <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
          Los cambios se aplicarán desde la fecha de vigencia seleccionada sin afectar las reservas anteriores. La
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
