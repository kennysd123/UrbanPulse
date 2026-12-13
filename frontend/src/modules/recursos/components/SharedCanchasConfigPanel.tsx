import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatearHora } from "../../../shared/format/fechaHora";
import {
  centimosToSolesInput,
  ConfirmModal,
  formatAdelantoResumen,
  formatCentimosSoles,
  formatModalidadPagoLabel,
  porcentajeInputToPb,
  solesInputToCentimos,
  type AdelantoConfigGras,
  type FranjaTarifaGras,
  type ModalidadPagoGras,
} from "../../establecimientos";
import type { ConfiguracionComercialGras } from "../api/configuracionComercialGras.https.api";
import type { UX02CanchaEstado } from "../types/canchasUx02.https";
import type { M03Recurso } from "../types/recurso.https";
import { formatM03Tarifa } from "../types/recurso.https";
import {
  aplicarConfiguracionCompartidaCanchas,
  cargarEstadoActualCanchasParaCompartir,
  crearSemanaHorarioPorDefecto,
  DIAS_SEMANA_LABELS,
  formatearIntervaloLegible,
  guardarPoliticaBaseGrasUx03,
  HORAS_EXACTAS_24,
  leerHorarioGeneralEstablecimientoUx03,
  leerPoliticaBaseGrasUx03,
  type HorarioGeneralResumenDto,
  type LimiteHorarioCanchaDto,
  type PoliticaBaseGrasResumenDto,
  type ResultadoItemCompartidoCancha,
  type Ux03DiaSimple,
} from "../utils/ux03CanchasWizardUtils";

function defaultLimaDateAndHourPlus1h(): { fecha: string; fechaHoraMinuto: string } {
  const future = new Date(Date.now() + 65 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(future);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hh = get("hour") === "24" ? "00" : get("hour");
  const fecha = `${get("year")}-${get("month")}-${get("day")}`;
  return {
    fecha,
    fechaHoraMinuto: `${fecha}T${hh}:00:00`,
  };
}

export interface SharedCanchasConfigPanelProps {
  establecimientoId: string;
  canchas: ReadonlyArray<UX02CanchaEstado>;
  recursosInventario?: ReadonlyArray<M03Recurso>;
  preselectIds?: readonly string[];
  disabled?: boolean;
  onNavigate: (to: string) => void;
  onApplied?: () => void;
}

export function SharedCanchasConfigPanel({
  establecimientoId,
  canchas,
  recursosInventario = [],
  preselectIds,
  disabled = false,
  onNavigate,
  onApplied,
}: SharedCanchasConfigPanelProps) {
  const elegibles = useMemo(
    () => canchas.filter((c) => !c.fueraDeDistribucion),
    [canchas],
  );
  const inventarioMap = useMemo(() => {
    const m = new Map<string, M03Recurso>();
    for (const r of recursosInventario) m.set(r.recursoId, r);
    return m;
  }, [recursosInventario]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    preselectIds && preselectIds.length > 0
      ? [...preselectIds]
      : elegibles.map((c) => c.recursoId),
  );
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [applying, setApplying] = useState(false);
  const [horarioGeneral, setHorarioGeneral] = useState<HorarioGeneralResumenDto | null>(null);
  const [politicaBase, setPoliticaBase] = useState<PoliticaBaseGrasResumenDto | null>(null);
  const [snapshots, setSnapshots] = useState<
    Record<
      string,
      {
        limiteHorario: LimiteHorarioCanchaDto | null;
        configComercial: ConfiguracionComercialGras | null;
      }
    >
  >({});

  // Secciones a aplicar en lote
  const [incluirTarifas, setIncluirTarifas] = useState(true);
  const [modoTarifaLote, setModoTarifaLote] = useState<"personalizar_lote" | "usar_politica_base">(
    "personalizar_lote",
  );
  const [tarifaDiurnaSoles, setTarifaDiurnaSoles] = useState("60.00");
  const [tarifaNocturnaSoles, setTarifaNocturnaSoles] = useState("80.00");
  const [horaCambioNocturno, setHoraCambioNocturno] = useState("18:00");
  const [modalidadPagoLote, setModalidadPagoLote] = useState<ModalidadPagoGras>("eleccion");
  const [adelantoTipoLote, setAdelantoTipoLote] = useState<"fijo" | "porcentaje_pb">("fijo");
  const [adelantoValorLote, setAdelantoValorLote] = useState("30.00");

  const [incluirHorarios, setIncluirHorarios] = useState(false);
  const [modoHorarioLote, setModoHorarioLote] = useState<"usar_general" | "personalizar_lote">(
    "usar_general",
  );
  const [diasLote, setDiasLote] = useState<Ux03DiaSimple[]>(() =>
    crearSemanaHorarioPorDefecto("08:00", "22:00"),
  );

  const [confirmarSustitucion, setConfirmarSustitucion] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [validationError, setValidationError] = useState<string>();
  const [resultadosLote, setResultadosLote] = useState<ResultadoItemCompartidoCancha[]>([]);
  const [baseSavingMsg, setBaseSavingMsg] = useState<string>();
  const genRef = useRef(0);

  useEffect(() => {
    if (preselectIds && preselectIds.length > 0) {
      setSelectedIds([...preselectIds]);
      return;
    }
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => elegibles.some((c) => c.recursoId === id));
      return valid.length > 0 ? valid : elegibles.map((c) => c.recursoId);
    });
  }, [elegibles, preselectIds]);

  const cargarFuentes = useCallback(async (esReconciliacion = false) => {
    const gen = ++genRef.current;
    if (esReconciliacion) setReconciling(true);
    else setLoadingMeta(true);

    try {
      const [hGen, polBase, estadosCanchas] = await Promise.all([
        leerHorarioGeneralEstablecimientoUx03(establecimientoId).catch(() => null),
        leerPoliticaBaseGrasUx03(establecimientoId).catch(() => null),
        cargarEstadoActualCanchasParaCompartir(establecimientoId, elegibles),
      ]);
      if (gen !== genRef.current) return;
      setHorarioGeneral(hGen);
      setPoliticaBase(polBase);
      if (polBase?.registrada && polBase.franjas.length >= 2) {
        const diurna = polBase.franjas.find((f) => f.tipo === "diurna") ?? polBase.franjas[0]!;
        const nocturna = polBase.franjas.find((f) => f.tipo === "nocturna") ?? polBase.franjas[1]!;
        setTarifaDiurnaSoles(centimosToSolesInput(diurna.tarifaCentimos));
        setTarifaNocturnaSoles(centimosToSolesInput(nocturna.tarifaCentimos));
        setHoraCambioNocturno(nocturna.inicioHora);
      }
      const map: typeof snapshots = {};
      for (const row of estadosCanchas) {
        map[row.recursoId] = {
          limiteHorario: row.limiteHorario,
          configComercial: row.configComercial,
        };
      }
      setSnapshots(map);
      if (esReconciliacion) {
        // Tras reconciliar contra el backend, limpiamos la marca de bloqueo incierto permitiendo decidir con datos reales
        setResultadosLote((prev) =>
          prev.map((item) =>
            item.estado === "incierto"
              ? {
                  ...item,
                  estado: "fallido",
                  detalle: "Estado actual reconciliado con el servidor. Verifica si el cambio ya quedó aplicado o reinténtalo.",
                }
              : item,
          ),
        );
      }
    } finally {
      if (gen === genRef.current) {
        setLoadingMeta(false);
        setReconciling(false);
      }
    }
  }, [establecimientoId, elegibles]);

  useEffect(() => {
    void cargarFuentes(false);
  }, [cargarFuentes]);

  const seleccionadas = useMemo(
    () => elegibles.filter((c) => selectedIds.includes(c.recursoId)),
    [elegibles, selectedIds],
  );

  const canchasConPersonalizacion = useMemo(() => {
    return seleccionadas.filter((c) => {
      const snap = snapshots[c.recursoId];
      if (!snap) return false;
      const tieneHorarioPropio =
        incluirHorarios && snap.limiteHorario?.estadoLimite === "personalizado";
      const tieneTarifaPropia = incluirTarifas && snap.configComercial !== null;
      return tieneHorarioPropio || tieneTarifaPropia;
    });
  }, [seleccionadas, snapshots, incluirHorarios, incluirTarifas]);

  const hayInciertosSinReconciliar = resultadosLote.some((r) => r.estado === "incierto");
  const pendientesParaReintento = resultadosLote.filter(
    (r) => r.estado === "fallido" || r.estado === "conflicto",
  );

  const construirInputsValidados = (): {
    ok: true;
    franjas: FranjaTarifaGras[];
    adelanto: AdelantoConfigGras | null;
    tarifaCompartida?: {
      vigenteDesde: string;
      modalidadPago: ModalidadPagoGras | null;
      adelanto: AdelantoConfigGras | null;
      franjas: FranjaTarifaGras[] | null;
    };
    horarioCompartido?: {
      vigenteDesde: string;
      dias: Ux03DiaSimple[] | null;
    };
  } | { ok: false; error: string } => {
    if (!incluirTarifas && !incluirHorarios) {
      return { ok: false, error: "Marca al menos horarios o precios comerciales para aplicar a las canchas elegidas." };
    }
    if (seleccionadas.length === 0) {
      return { ok: false, error: "Selecciona al menos una cancha." };
    }

    const { fecha, fechaHoraMinuto } = defaultLimaDateAndHourPlus1h();
    let franjas: FranjaTarifaGras[] = [];
    let adelanto: AdelantoConfigGras | null = null;
    let tarifaCompartida:
      | {
          vigenteDesde: string;
          modalidadPago: ModalidadPagoGras | null;
          adelanto: AdelantoConfigGras | null;
          franjas: FranjaTarifaGras[] | null;
        }
      | undefined;

    if (incluirTarifas) {
      const diurnaCts = solesInputToCentimos(tarifaDiurnaSoles);
      const nocturnaCts = solesInputToCentimos(tarifaNocturnaSoles);
      if (diurnaCts === null || diurnaCts <= 0 || nocturnaCts === null || nocturnaCts <= 0) {
        return {
          ok: false,
          error: "Ingresa precios comerciales válidos mayores a S/ 0.00 en soles (S/) (por ejemplo, 60.00).",
        };
      }
      franjas = [
        {
          tipo: "diurna",
          inicioHora: "06:00",
          finHora: horaCambioNocturno,
          cruceMedianoche: false,
          tarifaCentimos: diurnaCts,
        },
        {
          tipo: "nocturna",
          inicioHora: horaCambioNocturno,
          finHora: "06:00",
          cruceMedianoche: true,
          tarifaCentimos: nocturnaCts,
        },
      ];

      if (modalidadPagoLote !== "total") {
        const parsedAdelanto =
          adelantoTipoLote === "fijo"
            ? solesInputToCentimos(adelantoValorLote)
            : porcentajeInputToPb(adelantoValorLote);
        if (parsedAdelanto === null || parsedAdelanto <= 0) {
          return {
            ok: false,
            error:
              adelantoTipoLote === "fijo"
                ? "Ingresa un adelanto válido en soles (ej. 30.00)."
                : "Ingresa un porcentaje de adelanto válido entre 0.01 y 100.",
          };
        }
        adelanto = { tipo: adelantoTipoLote, valor: parsedAdelanto };
      }

      tarifaCompartida =
        modoTarifaLote === "usar_politica_base"
          ? {
              vigenteDesde: fechaHoraMinuto,
              modalidadPago: null,
              adelanto: null,
              franjas: null,
            }
          : {
              vigenteDesde: fechaHoraMinuto,
              modalidadPago: modalidadPagoLote,
              adelanto,
              franjas,
            };
    }

    let horarioCompartido:
      | {
          vigenteDesde: string;
          dias: Ux03DiaSimple[] | null;
        }
      | undefined;

    if (incluirHorarios) {
      horarioCompartido = {
        vigenteDesde: fecha,
        dias: modoHorarioLote === "usar_general" ? null : diasLote,
      };
    }

    return {
      ok: true,
      franjas,
      adelanto,
      tarifaCompartida,
      horarioCompartido,
    };
  };

  const ejecutarAplicacion = async (soloIdsPendientes?: ReadonlySet<string>) => {
    const validado = construirInputsValidados();
    if (!validado.ok) {
      setValidationError(validado.error);
      return;
    }
    setValidationError(undefined);
    setConfirmModalOpen(false);
    setBaseSavingMsg(undefined);
    setApplying(true);

    try {
      // Si el establecimiento aún no tiene política comercial base y se pidió aplicar tarifas,
      // registramos primero la política base en PEN para evitar un bloqueo 409 `politica_no_registrada`.
      if (incluirTarifas && (!politicaBase || !politicaBase.registrada)) {
        const { fechaHoraMinuto } = defaultLimaDateAndHourPlus1h();
        await guardarPoliticaBaseGrasUx03(establecimientoId, {
          revisionEsperada: politicaBase?.revision ?? null,
          vigenteDesde: fechaHoraMinuto,
          modalidadPago: modalidadPagoLote,
          adelanto: validado.adelanto,
          franjas: validado.franjas,
        });
        setBaseSavingMsg("Se registró la tarifa base del establecimiento en soles (S/).");
      }

      const objetivo = soloIdsPendientes
        ? seleccionadas.filter((c) => soloIdsPendientes.has(c.recursoId))
        : seleccionadas;

      const lote = await aplicarConfiguracionCompartidaCanchas({
        establecimientoId,
        revisionGeneralHorario: horarioGeneral?.revisionHorario ?? "",
        canchasSeleccionadas: objetivo.map((c) => ({
          recursoId: c.recursoId,
          nombre: c.nombre,
          tieneHorarioPersonalizado:
            snapshots[c.recursoId]?.limiteHorario?.estadoLimite === "personalizado",
          revisionLimite: snapshots[c.recursoId]?.limiteHorario?.revisionLimite ?? null,
          revisionGeneralCancha: snapshots[c.recursoId]?.limiteHorario?.revisionGeneral ?? "",
          configComercialActual: snapshots[c.recursoId]?.configComercial ?? null,
        })),
        confirmarSustitucionPersonalizadas: confirmarSustitucion,
        horarioCompartido: validado.horarioCompartido,
        tarifaCompartida: validado.tarifaCompartida,
      });

      setResultadosLote((prev) => {
        if (!soloIdsPendientes) return lote;
        // Conservamos intactas las escrituras que ya habían sido exitosas y actualizamos solo las reintentadas
        const conservados = prev.filter(
          (item) =>
            item.estado === "guardado" ||
            !lote.some((n) => n.recursoId === item.recursoId && n.seccion === item.seccion),
        );
        return [...conservados, ...lote];
      });

      await cargarFuentes(false);
      onApplied?.();
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : "No pudimos completar el guardado inicial de la política base.",
      );
    } finally {
      setApplying(false);
    }
  };

  if (elegibles.length === 0) {
    return (
      <div className="m02-alert m02-alert-info" role="status">
        Registra primero tus canchas en el paso anterior para configurar sus horarios y precios en conjunto.
      </div>
    );
  }

  const allSelected = seleccionadas.length === elegibles.length;

  return (
    <section
      className="m02-glass-card"
      aria-labelledby="ux03-shared-canchas-title"
      data-testid="ux03-shared-canchas-panel"
      style={{ display: "grid", gap: 16 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <span className="m02-badge is-neutral">Configuración compartida · Soles (S/)</span>
          <h3 id="ux03-shared-canchas-title" style={{ margin: 0, fontSize: "1.14rem" }}>
            Aplicar horarios y precios de reserva a varias canchas
          </h3>
          <p className="m02-hint" style={{ margin: 0 }}>
            Selecciona una, varias o todas tus canchas para aplicar tarifas comerciales efectivas en soles (S/) o reglas de horario sin repetir formularios.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="m02-btn m02-btn-secondary m02-btn-sm"
            disabled={disabled || applying}
            onClick={() => setSelectedIds(elegibles.map((c) => c.recursoId))}
            data-testid="ux03-shared-select-all"
          >
            Seleccionar todas ({elegibles.length})
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              disabled={disabled || applying}
              onClick={() => setSelectedIds([])}
            >
              Limpiar selección
            </button>
          )}
        </div>
      </div>

      {/* Diferenciación explícita entre precios comerciales de reserva y tarifas referenciales (Mandato §15) */}
      <div
        className="m02-alert m02-alert-info"
        role="note"
        data-testid="ux03-distincion-precios-pen"
        style={{ margin: 0, display: "grid", gap: 4 }}
      >
        <strong>Diferencia entre precios de reserva y tarifa referencial en soles (S/):</strong>
        <span>
          Los <strong>precios comerciales por franja</strong> que configures aquí son los importes reales en soles (S/) con los que se calculan las reservas y adelantos. La <em>tarifa referencial</em> de la ficha descriptiva es únicamente informativa y nunca sustituye el precio efectivo de reserva.
        </span>
      </div>

      {/* Selección de canchas con detección de configuraciones personalizadas */}
      <div style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <strong style={{ fontSize: "0.95rem" }}>
            1. Elige las canchas ({seleccionadas.length} de {elegibles.length} seleccionadas{allSelected ? " · Todas" : ""})
          </strong>
          {loadingMeta && <span className="m02-hint">Consultando configuraciones actuales…</span>}
        </div>

        <div
          style={{
            display: "grid",
            gap: 10,
            gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))",
          }}
        >
          {elegibles.map((c) => {
            const checked = selectedIds.includes(c.recursoId);
            const snap = snapshots[c.recursoId];
            const inv = inventarioMap.get(c.recursoId);
            const tieneHorarioPropio = snap?.limiteHorario?.estadoLimite === "personalizado";
            const tieneTarifaPropia = snap?.configComercial !== null && snap?.configComercial !== undefined;

            return (
              <label
                key={c.recursoId}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: checked ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
                  background: checked ? "#faf7ff" : "#ffffff",
                  display: "grid",
                  gap: 6,
                  cursor: disabled || applying ? "default" : "pointer",
                }}
                data-testid={`ux03-shared-cancha-${c.recursoId}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled || applying}
                      style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setSelectedIds((prev) =>
                          next ? [...prev, c.recursoId] : prev.filter((id) => id !== c.recursoId),
                        );
                      }}
                    />
                    <span>{c.nombre}</span>
                  </span>
                  <span className={`cf01-badge ${c.activo ? "is-ok" : "is-warn"}`}>
                    {c.activo ? "Activa" : "Inactiva"}
                  </span>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: "0.8rem" }}>
                  <span className={`m02-badge ${tieneHorarioPropio ? "is-review" : "is-neutral"}`}>
                    {tieneHorarioPropio ? "Horario personalizado" : "Horario general"}
                  </span>
                  <span className={`m02-badge ${tieneTarifaPropia ? "is-review" : "is-neutral"}`}>
                    {tieneTarifaPropia ? "Precio comercial propio" : "Precio base"}
                  </span>
                </div>

                {inv?.tarifaReferencial && (
                  <span className="m02-hint" style={{ fontSize: "0.78rem" }}>
                    Referencial informativa: {formatM03Tarifa(inv.tarifaReferencial)} (no afecta el cobro real)
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* Configuración a compartir */}
      <div
        style={{
          display: "grid",
          gap: 14,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(290px, 100%), 1fr))",
        }}
      >
        {/* Bloque Precios comerciales en PEN */}
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid var(--m02-glass-border)",
            background: "#ffffff",
            display: "grid",
            gap: 10,
            alignContent: "start",
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={incluirTarifas}
              disabled={disabled || applying}
              style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
              onChange={(e) => setIncluirTarifas(e.target.checked)}
            />
            <span>2A. Aplicar precios comerciales de reserva en soles (S/)</span>
          </label>

          {politicaBase?.registrada && (
            <div className="m02-hint" style={{ padding: "8px 10px", borderRadius: 8, background: "#f5f3ff" }}>
              <strong>Política base actual:</strong> {formatModalidadPagoLabel(politicaBase.modalidadPago)} ·{" "}
              {formatAdelantoResumen(politicaBase.adelanto)} ·{" "}
              {politicaBase.franjas
                .map((f) => `${f.tipo} ${formatCentimosSoles(f.tarifaCentimos)}`)
                .join(" / ")}
            </div>
          )}

          {incluirTarifas && (
            <div style={{ display: "grid", gap: 10 }}>
              {politicaBase?.registrada && (
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "0.88rem" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="radio"
                      name="ux03-modo-tarifa-lote"
                      checked={modoTarifaLote === "personalizar_lote"}
                      onChange={() => setModoTarifaLote("personalizar_lote")}
                    />
                    <span>Definir precios para la selección</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="radio"
                      name="ux03-modo-tarifa-lote"
                      checked={modoTarifaLote === "usar_politica_base"}
                      onChange={() => setModoTarifaLote("usar_politica_base")}
                    />
                    <span>Volver a heredar precios base</span>
                  </label>
                </div>
              )}

              {modoTarifaLote === "personalizar_lote" && (
                <>
                  <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 1fr" }}>
                    <label className="m02-field">
                      <span className="m02-label">Precio diurno por hora (S/)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        className="m02-input"
                        value={tarifaDiurnaSoles}
                        disabled={disabled || applying}
                        onChange={(e) => setTarifaDiurnaSoles(e.target.value)}
                        aria-label="Precio diurno por hora en soles"
                      />
                    </label>
                    <label className="m02-field">
                      <span className="m02-label">Precio nocturno por hora (S/)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        className="m02-input"
                        value={tarifaNocturnaSoles}
                        disabled={disabled || applying}
                        onChange={(e) => setTarifaNocturnaSoles(e.target.value)}
                        aria-label="Precio nocturno por hora en soles"
                      />
                    </label>
                  </div>

                  <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 1fr" }}>
                    <label className="m02-field">
                      <span className="m02-label">Inicio de tarifa nocturna</span>
                      <select
                        className="m02-select"
                        value={horaCambioNocturno}
                        disabled={disabled || applying}
                        onChange={(e) => setHoraCambioNocturno(e.target.value)}
                      >
                        {["17:00", "18:00", "19:00", "20:00"].map((h) => (
                          <option key={h} value={h}>
                            {formatearHora(h)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="m02-field">
                      <span className="m02-label">Modalidad al reservar</span>
                      <select
                        className="m02-select"
                        value={modalidadPagoLote}
                        disabled={disabled || applying}
                        onChange={(e) => setModalidadPagoLote(e.target.value as ModalidadPagoGras)}
                      >
                        <option value="eleccion">Cliente elige adelanto o total</option>
                        <option value="adelanto">Solo adelanto configurado</option>
                        <option value="total">Solo pago completo</option>
                      </select>
                    </label>
                  </div>

                  {modalidadPagoLote !== "total" && (
                    <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 1fr" }}>
                      <label className="m02-field">
                        <span className="m02-label">Tipo de adelanto</span>
                        <select
                          className="m02-select"
                          value={adelantoTipoLote}
                          disabled={disabled || applying}
                          onChange={(e) => {
                            const t = e.target.value as "fijo" | "porcentaje_pb";
                            setAdelantoTipoLote(t);
                            setAdelantoValorLote(t === "fijo" ? "30.00" : "50");
                          }}
                        >
                          <option value="fijo">Importe fijo (S/)</option>
                          <option value="porcentaje_pb">Porcentaje (%)</option>
                        </select>
                      </label>
                      <label className="m02-field">
                        <span className="m02-label">
                          {adelantoTipoLote === "fijo" ? "Adelanto en soles (S/)" : "Adelanto (%)"}
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="m02-input"
                          value={adelantoValorLote}
                          disabled={disabled || applying}
                          onChange={(e) => setAdelantoValorLote(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Bloque Horarios compartidos */}
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid var(--m02-glass-border)",
            background: "#ffffff",
            display: "grid",
            gap: 10,
            alignContent: "start",
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={incluirHorarios}
              disabled={disabled || applying}
              style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
              onChange={(e) => setIncluirHorarios(e.target.checked)}
            />
            <span>2B. Aplicar regla de horario a las canchas seleccionadas</span>
          </label>

          <div className="m02-hint">
            {horarioGeneral?.estadoHorario === "registrado" ? (
              <span>
                El establecimiento ya tiene un horario general registrado.{" "}
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
                  }}
                >
                  Editar horario general
                </a>
              </span>
            ) : (
              <span>
                El establecimiento aún no tiene horario general registrado.{" "}
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
                  }}
                >
                  Configurar horario general
                </a>
              </span>
            )}
          </div>

          {incluirHorarios && (
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gap: 6, fontSize: "0.9rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="radio"
                    name="ux03-modo-horario-lote"
                    checked={modoHorarioLote === "usar_general"}
                    onChange={() => setModoHorarioLote("usar_general")}
                  />
                  <span>Utilizar horario general del establecimiento</span>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="radio"
                    name="ux03-modo-horario-lote"
                    checked={modoHorarioLote === "personalizar_lote"}
                    onChange={() => setModoHorarioLote("personalizar_lote")}
                  />
                  <span>Aplicar horario común personalizado a estas canchas</span>
                </label>
              </div>

              {modoHorarioLote === "personalizar_lote" && (
                <div style={{ display: "grid", gap: 6, maxHeight: 230, overflowY: "auto", paddingRight: 4 }}>
                  {DIAS_SEMANA_LABELS.map(({ dia, nombre }) => {
                    const row = diasLote.find((d) => d.diaSemana === dia) ?? { diaSemana: dia, intervalos: [] };
                    const abierto = row.intervalos.length > 0;
                    const primero = row.intervalos[0] ?? {
                      horaApertura: "08:00",
                      horaCierre: "22:00",
                      diaSiguiente: false,
                    };
                    return (
                      <div
                        key={dia}
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          padding: "6px 8px",
                          borderRadius: 8,
                          background: "#f8fafc",
                          fontSize: "0.84rem",
                        }}
                      >
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, minWidth: 96 }}>
                          <input
                            type="checkbox"
                            checked={abierto}
                            onChange={(e) => {
                              const nextOpen = e.target.checked;
                              setDiasLote((prev) =>
                                prev.map((d) =>
                                  d.diaSemana === dia
                                    ? {
                                        ...d,
                                        intervalos: nextOpen
                                          ? [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }]
                                          : [],
                                      }
                                    : d,
                                ),
                              );
                            }}
                          />
                          <span>{nombre}</span>
                        </label>
                        {abierto ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                            <select
                              aria-label={`Apertura lote ${nombre}`}
                              value={primero.horaApertura}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDiasLote((prev) =>
                                  prev.map((d) =>
                                    d.diaSemana === dia
                                      ? { ...d, intervalos: [{ ...primero, horaApertura: val }] }
                                      : d,
                                  ),
                                );
                              }}
                            >
                              {HORAS_EXACTAS_24.map((h) => (
                                <option key={h} value={h}>
                                  {formatearHora(h)}
                                </option>
                              ))}
                            </select>
                            <span>–</span>
                            <select
                              aria-label={`Cierre lote ${nombre}`}
                              value={primero.horaCierre}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDiasLote((prev) =>
                                  prev.map((d) =>
                                    d.diaSemana === dia
                                      ? { ...d, intervalos: [{ ...primero, horaCierre: val }] }
                                      : d,
                                  ),
                                );
                              }}
                            >
                              {HORAS_EXACTAS_24.map((h) => (
                                <option key={h} value={h}>
                                  {formatearHora(h)}
                                </option>
                              ))}
                            </select>
                            <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <input
                                type="checkbox"
                                checked={primero.diaSiguiente}
                                onChange={(e) => {
                                  const nextCross = e.target.checked;
                                  setDiasLote((prev) =>
                                    prev.map((d) =>
                                      d.diaSemana === dia
                                        ? { ...d, intervalos: [{ ...primero, diaSiguiente: nextCross }] }
                                        : d,
                                    ),
                                  );
                                }}
                              />
                              <span>del día siguiente</span>
                            </label>
                          </div>
                        ) : (
                          <span className="m02-hint">Cerrado</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Aviso y confirmación cuando alguna cancha seleccionada tiene configuración particular */}
      {canchasConPersonalizacion.length > 0 && (
        <div
          className="m02-alert m02-alert-warn"
          role="status"
          data-testid="ux03-shared-custom-warning"
          style={{ margin: 0, display: "grid", gap: 8 }}
        >
          <strong>
            Detectamos configuraciones personalizadas en:{" "}
            {canchasConPersonalizacion.map((c) => `«${c.nombre}»`).join(", ")}.
          </strong>
          <span>
            Si no marcas la casilla inferior, respetaremos sus configuraciones particulares (quedarán como omitidas) y aplicaremos el cambio solo al resto.
          </span>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={confirmarSustitucion}
              disabled={disabled || applying}
              style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
              onChange={(e) => setConfirmarSustitucion(e.target.checked)}
              data-testid="ux03-shared-confirm-overwrite"
            />
            <span>Sustituir también las configuraciones personalizadas de esas canchas</span>
          </label>
        </div>
      )}

      {validationError && (
        <div className="m02-alert m02-alert-error" role="alert" style={{ margin: 0 }}>
          {validationError}
        </div>
      )}

      {baseSavingMsg && (
        <div className="m02-alert m02-alert-ok" role="status" style={{ margin: 0 }}>
          {baseSavingMsg}
        </div>
      )}

      {/* Resultados por recurso y recuperación parcial / reconciliación */}
      {resultadosLote.length > 0 && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid var(--m02-glass-border)",
            background: "#f8fafc",
            display: "grid",
            gap: 10,
          }}
          data-testid="ux03-shared-results"
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <strong>Resultado por cancha (sin repetir escrituras ya guardadas)</strong>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {hayInciertosSinReconciliar && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={reconciling || applying}
                  onClick={() => void cargarFuentes(true)}
                  data-testid="ux03-shared-reconcile-btn"
                >
                  {reconciling ? "Reconciliando…" : "Reconciliar estado actual"}
                </button>
              )}
              {pendientesParaReintento.length > 0 && !hayInciertosSinReconciliar && (
                <button
                  type="button"
                  className="m02-btn m02-btn-primary m02-btn-sm"
                  disabled={applying || disabled}
                  onClick={() =>
                    void ejecutarAplicacion(new Set(pendientesParaReintento.map((p) => p.recursoId)))
                  }
                  data-testid="ux03-shared-retry-pending-btn"
                >
                  Reintentar solo pendientes ({new Set(pendientesParaReintento.map((p) => p.recursoId)).size})
                </button>
              )}
            </div>
          </div>

          {hayInciertosSinReconciliar && (
            <div className="m02-alert m02-alert-warn" role="alert" style={{ margin: 0 }}>
              Al menos una cancha tuvo respuesta incierta. Pulsa <strong>Reconciliar estado actual</strong> para consultar al servidor antes de reintentar y evitar duplicar cambios.
            </div>
          )}

          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: "0.9rem" }}>
            {resultadosLote.map((item, idx) => (
              <li key={`${item.recursoId}-${item.seccion}-${idx}`}>
                <strong>{item.nombre}</strong> ({item.seccion === "tarifa" ? "Precios en soles (S/)" : "Horario"}):{" "}
                <span
                  className={`m02-badge ${
                    item.estado === "guardado"
                      ? "is-published"
                      : item.estado === "omitido"
                        ? "is-neutral"
                        : "is-draft"
                  }`}
                >
                  {item.estado}
                </span>{" "}
                — {item.detalle}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          className="m02-btn m02-btn-primary"
          disabled={disabled || applying || hayInciertosSinReconciliar || seleccionadas.length === 0}
          onClick={() => {
            const validado = construirInputsValidados();
            if (!validado.ok) {
              setValidationError(validado.error);
              return;
            }
            setValidationError(undefined);
            setConfirmModalOpen(true);
          }}
          data-testid="ux03-shared-preview-btn"
        >
          {applying ? "Aplicando…" : "Revisar vista previa y aplicar"}
        </button>
      </div>

      {/* Modal de vista previa antes de ejecutar */}
      <ConfirmModal
        open={confirmModalOpen}
        title="Vista previa de configuración compartida"
        onClose={() => !applying && setConfirmModalOpen(false)}
      >
        <div style={{ display: "grid", gap: 10, fontSize: "0.92rem" }}>
          <p style={{ margin: 0 }}>
            <strong>Canchas seleccionadas ({seleccionadas.length}):</strong>{" "}
            {seleccionadas.map((c) => c.nombre).join(", ")}
          </p>
          {incluirTarifas && (
            <div>
              <strong>Precios comerciales de reserva en soles (S/):</strong>{" "}
              {modoTarifaLote === "usar_politica_base"
                ? "Volver a heredar la tarifa base del establecimiento"
                : `Diurno S/ ${tarifaDiurnaSoles} · Nocturno (desde ${formatearHora(horaCambioNocturno)}) S/ ${tarifaNocturnaSoles} · ${formatModalidadPagoLabel(modalidadPagoLote)}`}
            </div>
          )}
          {incluirHorarios && (
            <div>
              <strong>Horario aplicable:</strong>{" "}
              {modoHorarioLote === "usar_general"
                ? "Utilizar horario general del establecimiento"
                : `${diasLote.filter((d) => d.intervalos.length > 0).length} días abiertos (${
                    diasLote.find((d) => d.intervalos.length > 0)?.intervalos[0]
                      ? formatearIntervaloLegible(diasLote.find((d) => d.intervalos.length > 0)!.intervalos[0]!)
                      : "Cancha cerrada"
                  })`}
            </div>
          )}
          {canchasConPersonalizacion.length > 0 && (
            <div className="m02-alert m02-alert-warn" role="note" style={{ margin: 0 }}>
              {confirmarSustitucion
                ? `Se sustituirán las configuraciones personalizadas de: ${canchasConPersonalizacion
                    .map((c) => c.nombre)
                    .join(", ")}.`
                : `Se conservarán sin cambios (omitidas) las configuraciones personalizadas de: ${canchasConPersonalizacion
                    .map((c) => c.nombre)
                    .join(", ")}.`}
            </div>
          )}
          <span className="m02-hint">
            Cada cancha se guarda individualmente. Si alguna falla, las canchas ya guardadas se conservan y podrás reintentar solo las pendientes.
          </span>
          <div className="m02-modal-actions">
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={applying}
              onClick={() => setConfirmModalOpen(false)}
            >
              Volver a editar
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={applying}
              onClick={() => void ejecutarAplicacion()}
              data-testid="ux03-shared-confirm-apply-btn"
            >
              {applying ? "Aplicando…" : "Confirmar y aplicar"}
            </button>
          </div>
        </div>
      </ConfirmModal>
    </section>
  );
}
