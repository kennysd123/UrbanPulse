import { useEffect, useMemo, useRef, useState } from "react";
import {
  clearPendingOperation,
  createIdempotencyKey,
  describeCf01Error,
  isUncertainOutcome,
  loadPendingOperation,
  savePendingOperation,
  type PendingIdempotentOp,
} from "../../../shared/api/idempotency";
import { Cf01Icon, CivilDateTimePicker } from "../../../shared/components/Cf01Ui";
import "../../../shared/components/cf01.css";
import { Loading } from "../../../shared/components/States";
import { formatLimaHuman, isFutureTimestamp } from "../../../shared/utils/civilDateTime";
import {
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  useIdentityIsolation,
  type M02Categoria,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  getConfiguracionCanchasHttps,
  postConfiguracionCanchasHttps,
  postDeclaracionCompromisosHttps,
  postRevocarDeclaracionHttps,
} from "../api/canchasUx02.https.api";
import {
  getSpatialConfigurationHttps,
  ownerSpatialHttpsRoute,
  putSpatialConfigurationHttps,
  spatialEntryHttpsRoute,
} from "../api/espacio.https.api";
import { activateOwnerResourceHttps, listOwnerResourcesHttps } from "../api/recursos.https.api";
import { classifySpatialConfiguration, SpatialLayoutDiagram } from "../components/SpatialLayoutDiagram";
import {
  clasificarCanchasEstablecimiento,
  construirPayloadCanchaDivisible,
  canchasSinEspacio,
  construirPayloadCanchaIndependiente,
  construirPayloadIncorporarCanchas,
  describirEstadoRevision,
  describirPapelCancha,
  describirPendienteCancha,
  describirSiguientePaso,
  generarVistaPreviaDivisible,
} from "../utils/canchasConfigAssistant";
import type {
  UX02DeclaracionTipo,
  UX02EstadoCanchas,
} from "../types/canchasUx02.https";
import {
  isValidCf01Id,
  isValidCivilSecondIso,
  type CF01Asignacion,
  type CF01Espacio,
  type CF01Propuesta,
} from "../types/espacio.https";
import type { M03Recurso } from "../types/recurso.https";

const PENDING_SCOPE = "p18-configuracion-espacial";

/**
 * Las acciones UX02 de esta página generan una Idempotency-Key nueva en cada intento y no la conservan:
 * ante un resultado incierto no puede prometerse un reintento sin duplicados. Se orienta a recargar el
 * estado autoritativo antes de repetir la acción.
 */
function mensajeAccionUx02(err: unknown): string {
  const info = describeCf01Error(err);
  return info.uncertain
    ? "No sabemos si se completó por tiempo de espera o fallo de conexión. Recarga el estado de tus canchas y comprueba el resultado antes de volver a intentarlo."
    : info.message;
}

const TEXTO_DECLARACION_A =
  "Declaro que no tengo compromisos externos pendientes de registrar (reservas tomadas por teléfono, WhatsApp o en caja) para las canchas de este establecimiento.";

function defaultProspectiveLimaIso(): string {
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

export function OwnerSpatialConfigHttpsPage({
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

  const validId = isValidEstablishmentId(establecimientoId);
  const [placeName, setPlaceName] = useState<string>("");
  const [placeCategory, setPlaceCategory] = useState<M02Categoria | undefined>(undefined);
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [espacio, setEspacio] = useState<CF01Espacio | null>(null);
  const [fechaHoraConsulta, setFechaHoraConsulta] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // 3-step wizard state (avanzado)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [vigenciaDesde, setVigenciaDesde] = useState<string>(defaultProspectiveLimaIso);
  const [aliasInput, setAliasInput] = useState<string>("");
  const [altasUnidades, setAltasUnidades] = useState<string[]>([]);
  const [draftAssignments, setDraftAssignments] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string>();
  const [saveNotice, setSaveNotice] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  // Asistente guiado de cancha divisible y alta independiente (F2)
  const [estadoCanchas, setEstadoCanchas] = useState<UX02EstadoCanchas | null>(null);
  const [nuevaCanchaOpen, setNuevaCanchaOpen] = useState(false);
  const [nuevaCanchaNombre, setNuevaCanchaNombre] = useState("");
  const [nuevaCanchaActivar, setNuevaCanchaActivar] = useState(true);
  // La operación compuesta exige una declaración del titular: solo se envía si el propietario la manifiesta.
  const [declaracionAltaConfirmada, setDeclaracionAltaConfirmada] = useState(false);
  const [declaracionIncorporarConfirmada, setDeclaracionIncorporarConfirmada] = useState(false);
  const [ux02ActionMsg, setUx02ActionMsg] = useState<string>();
  const [ux02ActionError, setUx02ActionError] = useState<string>();
  const [ux02Submitting, setUx02Submitting] = useState(false);
  const [declaracionTipo, setDeclaracionTipo] = useState<UX02DeclaracionTipo>("sin_compromisos_pendientes");

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantStep, setAssistantStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [nombreCompleta, setNombreCompleta] = useState("Cancha Principal");
  const [esDivisible, setEsDivisible] = useState(false);
  const [nombreDivA, setNombreDivA] = useState("Cancha A");
  const [nombreDivB, setNombreDivB] = useState("Cancha B");

  // Idempotent recovery state (503 / timeout / reload)
  const [pendingOp, setPendingOp] = useState<PendingIdempotentOp<CF01Propuesta> | null>(null);
  const [conflictReloadNeeded, setConflictReloadNeeded] = useState(false);

  const editorSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setEspacio(null);
    setResources([]);
    setPlaceCategory(undefined);
    setLoadError(undefined);
    setFormError(undefined);
    setSaveNotice(undefined);
    setAltasUnidades([]);
    setDraftAssignments({});
    setConflictReloadNeeded(false);
    setWizardStep(1);
    submitLock.current = false;
    setSubmitting(false);

    if (identityKey && validId) {
      setPendingOp(loadPendingOperation<CF01Propuesta>(identityKey, establecimientoId, PENDING_SCOPE));
    } else {
      setPendingOp(null);
    }
  }, [identityKey, establecimientoId, validId]);

  useEffect(() => {
    if (!validId || status === "loading" || status === "anonymous" || !isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }
    const req = beginRequest();
    setLoading(true);
    setLoadError(undefined);

    const consulta = fechaHoraConsulta.trim() || undefined;
    if (consulta && !isValidCivilSecondIso(consulta)) {
      setLoadError("La fecha y hora de consulta no es válida.");
      setLoading(false);
      return;
    }

    Promise.all([
      getOwnerEstablishmentHttps(establecimientoId, req.signal),
      listOwnerResourcesHttps(establecimientoId, { limite: 50 }, req.signal),
      getSpatialConfigurationHttps(establecimientoId, consulta, req.signal),
      getConfiguracionCanchasHttps(establecimientoId, req.signal).catch(() => null),
    ])
      .then(([est, resList, esp, cfgCanchas]) => {
        if (!req.isCurrent()) return;
        setPlaceName(est.nombrePublico);
        setPlaceCategory(est.categoria);
        setResources(resList.recursos);
        setEspacio(esp);
        setEstadoCanchas(cfgCanchas);
        const initialMap: Record<string, string[]> = {};
        for (const a of esp.asignaciones) {
          initialMap[a.recursoId] = [...a.unidades];
        }
        setDraftAssignments(initialMap);
        if (esp.unidades.length > 0 && esp.asignaciones.length > 0) {
          setWizardStep(2);
        }
        setLoading(false);
        req.finish();
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) {
          setLoading(false);
          req.finish();
          return;
        }
        const info = describeCf01Error(err);
        setLoadError(info.message);
        setLoading(false);
        req.finish();
      });

    return () => req.finish();
  }, [validId, establecimientoId, status, identityKey, isAuthorized, operationsSuspended, fechaHoraConsulta, reloadTick]);

  const resourceNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of resources) map[r.recursoId] = r.nombre;
    return map;
  }, [resources]);

  const availableUnits = useMemo(() => {
    const existing = espacio?.unidades ?? [];
    return [...existing, ...altasUnidades.filter((a) => !existing.includes(a))];
  }, [espacio, altasUnidades]);

  const unitLabels = useMemo(() => {
    const existing = espacio?.unidades ?? [];
    const map: Record<string, string> = {};
    availableUnits.forEach((u, idx) => {
      map[u] = existing.includes(u) ? `Espacio ${idx + 1}` : `Nuevo espacio: ${u}`;
    });
    return map;
  }, [espacio, availableUnits]);

  const draftAsignacionesList = useMemo<CF01Asignacion[]>(() => {
    return Object.entries(draftAssignments)
      .filter(([, u]) => u.length > 0)
      .map(([recursoId, unidades]) => ({ recursoId, unidades }));
  }, [draftAssignments]);

  const detectedKind = useMemo(
    () => classifySpatialConfiguration(draftAsignacionesList),
    [draftAsignacionesList],
  );

  const kindCommercialLabel =
    detectedKind === "independiente"
      ? "Espacios independientes"
      : detectedKind === "divisible"
        ? "Espacio divisible"
        : "Espacios independientes y combinables";

  function addAliasUnit() {
    const trimmed = aliasInput.trim().replace(/\s+/g, "_");
    if (!isValidCf01Id(trimmed)) {
      setFormError("Escribe un nombre corto para el espacio (letras, números, guion o subrayado, máximo 64 caracteres).");
      return;
    }
    if (availableUnits.includes(trimmed)) {
      setFormError(`El espacio "${trimmed}" ya está en la lista.`);
      return;
    }
    setFormError(undefined);
    setAltasUnidades((prev) => [...prev, trimmed]);
    setAliasInput("");
  }

  function toggleUnitAssignment(recursoId: string, unitId: string) {
    setDraftAssignments((prev) => {
      const current = prev[recursoId] ?? [];
      const next = current.includes(unitId)
        ? current.filter((u) => u !== unitId)
        : [...current, unitId];
      return { ...prev, [recursoId]: next };
    });
  }

  function focusEditor() {
    setWizardStep(2);
    editorSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function buildCanonicalProposal(): CF01Propuesta | null {
    if (!espacio) return null;
    if (!isValidCivilSecondIso(vigenciaDesde.trim())) {
      setFormError("Selecciona una fecha y hora de entrada en vigor válida (hora de Lima).");
      return null;
    }
    const asignaciones: CF01Asignacion[] = [];
    for (const [recursoId, unidades] of Object.entries(draftAssignments)) {
      if (unidades.length > 0) {
        asignaciones.push({ recursoId, unidades: [...new Set(unidades)] });
      }
    }
    if (asignaciones.length === 0) {
      setFormError("Relaciona al menos un espacio físico con un recurso antes de confirmar.");
      return null;
    }
    return {
      revisionEsperada: espacio.revisionUltima,
      vigenciaDesde: vigenciaDesde.trim(),
      altasUnidades,
      asignaciones,
    };
  }

  async function executePut(proposal: CF01Propuesta, idempotencyKey: string) {
    if (submitLock.current || !identityKey) return;
    submitLock.current = true;
    setSubmitting(true);
    setFormError(undefined);
    setSaveNotice(undefined);
    setConflictReloadNeeded(false);

    try {
      const res = await putSpatialConfigurationHttps(establecimientoId, proposal, idempotencyKey);
      clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
      setPendingOp(null);
      setAltasUnidades([]);
      setSaveNotice(
        `Configuración guardada (versión ${res.data.revision}, vigente desde ${formatLimaHuman(res.data.vigenteDesde)}).`,
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      if (handleAuthError(err, () => true)) return;
      const info = describeCf01Error(err);
      if (isUncertainOutcome(err) || info.uncertain) {
        const pending: PendingIdempotentOp<CF01Propuesta> = {
          idempotencyKey,
          actorKey: identityKey,
          establecimientoId,
          scope: PENDING_SCOPE,
          payload: proposal,
          createdAt: new Date().toISOString(),
          uncertainReason: info.message,
        };
        savePendingOperation(pending);
        setPendingOp(pending);
      } else {
        clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
        setPendingOp(null);
        if (info.requiresReload) {
          setConflictReloadNeeded(true);
        }
      }
      setFormError(
        info.code === "compromisos_no_acreditados"
          ? "Este editor avanzado solo aplica distribuciones validadas técnicamente por el operador, y esta no lo está. Para añadir canchas, crear una cancha divisible o incorporar canchas sin espacio, usa las acciones de «Canchas registradas», que registran tu declaración junto con el cambio."
          : info.message,
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function handleSaveNewProposal() {
    if (pendingOp) {
      setFormError("Hay un guardado pendiente de confirmación. Reinténtalo o recarga el estado antes de enviar otro cambio.");
      return;
    }
    const proposal = buildCanonicalProposal();
    if (!proposal) return;
    const key = createIdempotencyKey();
    void executePut(proposal, key);
  }

  function handleRetryPending() {
    if (!pendingOp) return;
    void executePut(pendingOp.payload, pendingOp.idempotencyKey);
  }

  function handleDiscardPendingAfterReconcile() {
    if (!identityKey) return;
    clearPendingOperation(identityKey, establecimientoId, PENDING_SCOPE);
    setPendingOp(null);
    setFormError(undefined);
    setReloadTick((t) => t + 1);
  }

  // Hooks antes de cualquier retorno anticipado: con la sesión «loading» la página devolvía antes y React
  // detectaba más hooks en el render siguiente (error #310).
  const canchasResumen = useMemo(
    () => clasificarCanchasEstablecimiento(resources, draftAsignacionesList),
    [resources, draftAsignacionesList],
  );

  const previewDivisible = useMemo(
    () =>
      generarVistaPreviaDivisible({
        nombreCompleta,
        esDivisible,
        nombreDivisionA: nombreDivA,
        nombreDivisionB: nombreDivB,
      }),
    [nombreCompleta, esDivisible, nombreDivA, nombreDivB],
  );

  const infoRevision = useMemo(
    () => (estadoCanchas ? describirEstadoRevision(estadoCanchas) : null),
    [estadoCanchas],
  );

  const pasoSiguiente = useMemo(
    () => (estadoCanchas ? describirSiguientePaso(estadoCanchas.siguientePaso, establecimientoId) : null),
    [estadoCanchas, establecimientoId],
  );

  if (!validId) {
    return (
      <section className="m02-glass-card">
        <h1>Establecimiento inválido</h1>
        <a
          href={spatialEntryHttpsRoute}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(spatialEntryHttpsRoute);
          }}
        >
          Volver al selector de espacios
        </a>
      </section>
    );
  }

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;
  if (status === "anonymous") {
    return (
      <section className="m02-glass-card">
        <h1>Sesión requerida</h1>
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

  const revisionStatusLabel = espacio
    ? espacio.revision !== null
      ? "Configuración vigente"
      : espacio.revisionUltima !== null
        ? "Cambio programado; aún no rige ninguna configuración"
        : "Sin configuración registrada aún"
    : "—";

  const isFutureVigencia = Boolean(espacio?.vigenteDesde && isFutureTimestamp(espacio.vigenteDesde));
  const missingRequirementReason =
    resources.length === 0
      ? "Primero registra al menos un recurso en la sección Recursos para poder relacionarlo con un espacio."
      : availableUnits.length === 0
        ? "Añade al menos un espacio físico en el Paso 1 para continuar."
        : draftAsignacionesList.length === 0
          ? "Relaciona al menos un espacio con un recurso en el Paso 2 para poder guardar."
          : undefined;

  async function handleIncorporarCanchas() {
    if (!declaracionIncorporarConfirmada) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de incorporar las canchas.");
      return;
    }
    const pendientes = canchasSinEspacio(estadoCanchas);
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      const payload = construirPayloadIncorporarCanchas(estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null);
      const res = await postConfiguracionCanchasHttps(establecimientoId, payload, createIdempotencyKey());
      setEstadoCanchas(res.estado);
      setDeclaracionIncorporarConfirmada(false);
      setUx02ActionMsg(
        `${pendientes.map((c) => `«${c.nombre}»`).join(", ")} ${pendientes.length === 1 ? "quedó incorporada" : "quedaron incorporadas"} como cancha independiente, con su propio espacio.`,
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleCrearCanchaIndependiente() {
    const nombre = nuevaCanchaNombre.trim();
    if (!nombre) {
      setUx02ActionError("Ingresa un nombre para la cancha.");
      return;
    }
    if (!declaracionAltaConfirmada) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de guardar.");
      return;
    }
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      const payload = construirPayloadCanchaIndependiente({
        revisionEsperada: estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null,
        nombre,
        activarAhora: nuevaCanchaActivar,
      });
      const res = await postConfiguracionCanchasHttps(establecimientoId, payload, createIdempotencyKey());
      setEstadoCanchas(res.estado);
      setNuevaCanchaNombre("");
      setNuevaCanchaOpen(false);
      setDeclaracionAltaConfirmada(false);
      setUx02ActionMsg(
        `Cancha «${nombre}» creada.`,
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleConfirmarAsistenteDivisible() {
    if (!declaracionAltaConfirmada) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de guardar.");
      return;
    }
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      const revEsperada = estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null;
      const payload = esDivisible
        ? construirPayloadCanchaDivisible({
            revisionEsperada: revEsperada,
            nombreCompleta,
            nombreDivisionA: nombreDivA,
            nombreDivisionB: nombreDivB,
            activarAhora: true,
          })
        : construirPayloadCanchaIndependiente({
            revisionEsperada: revEsperada,
            nombre: nombreCompleta,
            activarAhora: true,
          });
      const res = await postConfiguracionCanchasHttps(establecimientoId, payload, createIdempotencyKey());
      setEstadoCanchas(res.estado);
      setAssistantOpen(false);
      setDeclaracionAltaConfirmada(false);
      setUx02ActionMsg(
        "Configuración guardada.",
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleActivarCanchasPendientes() {
    if (!estadoCanchas) return;
    const porActivar = estadoCanchas.canchas.filter((c) => !c.activo);
    if (porActivar.length === 0) return;
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      for (const c of porActivar) {
        await activateOwnerResourceHttps(establecimientoId, c.recursoId);
      }
      setUx02ActionMsg("Canchas activadas correctamente.");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleEmitirDeclaracion() {
    const rev = estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima;
    if (rev === null || rev === undefined) {
      setUx02ActionError("Primero configura al menos una cancha antes de registrar la declaración.");
      return;
    }
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      await postDeclaracionCompromisosHttps(
        establecimientoId,
        { tipo: declaracionTipo, revisionEspacial: rev },
        createIdempotencyKey(),
      );
      setUx02ActionMsg("Manifestación del propietario registrada.");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleRevocarDeclaracion(declaracionId: string) {
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    try {
      await postRevocarDeclaracionHttps(
        establecimientoId,
        declaracionId,
        "Actualización de compromisos externos por el propietario",
        createIdempotencyKey(),
      );
      setUx02ActionMsg("Declaración revocada. Registra una nueva manifestación cuando estés listo.");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(mensajeAccionUx02(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  return (
    <div className="cf01-page">
      <header className="cf01-page-header">
        <div>
          <div className="m02-eyebrow">Configuración de canchas</div>
          <h1 className="m02-page-title">{placeName || "Configuración de canchas"}</h1>
          <p className="m02-page-subtitle">
            Administra tus canchas independientes y, si cuentas con una cancha grande, configura sus divisiones opcionales.
          </p>
        </div>
        <div className="cf01-header-actions">
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => setNuevaCanchaOpen((prev) => !prev)}
            data-testid="btn-anadir-cancha"
          >
            <Cf01Icon kind="plus" size={16} />
            <span>Añadir cancha</span>
          </button>
          <a
            href={ownerSpatialHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              setReloadTick((t) => t + 1);
            }}
          >
            <Cf01Icon kind="refresh" size={16} />
            <span>Actualizar vista</span>
          </a>
        </div>
      </header>

      {loading && <Loading text="Cargando configuración de espacios…" />}

      {!loading && loadError && (
        <section className="m02-glass-card cf01-error-card" role="alert">
          <h2>No pudimos cargar la configuración</h2>
          <p>{loadError}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </section>
      )}

      {!loading && espacio && (
        <>
          <section className="cf01-status-strip" aria-labelledby="p18-status-title">
            <h2 id="p18-status-title" className="sr-only">Estado de habilitación y vigencia</h2>
            <div className="cf01-status-cell">
              <span className="cf01-status-icon" aria-hidden="true">
                <Cf01Icon kind="coverage" size={18} />
              </span>
              <div>
                <span className="cf01-status-label">Estado operativo</span>
                <div className="cf01-status-value">
                  <span className={espacio.cobertura === "acreditada" ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                    {espacio.cobertura === "acreditada" ? "Habilitado" : "Pendiente de habilitación"}
                  </span>
                </div>
              </div>
            </div>

            <div className="cf01-status-cell">
              <span className="cf01-status-icon" aria-hidden="true">
                <Cf01Icon kind="history" size={18} />
              </span>
              <div>
                <span className="cf01-status-label">Configuración actual</span>
                <strong className="cf01-status-value">{revisionStatusLabel}</strong>
              </div>
            </div>

            <div className="cf01-status-cell">
              <span className="cf01-status-icon" aria-hidden="true">
                <Cf01Icon kind="calendar" size={18} />
              </span>
              <div>
                <span className="cf01-status-label">
                  {isFutureVigencia ? "Entra en vigor" : "Vigente desde"}
                </span>
                <strong className="cf01-status-value" title={espacio.vigenteDesde ?? undefined}>
                  {espacio.vigenteDesde ? formatLimaHuman(espacio.vigenteDesde) : "Sin fecha programada"}
                </strong>
              </div>
            </div>
          </section>

          {espacio.cobertura === "indeterminada" && (
            <div className="cf01-alert is-warn" role="status">
              <Cf01Icon kind="info" size={18} />
              <div style={{ display: "grid", gap: 6 }}>
                <span>
                  <strong>¿La información sobre tus reservas y horarios ocupados está actualizada?</strong>{" "}
                  La configuración necesita validación operativa antes de publicarse.
                </span>
                <div>
                  <a
                    href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`}
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`);
                    }}
                  >
                    Revisar agenda operativa
                  </a>
                </div>
              </div>
            </div>
          )}

          <section className="m02-glass-card cf01-card" aria-labelledby="canchas-registradas-title" data-testid="canchas-registradas-section">
            {pasoSiguiente && (
              <div
                className={`cf01-alert ${estadoCanchas?.siguientePaso === "listo" ? "is-ok" : "is-warn"}`}
                role="status"
                style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
                data-testid="ux02-siguiente-paso-banner"
              >
                <div>
                  <strong>{pasoSiguiente.titulo}</strong>
                  <p style={{ margin: "4px 0 0" }}>{pasoSiguiente.descripcion}</p>
                </div>
                {pasoSiguiente.accionLabel && pasoSiguiente.ruta && (
                  <a
                    href={pasoSiguiente.ruta}
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(pasoSiguiente.ruta!);
                    }}
                  >
                    {pasoSiguiente.accionLabel}
                  </a>
                )}
                {estadoCanchas?.siguientePaso === "activar_canchas" && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary m02-btn-sm"
                    disabled={ux02Submitting}
                    onClick={() => void handleActivarCanchasPendientes()}
                  >
                    {ux02Submitting ? "Activando…" : pasoSiguiente.accionLabel}
                  </button>
                )}
              </div>
            )}

            {infoRevision && (
              <div
                style={{
                  marginBottom: 14,
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  background: "var(--surface)",
                  display: "grid",
                  gap: 6,
                }}
                data-testid="ux02-estado-revision"
              >
                <div>
                  <strong>{infoRevision.textoActual}</strong>
                </div>
                {infoRevision.esProgramada && infoRevision.textoProgramada && (
                  <div className="m02-hint" style={{ color: "var(--brand-dark)", fontWeight: 600 }}>
                    {infoRevision.textoProgramada} — La nueva distribución se habilitará automáticamente al entrar en vigor.
                  </div>
                )}
              </div>
            )}

            {ux02ActionMsg && (
              <div className="cf01-alert is-ok" role="status" style={{ marginBottom: 12 }}>
                {ux02ActionMsg}
              </div>
            )}
            {ux02ActionError && (
              <div className="cf01-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {ux02ActionError}
              </div>
            )}

            {canchasSinEspacio(estadoCanchas).length > 0 && (
              <div className="cf01-alert is-warn" style={{ marginBottom: 14, display: "grid", gap: 10 }} data-testid="canchas-sin-espacio">
                <div>
                  <strong>Canchas sin espacio en la distribución</strong>
                  <p style={{ margin: "4px 0 0" }}>
                    {canchasSinEspacio(estadoCanchas).map((c) => c.nombre).join(", ")}
                    {canchasSinEspacio(estadoCanchas).length === 1
                      ? " aún no tiene un espacio propio, por lo que no puede recibir reservas. Incorpórala como cancha independiente; las demás canchas no cambian."
                      : " aún no tienen un espacio propio, por lo que no pueden recibir reservas. Incorpóralas como canchas independientes; las demás canchas no cambian."}
                  </p>
                </div>
                <label className="up-check-label" data-testid="declaracion-incorporar">
                  <input
                    type="checkbox"
                    checked={declaracionIncorporarConfirmada}
                    onChange={(e) => setDeclaracionIncorporarConfirmada(e.target.checked)}
                    disabled={ux02Submitting}
                  />
                  <span>{TEXTO_DECLARACION_A}</span>
                </label>
                <button
                  type="button"
                  className="m02-btn m02-btn-primary m02-btn-sm"
                  style={{ justifySelf: "start" }}
                  disabled={ux02Submitting || !declaracionIncorporarConfirmada}
                  onClick={() => void handleIncorporarCanchas()}
                >
                  {ux02Submitting
                    ? "Incorporando…"
                    : canchasSinEspacio(estadoCanchas).length === 1
                      ? "Incorporar como cancha independiente"
                      : "Incorporar como canchas independientes"}
                </button>
              </div>
            )}

            {nuevaCanchaOpen && (
              <div
                style={{
                  marginBottom: 16,
                  padding: 16,
                  borderRadius: 14,
                  border: "1px solid var(--brand)",
                  background: "#faf8ff",
                  display: "grid",
                  gap: 12,
                }}
                data-testid="form-cancha-independiente"
              >
                <strong>Nueva cancha independiente</strong>
                <label>
                  Nombre de la cancha
                  <input
                    type="text"
                    value={nuevaCanchaNombre}
                    onChange={(e) => setNuevaCanchaNombre(e.target.value)}
                    placeholder="Ej. Cancha 1"
                    disabled={ux02Submitting}
                  />
                </label>
                <label className="up-check-label">
                  <input
                    type="checkbox"
                    checked={nuevaCanchaActivar}
                    onChange={(e) => setNuevaCanchaActivar(e.target.checked)}
                    disabled={ux02Submitting}
                  />
                  <span>Activar cancha al guardar</span>
                </label>
                <label className="up-check-label" data-testid="declaracion-alta-independiente">
                  <input
                    type="checkbox"
                    checked={declaracionAltaConfirmada}
                    onChange={(e) => setDeclaracionAltaConfirmada(e.target.checked)}
                    disabled={ux02Submitting}
                  />
                  <span>{TEXTO_DECLARACION_A}</span>
                </label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    disabled={ux02Submitting}
                    onClick={() => setNuevaCanchaOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    disabled={ux02Submitting || !declaracionAltaConfirmada}
                    onClick={() => void handleCrearCanchaIndependiente()}
                  >
                    {ux02Submitting ? "Guardando…" : "Guardar cancha"}
                  </button>
                </div>
              </div>
            )}

            <div className="cf01-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 id="canchas-registradas-title" className="cf01-card-title">
                  Canchas registradas ({estadoCanchas ? estadoCanchas.canchas.length : canchasResumen.length})
                </h2>
                <p className="cf01-card-subtitle">
                  Cada cancha nueva es independiente por defecto. Si una cancha puede dividirse en dos, usa el asistente opcional.
                </p>
              </div>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setAssistantOpen((prev) => !prev)}
                data-testid="toggle-asistente-divisible"
              >
                {assistantOpen ? "Ocultar asistente de divisiones" : "Configurar cancha divisible"}
              </button>
            </div>

            {estadoCanchas ? (
              estadoCanchas.canchas.length === 0 ? (
                <p className="m02-muted" style={{ margin: 0 }}>
                  Aún no tienes canchas registradas. Pulsa «Añadir cancha» para crear tu primera cancha independiente.
                </p>
              ) : (
                <div className="cf01-table-wrap">
                  <table className="cf01-table" aria-label="Canchas del establecimiento">
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Distribución</th>
                        <th>Vigencia actual</th>
                        <th>Estado comercial</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estadoCanchas.canchas.map((c) => {
                        const esProgramada = c.pendientes.includes("vigencia_programada") || c.papelVigente === null;
                        return (
                          <tr key={c.recursoId}>
                            <td><strong>{c.nombre}</strong></td>
                            <td>{describirPapelCancha(c)}</td>
                            <td>
                              {esProgramada ? (
                                <span className="cf01-badge is-warn">Programada (aún no rige)</span>
                              ) : c.pendientes.length > 0 ? (
                                <span className="cf01-badge is-warn">
                                  {c.pendientes.map(describirPendienteCancha).join(" · ")}
                                </span>
                              ) : (
                                <span className="cf01-badge is-ok">Vigente</span>
                              )}
                            </td>
                            <td>
                              <span className={c.publicable ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                                {c.publicable ? "Publicable" : c.activo ? "Activa (con pendientes)" : "Pendiente de activar"}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <a
                                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
                                  className="m02-btn m02-btn-secondary m02-btn-sm"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
                                  }}
                                >
                                  Horarios
                                </a>
                                <a
                                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`}
                                  className="m02-btn m02-btn-secondary m02-btn-sm"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`);
                                  }}
                                >
                                  Tarifas y detalle
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : canchasResumen.length === 0 ? (
              <p className="m02-muted" style={{ margin: 0 }}>
                Aún no tienes canchas registradas. Pulsa «Añadir cancha» para crear tu primera cancha independiente.
              </p>
            ) : (
              <div className="cf01-table-wrap">
                <table className="cf01-table" aria-label="Canchas del establecimiento">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Distribución</th>
                      <th>Configuración</th>
                      <th>Estado comercial</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {canchasResumen.map((c) => (
                      <tr key={c.recursoId}>
                        <td><strong>{c.nombre}</strong></td>
                        <td>{c.etiquetaDistribucion}</td>
                        <td>{c.estadoConfiguracion}</td>
                        <td>
                          <span className={c.activo ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                            {c.estadoComercial}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <a
                              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
                              className="m02-btn m02-btn-secondary m02-btn-sm"
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`);
                              }}
                            >
                              Horarios
                            </a>
                            <a
                              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`}
                              className="m02-btn m02-btn-secondary m02-btn-sm"
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`);
                              }}
                            >
                              Tarifas y detalle
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {estadoCanchas && (
              <div
                style={{
                  marginTop: 14,
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  background: "var(--surface)",
                  display: "grid",
                  gap: 10,
                }}
                data-testid="ux02-declaracion-propietario"
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>Manifestación del propietario sobre sus compromisos externos</strong>
                  <span className={estadoCanchas.declaracion.estado === "vigente" ? "cf01-badge is-ok" : "cf01-badge is-warn"}>
                    {estadoCanchas.declaracion.estado === "vigente"
                      ? "Vigente"
                      : estadoCanchas.declaracion.estado === "ausente"
                        ? "Sin declaración"
                        : `Estado: ${estadoCanchas.declaracion.estado}`}
                  </span>
                </div>
                {estadoCanchas.declaracion.estado === "vigente" ? (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="m02-hint">
                      Vigencia: {formatLimaHuman(estadoCanchas.declaracion.ventana.inicio)} – {formatLimaHuman(estadoCanchas.declaracion.ventana.fin)}
                    </span>
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary m02-btn-sm"
                      disabled={ux02Submitting}
                      onClick={() => {
                        if (estadoCanchas.declaracion.estado === "vigente") {
                          void handleRevocarDeclaracion(estadoCanchas.declaracion.declaracionId);
                        }
                      }}
                    >
                      Revocar manifestación
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
                    <label style={{ flex: "1 1 240px" }}>
                      Tipo de manifestación
                      <select
                        value={declaracionTipo}
                        onChange={(e) => setDeclaracionTipo(e.target.value as UX02DeclaracionTipo)}
                        disabled={ux02Submitting}
                      >
                        <option value="sin_compromisos_pendientes">Sin compromisos externos pendientes</option>
                        <option value="compromisos_registrados">Mis compromisos externos ya están registrados</option>
                        <option value="requiere_revision">Requiere revisión posterior</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="m02-btn m02-btn-primary"
                      disabled={ux02Submitting}
                      onClick={() => void handleEmitirDeclaracion()}
                    >
                      {ux02Submitting ? "Registrando…" : "Registrar manifestación"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {assistantOpen && (
              <div
                style={{
                  marginTop: 14,
                  padding: 16,
                  borderRadius: 14,
                  border: "1px solid var(--brand)",
                  background: "#faf8ff",
                  display: "grid",
                  gap: 14,
                }}
                data-testid="asistente-cancha-divisible"
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>Asistente de cancha divisible · Paso {assistantStep} de 5</strong>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {([1, 2, 3, 4, 5] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={assistantStep === s ? "m02-btn m02-btn-primary m02-btn-sm" : "m02-btn m02-btn-secondary m02-btn-sm"}
                        onClick={() => setAssistantStep(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {assistantStep === 1 && (
                  <div style={{ display: "grid", gap: 10 }}>
                    <label>
                      Nombre de la cancha principal
                      <input
                        type="text"
                        value={nombreCompleta}
                        onChange={(e) => setNombreCompleta(e.target.value)}
                        placeholder="Ej. Cancha Principal"
                      />
                    </label>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button type="button" className="m02-btn m02-btn-primary" onClick={() => setAssistantStep(2)}>
                        Siguiente →
                      </button>
                    </div>
                  </div>
                )}

                {assistantStep === 2 && (
                  <div style={{ display: "grid", gap: 10 }}>
                    <label className="up-check-label">
                      <input
                        type="checkbox"
                        checked={esDivisible}
                        onChange={(e) => setEsDivisible(e.target.checked)}
                      />
                      <span>Esta cancha puede dividirse en dos</span>
                    </label>
                    <p className="m02-hint" style={{ margin: 0 }}>
                      {esDivisible
                        ? "Se configurará una cancha completa y dos divisiones independientes."
                        : "La cancha funcionará como un único recurso independiente."}
                    </p>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setAssistantStep(1)}>
                        ← Anterior
                      </button>
                      <button
                        type="button"
                        className="m02-btn m02-btn-primary"
                        onClick={() => setAssistantStep(esDivisible ? 3 : 4)}
                      >
                        Siguiente →
                      </button>
                    </div>
                  </div>
                )}

                {assistantStep === 3 && (
                  <div style={{ display: "grid", gap: 10 }}>
                    {!esDivisible ? (
                      <p className="m02-hint" style={{ margin: 0 }}>
                        Esta cancha está configurada como independiente. Activa «Esta cancha puede dividirse en dos» en el paso anterior si necesitas divisiones.
                      </p>
                    ) : (
                      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))" }}>
                        <label>
                          Nombre de la primera división
                          <input
                            type="text"
                            value={nombreDivA}
                            onChange={(e) => setNombreDivA(e.target.value)}
                            placeholder="Cancha A"
                          />
                        </label>
                        <label>
                          Nombre de la segunda división
                          <input
                            type="text"
                            value={nombreDivB}
                            onChange={(e) => setNombreDivB(e.target.value)}
                            placeholder="Cancha B"
                          />
                        </label>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setAssistantStep(2)}>
                        ← Anterior
                      </button>
                      <button type="button" className="m02-btn m02-btn-primary" onClick={() => setAssistantStep(4)}>
                        Siguiente: Ver diagrama →
                      </button>
                    </div>
                  </div>
                )}

                {assistantStep === 4 && (
                  <div style={{ display: "grid", gap: 10 }}>
                    <SpatialLayoutDiagram
                      unidades={previewDivisible.unidades}
                      asignaciones={previewDivisible.asignaciones}
                      resourceNames={previewDivisible.resourceNames}
                      categoria={placeCategory}
                      unitLabels={previewDivisible.unitLabels}
                    />
                    <p className="m02-hint" style={{ margin: 0 }}>
                      {esDivisible
                        ? `Una reserva de ${nombreCompleta || "Cancha Principal"} bloquea ${nombreDivA || "Cancha A"} y ${nombreDivB || "Cancha B"}. Una reserva de ${nombreDivA || "Cancha A"} permite reservar ${nombreDivB || "Cancha B"}.`
                        : `${nombreCompleta || "Cancha Principal"} funciona de manera independiente.`}
                    </p>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary"
                        onClick={() => setAssistantStep(esDivisible ? 3 : 2)}
                      >
                        ← Anterior
                      </button>
                      <button type="button" className="m02-btn m02-btn-primary" onClick={() => setAssistantStep(5)}>
                        Siguiente: Revisar →
                      </button>
                    </div>
                  </div>
                )}

                {assistantStep === 5 && (
                  <div style={{ display: "grid", gap: 10 }}>
                    <label className="up-check-label" data-testid="declaracion-alta-divisible">
                      <input
                        type="checkbox"
                        checked={declaracionAltaConfirmada}
                        onChange={(e) => setDeclaracionAltaConfirmada(e.target.checked)}
                        disabled={ux02Submitting}
                      />
                      <span>{TEXTO_DECLARACION_A}</span>
                    </label>
                    <div>
                      <strong>Resumen de la configuración</strong>
                      <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                        {esDivisible
                          ? `${nombreCompleta || "Cancha Principal"} divisible en ${nombreDivA || "Cancha A"} y ${nombreDivB || "Cancha B"}.`
                          : `${nombreCompleta || "Cancha Principal"} como cancha independiente.`}
                      </p>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setAssistantStep(4)}>
                        ← Anterior
                      </button>
                      <button
                        type="button"
                        className="m02-btn m02-btn-primary"
                        disabled={ux02Submitting || !declaracionAltaConfirmada}
                        onClick={() => void handleConfirmarAsistenteDivisible()}
                      >
                        {ux02Submitting ? "Guardando…" : "Confirmar"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="m02-glass-card cf01-instant-bar" aria-label="Consultar configuración en una fecha y hora">
            <CivilDateTimePicker
              label="Consultar distribución vigente en otra fecha y hora"
              value={fechaHoraConsulta}
              onChange={setFechaHoraConsulta}
              idPrefix="p18-consulta"
            />
            <div className="cf01-instant-actions">
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                <Cf01Icon kind="clock" size={16} />
                <span>Consultar fecha</span>
              </button>
              {fechaHoraConsulta && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  onClick={() => setFechaHoraConsulta("")}
                >
                  Ver actual
                </button>
              )}
            </div>
          </section>

          {pendingOp && (
            <section className="m02-glass-card cf01-alert is-warn" role="alert">
              <div>
                <h2>Guardado pendiente de confirmación</h2>
                <p>{pendingOp.uncertainReason}</p>
                <div className="m02-row" style={{ marginTop: "10px" }}>
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    disabled={submitting}
                    onClick={handleRetryPending}
                  >
                    {submitting ? "Reintentando…" : "Reintentar guardado"}
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    disabled={submitting}
                    onClick={handleDiscardPendingAfterReconcile}
                  >
                    Recargar estado actual
                  </button>
                </div>
              </div>
            </section>
          )}

          <div className="cf01-two-col">
            <div className="cf01-col-main">
              <SpatialLayoutDiagram
                unidades={availableUnits}
                asignaciones={draftAsignacionesList}
                resourceNames={resourceNames}
                categoria={placeCategory}
                unitLabels={unitLabels}
                onEditDistribution={focusEditor}
              />

              <section className="m02-glass-card cf01-card" aria-labelledby="p18-history-title">
                <div className="cf01-card-header">
                  <div className="cf01-card-title-group">
                    <span className="cf01-card-icon" aria-hidden="true">
                      <Cf01Icon kind="history" size={20} />
                    </span>
                    <div>
                      <h2 id="p18-history-title" className="cf01-card-title">
                        Historial de configuraciones ({espacio.historial.length})
                      </h2>
                      <p className="cf01-card-subtitle">
                        Versiones guardadas y su fecha de entrada en vigor.
                      </p>
                    </div>
                  </div>
                </div>

                {espacio.historial.length === 0 ? (
                  <p className="m02-muted">Aún no hay configuraciones guardadas.</p>
                ) : (
                  <div className="cf01-table-wrap">
                    <table className="cf01-table">
                      <thead>
                        <tr>
                          <th>Estado</th>
                          <th>Vigente desde</th>
                        </tr>
                      </thead>
                      <tbody>
                        {espacio.historial.map((h) => {
                          const isCurrent = espacio.revision === h.revision;
                          const isFuture = isFutureTimestamp(h.vigenteDesde);
                          return (
                            <tr key={h.revision}>
                              <td>
                                <span className={isCurrent ? "cf01-badge is-ok" : isFuture ? "cf01-badge is-warn" : "cf01-badge is-neutral"}>
                                  {isCurrent ? "Vigente" : isFuture ? "Programada" : "Registrada"}
                                </span>
                              </td>
                              <td title={h.vigenteDesde}>{formatLimaHuman(h.vigenteDesde)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <details className="cf01-tech-details">
                  <summary>Detalles técnicos avanzados (solo soporte)</summary>
                  <p className="m02-muted">
                    Establecimiento: <code>{espacio.establecimientoId}</code> · Cobertura: <code>{espacio.cobertura}</code> · revisionEsperada: <code>{espacio.revisionUltima ?? "null"}</code>
                  </p>
                  {availableUnits.length > 0 && (
                    <ul className="cf01-tech-list">
                      {availableUnits.map((u) => (
                        <li key={u}>
                          <strong>{unitLabels[u]}</strong> · identificador interno: <code>{u}</code>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </section>
            </div>

            <div className="cf01-col-side">
              <section className="m02-glass-card cf01-card" aria-labelledby="p18-relations-summary">
                <div className="cf01-card-header">
                  <div className="cf01-card-title-group">
                    <span className="cf01-card-icon" aria-hidden="true">
                      <Cf01Icon kind="space" size={20} />
                    </span>
                    <h2 id="p18-relations-summary" className="cf01-card-title">Resumen de distribución</h2>
                  </div>
                </div>
                <div className="cf01-relation-pill">
                  <span>Modalidad espacial:</span>
                  <strong>{kindCommercialLabel}</strong>
                </div>
                <div className="cf01-kpi-pair">
                  <div className="cf01-kpi-mini">
                    <span className="cf01-status-label">Espacios físicos</span>
                    <strong>{availableUnits.length}</strong>
                  </div>
                  <div className="cf01-kpi-mini">
                    <span className="cf01-status-label">Recursos configurados</span>
                    <strong>{draftAsignacionesList.length}</strong>
                  </div>
                </div>
              </section>

              <section ref={editorSectionRef} className="m02-glass-card cf01-card" aria-labelledby="p18-editor-title">
                <div className="cf01-card-header">
                  <div className="cf01-card-title-group">
                    <span className="cf01-card-icon" aria-hidden="true">
                      <Cf01Icon kind="plus" size={20} />
                    </span>
                    <div>
                      <h2 id="p18-editor-title" className="cf01-card-title">Configurar espacios en 3 pasos</h2>
                      <p className="cf01-card-subtitle">
                        Define tus espacios físicos, relaciónalos con tus recursos y confirma el cambio.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="cf01-alert is-warn" role="note" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span>
                    Editor avanzado: solo guarda distribuciones validadas técnicamente por el operador. Para añadir canchas,
                    crear una cancha divisible o incorporar canchas sin espacio, usa «Canchas registradas».
                  </span>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    onClick={() =>
                      document.querySelector("[data-testid=canchas-registradas-section]")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    Ir a Canchas registradas
                  </button>
                </div>

                <div className="cf01-wizard-steps" role="tablist" aria-label="Pasos de configuración espacial">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={wizardStep === 1}
                    className={wizardStep === 1 ? "cf01-step-btn is-active" : "cf01-step-btn"}
                    onClick={() => setWizardStep(1)}
                  >
                    <strong>Paso 1</strong>
                    <span>Añadir espacios</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={wizardStep === 2}
                    className={wizardStep === 2 ? "cf01-step-btn is-active" : "cf01-step-btn"}
                    onClick={() => setWizardStep(2)}
                  >
                    <strong>Paso 2</strong>
                    <span>Relacionar recursos</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={wizardStep === 3}
                    className={wizardStep === 3 ? "cf01-step-btn is-active" : "cf01-step-btn"}
                    onClick={() => setWizardStep(3)}
                  >
                    <strong>Paso 3</strong>
                    <span>Revisar y confirmar</span>
                  </button>
                </div>

                <div className="cf01-form-stack">
                  {wizardStep === 1 && (
                    <>
                      <div className="cf01-alias-row">
                        <label style={{ flex: "1 1 180px" }}>
                          Nombre del nuevo espacio físico
                          <input
                            type="text"
                            value={aliasInput}
                            placeholder="ej. zona_norte"
                            onChange={(e) => setAliasInput(e.target.value)}
                          />
                        </label>
                        <button type="button" className="m02-btn m02-btn-secondary" onClick={addAliasUnit}>
                          Añadir espacio
                        </button>
                      </div>
                      <div className="cf01-assignment-card">
                        <strong>Espacios disponibles ({availableUnits.length})</strong>
                        {availableUnits.length === 0 ? (
                          <p className="m02-muted">Aún no hay espacios físicos. Añade al menos uno para continuar.</p>
                        ) : (
                          <div className="cf01-unit-checks">
                            {availableUnits.map((u) => (
                              <span key={u} className="cf01-badge is-neutral">{unitLabels[u]}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="cf01-wizard-nav">
                        <span />
                        <button type="button" className="m02-btn m02-btn-primary" onClick={() => setWizardStep(2)}>
                          Siguiente: Relacionar recursos →
                        </button>
                      </div>
                    </>
                  )}

                  {wizardStep === 2 && (
                    <>
                      <div>
                        <h3 className="cf01-subhead">Elige qué espacios ocupa cada recurso ({resources.length})</h3>
                        {resources.length === 0 ? (
                          <p className="m02-muted">No hay recursos registrados en este establecimiento.</p>
                        ) : (
                          <div className="cf01-assignment-list">
                            {resources.map((r) => {
                              const assigned = draftAssignments[r.recursoId] ?? [];
                              return (
                                <div key={r.recursoId} className="cf01-assignment-card">
                                  <div className="cf01-assignment-head">
                                    <strong>{r.nombre}</strong>
                                    <span className="cf01-badge is-neutral">
                                      {assigned.length > 1
                                        ? "Espacio combinado"
                                        : assigned.length === 1
                                          ? "Espacio individual"
                                          : "Sin asignar"}
                                    </span>
                                  </div>
                                  {availableUnits.length === 0 ? (
                                    <p className="m02-muted">Vuelve al Paso 1 para añadir espacios físicos.</p>
                                  ) : (
                                    <div className="cf01-unit-checks">
                                      {availableUnits.map((u) => {
                                        const checked = assigned.includes(u);
                                        return (
                                          <label
                                            key={u}
                                            className={checked ? "cf01-unit-check is-checked" : "cf01-unit-check"}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() => toggleUnitAssignment(r.recursoId, u)}
                                            />
                                            <span>{unitLabels[u]}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className="cf01-wizard-nav">
                        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setWizardStep(1)}>
                          ← Paso anterior
                        </button>
                        <button type="button" className="m02-btn m02-btn-primary" onClick={() => setWizardStep(3)}>
                          Siguiente: Revisar y confirmar →
                        </button>
                      </div>
                    </>
                  )}

                  {wizardStep === 3 && (
                    <>
                      <CivilDateTimePicker
                        label="Fecha y hora de entrada en vigor"
                        value={vigenciaDesde}
                        onChange={setVigenciaDesde}
                        required
                        idPrefix="p18-vigencia"
                      />

                      <div className="cf01-assignment-card">
                        <strong>Resumen a guardar</strong>
                        <p className="m02-muted">
                          {availableUnits.length} espacio(s) físico(s) · {draftAsignacionesList.length} recurso(s) relacionado(s) · {kindCommercialLabel}.
                        </p>
                        {draftAsignacionesList.map((a) => (
                          <div key={a.recursoId} style={{ fontSize: "0.86rem" }}>
                            <strong>{resourceNames[a.recursoId] ?? a.recursoId}:</strong>{" "}
                            {a.unidades.map((u) => unitLabels[u] ?? u).join(" + ")}
                          </div>
                        ))}
                      </div>

                      {missingRequirementReason && (
                        <div className="cf01-alert is-warn" role="status">
                          <Cf01Icon kind="info" size={16} />
                          <span>{missingRequirementReason}</span>
                        </div>
                      )}

                      {formError && (
                        <div className="cf01-alert is-error" role="alert">
                          <div>
                            <p>{formError}</p>
                            {conflictReloadNeeded && (
                              <button
                                type="button"
                                className="m02-btn m02-btn-secondary"
                                style={{ marginTop: "8px" }}
                                onClick={() => {
                                  setConflictReloadNeeded(false);
                                  setFormError(undefined);
                                  setReloadTick((t) => t + 1);
                                }}
                              >
                                Recargar configuración actual
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {saveNotice && (
                        <div className="cf01-alert is-ok" role="status">
                          {saveNotice}
                        </div>
                      )}

                      <div className="cf01-wizard-nav">
                        <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setWizardStep(2)}>
                          ← Paso anterior
                        </button>
                        <button
                          type="button"
                          className="m02-btn m02-btn-primary"
                          disabled={submitting || Boolean(pendingOp) || Boolean(missingRequirementReason)}
                          onClick={handleSaveNewProposal}
                        >
                          <Cf01Icon kind="save" size={16} />
                          <span>{submitting ? "Guardando…" : "Guardar configuración espacial"}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
