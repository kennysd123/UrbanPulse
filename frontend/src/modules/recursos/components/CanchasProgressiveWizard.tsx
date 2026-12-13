import { useEffect, useMemo, useRef, useState } from "react";
import { createIdempotencyKey } from "../../../shared/api/idempotency";
import { CivilDateTimePicker } from "../../../shared/components/Cf01Ui";
import {
  ejecutarColaFotografiasBorrador,
  limitesGaleriaPorDefecto,
  PhotoDraftSelector,
  revocarUrlsBorrador,
  type DraftPhotoItem,
  type M02Categoria,
} from "../../establecimientos";
import {
  describeOwnerCanchasError,
  getConfiguracionCanchasHttps,
  isUncertainOwnerCanchasError,
  postConfiguracionCanchasHttps,
  UX02ConfiguracionConflictError,
} from "../api/canchasUx02.https.api";
import { activateOwnerResourceHttps } from "../api/recursos.https.api";
import type {
  ADM01DetalleConflictos,
  UX02CanchaEstado,
  UX02EstadoCanchas,
} from "../types/canchasUx02.https";
import { isValidCivilSecondIso } from "../types/espacio.https";
import type { M03Recurso } from "../types/recurso.https";
import { resumirActivacionCanchas, type ResumenActivacionCanchas } from "../utils/canchasConfigAssistant";
import {
  ajustarTarjetasCanchasBorrador,
  aplicarCapacidadTrasCreacionPorRef,
  clasificarEstadoActivacionCanchaUx03,
  construirOperacionAsistenteCanchas,
  generarVistaPreviaAsistenteCanchas,
  vincularRecursosCreadosPorRef,
  type CanchaWizardCardDraft,
  type DivisionGroupWizardDraft,
} from "../utils/ux03CanchasWizardUtils";
import { ConflictosCompromisosPanel } from "./ConflictosCompromisosPanel";
import { SharedCanchasConfigPanel } from "./SharedCanchasConfigPanel";
import { SpatialLayoutDiagram } from "./SpatialLayoutDiagram";

const TEXTO_DECLARACION_ASISTENTE =
  "Declaro que no tengo compromisos externos pendientes de registrar (reservas tomadas por teléfono, WhatsApp o en caja) para las canchas de este establecimiento.";

function defaultLimaIsoPlus2h(): string {
  const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(future);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

const PASOS_ASISTENTE = [
  { paso: 1 as const, titulo: "Paso 1. Mis canchas" },
  { paso: 2 as const, titulo: "Paso 2. Organización" },
  { paso: 3 as const, titulo: "Paso 3. Horarios y precios" },
  { paso: 4 as const, titulo: "Paso 4. Revisar y habilitar" },
];

export interface CanchasProgressiveWizardProps {
  establecimientoId: string;
  categoria?: M02Categoria;
  establecimientoSuspendido?: boolean;
  estadoCanchas: UX02EstadoCanchas | null;
  revisionFallback: number | null;
  recursosInventario: ReadonlyArray<M03Recurso>;
  disabled?: boolean;
  onNavigate: (to: string) => void;
  onRefresh: () => void;
  onClose?: () => void;
}

export function CanchasProgressiveWizard({
  establecimientoId,
  categoria = "cancha",
  establecimientoSuspendido = false,
  estadoCanchas,
  revisionFallback,
  recursosInventario,
  disabled = false,
  onNavigate,
  onRefresh,
  onClose,
}: CanchasProgressiveWizardProps) {
  const limitesRecurso = limitesGaleriaPorDefecto("recurso");

  const idsExistentes = useMemo(() => {
    const s = new Set<string>();
    for (const r of recursosInventario) s.add(r.recursoId);
    for (const c of estadoCanchas?.canchas ?? []) s.add(c.recursoId);
    return [...s];
  }, [recursosInventario, estadoCanchas]);

  const canchasIndependientesExistentes = useMemo(
    () =>
      (estadoCanchas?.canchas ?? []).filter(
        (c) => !c.fueraDeDistribucion && c.tipo === "independiente",
      ),
    [estadoCanchas],
  );

  const nombresExistentes = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of recursosInventario) map[r.recursoId] = r.nombre;
    for (const c of estadoCanchas?.canchas ?? []) map[c.recursoId] = c.nombre;
    return map;
  }, [recursosInventario, estadoCanchas]);

  const cantidadActualEnDistribucion = useMemo(
    () => (estadoCanchas?.canchas ?? []).filter((c) => !c.fueraDeDistribucion).length,
    [estadoCanchas],
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [cantidadNuevas, setCantidadNuevas] = useState<number>(1);
  const [tarjetas, setTarjetas] = useState<CanchaWizardCardDraft[]>(() =>
    ajustarTarjetasCanchasBorrador([], 1, idsExistentes, cantidadActualEnDistribucion),
  );
  const [usarDivisiones, setUsarDivisiones] = useState(false);
  const [grupoDivision, setGrupoDivision] = useState<DivisionGroupWizardDraft>(() => ({
    groupKey: "div_1",
    modoPrincipal: "nueva_del_paso1",
    principalRefOrId: "",
    modoParteA: "nueva",
    parteARefOrId: "",
    parteANombre: "Mitad Norte",
    parteAFotos: [],
    modoParteB: "nueva",
    parteBRefOrId: "",
    parteBNombre: "Mitad Sur",
    parteBFotos: [],
  }));
  const [programarVigencia, setProgramarVigencia] = useState(false);
  const [vigenciaDesde, setVigenciaDesde] = useState<string>(defaultLimaIsoPlus2h);
  const [declaracionOk, setDeclaracionOk] = useState(false);

  // Estado tras registro en Paso 2 (para no repetir jamás el alta compuesta)
  const [registroCompletado, setRegistroCompletado] = useState(false);
  const [estadoPostRegistro, setEstadoPostRegistro] = useState<UX02EstadoCanchas | null>(null);
  const [creadasIds, setCreadasIds] = useState<string[]>([]);
  const [resumenActivacion, setResumenActivacion] = useState<ResumenActivacionCanchas | null>(null);
  const [avisosCorrelacion, setAvisosCorrelacion] = useState<string[]>([]);
  const [fotosPendientesPorRecurso, setFotosPendientesPorRecurso] = useState<
    Array<{
      recursoId: string;
      nombre: string;
      items: DraftPhotoItem[];
      cargadas: number;
      totalValidas: number;
      aviso?: string;
    }>
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [okMsg, setOkMsg] = useState<string>();
  const [conflictos, setConflictos] = useState<ADM01DetalleConflictos | null>(null);
  const lockRef = useRef(false);

  const allPhotosRef = useRef<DraftPhotoItem[]>([]);
  allPhotosRef.current = [
    ...tarjetas.flatMap((t) => t.fotos),
    ...grupoDivision.parteAFotos,
    ...grupoDivision.parteBFotos,
    ...fotosPendientesPorRecurso.flatMap((g) => g.items),
  ];

  useEffect(() => {
    return () => {
      revocarUrlsBorrador(allPhotosRef.current);
    };
  }, []);

  useEffect(() => {
    if (!grupoDivision.principalRefOrId && tarjetas[0]) {
      setGrupoDivision((prev) => ({ ...prev, principalRefOrId: tarjetas[0]!.ref }));
    }
  }, [tarjetas, grupoDivision.principalRefOrId]);

  const handleChangeCantidad = (nuevaCantidad: number) => {
    const n = Math.max(1, Math.min(20, Math.trunc(nuevaCantidad) || 1));
    setCantidadNuevas(n);
    setTarjetas((prev) => {
      const next = ajustarTarjetasCanchasBorrador(
        prev,
        n,
        idsExistentes,
        cantidadActualEnDistribucion,
      );
      // Liberar URLs de tarjetas descartadas si se redujo la cantidad
      if (prev.length > next.length) {
        for (const removed of prev.slice(next.length)) {
          revocarUrlsBorrador(removed.fotos);
        }
      }
      return next;
    });
  };

  const previewEspacial = useMemo(
    () =>
      generarVistaPreviaAsistenteCanchas({
        tarjetas,
        usarDivisiones,
        grupoDivision,
        nombresExistentes,
      }),
    [tarjetas, usarDivisiones, grupoDivision, nombresExistentes],
  );

  const validarPaso1 = (): boolean => {
    for (let i = 0; i < tarjetas.length; i += 1) {
      const card = tarjetas[i]!;
      if (!card.nombre.trim()) {
        setErrorMsg(`Escribe el nombre de la cancha ${i + 1} antes de continuar.`);
        return false;
      }
      if (card.capacidadTexto.trim() && (!/^\d+$/.test(card.capacidadTexto.trim()) || Number(card.capacidadTexto) < 1)) {
        setErrorMsg(`La capacidad de «${card.nombre}» debe ser un número entero mayor o igual a 1.`);
        return false;
      }
    }
    setErrorMsg(undefined);
    return true;
  };

  const ejecutarRegistroCompuestoPaso2 = async (vigenciaForzada?: string) => {
    if (lockRef.current || submitting || disabled) return;
    if (registroCompletado) {
      setStep(3);
      return;
    }
    if (!declaracionOk) {
      setErrorMsg("Confirma que tus reservas externas están al día para registrar tus canchas.");
      return;
    }
    const vigenciaEfectiva =
      vigenciaForzada ?? (programarVigencia ? vigenciaDesde.trim() : undefined);
    if (vigenciaEfectiva && !isValidCivilSecondIso(vigenciaEfectiva)) {
      setErrorMsg("Selecciona una fecha y hora válidas en horario de Lima.");
      return;
    }

    const op = construirOperacionAsistenteCanchas({
      revisionEsperada:
        (estadoPostRegistro ?? estadoCanchas)?.revisionEspacial ?? revisionFallback,
      tarjetas,
      usarDivisiones,
      grupoDivision,
      idsExistentes,
      vigenciaDesde: vigenciaEfectiva,
    });

    if (!op.ok) {
      setErrorMsg(op.error);
      return;
    }

    lockRef.current = true;
    setSubmitting(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setConflictos(null);

    try {
      const res = await postConfiguracionCanchasHttps(
        establecimientoId,
        op.payload,
        createIdempotencyKey(),
      );

      setRegistroCompletado(true);
      setEstadoPostRegistro(res.estado);
      const idsNuevos = res.resultado.recursosCreados.map((r) => r.recursoId);
      setCreadasIds(idsNuevos);
      setResumenActivacion(resumirActivacionCanchas(res.resultado, res.estado.canchas));

      // Correlación estricta por `ref -> recursoId` (nunca por posición ni por nombre)
      const vinculos = vincularRecursosCreadosPorRef(
        res.resultado.recursosCreados,
        op.metasPorRef,
      );
      const avisos: string[] = [];
      for (const v of vinculos) {
        if (v.estado !== "vinculado" && v.motivoDetencion) {
          avisos.push(v.motivoDetencion);
        }
      }

      // 1) Capacidades opcionales por `recursoId`
      const capResultados = await aplicarCapacidadTrasCreacionPorRef(establecimientoId, vinculos);
      for (const cr of capResultados) {
        if (!cr.ok && cr.mensaje) {
          avisos.push(`En «${cr.nombre}»: ${cr.mensaje}`);
        }
      }

      // 2) Fotografías opcionales (hasta 5 por cancha) por `recursoId`
      const pendientesFotos: typeof fotosPendientesPorRecurso = [];
      for (const v of vinculos) {
        if (v.estado !== "vinculado" || !v.recursoId || v.fotos.length === 0) continue;
        const batch = await ejecutarColaFotografiasBorrador({
          ref: { entidad: "recurso", establecimientoId, recursoId: v.recursoId },
          items: v.fotos,
        });
        if (batch.pendientesORechazadas > 0) {
          pendientesFotos.push({
            recursoId: v.recursoId,
            nombre: v.nombreEsperado,
            items: batch.items,
            cargadas: batch.cargadas,
            totalValidas: batch.totalValidas,
            aviso: batch.avisoGeneral,
          });
        } else {
          revocarUrlsBorrador(batch.items);
        }
      }

      setAvisosCorrelacion(avisos);
      setFotosPendientesPorRecurso(pendientesFotos);
      setOkMsg(
        idsNuevos.length === 1
          ? "1 cancha registrada correctamente. Ahora puedes configurar horarios y precios."
          : `${idsNuevos.length} canchas registradas correctamente. Ahora puedes configurar horarios y precios.`,
      );
      onRefresh();
      setStep(3);
    } catch (err) {
      if (
        err instanceof UX02ConfiguracionConflictError &&
        err.status === 409 &&
        err.code === "ocupacion_incompatible"
      ) {
        setConflictos(
          err.detalleConflictos ?? {
            conflictos: [],
            totalConflictos: 0,
            hayMasConflictos: false,
          },
        );
        setErrorMsg(describeOwnerCanchasError(err));
      } else if (isUncertainOwnerCanchasError(err)) {
        try {
          const fresh = await getConfiguracionCanchasHttps(establecimientoId);
          setEstadoPostRegistro(fresh);
          onRefresh();
          setUncertainMsg(
            "La conexión se interrumpió al guardar. Consultamos el estado actual del servidor: verifica en la lista si tus canchas ya aparecen antes de intentar de nuevo.",
          );
        } catch {
          setUncertainMsg(
            "No pudimos confirmar el resultado por un problema temporal de red. No reenviamos automáticamente para evitar duplicar tus canchas.",
          );
        }
      } else {
        setErrorMsg(describeOwnerCanchasError(err));
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReintentarFotoFallida = async (recursoId: string, targetLocalId?: string) => {
    if (lockRef.current || submitting) return;
    const grupo = fotosPendientesPorRecurso.find((g) => g.recursoId === recursoId);
    if (!grupo) return;

    lockRef.current = true;
    setSubmitting(true);
    try {
      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "recurso", establecimientoId, recursoId },
        items: grupo.items,
        targetLocalId,
        onUpdateItems: (nextItems) => {
          setFotosPendientesPorRecurso((prev) =>
            prev.map((g) => (g.recursoId === recursoId ? { ...g, items: nextItems } : g)),
          );
        },
      });
      if (batch.pendientesORechazadas === 0) {
        revocarUrlsBorrador(batch.items);
        setFotosPendientesPorRecurso((prev) => prev.filter((g) => g.recursoId !== recursoId));
        setOkMsg(`Fotografías de «${grupo.nombre}» completadas sin repetir el registro de la cancha.`);
      } else {
        setFotosPendientesPorRecurso((prev) =>
          prev.map((g) =>
            g.recursoId === recursoId
              ? {
                  ...g,
                  items: batch.items,
                  cargadas: batch.cargadas,
                  totalValidas: batch.totalValidas,
                  aviso: batch.avisoGeneral,
                }
              : g,
          ),
        );
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleActivarIndividualPaso4 = async (cancha: UX02CanchaEstado) => {
    if (submitting || disabled) return;
    setSubmitting(true);
    setErrorMsg(undefined);
    try {
      await activateOwnerResourceHttps(establecimientoId, cancha.recursoId);
      const fresh = await getConfiguracionCanchasHttps(establecimientoId).catch(() => null);
      if (fresh) setEstadoPostRegistro(fresh);
      onRefresh();
      setOkMsg(`Activación solicitada para «${cancha.nombre}». Estado actualizado.`);
    } catch (err) {
      setErrorMsg(describeOwnerCanchasError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const estadoEfectivo = estadoPostRegistro ?? estadoCanchas;
  const canchasParaRevision = useMemo(
    () => (estadoEfectivo?.canchas ?? []).filter((c) => !c.fueraDeDistribucion),
    [estadoEfectivo],
  );
  const recienCreadasSet = useMemo(() => new Set(creadasIds), [creadasIds]);
  const pasoMetaActual = PASOS_ASISTENTE.find((p) => p.paso === step) ?? PASOS_ASISTENTE[0]!;

  return (
    <section
      className="m02-glass-card"
      aria-labelledby="ux03-canchas-wizard-title"
      data-testid="ux03-canchas-progressive-wizard"
      style={{
        display: "grid",
        gap: 16,
        border: "2px solid rgba(124, 58, 237, 0.25)",
        background: "#fcfbff",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <span className="m02-badge is-review">
            Paso {step} de 4 · {pasoMetaActual.titulo.replace(/^Paso \d+\.\s*/, "")}
          </span>
          <h2 id="ux03-canchas-wizard-title" style={{ margin: 0, fontSize: "1.28rem", color: "#4c1d95" }}>
            ¿Cuántas canchas tiene tu establecimiento?
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Registra una o varias canchas paso a paso, con sus fotografías opcionales, horarios y precios en soles.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            className="m02-btn m02-btn-secondary m02-btn-sm"
            onClick={onClose}
          >
            Cerrar asistente
          </button>
        )}
      </div>

      {/* Barra de progreso de 4 pasos */}
      <nav aria-label="Pasos del asistente de canchas" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {PASOS_ASISTENTE.map((p) => {
          const active = step === p.paso;
          const canJump =
            p.paso === 1
              ? !registroCompletado
              : p.paso === 2
                ? !registroCompletado
                : true;
          return (
            <button
              key={p.paso}
              type="button"
              className={active ? "m02-btn m02-btn-primary m02-btn-sm" : "m02-btn m02-btn-secondary m02-btn-sm"}
              aria-current={active ? "step" : undefined}
              disabled={!canJump && !active}
              onClick={() => {
                if (p.paso === 2 && step === 1 && !validarPaso1()) return;
                if (canJump) setStep(p.paso);
              }}
            >
              {p.titulo}
            </button>
          );
        })}
      </nav>

      {okMsg && (
        <div className="m02-alert m02-alert-ok" role="status">
          {okMsg}
        </div>
      )}

      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert">
          {errorMsg}
        </div>
      )}

      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>{uncertainMsg}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary m02-btn-sm"
            onClick={async () => {
              const fresh = await getConfiguracionCanchasHttps(establecimientoId).catch(() => null);
              if (fresh) setEstadoPostRegistro(fresh);
              setUncertainMsg(undefined);
              onRefresh();
            }}
          >
            Reconciliar estado actual
          </button>
        </div>
      )}

      {avisosCorrelacion.length > 0 && (
        <div className="m02-alert m02-alert-warn" role="status" data-testid="ux03-ref-correlation-warnings">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {avisosCorrelacion.map((av, idx) => (
              <li key={idx}>{av}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Recuperación aislada de fotografías fallidas tras crear canchas */}
      {fotosPendientesPorRecurso.length > 0 && (
        <div
          className="m02-alert m02-alert-warn"
          role="status"
          data-testid="ux03-wizard-photo-recovery"
          style={{ display: "grid", gap: 10 }}
        >
          <strong>
            Tus canchas ya están registradas · Algunas fotografías tuvieron un inconveniente
          </strong>
          <span>
            Puedes reintentar únicamente las fotografías fallidas aquí sin volver a registrar ni duplicar ninguna cancha.
          </span>
          {fotosPendientesPorRecurso.map((grupo) => (
            <div
              key={grupo.recursoId}
              style={{
                padding: 12,
                borderRadius: 10,
                background: "#ffffff",
                border: "1px solid var(--m02-glass-border)",
                display: "grid",
                gap: 8,
              }}
            >
              <strong>
                {grupo.nombre} · {grupo.cargadas} de {grupo.totalValidas} fotografías cargadas
              </strong>
              <PhotoDraftSelector
                compact
                titulo={`Fotografías pendientes de ${grupo.nombre}`}
                subtitulo="Pulsa reintentar sobre la imagen pendiente."
                items={grupo.items}
                limites={limitesRecurso}
                disabled={submitting}
                onChange={(next) =>
                  setFotosPendientesPorRecurso((prev) =>
                    prev.map((g) => (g.recursoId === grupo.recursoId ? { ...g, items: next } : g)),
                  )
                }
                onRetryItem={(localId) => void handleReintentarFotoFallida(grupo.recursoId, localId)}
              />
            </div>
          ))}
        </div>
      )}

      {/* PASO 1: MIS CANCHAS */}
      {step === 1 && (
        <div style={{ display: "grid", gap: 16 }} data-testid="ux03-wizard-step-1">
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: "#ffffff",
              border: "1px solid var(--m02-glass-border)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <strong style={{ display: "block", fontSize: "1rem" }}>
                {cantidadActualEnDistribucion > 0
                  ? `Ya tienes ${cantidadActualEnDistribucion} cancha${cantidadActualEnDistribucion === 1 ? "" : "s"} · ¿Cuántas canchas nuevas deseas añadir?`
                  : "Elige cuántas canchas deseas registrar ahora"}
              </strong>
              <span className="m02-hint">
                Por defecto se configuran como <strong>Canchas independientes</strong>. En el siguiente paso podrás indicar si alguna se divide o combina.
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  className={
                    cantidadNuevas === num
                      ? "m02-btn m02-btn-primary m02-btn-sm"
                      : "m02-btn m02-btn-secondary m02-btn-sm"
                  }
                  disabled={disabled || registroCompletado}
                  onClick={() => handleChangeCantidad(num)}
                  data-testid={`ux03-canchas-count-btn-${num}`}
                >
                  {num} {num === 1 ? "cancha" : "canchas"}
                </button>
              ))}
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.88rem", fontWeight: 600 }}>
                <span>Otra cantidad:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="m02-input"
                  style={{ width: 76 }}
                  value={cantidadNuevas}
                  disabled={disabled || registroCompletado}
                  onChange={(e) => handleChangeCantidad(Number(e.target.value))}
                  aria-label="Cantidad de canchas a registrar"
                  data-testid="ux03-canchas-count-input"
                />
              </label>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gap: 14,
              gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
            }}
          >
            {tarjetas.map((card, idx) => (
              <article
                key={card.localKey}
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: "#ffffff",
                  border: "1px solid var(--m02-glass-border)",
                  display: "grid",
                  gap: 10,
                }}
                data-testid={`ux03-cancha-card-${idx + 1}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ color: "#5b21b6" }}>Cancha {idx + 1}</strong>
                  <span className="m02-badge is-neutral">Cancha independiente</span>
                </div>

                <label className="m02-field">
                  <span className="m02-label">Nombre comercial de la cancha *</span>
                  <input
                    type="text"
                    maxLength={80}
                    className="m02-input"
                    value={card.nombre}
                    disabled={disabled || registroCompletado}
                    placeholder={`Ej. Cancha ${idx + 1} (Fútbol 7)`}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTarjetas((prev) =>
                        prev.map((c) => (c.localKey === card.localKey ? { ...c, nombre: val } : c)),
                      );
                    }}
                  />
                </label>

                <label className="m02-field">
                  <span className="m02-label">Capacidad sugerida de jugadores (opcional)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="m02-input"
                    value={card.capacidadTexto}
                    disabled={disabled || registroCompletado}
                    placeholder="Ej. 14"
                    onChange={(e) => {
                      const val = e.target.value;
                      setTarjetas((prev) =>
                        prev.map((c) =>
                          c.localKey === card.localKey ? { ...c, capacidadTexto: val } : c,
                        ),
                      );
                    }}
                  />
                </label>

                <PhotoDraftSelector
                  compact
                  titulo={`Fotografías de ${card.nombre.trim() || `Cancha ${idx + 1}`} (opcional)`}
                  subtitulo="Hasta 5 fotografías propias para mostrar esta cancha."
                  items={card.fotos}
                  limites={limitesRecurso}
                  disabled={disabled || registroCompletado}
                  onChange={(nextFotos) =>
                    setTarjetas((prev) =>
                      prev.map((c) => (c.localKey === card.localKey ? { ...c, fotos: nextFotos } : c)),
                    )
                  }
                />
              </article>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={disabled}
              onClick={() => {
                if (validarPaso1()) setStep(2);
              }}
              data-testid="ux03-wizard-next-to-2"
            >
              Continuar a Organización →
            </button>
          </div>
        </div>
      )}

      {/* PASO 2: ORGANIZACIÓN */}
      {step === 2 && (
        <div style={{ display: "grid", gap: 16 }} data-testid="ux03-wizard-step-2">
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: "#ffffff",
              border: "1px solid var(--m02-glass-border)",
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "grid", gap: 4 }}>
              <strong>¿Cómo funcionan tus canchas?</strong>
              <span className="m02-hint">
                La opción habitual es <strong>Canchas independientes</strong> (cada una se alquila por separado). Activa la opción avanzada solo si una cancha grande se divide en dos o combina dos canchas pequeñas.
              </span>
            </div>

            <div style={{ display: "grid", gap: 10 }}>
              <label
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: !usarDivisiones ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
                  background: !usarDivisiones ? "#faf7ff" : "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  cursor: "pointer",
                  fontWeight: 700,
                }}
              >
                <input
                  type="radio"
                  name="ux03-org-mode"
                  checked={!usarDivisiones}
                  onChange={() => setUsarDivisiones(false)}
                />
                <span>Canchas independientes (recomendado)</span>
              </label>

              <label
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: usarDivisiones ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
                  background: usarDivisiones ? "#faf7ff" : "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  cursor: "pointer",
                  fontWeight: 700,
                }}
                data-testid="ux03-toggle-divisible-mode"
              >
                <input
                  type="radio"
                  name="ux03-org-mode"
                  checked={usarDivisiones}
                  onChange={() => setUsarDivisiones(true)}
                />
                <span>Mis canchas se pueden dividir o combinar</span>
              </label>
            </div>

            {usarDivisiones && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: "#f8fafc",
                  border: "1px solid var(--m02-glass-border)",
                  display: "grid",
                  gap: 12,
                }}
                data-testid="ux03-advanced-division-panel"
              >
                <label className="m02-field">
                  <span className="m02-label">Cancha completa (cuando se alquila entera)</span>
                  <select
                    className="m02-select"
                    value={grupoDivision.principalRefOrId}
                    onChange={(e) => {
                      const val = e.target.value;
                      const esExistente = canchasIndependientesExistentes.some(
                        (c) => c.recursoId === val,
                      );
                      setGrupoDivision((prev) => ({
                        ...prev,
                        modoPrincipal: esExistente ? "existente" : "nueva_del_paso1",
                        principalRefOrId: val,
                      }));
                    }}
                  >
                    {tarjetas.map((t) => (
                      <option key={t.ref} value={t.ref}>
                        {t.nombre || "Nueva cancha"} (de este registro)
                      </option>
                    ))}
                    {canchasIndependientesExistentes.map((c) => (
                      <option key={c.recursoId} value={c.recursoId}>
                        {c.nombre} (ya registrada)
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  style={{
                    display: "grid",
                    gap: 12,
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(230px, 100%), 1fr))",
                  }}
                >
                  {/* Mitad A */}
                  <div style={{ padding: 12, borderRadius: 10, background: "#ffffff", border: "1px solid var(--m02-glass-border)", display: "grid", gap: 8 }}>
                    <strong>Primera mitad o división</strong>
                    {(tarjetas.length > 1 || canchasIndependientesExistentes.length > 0) && (
                      <select
                        className="m02-select"
                        value={grupoDivision.modoParteA}
                        onChange={(e) =>
                          setGrupoDivision((prev) => ({
                            ...prev,
                            modoParteA: e.target.value as "nueva" | "existente",
                          }))
                        }
                      >
                        <option value="nueva">Crear nueva mitad</option>
                        <option value="existente">Usar otra cancha de la lista</option>
                      </select>
                    )}
                    {grupoDivision.modoParteA === "nueva" ? (
                      <>
                        <input
                          type="text"
                          className="m02-input"
                          value={grupoDivision.parteANombre}
                          placeholder="Ej. Mitad Norte"
                          onChange={(e) =>
                            setGrupoDivision((prev) => ({ ...prev, parteANombre: e.target.value }))
                          }
                        />
                        <PhotoDraftSelector
                          compact
                          titulo="Fotos de la primera mitad (opcional)"
                          items={grupoDivision.parteAFotos}
                          limites={limitesRecurso}
                          onChange={(items) =>
                            setGrupoDivision((prev) => ({ ...prev, parteAFotos: items }))
                          }
                        />
                      </>
                    ) : (
                      <select
                        className="m02-select"
                        value={grupoDivision.parteARefOrId}
                        onChange={(e) =>
                          setGrupoDivision((prev) => ({ ...prev, parteARefOrId: e.target.value }))
                        }
                      >
                        <option value="">Selecciona una cancha…</option>
                        {tarjetas
                          .filter((t) => t.ref !== grupoDivision.principalRefOrId)
                          .map((t) => (
                            <option key={t.ref} value={t.ref}>
                              {t.nombre} (nueva)
                            </option>
                          ))}
                        {canchasIndependientesExistentes
                          .filter((c) => c.recursoId !== grupoDivision.principalRefOrId)
                          .map((c) => (
                            <option key={c.recursoId} value={c.recursoId}>
                              {c.nombre} (existente)
                            </option>
                          ))}
                      </select>
                    )}
                  </div>

                  {/* Mitad B */}
                  <div style={{ padding: 12, borderRadius: 10, background: "#ffffff", border: "1px solid var(--m02-glass-border)", display: "grid", gap: 8 }}>
                    <strong>Segunda mitad o división</strong>
                    {(tarjetas.length > 1 || canchasIndependientesExistentes.length > 0) && (
                      <select
                        className="m02-select"
                        value={grupoDivision.modoParteB}
                        onChange={(e) =>
                          setGrupoDivision((prev) => ({
                            ...prev,
                            modoParteB: e.target.value as "nueva" | "existente",
                          }))
                        }
                      >
                        <option value="nueva">Crear nueva mitad</option>
                        <option value="existente">Usar otra cancha de la lista</option>
                      </select>
                    )}
                    {grupoDivision.modoParteB === "nueva" ? (
                      <>
                        <input
                          type="text"
                          className="m02-input"
                          value={grupoDivision.parteBNombre}
                          placeholder="Ej. Mitad Sur"
                          onChange={(e) =>
                            setGrupoDivision((prev) => ({ ...prev, parteBNombre: e.target.value }))
                          }
                        />
                        <PhotoDraftSelector
                          compact
                          titulo="Fotos de la segunda mitad (opcional)"
                          items={grupoDivision.parteBFotos}
                          limites={limitesRecurso}
                          onChange={(items) =>
                            setGrupoDivision((prev) => ({ ...prev, parteBFotos: items }))
                          }
                        />
                      </>
                    ) : (
                      <select
                        className="m02-select"
                        value={grupoDivision.parteBRefOrId}
                        onChange={(e) =>
                          setGrupoDivision((prev) => ({ ...prev, parteBRefOrId: e.target.value }))
                        }
                      >
                        <option value="">Selecciona una cancha…</option>
                        {tarjetas
                          .filter(
                            (t) =>
                              t.ref !== grupoDivision.principalRefOrId &&
                              t.ref !== grupoDivision.parteARefOrId,
                          )
                          .map((t) => (
                            <option key={t.ref} value={t.ref}>
                              {t.nombre} (nueva)
                            </option>
                          ))}
                        {canchasIndependientesExistentes
                          .filter(
                            (c) =>
                              c.recursoId !== grupoDivision.principalRefOrId &&
                              c.recursoId !== grupoDivision.parteARefOrId,
                          )
                          .map((c) => (
                            <option key={c.recursoId} value={c.recursoId}>
                              {c.nombre} (existente)
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Esquema visual comprensible sin grafo interno */}
            <SpatialLayoutDiagram
              unidades={previewEspacial.unidades}
              asignaciones={previewEspacial.asignaciones}
              resourceNames={previewEspacial.resourceNames}
              categoria={categoria}
              unitLabels={previewEspacial.unitLabels}
            />

            <label className="up-check-label">
              <input
                type="checkbox"
                checked={programarVigencia}
                disabled={submitting}
                onChange={(e) => setProgramarVigencia(e.target.checked)}
              />
              <span>Programar fecha futura de entrada en vigor</span>
            </label>

            {programarVigencia && (
              <CivilDateTimePicker
                label="Entrada en vigor (hora de Lima)"
                value={vigenciaDesde}
                onChange={setVigenciaDesde}
                idPrefix="ux03-wizard-vigencia"
              />
            )}

            <label className="up-check-label" data-testid="ux03-wizard-declaracion-check">
              <input
                type="checkbox"
                checked={declaracionOk}
                disabled={submitting}
                onChange={(e) => setDeclaracionOk(e.target.checked)}
              />
              <span>{TEXTO_DECLARACION_ASISTENTE}</span>
            </label>
          </div>

          {conflictos && (
            <ConflictosCompromisosPanel
              titulo="Reservas existentes impiden aplicar esta organización en esa fecha"
              explicacion="Puedes aplicar la configuración desde el horario sugerido posterior a las reservas confirmadas."
              detalle={conflictos}
              modoVigencia="fecha_hora"
              aplicando={submitting}
              onConfirmarVigenciaSugerida={(sugerida) => {
                setProgramarVigencia(true);
                setVigenciaDesde(sugerida);
                void ejecutarRegistroCompuestoPaso2(sugerida);
              }}
            />
          )}

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={submitting}
              onClick={() => setStep(1)}
            >
              ← Volver a Mis canchas
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={submitting || !declaracionOk}
              onClick={() => void ejecutarRegistroCompuestoPaso2()}
              data-testid="ux03-wizard-save-canchas-btn"
            >
              {submitting ? "Registrando canchas…" : "Registrar canchas y pasar a Horarios y precios →"}
            </button>
          </div>
        </div>
      )}

      {/* PASO 3: HORARIOS Y PRECIOS */}
      {step === 3 && (
        <div style={{ display: "grid", gap: 16 }} data-testid="ux03-wizard-step-3">
          <SharedCanchasConfigPanel
            establecimientoId={establecimientoId}
            canchas={canchasParaRevision}
            recursosInventario={recursosInventario}
            preselectIds={creadasIds.length > 0 ? creadasIds : undefined}
            disabled={disabled || submitting}
            onNavigate={onNavigate}
            onApplied={async () => {
              const fresh = await getConfiguracionCanchasHttps(establecimientoId).catch(() => null);
              if (fresh) setEstadoPostRegistro(fresh);
              onRefresh();
            }}
          />

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
              }}
            >
              Abrir horario general del establecimiento
            </a>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              onClick={async () => {
                const fresh = await getConfiguracionCanchasHttps(establecimientoId).catch(() => null);
                if (fresh) setEstadoPostRegistro(fresh);
                onRefresh();
                setStep(4);
              }}
              data-testid="ux03-wizard-next-to-4"
            >
              Continuar a Revisar y habilitar →
            </button>
          </div>
        </div>
      )}

      {/* PASO 4: REVISAR Y HABILITAR */}
      {step === 4 && (
        <div style={{ display: "grid", gap: 14 }} data-testid="ux03-wizard-step-4">
          {resumenActivacion && resumenActivacion.mensaje && (
            <div
              className={`m02-alert ${resumenActivacion.inactivas.length > 0 ? "m02-alert-warn" : "m02-alert-ok"}`}
              role="status"
            >
              {resumenActivacion.mensaje}
            </div>
          )}

          <div style={{ display: "grid", gap: 10 }}>
            {canchasParaRevision.length === 0 ? (
              <p className="m02-hint" style={{ margin: 0 }}>
                No encontramos canchas en la distribución actual.
              </p>
            ) : (
              canchasParaRevision.map((c) => {
                const diag = clasificarEstadoActivacionCanchaUx03({
                  cancha: c,
                  estadoCanchas: estadoEfectivo!,
                  establecimientoSuspendido,
                  recienRegistradaIds: recienCreadasSet,
                });

                return (
                  <article
                    key={c.recursoId}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1px solid var(--m02-glass-border)",
                      display: "grid",
                      gap: 8,
                    }}
                    data-testid={`ux03-step4-cancha-${c.recursoId}`}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                      <strong>{diag.nombre}</strong>
                      <span
                        className={`cf01-badge ${
                          diag.tono === "ok"
                            ? "is-ok"
                            : diag.tono === "danger"
                              ? "is-error"
                              : diag.tono === "warn"
                                ? "is-warn"
                                : "is-neutral"
                        }`}
                      >
                        {diag.etiquetaEstado}
                      </span>
                    </div>

                    <p className="m02-hint" style={{ margin: 0 }}>
                      {diag.explicacionBreve}
                    </p>

                    {diag.accionesPendientes.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: "0.9rem" }}>
                        {diag.accionesPendientes.map((acc) => (
                          <li key={acc.codigo} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                            <span>{acc.mensaje}</span>
                            {acc.accionLabel && acc.ruta && (
                              <a
                                href={acc.ruta}
                                className="m02-btn m02-btn-secondary m02-btn-sm"
                                onClick={(e) => {
                                  e.preventDefault();
                                  onNavigate(acc.ruta!);
                                }}
                              >
                                {acc.accionLabel}
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {!c.activo && diag.etiquetaEstado !== "Activación programada" && !establecimientoSuspendido && (
                      <div>
                        <button
                          type="button"
                          className="m02-btn m02-btn-primary m02-btn-sm"
                          disabled={submitting || disabled}
                          onClick={() => void handleActivarIndividualPaso4(c)}
                        >
                          Activar cancha
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              onClick={() => setStep(3)}
            >
              ← Volver a Horarios y precios
            </button>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a
                href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}`}
                className="m02-btn m02-btn-primary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}`);
                }}
              >
                Ir al resumen del establecimiento
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
