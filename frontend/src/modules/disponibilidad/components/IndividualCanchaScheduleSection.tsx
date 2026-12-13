import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFecha, formatearHora } from "../../../shared/format/fechaHora";
import { ConfirmModal } from "../../establecimientos";
import {
  ConflictosCompromisosPanel,
  listOwnerResourcesHttps,
  type ADM01DetalleConflictos,
  type M03Recurso,
} from "../../recursos";
import {
  describeM04ApiError,
  isUncertainM04Error,
  M04ScheduleConflictError,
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
  calcularInterseccionHorarioRecurso,
  clasificarModoLimiteCancha,
  ejecutarColaCompartidaCanchas,
  guardarLimite,
  leerLimite,
  type ModoHorarioCanchaIndividual,
  type ResultadoOperacionCompartida,
  type Ux03LimiteHorario,
} from "../utils/ux03ScheduleAdapter";
import {
  cloneWeek,
  copyDayToWeekdays,
  createEmptyWeek,
  validateWeeklySchedule,
} from "../utils/weeklyScheduleValidator";

function defaultCustomWeek(generalSchedule: M04Horario | null): M04Dia[] {
  if (generalSchedule && generalSchedule.estadoHorario === "registrado") {
    const hasOpen = generalSchedule.dias.some((d) => d.intervalos.length > 0);
    if (hasOpen) return cloneWeek(generalSchedule.dias);
  }
  return ISO_DAY_LABELS.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }],
  }));
}

function continuous24hIntervals(): M04Dia["intervalos"] {
  // Mandato §9: dos intervalos adyacentes < 24 h (jamás 00:00–00:00).
  return [
    { horaApertura: "00:00", horaCierre: "12:00", diaSiguiente: false },
    { horaApertura: "12:00", horaCierre: "00:00", diaSiguiente: true },
  ];
}

export interface IndividualCanchaScheduleSectionProps {
  establecimientoId: string;
  serverSchedule: M04Horario;
  generalDraftDias: readonly M04Dia[];
  disabled?: boolean;
  isSessionActive: () => boolean;
  onAuthError: (err: unknown, isCurrent: () => boolean) => boolean;
  onScrollToGeneral: () => void;
}

export function IndividualCanchaScheduleSection({
  establecimientoId,
  serverSchedule,
  generalDraftDias,
  disabled = false,
  isSessionActive,
  onAuthError,
  onScrollToGeneral,
}: IndividualCanchaScheduleSectionProps) {
  const todayLima = useMemo(() => limaTodayIso(), []);
  const [canchas, setCanchas] = useState<M03Recurso[]>([]);
  const [selectedCanchaId, setSelectedCanchaId] = useState<string>("");
  const [limitesPorCancha, setLimitesPorCancha] = useState<Record<string, Ux03LimiteHorario>>({});
  const [loadingList, setLoadingList] = useState(true);
  const [loadingLimit, setLoadingLimit] = useState(false);

  const [modo, setModo] = useState<ModoHorarioCanchaIndividual>("heredar");
  const [diasRecurso, setDiasRecurso] = useState<M04Dia[]>(() => defaultCustomWeek(serverSchedule));
  const [vigenteDesde, setVigenteDesde] = useState<string>(todayLima);

  // Aplicación compartida opcional a otras canchas desde esta misma vista
  const [aplicarAVarias, setAplicarAVarias] = useState(false);
  const [loteIds, setLoteIds] = useState<string[]>([]);
  const [confirmarSustitucionLote, setConfirmarSustitucionLote] = useState(false);
  const [resultadosLote, setResultadosLote] = useState<ResultadoOperacionCompartida[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [conflictos, setConflictos] = useState<ADM01DetalleConflictos | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const genRef = useRef(0);

  const cargarCanchasYLimites = useCallback(async () => {
    const gen = ++genRef.current;
    setLoadingList(true);
    try {
      const list = await listOwnerResourcesHttps(establecimientoId, { limite: 50 });
      if (gen !== genRef.current) return;
      const items = list.recursos;
      setCanchas(items);

      const urlRec =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("recursoId") ?? ""
          : "";
      const initialId =
        items.find((r) => r.recursoId === urlRec)?.recursoId ?? items[0]?.recursoId ?? "";
      setSelectedCanchaId((prev) =>
        items.some((r) => r.recursoId === prev) ? prev : initialId,
      );

      if (serverSchedule.estadoHorario === "registrado" && items.length > 0) {
        const pares = await Promise.all(
          items.map(async (r) => {
            const lim = await leerLimite(establecimientoId, r.recursoId).catch(() => null);
            return [r.recursoId, lim] as const;
          }),
        );
        if (gen !== genRef.current) return;
        const map: Record<string, Ux03LimiteHorario> = {};
        for (const [id, lim] of pares) {
          if (lim) map[id] = lim;
        }
        setLimitesPorCancha(map);
      }
    } catch (err) {
      if (gen !== genRef.current) return;
      onAuthError(err, () => gen === genRef.current);
    } finally {
      if (gen === genRef.current) setLoadingList(false);
    }
  }, [establecimientoId, serverSchedule.estadoHorario, onAuthError]);

  useEffect(() => {
    void cargarCanchasYLimites();
  }, [cargarCanchasYLimites]);

  const sincronizarFormularioDesdeLimite = useCallback(
    (lim: Ux03LimiteHorario | undefined) => {
      if (!lim) {
        setModo("heredar");
        setDiasRecurso(defaultCustomWeek(serverSchedule));
        setVigenteDesde(todayLima);
        return;
      }
      const m = clasificarModoLimiteCancha(lim.dias);
      setModo(m);
      if (m === "personalizar" && lim.dias) {
        setDiasRecurso(cloneWeek(lim.dias));
      } else if (m === "cerrada") {
        setDiasRecurso(createEmptyWeek());
      } else {
        setDiasRecurso(defaultCustomWeek(serverSchedule));
      }
      setVigenteDesde(lim.vigenteDesde && lim.vigenteDesde >= todayLima ? lim.vigenteDesde : todayLima);
    },
    [serverSchedule, todayLima],
  );

  useEffect(() => {
    if (!selectedCanchaId) return;
    if (limitesPorCancha[selectedCanchaId]) {
      sincronizarFormularioDesdeLimite(limitesPorCancha[selectedCanchaId]);
      return;
    }
    if (serverSchedule.estadoHorario !== "registrado") return;

    let cancelled = false;
    setLoadingLimit(true);
    leerLimite(establecimientoId, selectedCanchaId)
      .then((lim) => {
        if (cancelled) return;
        setLimitesPorCancha((prev) => ({ ...prev, [selectedCanchaId]: lim }));
        sincronizarFormularioDesdeLimite(lim);
      })
      .catch(() => {
        if (!cancelled) sincronizarFormularioDesdeLimite(undefined);
      })
      .finally(() => {
        if (!cancelled) setLoadingLimit(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedCanchaId,
    establecimientoId,
    serverSchedule.estadoHorario,
    limitesPorCancha,
    sincronizarFormularioDesdeLimite,
  ]);

  const diasEfectivosParaGuardar: M04Dia[] | null = useMemo(() => {
    if (modo === "heredar") return null;
    if (modo === "cerrada") return createEmptyWeek();
    return diasRecurso;
  }, [modo, diasRecurso]);

  const semanaGeneralReferencia = useMemo(
    () =>
      serverSchedule.estadoHorario === "registrado"
        ? serverSchedule.dias
        : generalDraftDias,
    [serverSchedule, generalDraftDias],
  );

  const interseccion = useMemo(
    () =>
      modo === "personalizar"
        ? calcularInterseccionHorarioRecurso(semanaGeneralReferencia, diasRecurso)
        : { hayExcesoFueraDeGeneral: false, diasConExceso: [], porDia: [] },
    [modo, semanaGeneralReferencia, diasRecurso],
  );

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!isValidIsoDate(vigenteDesde)) {
      errs.push("Selecciona una fecha de vigencia válida (YYYY-MM-DD).");
    }
    if (modo === "personalizar") {
      errs.push(...validateWeeklySchedule(diasRecurso));
      if (!diasRecurso.some((d) => d.intervalos.length > 0)) {
        errs.push(
          "En «Personalizar horario» debes mantener al menos un día abierto. Si deseas cerrar la cancha toda la semana, elige la opción «Cancha cerrada».",
        );
      }
    }
    return errs;
  }, [vigenteDesde, modo, diasRecurso]);

  const updateDayRecurso = (dia: M04DiaSemana, updater: (prev: M04Dia) => M04Dia) => {
    setDiasRecurso((prev) => prev.map((d) => (d.diaSemana === dia ? updater(d) : d)));
  };

  const selectedCancha = canchas.find((c) => c.recursoId === selectedCanchaId) ?? null;

  const guardarIndividualOLote = async (vigenciaObjetivo: string) => {
    if (saving || disabled || serverSchedule.estadoHorario !== "registrado" || !selectedCancha) {
      return;
    }
    const revisionGeneralEsperada = String(serverSchedule.revisionHorario);
    setSaving(true);
    setConfirmOpen(false);
    setFeedback(undefined);
    setUncertainMsg(undefined);
    setConflictos(null);

    try {
      if (aplicarAVarias && loteIds.length > 0) {
        const objetivos = canchas.filter((c) => loteIds.includes(c.recursoId));
        const cola = await ejecutarColaCompartidaCanchas({
          autorizarSustitucionPersonalizadas: confirmarSustitucionLote,
          isSessionActive,
          onProgress: setResultadosLote,
          tareas: objetivos.map((c) => {
            const limActual = limitesPorCancha[c.recursoId];
            const teniaPersonalizacion =
              limActual !== undefined && clasificarModoLimiteCancha(limActual.dias) !== "heredar";
            return {
              recursoId: c.recursoId,
              recursoNombre: c.nombre,
              seccion: "horario",
              teniaPersonalizacion,
              ejecutarPut: async () => {
                const saved = await guardarLimite(establecimientoId, {
                  recursoId: c.recursoId,
                  revisionEsperada: limActual?.revisionHorario ?? null,
                  revisionGeneralEsperada: limActual?.revisionGeneral || revisionGeneralEsperada,
                  vigenteDesde: vigenciaObjetivo,
                  dias: diasEfectivosParaGuardar ? cloneWeek(diasEfectivosParaGuardar) : null,
                });
                setLimitesPorCancha((prev) => ({ ...prev, [c.recursoId]: saved.data }));
              },
            };
          }),
        });
        setResultadosLote(cola.resultados);
        const okCount = cola.resultados.filter((r) => r.estado === "guardado").length;
        setFeedback({
          kind: okCount === cola.resultados.length ? "ok" : "warn",
          text: `Aplicación compartida finalizada: ${okCount} de ${cola.resultados.length} canchas actualizadas.`,
        });
      } else {
        const limActual = limitesPorCancha[selectedCancha.recursoId];
        const res = await guardarLimite(establecimientoId, {
          recursoId: selectedCancha.recursoId,
          revisionEsperada: limActual?.revisionHorario ?? null,
          revisionGeneralEsperada: limActual?.revisionGeneral || revisionGeneralEsperada,
          vigenteDesde: vigenciaObjetivo,
          dias: diasEfectivosParaGuardar ? cloneWeek(diasEfectivosParaGuardar) : null,
        });
        setLimitesPorCancha((prev) => ({ ...prev, [selectedCancha.recursoId]: res.data }));
        sincronizarFormularioDesdeLimite(res.data);
        setFeedback({
          kind: "ok",
          text:
            modo === "heredar"
              ? `«${selectedCancha.nombre}» ahora utiliza el horario general del establecimiento.`
              : modo === "cerrada"
                ? `«${selectedCancha.nombre}» quedó configurada como cancha cerrada desde el ${formatearFecha(
                    res.data.vigenteDesde ?? vigenciaObjetivo,
                  )}.`
                : `Horario individual de «${selectedCancha.nombre}» guardado desde el ${formatearFecha(
                    res.data.vigenteDesde ?? vigenciaObjetivo,
                  )}.`,
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError(err, isSessionActive);
        return;
      }
      if (isUncertainM04Error(err)) {
        try {
          const fresh = await leerLimite(establecimientoId, selectedCancha.recursoId);
          setLimitesPorCancha((prev) => ({ ...prev, [selectedCancha.recursoId]: fresh }));
          sincronizarFormularioDesdeLimite(fresh);
          setUncertainMsg(
            "La respuesta fue incierta. Reconsultamos el horario de esta cancha en el servidor para mostrar su estado real antes de cualquier reintento.",
          );
        } catch {
          setUncertainMsg(
            "No pudimos confirmar el resultado por un problema temporal de red. Reconsulta antes de reintentar.",
          );
        }
      } else if (err instanceof M04ScheduleConflictError && err.code === "horario_incompatible") {
        setConflictos(
          err.detalleConflictos ?? {
            conflictos: [],
            totalConflictos: 0,
            hayMasConflictos: false,
          },
        );
        setFeedback({ kind: "error", text: describeM04ApiError(err) });
      } else {
        setFeedback({ kind: "error", text: describeM04ApiError(err) });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loadingList) {
    return (
      <section className="m02-glass-card">
        <p className="m02-hint" style={{ margin: 0 }}>
          Cargando horarios individuales por cancha…
        </p>
      </section>
    );
  }

  if (canchas.length === 0) {
    return (
      <section className="m02-glass-card" data-testid="ux03-individual-schedule-empty">
        <h2 style={{ margin: "0 0 6px", fontSize: "1.08rem" }}>Horarios individuales de canchas</h2>
        <p className="m02-hint" style={{ margin: 0 }}>
          Cuando registres tus canchas podrás personalizar el horario de cada una o dejar que hereden este horario general.
        </p>
      </section>
    );
  }

  if (serverSchedule.estadoHorario !== "registrado") {
    return (
      <section className="m02-glass-card" data-testid="ux03-individual-schedule-needs-general">
        <h2 style={{ margin: "0 0 6px", fontSize: "1.08rem" }}>Horarios individuales de canchas</h2>
        <p className="m02-hint" style={{ margin: 0 }}>
          Guarda primero el <strong>horario general de atención</strong> arriba. Luego podrás elegir si cada cancha utiliza el horario general, un horario propio o permanece cerrada.
        </p>
      </section>
    );
  }

  const loteConPersonalizadas = canchas.filter(
    (c) =>
      loteIds.includes(c.recursoId) &&
      limitesPorCancha[c.recursoId] &&
      clasificarModoLimiteCancha(limitesPorCancha[c.recursoId]!.dias) !== "heredar",
  );
  const hayInciertosLote = resultadosLote.some((r) => r.estado === "incierto");

  return (
    <section
      className="m02-glass-card"
      aria-labelledby="ux03-cancha-individual-sched-title"
      data-testid="ux03-individual-schedule-section"
      style={{ display: "grid", gap: 16 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <span className="m02-badge is-neutral">Por cancha · Autoridad de disponibilidad</span>
          <h2 id="ux03-cancha-individual-sched-title" style={{ margin: "6px 0 4px", fontSize: "1.12rem" }}>
            Horario individual y compartido por cancha
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Cada cancha hereda por defecto el horario general. Puedes restringir días u horas para una cancha específica o marcarla cerrada sin alterar las demás.
          </p>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
          <span>Cancha:</span>
          <select
            className="m02-select"
            value={selectedCanchaId}
            disabled={saving || loadingLimit}
            onChange={(e) => {
              setSelectedCanchaId(e.target.value);
              setFeedback(undefined);
              setConflictos(null);
            }}
            aria-label="Seleccionar cancha para configurar su horario"
            data-testid="ux03-cancha-schedule-selector"
          >
            {canchas.map((c) => {
              const lim = limitesPorCancha[c.recursoId];
              const m = lim ? clasificarModoLimiteCancha(lim.dias) : "heredar";
              const tag =
                m === "heredar"
                  ? "Horario general"
                  : m === "cerrada"
                    ? "Cerrada"
                    : "Personalizado";
              return (
                <option key={c.recursoId} value={c.recursoId}>
                  {c.nombre} ({tag})
                </option>
              );
            })}
          </select>
        </label>
      </div>

      {/* Selector de los 3 modos exigidos en Mandato §14 */}
      <div
        style={{
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
        }}
        role="radiogroup"
        aria-label="Modo de horario de la cancha"
      >
        {(
          [
            {
              id: "heredar" as const,
              titulo: "Utilizar horario general",
              desc: "Hereda automáticamente los días y horas del establecimiento.",
            },
            {
              id: "personalizar" as const,
              titulo: "Personalizar horario",
              desc: "Define días y horas propios para esta cancha dentro de la semana.",
            },
            {
              id: "cerrada" as const,
              titulo: "Cancha cerrada",
              desc: "Cierra temporalmente esta cancha los 7 días (distinto de heredar).",
            },
          ] as const
        ).map((opt) => (
          <label
            key={opt.id}
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: modo === opt.id ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
              background: modo === opt.id ? "#faf7ff" : "#ffffff",
              display: "grid",
              gap: 4,
              cursor: disabled || saving ? "default" : "pointer",
            }}
            data-testid={`ux03-cancha-mode-${opt.id}`}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
              <input
                type="radio"
                name="ux03-cancha-schedule-mode"
                checked={modo === opt.id}
                disabled={disabled || saving}
                onChange={() => {
                  setModo(opt.id);
                  if (opt.id === "personalizar" && !diasRecurso.some((d) => d.intervalos.length > 0)) {
                    setDiasRecurso(defaultCustomWeek(serverSchedule));
                  }
                }}
              />
              <span>{opt.titulo}</span>
            </span>
            <span className="m02-hint" style={{ fontSize: "0.82rem" }}>
              {opt.desc}
            </span>
          </label>
        ))}
      </div>

      {/* Advertencia clara cuando el propietario introduce horas fuera del horario general (sin recorte silencioso) */}
      {modo === "personalizar" && interseccion.hayExcesoFueraDeGeneral && (
        <div
          className="m02-alert m02-alert-warn"
          role="alert"
          data-testid="ux03-out-of-general-warning"
          style={{ display: "grid", gap: 8, margin: 0 }}
        >
          <strong>
            Algunas horas seleccionadas están fuera del horario general del establecimiento
          </strong>
          <span>
            No recortamos tus horas automáticamente, pero la disponibilidad efectiva de la cancha solo puede ofrecerse dentro del horario general vigente del establecimiento:
          </span>
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: "0.88rem" }}>
            {interseccion.diasConExceso.map((d) => (
              <li key={d.diaSemana}>
                <strong>{d.nombreDia}:</strong> Solicitado {d.resumenSolicitado} · Horario general{" "}
                {d.resumenGeneral} · <strong>Intervalo efectivo: {d.resumenInterseccionEfectiva}</strong>
              </li>
            ))}
          </ul>
          <div>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              onClick={onScrollToGeneral}
              data-testid="ux03-jump-to-general-schedule"
            >
              Ampliar horario general del establecimiento ↑
            </button>
          </div>
        </div>
      )}

      {/* Editor semanal de la cancha cuando está en modo Personalizar */}
      {modo === "personalizar" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              disabled={disabled || saving}
              onClick={() => setDiasRecurso((d) => copyDayToWeekdays(d, 1))}
            >
              Aplicar lunes a días laborables
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              disabled={disabled || saving}
              onClick={() => {
                const sab = diasRecurso.find((d) => d.diaSemana === 6);
                if (!sab) return;
                setDiasRecurso((prev) =>
                  prev.map((d) =>
                    d.diaSemana === 7 ? { ...d, intervalos: sab.intervalos.map((x) => ({ ...x })) } : d,
                  ),
                );
              }}
            >
              Copiar sábado al domingo
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              disabled={disabled || saving}
              onClick={() =>
                setDiasRecurso(
                  ISO_DAY_LABELS.map(({ dia }) => ({
                    diaSemana: dia,
                    intervalos: continuous24hIntervals(),
                  })),
                )
              }
            >
              Atención continua (24 h)
            </button>
          </div>

          {ISO_DAY_LABELS.map(({ dia, nombre }) => {
            const row = diasRecurso.find((d) => d.diaSemana === dia) ?? { diaSemana: dia, intervalos: [] };
            const abierto = row.intervalos.length > 0;
            return (
              <div
                key={dia}
                className="m02-card"
                style={{ padding: "10px 12px", display: "grid", gap: 8 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={abierto}
                      disabled={disabled || saving}
                      style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updateDayRecurso(dia, (prev) => ({
                          ...prev,
                          intervalos: checked
                            ? [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }]
                            : [],
                        }));
                      }}
                    />
                    <span>{nombre}</span>
                    <span className="m02-hint">{abierto ? "Abierto" : "Cerrado"}</span>
                  </label>

                  {abierto && !disabled && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary m02-btn-sm"
                      disabled={saving || row.intervalos.length >= 4}
                      onClick={() =>
                        updateDayRecurso(dia, (prev) => ({
                          ...prev,
                          intervalos: [
                            ...prev.intervalos,
                            { horaApertura: "18:00", horaCierre: "23:00", diaSiguiente: false },
                          ],
                        }))
                      }
                    >
                      + Tramo
                    </button>
                  )}
                </div>

                {abierto &&
                  row.intervalos.map((it, idx) => (
                    <div key={idx} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <select
                        aria-label={`Cancha ${nombre} tramo ${idx + 1} apertura`}
                        className="m02-select"
                        style={{ width: "auto" }}
                        disabled={disabled || saving}
                        value={it.horaApertura}
                        onChange={(e) =>
                          updateDayRecurso(dia, (prev) => ({
                            ...prev,
                            intervalos: prev.intervalos.map((r, i) =>
                              i === idx ? { ...r, horaApertura: e.target.value } : r,
                            ),
                          }))
                        }
                      >
                        {EXACT_HOURS_HH00.map((h) => (
                          <option key={h} value={h}>
                            {formatearHora(h)}
                          </option>
                        ))}
                      </select>
                      <span>–</span>
                      <select
                        aria-label={`Cancha ${nombre} tramo ${idx + 1} cierre`}
                        className="m02-select"
                        style={{ width: "auto" }}
                        disabled={disabled || saving}
                        value={it.horaCierre}
                        onChange={(e) =>
                          updateDayRecurso(dia, (prev) => ({
                            ...prev,
                            intervalos: prev.intervalos.map((r, i) =>
                              i === idx ? { ...r, horaCierre: e.target.value } : r,
                            ),
                          }))
                        }
                      >
                        {EXACT_HOURS_HH00.map((h) => (
                          <option key={h} value={h}>
                            {formatearHora(h)}
                          </option>
                        ))}
                      </select>
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.88rem" }}>
                        <input
                          type="checkbox"
                          checked={it.diaSiguiente}
                          disabled={disabled || saving}
                          onChange={(e) =>
                            updateDayRecurso(dia, (prev) => ({
                              ...prev,
                              intervalos: prev.intervalos.map((r, i) =>
                                i === idx ? { ...r, diaSiguiente: e.target.checked } : r,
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
                      {row.intervalos.length > 1 && !disabled && (
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary m02-btn-sm"
                          onClick={() =>
                            updateDayRecurso(dia, (prev) => ({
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
            );
          })}
        </div>
      )}

      {/* Vigencia y opción de aplicar en lote a varias canchas */}
      <div className="m02-card" style={{ padding: "12px 14px", display: "grid", gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <span>Vigencia desde:</span>
            <input
              type="date"
              className="m02-input"
              style={{ width: "auto" }}
              min={todayLima}
              value={vigenteDesde}
              disabled={disabled || saving}
              onChange={(e) => setVigenteDesde(e.target.value)}
            />
          </label>

          {canchas.length > 1 && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={aplicarAVarias}
                disabled={disabled || saving}
                style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                onChange={(e) => {
                  const on = e.target.checked;
                  setAplicarAVarias(on);
                  if (on && loteIds.length === 0) {
                    setLoteIds(canchas.map((c) => c.recursoId));
                  }
                }}
              />
              <span>Aplicar esta regla a varias canchas a la vez</span>
            </label>
          )}
        </div>

        {aplicarAVarias && canchas.length > 1 && (
          <div style={{ display: "grid", gap: 8, paddingTop: 6, borderTop: "1px solid var(--m02-glass-border)" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <strong style={{ fontSize: "0.88rem" }}>Selecciona canchas destino:</strong>
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={() => setLoteIds(canchas.map((c) => c.recursoId))}
              >
                Seleccionar todas
              </button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {canchas.map((c) => (
                <label key={c.recursoId} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.88rem" }}>
                  <input
                    type="checkbox"
                    checked={loteIds.includes(c.recursoId)}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setLoteIds((prev) =>
                        next ? [...prev, c.recursoId] : prev.filter((id) => id !== c.recursoId),
                      );
                    }}
                  />
                  <span>{c.nombre}</span>
                </label>
              ))}
            </div>
            {loteConPersonalizadas.length > 0 && (
              <label className="m02-alert m02-alert-warn" style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={confirmarSustitucionLote}
                  onChange={(e) => setConfirmarSustitucionLote(e.target.checked)}
                />
                <span>
                  Sustituir también los horarios personalizados existentes en:{" "}
                  {loteConPersonalizadas.map((c) => c.nombre).join(", ")}
                </span>
              </label>
            )}
          </div>
        )}
      </div>

      {validationErrors.length > 0 && (
        <div className="m02-alert m02-alert-error" role="alert">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {validationErrors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {feedback && (
        <div
          className={`m02-alert ${
            feedback.kind === "ok"
              ? "m02-alert-ok"
              : feedback.kind === "warn"
                ? "m02-alert-warn"
                : "m02-alert-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}

      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>{uncertainMsg}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary m02-btn-sm"
            onClick={() => void cargarCanchasYLimites()}
          >
            Reconsultar servidor
          </button>
        </div>
      )}

      {resultadosLote.length > 0 && (
        <div className="m02-card" style={{ padding: 12, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <strong>Resultado por cancha</strong>
            {hayInciertosLote && (
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={async () => {
                  await cargarCanchasYLimites();
                  setResultadosLote((prev) =>
                    prev.map((r) =>
                      r.estado === "incierto"
                        ? { ...r, estado: "fallido", detalle: "Reconciliado con el servidor." }
                        : r,
                    ),
                  );
                }}
              >
                Reconciliar estado actual
              </button>
            )}
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem" }}>
            {resultadosLote.map((r, i) => (
              <li key={`${r.recursoId}-${i}`}>
                <strong>{r.recursoNombre}:</strong> {r.estado} — {r.detalle}
              </li>
            ))}
          </ul>
        </div>
      )}

      {conflictos && (
        <ConflictosCompromisosPanel
          titulo="Reservas existentes afectadas en esta cancha"
          explicacion="Puedes elegir otra fecha o aplicar desde la fecha sugerida después de las reservas confirmadas."
          detalle={conflictos}
          modoVigencia="fecha"
          aplicando={saving}
          onConfirmarVigenciaSugerida={(sug) => {
            setVigenteDesde(sug);
            void guardarIndividualOLote(sug);
          }}
        />
      )}

      {!disabled && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={saving || hayInciertosLote || validationErrors.length > 0}
            onClick={() => setConfirmOpen(true)}
            data-testid="ux03-save-cancha-schedule-btn"
          >
            {saving
              ? "Guardando…"
              : aplicarAVarias
                ? `Guardar horario en ${loteIds.length} canchas`
                : `Guardar horario de ${selectedCancha?.nombre ?? "la cancha"}`}
          </button>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Confirmar horario de cancha"
        onClose={() => !saving && setConfirmOpen(false)}
      >
        <p style={{ margin: 0 }}>
          <strong>Destino:</strong>{" "}
          {aplicarAVarias
            ? canchas
                .filter((c) => loteIds.includes(c.recursoId))
                .map((c) => c.nombre)
                .join(", ")
            : selectedCancha?.nombre}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Modo seleccionado:</strong>{" "}
          {modo === "heredar"
            ? "Utilizar horario general del establecimiento"
            : modo === "cerrada"
              ? "Cancha cerrada toda la semana"
              : "Horario personalizado"}
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={saving}
            onClick={() => setConfirmOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={saving}
            onClick={() => void guardarIndividualOLote(vigenteDesde)}
          >
            {saving ? "Guardando…" : "Confirmar"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
