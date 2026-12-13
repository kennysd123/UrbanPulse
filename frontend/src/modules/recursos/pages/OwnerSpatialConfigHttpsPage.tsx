import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { createIdempotencyKey } from "../../../shared/api/idempotency";
import { Cf01Icon, CivilDateTimePicker } from "../../../shared/components/Cf01Ui";
import "../../../shared/components/cf01.css";
import { Loading } from "../../../shared/components/States";
import { formatearFecha, formatearFechaHora, formatearHora } from "../../../shared/format/fechaHora";
import { formatLimaHuman, isFutureTimestamp } from "../../../shared/utils/civilDateTime";
import {
  ConfirmModal,
  ejecutarColaFotografiasBorrador,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  limitesGaleriaPorDefecto,
  mapearFotosPorRecursosCreados,
  PhotoDraftSelector,
  revocarUrlsBorrador,
  useIdentityIsolation,
  type DraftPhotoItem,
  type M02Categoria,
} from "../../establecimientos";
import { loginRoute } from "../../usuarios";
import {
  describeOwnerCanchasError,
  getConfiguracionCanchasHttps,
  isUncertainOwnerCanchasError,
  postConfiguracionCanchasHttps,
  postDeclaracionCompromisosHttps,
  postRevocarDeclaracionHttps,
  UX02ConfiguracionConflictError,
} from "../api/canchasUx02.https.api";
import {
  getSpatialConfigurationHttps,
  ownerSpatialHttpsRoute,
  spatialEntryHttpsRoute,
} from "../api/espacio.https.api";
import { activateOwnerResourceHttps, listOwnerResourcesHttps } from "../api/recursos.https.api";
import { CanchasProgressiveWizard } from "../components/CanchasProgressiveWizard";
import { ConflictosCompromisosPanel } from "../components/ConflictosCompromisosPanel";
import { SharedCanchasConfigPanel } from "../components/SharedCanchasConfigPanel";
import { classifySpatialConfiguration, SpatialLayoutDiagram } from "../components/SpatialLayoutDiagram";
import type {
  ADM01DetalleConflictos,
  UX02CanchaEstado,
  UX02ConfiguracionCanchasRequest,
  UX02DeclaracionTipo,
  UX02EstadoCanchas,
} from "../types/canchasUx02.https";
import { isValidCivilSecondIso, type CF01Espacio } from "../types/espacio.https";
import type { M03Recurso } from "../types/recurso.https";
import {
  canchasSinEspacio,
  clasificarCanchasEstablecimiento,
  construirPayloadCanchaDivisible,
  construirPayloadCanchaIndependiente,
  construirPayloadIncorporarCanchas,
  construirPayloadRetirarCancha,
  construirPayloadSepararCancha,
  describirEstadoRevision,
  describirPendienteCancha,
  describirSiguientePaso,
  evaluarEstadoEfectivoCancha,
  generarVistaPreviaDivisible,
  resumirActivacionCanchas,
  type ResumenActivacionCanchas,
} from "../utils/canchasConfigAssistant";
import { clasificarEstadoActivacionCanchaUx03 } from "../utils/ux03CanchasWizardUtils";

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
  const [placeAdminSuspended, setPlaceAdminSuspended] = useState(false);
  const [wizardUx03Dismissed, setWizardUx03Dismissed] = useState(false);
  const [wizardUx03ForcedOpen, setWizardUx03ForcedOpen] = useState(false);
  const [sharedPanelOpen, setSharedPanelOpen] = useState(false);
  const [resources, setResources] = useState<M03Recurso[]>([]);
  const [espacio, setEspacio] = useState<CF01Espacio | null>(null);
  const [estadoCanchas, setEstadoCanchas] = useState<UX02EstadoCanchas | null>(null);
  const [fechaHoraConsulta, setFechaHoraConsulta] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // Mensajes operativos, conflictos 409 y estados inciertos
  const [ux02ActionMsg, setUx02ActionMsg] = useState<string>();
  // ADM01-E §6: resultado de la activación solicitada (activa, o registrada e inactiva con lo que falta).
  const [activacionResumen, setActivacionResumen] = useState<ResumenActivacionCanchas | null>(null);
  const [ux02ActionError, setUx02ActionError] = useState<string>();
  const [ux02UncertainMsg, setUx02UncertainMsg] = useState<string>();
  const [conflictosOcupacion, setConflictosOcupacion] = useState<ADM01DetalleConflictos | null>(null);
  const [pendingConflictPayload, setPendingConflictPayload] = useState<{
    build: (vigenciaSugerida: string) => UX02ConfiguracionCanchasRequest;
    successMessage: string;
    fotosPorRefSnapshot?: Record<string, DraftPhotoItem[]>;
    clearChosenDraftPhotos?: () => void;
  } | null>(null);
  const [ux02Submitting, setUx02Submitting] = useState(false);
  const submitLockRef = useRef(false);
  const limitesRecurso = limitesGaleriaPorDefecto("recurso");

  // Fotografías opcionales por cancha nueva planificada en operaciones compuestas
  const [fotosIndependiente, setFotosIndependiente] = useState<DraftPhotoItem[]>([]);
  const [fotosAssistantPrincipal, setFotosAssistantPrincipal] = useState<DraftPhotoItem[]>([]);
  const [fotosDivA, setFotosDivA] = useState<DraftPhotoItem[]>([]);
  const [fotosDivB, setFotosDivB] = useState<DraftPhotoItem[]>([]);
  const [postCompositeUploads, setPostCompositeUploads] = useState<
    Array<{
      ref: string;
      recursoId: string;
      nombre: string;
      items: DraftPhotoItem[];
      cargadas: number;
      totalValidas: number;
      avisoGeneral?: string;
    }>
  >([]);
  const allCompositePhotosRef = useRef<DraftPhotoItem[]>([]);
  allCompositePhotosRef.current = [
    ...fotosIndependiente,
    ...fotosAssistantPrincipal,
    ...fotosDivA,
    ...fotosDivB,
    ...postCompositeUploads.flatMap((g) => g.items),
  ];

  useEffect(() => {
    return () => {
      revocarUrlsBorrador(allCompositePhotosRef.current);
    };
  }, []);

  // Alta independiente
  const [nuevaCanchaOpen, setNuevaCanchaOpen] = useState(false);
  const [nuevaCanchaNombre, setNuevaCanchaNombre] = useState("");
  const [nuevaCanchaActivar, setNuevaCanchaActivar] = useState(true);
  const [nuevaCanchaProgramar, setNuevaCanchaProgramar] = useState(false);
  const [nuevaCanchaVigencia, setNuevaCanchaVigencia] = useState<string>(defaultProspectiveLimaIso);
  const [declaracionAltaConfirmada, setDeclaracionAltaConfirmada] = useState(false);

  // Incorporación de canchas sin espacio
  const [declaracionIncorporarConfirmada, setDeclaracionIncorporarConfirmada] = useState(false);

  // Declaración independiente
  const [declaracionTipo, setDeclaracionTipo] = useState<UX02DeclaracionTipo>("sin_compromisos_pendientes");

  // Asistente guiado de cancha divisible / combinación de independientes
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantStep, setAssistantStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [modoPrincipal, setModoPrincipal] = useState<"nueva" | "existente">("nueva");
  const [principalExistenteId, setPrincipalExistenteId] = useState<string>("");
  const [nombreCompleta, setNombreCompleta] = useState("Cancha Principal");
  const [esDivisible, setEsDivisible] = useState(true);
  const [modoDivA, setModoDivA] = useState<"nueva" | "existente">("nueva");
  const [divAExistenteId, setDivAExistenteId] = useState<string>("");
  const [nombreDivA, setNombreDivA] = useState("Cancha A");
  const [modoDivB, setModoDivB] = useState<"nueva" | "existente">("nueva");
  const [divBExistenteId, setDivBExistenteId] = useState<string>("");
  const [nombreDivB, setNombreDivB] = useState("Cancha B");
  const [assistantProgramar, setAssistantProgramar] = useState(false);
  const [assistantVigencia, setAssistantVigencia] = useState<string>(defaultProspectiveLimaIso);
  const [declaracionAssistantConfirmada, setDeclaracionAssistantConfirmada] = useState(false);

  // Modal de separación de cancha divisible (2 variantes)
  const [separarTarget, setSepararTarget] = useState<UX02CanchaEstado | null>(null);
  const [separarConservar, setSepararConservar] = useState<"completa" | "partes">("partes");
  const [separarProgramar, setSepararProgramar] = useState(false);
  const [separarVigencia, setSepararVigencia] = useState<string>(defaultProspectiveLimaIso);
  const [separarDeclaracionOk, setSepararDeclaracionOk] = useState(false);

  // Modal de retiro de cancha independiente
  const [retirarTarget, setRetirarTarget] = useState<UX02CanchaEstado | null>(null);
  const [retirarProgramar, setRetirarProgramar] = useState(false);
  const [retirarVigencia, setRetirarVigencia] = useState<string>(defaultProspectiveLimaIso);
  const [retirarDeclaracionOk, setRetirarDeclaracionOk] = useState(false);

  useEffect(() => {
    revocarUrlsBorrador(allCompositePhotosRef.current);
    setFotosIndependiente([]);
    setFotosAssistantPrincipal([]);
    setFotosDivA([]);
    setFotosDivB([]);
    setPostCompositeUploads([]);
    setEspacio(null);
    setWizardUx03ForcedOpen(false);
    setWizardUx03Dismissed(false);
    setSharedPanelOpen(false);
    setEstadoCanchas(null);
    setResources([]);
    setPlaceCategory(undefined);
    setLoadError(undefined);
    setUx02ActionMsg(undefined);
    setUx02ActionError(undefined);
    setUx02UncertainMsg(undefined);
    setConflictosOcupacion(null);
    setPendingConflictPayload(null);
    setSepararTarget(null);
    setRetirarTarget(null);
    submitLockRef.current = false;
    setUx02Submitting(false);
  }, [identityKey, establecimientoId]);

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
      setLoadError("Selecciona una fecha y hora de consulta válidas.");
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
        setPlaceAdminSuspended(est.estadoAdministrativo === "suspendido");
        setResources(resList.recursos);
        setEspacio(esp);
        setEstadoCanchas(cfgCanchas);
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
        setLoadError(describeOwnerCanchasError(err));
        setLoading(false);
        req.finish();
      });

    return () => req.finish();
  }, [validId, establecimientoId, status, identityKey, isAuthorized, operationsSuspended, fechaHoraConsulta, reloadTick, beginRequest, handleAuthError]);

  const resourceNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of resources) map[r.recursoId] = r.nombre;
    for (const c of estadoCanchas?.canchas ?? []) map[c.recursoId] = c.nombre;
    return map;
  }, [resources, estadoCanchas]);

  const effectiveAsignaciones = useMemo(() => espacio?.asignaciones ?? [], [espacio]);
  const effectiveUnits = useMemo(() => espacio?.unidades ?? [], [espacio]);

  const unitLabels = useMemo(() => {
    const map: Record<string, string> = {};
    effectiveUnits.forEach((u, idx) => {
      map[u] = `Espacio ${idx + 1}`;
    });
    return map;
  }, [effectiveUnits]);

  const detectedKind = useMemo(
    () => classifySpatialConfiguration(effectiveAsignaciones),
    [effectiveAsignaciones],
  );

  const kindCommercialLabel =
    detectedKind === "independiente"
      ? "Canchas independientes"
      : detectedKind === "divisible"
        ? "Cancha divisible"
        : "Canchas independientes y divisibles";

  const canchasResumen = useMemo(
    () => clasificarCanchasEstablecimiento(resources, effectiveAsignaciones),
    [resources, effectiveAsignaciones],
  );

  const canchasIndependientesElegibles = useMemo(
    () =>
      (estadoCanchas?.canchas ?? []).filter(
        (c) => !c.fueraDeDistribucion && c.tipo === "independiente",
      ),
    [estadoCanchas],
  );

  const effectivePrincipalName =
    modoPrincipal === "existente" && principalExistenteId
      ? resourceNames[principalExistenteId] ?? "Cancha Principal"
      : nombreCompleta;
  const effectiveDivAName =
    modoDivA === "existente" && divAExistenteId
      ? resourceNames[divAExistenteId] ?? "Cancha A"
      : nombreDivA;
  const effectiveDivBName =
    modoDivB === "existente" && divBExistenteId
      ? resourceNames[divBExistenteId] ?? "Cancha B"
      : nombreDivB;

  const previewDivisible = useMemo(
    () =>
      generarVistaPreviaDivisible({
        nombreCompleta: effectivePrincipalName,
        esDivisible,
        nombreDivisionA: effectiveDivAName,
        nombreDivisionB: effectiveDivBName,
      }),
    [effectivePrincipalName, esDivisible, effectiveDivAName, effectiveDivBName],
  );

  const infoRevision = useMemo(
    () => (estadoCanchas ? describirEstadoRevision(estadoCanchas) : null),
    [estadoCanchas],
  );

  const pasoSiguiente = useMemo(
    () => (estadoCanchas ? describirSiguientePaso(estadoCanchas.siguientePaso, establecimientoId) : null),
    [estadoCanchas, establecimientoId],
  );

  const { canchasEnDistribucion, canchasRetiradasEfectivas } = useMemo(() => {
    if (!estadoCanchas) {
      return {
        canchasEnDistribucion: [] as Array<{ cancha: UX02CanchaEstado; evalInfo: ReturnType<typeof evaluarEstadoEfectivoCancha> }>,
        canchasRetiradasEfectivas: [] as Array<{ cancha: UX02CanchaEstado; evalInfo: ReturnType<typeof evaluarEstadoEfectivoCancha> }>,
      };
    }
    const activas: Array<{ cancha: UX02CanchaEstado; evalInfo: ReturnType<typeof evaluarEstadoEfectivoCancha> }> = [];
    const retiradas: Array<{ cancha: UX02CanchaEstado; evalInfo: ReturnType<typeof evaluarEstadoEfectivoCancha> }> = [];
    for (const c of estadoCanchas.canchas) {
      const evalInfo = evaluarEstadoEfectivoCancha(c, estadoCanchas);
      if (evalInfo.situacion === "retirada_efectiva") {
        retiradas.push({ cancha: c, evalInfo });
      } else {
        activas.push({ cancha: c, evalInfo });
      }
    }
    return { canchasEnDistribucion: activas, canchasRetiradasEfectivas: retiradas };
  }, [estadoCanchas]);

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
          Volver al selector de canchas
        </a>
      </section>
    );
  }

  if (status === "loading") return <Loading text="Verificando sesión del propietario…" />;
  if (status === "anonymous" || operationsSuspended || status !== "authenticated") {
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

  if (!isAuthorized) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: se requiere rol de propietario titular.
      </div>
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

  async function handleRetryPostCompositePhoto(recursoId: string, targetLocalId?: string) {
    if (submitLockRef.current || ux02Submitting || operationsSuspended) return;
    const grupoActual = postCompositeUploads.find((g) => g.recursoId === recursoId);
    if (!grupoActual) return;

    submitLockRef.current = true;
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    try {
      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "recurso", establecimientoId, recursoId },
        items: grupoActual.items,
        targetLocalId,
        onUpdateItems: (nextItems) => {
          setPostCompositeUploads((prev) =>
            prev.map((g) => (g.recursoId === recursoId ? { ...g, items: nextItems } : g)),
          );
        },
      });
      if (batch.pendientesORechazadas === 0) {
        revocarUrlsBorrador(batch.items);
        setPostCompositeUploads((prev) => prev.filter((g) => g.recursoId !== recursoId));
        setUx02ActionMsg(`Fotografías de «${grupoActual.nombre}» completadas correctamente.`);
      } else {
        setPostCompositeUploads((prev) =>
          prev.map((g) =>
            g.recursoId === recursoId
              ? {
                  ...g,
                  items: batch.items,
                  cargadas: batch.cargadas,
                  totalValidas: batch.totalValidas,
                  avisoGeneral: batch.avisoGeneral,
                }
              : g,
          ),
        );
      }
    } finally {
      submitLockRef.current = false;
      setUx02Submitting(false);
    }
  }

  async function runCompositeOperation(params: {
    payload: UX02ConfiguracionCanchasRequest;
    rebuildWithVigencia?: (vigenciaSugerida: string) => UX02ConfiguracionCanchasRequest;
    baseSuccessMessage: string;
    hadExplicitVigencia: boolean;
    fotosPorRefSnapshot?: Record<string, DraftPhotoItem[]>;
    clearChosenDraftPhotos?: () => void;
    onSuccessCleanup?: () => void;
  }) {
    if (submitLockRef.current || ux02Submitting || operationsSuspended) return;
    submitLockRef.current = true;
    setUx02Submitting(true);
    setUx02ActionError(undefined);
    setUx02ActionMsg(undefined);
    setUx02UncertainMsg(undefined);
    setConflictosOcupacion(null);
    setActivacionResumen(null);

    try {
      const res = await postConfiguracionCanchasHttps(
        establecimientoId,
        params.payload,
        createIdempotencyKey(),
      );
      setEstadoCanchas(res.estado);
      setPendingConflictPayload(null);
      params.onSuccessCleanup?.();
      const resumenActivacion = resumirActivacionCanchas(res.resultado, res.estado.canchas);
      setActivacionResumen(resumenActivacion.mensaje ? resumenActivacion : null);

      const esProgramada = res.estado.estadoRevision === "programada";
      const fechaFmt = formatearFecha(res.resultado.vigenteDesde);
      const horaFmt = formatearHora(res.resultado.vigenteDesde);
      let finalSuccessMsg = params.baseSuccessMessage;
      if (esProgramada && !params.hadExplicitVigencia) {
        finalSuccessMsg = `${params.baseSuccessMessage} El cambio se aplicará el ${fechaFmt} a las ${horaFmt}, después de las reservas ya confirmadas. Hasta entonces se mantiene la distribución vigente.`;
      } else if (esProgramada) {
        finalSuccessMsg = `${params.baseSuccessMessage} Programado para entrar en vigor el ${fechaFmt} a las ${horaFmt}.`;
      }

      // Si la operación compuesta creó nuevas canchas y el propietario eligió fotografías opcionales,
      // se cargan después sobre los `recursoId` devueltos sin invalidar nunca la configuración ya aplicada.
      if (params.fotosPorRefSnapshot && res.resultado.recursosCreados.length > 0) {
        const gruposFotos = mapearFotosPorRecursosCreados(
          res.resultado.recursosCreados,
          params.fotosPorRefSnapshot,
        );
        params.clearChosenDraftPhotos?.();

        if (gruposFotos.length > 0) {
          const gruposPendientes: typeof postCompositeUploads = [];
          let totalFotosCargadas = 0;
          for (const grupo of gruposFotos) {
            const batch = await ejecutarColaFotografiasBorrador({
              ref: { entidad: "recurso", establecimientoId, recursoId: grupo.recursoId },
              items: grupo.items,
            });
            totalFotosCargadas += batch.cargadas;
            if (batch.pendientesORechazadas > 0) {
              gruposPendientes.push({
                ref: grupo.ref,
                recursoId: grupo.recursoId,
                nombre: grupo.nombre,
                items: batch.items,
                cargadas: batch.cargadas,
                totalValidas: batch.totalValidas,
                avisoGeneral: batch.avisoGeneral,
              });
            } else {
              revocarUrlsBorrador(batch.items);
            }
          }

          if (gruposPendientes.length > 0) {
            setPostCompositeUploads((prev) => [...prev, ...gruposPendientes]);
          } else if (totalFotosCargadas > 0) {
            finalSuccessMsg = `${finalSuccessMsg} Se cargaron ${totalFotosCargadas} fotografía${
              totalFotosCargadas === 1 ? "" : "s"
            } en las canchas creadas.`;
          }
        }
      } else if (params.clearChosenDraftPhotos) {
        params.clearChosenDraftPhotos();
      }

      setUx02ActionMsg(finalSuccessMsg);
      setReloadTick((t) => t + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthError(err, () => true);
        return;
      }

      if (err instanceof UX02ConfiguracionConflictError && err.status === 409 && err.code === "ocupacion_incompatible") {
        if (err.detalleConflictos) {
          setConflictosOcupacion(err.detalleConflictos);
          if (params.rebuildWithVigencia) {
            setPendingConflictPayload({
              build: params.rebuildWithVigencia,
              successMessage: params.baseSuccessMessage,
              fotosPorRefSnapshot: params.fotosPorRefSnapshot,
              clearChosenDraftPhotos: params.clearChosenDraftPhotos,
            });
          }
        }
        setUx02ActionError(describeOwnerCanchasError(err));
      } else if (err instanceof ApiError && err.status === 409 && err.code === "revision_desactualizada") {
        setUx02ActionError(describeOwnerCanchasError(err));
        setReloadTick((t) => t + 1);
      } else if (isUncertainOwnerCanchasError(err)) {
        // Sin reenvío automático: se vuelve a consultar el estado actual.
        try {
          const [freshCfg, freshEsp] = await Promise.all([
            getConfiguracionCanchasHttps(establecimientoId),
            getSpatialConfigurationHttps(establecimientoId),
          ]);
          setEstadoCanchas(freshCfg);
          setEspacio(freshEsp);
          setUx02UncertainMsg(
            "No pudimos confirmar la respuesta inicial del servidor. Actualizamos la vista con el estado actual registrado; verifica si tu cambio ya aparece antes de volver a enviarlo.",
          );
        } catch {
          setUx02UncertainMsg(
            "No pudimos confirmar el resultado de la operación por un problema temporal de conexión. No se reenvió el cambio automáticamente.",
          );
        }
      } else {
        setUx02ActionError(describeOwnerCanchasError(err));
      }
    } finally {
      submitLockRef.current = false;
      setUx02Submitting(false);
    }
  }

  async function handleIncorporarCanchas() {
    if (!declaracionIncorporarConfirmada) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de incorporar las canchas.");
      return;
    }
    const pendientes = canchasSinEspacio(estadoCanchas);
    const rev = estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null;
    await runCompositeOperation({
      payload: construirPayloadIncorporarCanchas(rev),
      baseSuccessMessage: `${pendientes.map((c) => `«${c.nombre}»`).join(", ")} ${
        pendientes.length === 1 ? "quedó incorporada" : "quedaron incorporadas"
      } como cancha independiente.`,
      hadExplicitVigencia: false,
      onSuccessCleanup: () => setDeclaracionIncorporarConfirmada(false),
    });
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
    if (nuevaCanchaProgramar && !isValidCivilSecondIso(nuevaCanchaVigencia.trim())) {
      setUx02ActionError("Selecciona una fecha y hora válidas para programar la entrada en vigor.");
      return;
    }

    const build = (vigencia?: string) =>
      construirPayloadCanchaIndependiente({
        revisionEsperada: estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null,
        nombre,
        activarAhora: nuevaCanchaActivar,
        ...(vigencia ? { vigenciaDesde: vigencia } : {}),
      });

    await runCompositeOperation({
      payload: build(nuevaCanchaProgramar ? nuevaCanchaVigencia.trim() : undefined),
      rebuildWithVigencia: (v) => build(v),
      baseSuccessMessage: `Cancha «${nombre}» registrada.`,
      hadExplicitVigencia: nuevaCanchaProgramar,
      fotosPorRefSnapshot: { cancha_nueva: fotosIndependiente },
      clearChosenDraftPhotos: () => setFotosIndependiente([]),
      onSuccessCleanup: () => {
        setNuevaCanchaNombre("");
        setNuevaCanchaOpen(false);
        setNuevaCanchaProgramar(false);
        setDeclaracionAltaConfirmada(false);
      },
    });
  }

  async function handleConfirmarAsistenteDivisible() {
    if (!declaracionAssistantConfirmada) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de guardar.");
      return;
    }
    if (modoPrincipal === "existente" && !principalExistenteId) {
      setUx02ActionError("Selecciona la cancha independiente existente que actuará como cancha completa.");
      return;
    }
    if (modoPrincipal === "nueva" && !nombreCompleta.trim()) {
      setUx02ActionError("Ingresa el nombre de la cancha completa.");
      return;
    }

    if (esDivisible) {
      if (modoDivA === "existente" && !divAExistenteId) {
        setUx02ActionError("Selecciona la cancha existente para la primera parte.");
        return;
      }
      if (modoDivB === "existente" && !divBExistenteId) {
        setUx02ActionError("Selecciona la cancha existente para la segunda parte.");
        return;
      }
      if (modoDivA === "nueva" && !nombreDivA.trim()) {
        setUx02ActionError("Ingresa el nombre de la primera división.");
        return;
      }
      if (modoDivB === "nueva" && !nombreDivB.trim()) {
        setUx02ActionError("Ingresa el nombre de la segunda división.");
        return;
      }
      const chosenExisting = [
        modoPrincipal === "existente" ? principalExistenteId : null,
        modoDivA === "existente" ? divAExistenteId : null,
        modoDivB === "existente" ? divBExistenteId : null,
      ].filter((x): x is string => Boolean(x));
      if (new Set(chosenExisting).size !== chosenExisting.length) {
        setUx02ActionError("La cancha completa y cada una de sus partes deben ser canchas distintas.");
        return;
      }
    }

    if (assistantProgramar && !isValidCivilSecondIso(assistantVigencia.trim())) {
      setUx02ActionError("Selecciona una fecha y hora válidas para programar la entrada en vigor.");
      return;
    }

    const build = (vigencia?: string): UX02ConfiguracionCanchasRequest => {
      const revEsperada = estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null;
      if (!esDivisible) {
        return construirPayloadCanchaIndependiente({
          revisionEsperada: revEsperada,
          nombre: nombreCompleta,
          activarAhora: true,
          ...(vigencia ? { vigenciaDesde: vigencia } : {}),
        });
      }
      return construirPayloadCanchaDivisible({
        revisionEsperada: revEsperada,
        principalExistenteId: modoPrincipal === "existente" ? principalExistenteId : null,
        divisionAExistenteId: modoDivA === "existente" ? divAExistenteId : null,
        divisionBExistenteId: modoDivB === "existente" ? divBExistenteId : null,
        nombreCompleta,
        nombreDivisionA: nombreDivA,
        nombreDivisionB: nombreDivB,
        activarAhora: true,
        ...(vigencia ? { vigenciaDesde: vigencia } : {}),
      });
    };

    const snapshotAssistantFotos: Record<string, DraftPhotoItem[]> = {};
    if (modoPrincipal === "nueva") {
      snapshotAssistantFotos[esDivisible ? "principal" : "cancha_nueva"] = fotosAssistantPrincipal;
    }
    if (esDivisible && modoDivA === "nueva") {
      snapshotAssistantFotos.div_a = fotosDivA;
    }
    if (esDivisible && modoDivB === "nueva") {
      snapshotAssistantFotos.div_b = fotosDivB;
    }

    await runCompositeOperation({
      payload: build(assistantProgramar ? assistantVigencia.trim() : undefined),
      rebuildWithVigencia: (v) => build(v),
      baseSuccessMessage: esDivisible
        ? `Configuración divisible de «${effectivePrincipalName}» guardada.`
        : `Cancha «${nombreCompleta.trim()}» guardada.`,
      hadExplicitVigencia: assistantProgramar,
      fotosPorRefSnapshot: snapshotAssistantFotos,
      clearChosenDraftPhotos: () => {
        setFotosAssistantPrincipal([]);
        setFotosDivA([]);
        setFotosDivB([]);
      },
      onSuccessCleanup: () => {
        setAssistantOpen(false);
        setAssistantStep(1);
        setAssistantProgramar(false);
        setDeclaracionAssistantConfirmada(false);
      },
    });
  }

  async function handleConfirmarSeparacion() {
    if (!separarTarget) return;
    if (!separarDeclaracionOk) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de separar la cancha.");
      return;
    }
    if (separarProgramar && !isValidCivilSecondIso(separarVigencia.trim())) {
      setUx02ActionError("Selecciona una fecha y hora válidas para programar la separación.");
      return;
    }

    const target = separarTarget;
    const conservar = separarConservar;
    const build = (vigencia?: string) =>
      construirPayloadSepararCancha({
        revisionEsperada: estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null,
        principalId: target.recursoId,
        conservar,
        ...(vigencia ? { vigenciaDesde: vigencia } : {}),
      });

    await runCompositeOperation({
      payload: build(separarProgramar ? separarVigencia.trim() : undefined),
      rebuildWithVigencia: (v) => build(v),
      baseSuccessMessage:
        conservar === "completa"
          ? `Se separó «${target.nombre}» conservando la cancha completa como independiente.`
          : `Se separó «${target.nombre}» conservando sus partes como canchas independientes.`,
      hadExplicitVigencia: separarProgramar,
      onSuccessCleanup: () => {
        setSepararTarget(null);
        setSepararDeclaracionOk(false);
        setSepararProgramar(false);
      },
    });
  }

  async function handleConfirmarRetiro() {
    if (!retirarTarget) return;
    if (!retirarDeclaracionOk) {
      setUx02ActionError("Confirma tu declaración sobre compromisos externos antes de retirar la cancha.");
      return;
    }
    if (retirarProgramar && !isValidCivilSecondIso(retirarVigencia.trim())) {
      setUx02ActionError("Selecciona una fecha y hora válidas para programar el retiro.");
      return;
    }

    const target = retirarTarget;
    const build = (vigencia?: string) =>
      construirPayloadRetirarCancha({
        revisionEsperada: estadoCanchas?.revisionEspacial ?? espacio?.revisionUltima ?? null,
        recursoId: target.recursoId,
        ...(vigencia ? { vigenciaDesde: vigencia } : {}),
      });

    await runCompositeOperation({
      payload: build(retirarProgramar ? retirarVigencia.trim() : undefined),
      rebuildWithVigencia: (v) => build(v),
      baseSuccessMessage: `Retiro de «${target.nombre}» registrado.`,
      hadExplicitVigencia: retirarProgramar,
      onSuccessCleanup: () => {
        setRetirarTarget(null);
        setRetirarDeclaracionOk(false);
        setRetirarProgramar(false);
      },
    });
  }

  async function handleActivarCanchasPendientes() {
    if (!estadoCanchas) return;
    const porActivar = estadoCanchas.canchas.filter((c) => !c.fueraDeDistribucion && !c.activo);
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
      setUx02ActionError(describeOwnerCanchasError(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  async function handleEmitirDeclaracion(tipo: UX02DeclaracionTipo = declaracionTipo, renovacion = false) {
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
        { tipo, revisionEspacial: rev },
        createIdempotencyKey(),
      );
      setUx02ActionMsg(
        renovacion
          ? "Manifestación renovada: cubre tu horario de atención actual, incluidas las horas añadidas recientemente."
          : "Manifestación del propietario registrada.",
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      setUx02ActionError(describeOwnerCanchasError(err));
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
      setUx02ActionError(describeOwnerCanchasError(err));
    } finally {
      setUx02Submitting(false);
    }
  }

  const salidasProgramadas = estadoCanchas?.salidasProgramadas ?? [];

  return (
    <div className="cf01-page">
      <header className="cf01-page-header">
        <div>
          <div className="m02-eyebrow">Configuración de canchas</div>
          <h1 className="m02-page-title">{placeName || "Configuración de canchas"}</h1>
          <p className="m02-page-subtitle">
            Administra tus canchas independientes, combina o divide canchas opcionales, separa divisiones o retira
            canchas conservando su historial.
          </p>
        </div>
        <div className="cf01-header-actions">
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              setWizardUx03Dismissed(false);
              setWizardUx03ForcedOpen((prev) => !prev);
            }}
            data-testid="btn-asistente-rapido-canchas"
          >
            <Cf01Icon kind="plus" size={16} />
            <span>Asistente paso a paso</span>
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => setSharedPanelOpen((prev) => !prev)}
            data-testid="btn-tarifas-horarios-compartidos"
          >
            <span>Horarios y precios compartidos</span>
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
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

      {loading && <Loading text="Cargando configuración de canchas…" />}

      {!loading && loadError && (
        <section className="m02-glass-card cf01-error-card" role="alert">
          <h2>No pudimos cargar la configuración</h2>
          <p>{loadError}</p>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </section>
      )}

      {/* Conservar el paso y los archivos pendientes durante las relecturas de la misma sesión. */}
      {espacio && (!loading || wizardUx03ForcedOpen || sharedPanelOpen) && (
        <>
          {(wizardUx03ForcedOpen || (!wizardUx03Dismissed && canchasEnDistribucion.length === 0 && resources.length === 0)) && (
            <CanchasProgressiveWizard
              key={JSON.stringify([identityKey, establecimientoId])}
              establecimientoId={establecimientoId}
              categoria={placeCategory}
              establecimientoSuspendido={placeAdminSuspended}
              estadoCanchas={estadoCanchas}
              revisionFallback={espacio.revisionUltima}
              recursosInventario={resources}
              disabled={loading || operationsSuspended || ux02Submitting}
              onNavigate={onNavigate}
              onRefresh={() => { setWizardUx03ForcedOpen(true); setReloadTick((t) => t + 1); }}
              onClose={() => {
                setWizardUx03ForcedOpen(false);
                setWizardUx03Dismissed(true);
              }}
            />
          )}

          {sharedPanelOpen && estadoCanchas && canchasEnDistribucion.length > 0 && (
            <SharedCanchasConfigPanel
              establecimientoId={establecimientoId}
              canchas={canchasEnDistribucion.map((x) => x.cancha)}
              recursosInventario={resources}
              disabled={loading || operationsSuspended || ux02Submitting}
              onNavigate={onNavigate}
              onApplied={() => setReloadTick((t) => t + 1)}
            />
          )}

          <section className="cf01-status-strip" aria-labelledby="p18-status-title">
            <h2 id="p18-status-title" className="sr-only">
              Estado de habilitación y vigencia
            </h2>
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
                <span className="cf01-status-label">{isFutureVigencia ? "Entra en vigor" : "Vigente desde"}</span>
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
                  <strong>¿La información sobre tus reservas y horarios ocupados está actualizada?</strong> Confirma tu
                  manifestación sobre compromisos externos para habilitar reservas.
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

          <section
            className="m02-glass-card cf01-card"
            aria-labelledby="canchas-registradas-title"
            data-testid="canchas-registradas-section"
          >
            {pasoSiguiente && (
              <div
                className={`cf01-alert ${estadoCanchas?.siguientePaso === "listo" ? "is-ok" : "is-warn"}`}
                role="status"
                style={{
                  marginBottom: 14,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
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
                    {infoRevision.textoProgramada} — Hasta entonces continúa vigente tu distribución actual.
                  </div>
                )}
              </div>
            )}

            {salidasProgramadas.length > 0 && (
              <div
                className="m02-alert m02-alert-info"
                role="status"
                style={{ marginBottom: 14, display: "grid", gap: 6 }}
                data-testid="salidas-programadas-banner"
              >
                <strong>Salidas programadas pendientes de entrar en vigor:</strong>
                <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
                  {salidasProgramadas.map((s) => (
                    <li key={`${s.recursoId}-${s.desde}`}>
                      <strong>{s.nombre}</strong> ({s.motivo === "retiro" ? "retiro" : "separación"}) — sigue vigente en
                      su papel actual hasta el {formatearFechaHora(s.desde)}.
                    </li>
                  ))}
                </ul>
                {/* ADM01-E §7 (D-08 conservado): explicación sin relajar la protección ni inventar causas. */}
                <p className="m02-muted" style={{ margin: 0 }} data-testid="salidas-programadas-por-verificar">
                  Si el cambio entra en vigor a mitad de un bloque horario, ese bloque se muestra «Por verificar» y no
                  admite reservas nuevas, porque la cancha cambia de configuración durante él. Las reservas ya
                  confirmadas se conservan.
                </p>
              </div>
            )}

            {ux02ActionMsg && (
              <div className="cf01-alert is-ok" role="status" style={{ marginBottom: 12 }}>
                {ux02ActionMsg}
              </div>
            )}
            {activacionResumen && (() => {
              const paso = activacionResumen.pasoPendiente
                ? describirSiguientePaso(activacionResumen.pasoPendiente, establecimientoId)
                : null;
              return (
                <div
                  className={`cf01-alert ${activacionResumen.inactivas.length ? "is-warn" : "is-ok"}`}
                  role="status"
                  style={{ marginBottom: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
                  data-testid="adm01e-activacion-canchas"
                >
                  <p style={{ margin: 0 }}>{activacionResumen.mensaje}</p>
                  {paso?.accionLabel && paso.ruta && (
                    <a
                      href={paso.ruta}
                      className="m02-btn m02-btn-secondary m02-btn-sm"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(paso.ruta!);
                      }}
                    >
                      {paso.accionLabel}
                    </a>
                  )}
                </div>
              );
            })()}
            {postCompositeUploads.length > 0 && (
              <div
                className="m02-alert m02-alert-warn"
                role="status"
                style={{ marginBottom: 14, display: "grid", gap: 12 }}
                data-testid="composite-photo-recovery"
              >
                <div style={{ display: "grid", gap: 4 }}>
                  <strong>
                    La configuración de canchas ya quedó guardada · Algunas fotografías requieren atención
                  </strong>
                  <span>
                    Tu distribución de canchas es válida y no se volverá a enviar. Puedes reintentar las fotografías
                    pendientes de cada cancha creada o abrir su detalle para gestionarlas más adelante.
                  </span>
                </div>
                {postCompositeUploads.map((grupo) => (
                  <div
                    key={grupo.recursoId}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1px solid rgba(124, 58, 237, 0.2)",
                      display: "grid",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>
                        {grupo.nombre} · {grupo.cargadas} de {grupo.totalValidas} fotografías cargadas
                      </strong>
                      <a
                        href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(grupo.recursoId)}`}
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(
                            `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(grupo.recursoId)}`,
                          );
                        }}
                      >
                        Abrir detalle de la cancha
                      </a>
                    </div>
                    <PhotoDraftSelector
                      compact
                      titulo={`Fotografías de ${grupo.nombre}`}
                      subtitulo="Reintenta las fotografías pendientes sin volver a ejecutar la configuración espacial."
                      items={grupo.items}
                      limites={limitesRecurso}
                      disabled={ux02Submitting}
                      onChange={(nextItems) => {
                        setPostCompositeUploads((prev) =>
                          prev.map((g) => (g.recursoId === grupo.recursoId ? { ...g, items: nextItems } : g)),
                        );
                      }}
                      onRetryItem={(localId) => void handleRetryPostCompositePhoto(grupo.recursoId, localId)}
                    />
                  </div>
                ))}
              </div>
            )}
            {ux02ActionError && (
              <div className="cf01-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {ux02ActionError}
              </div>
            )}
            {ux02UncertainMsg && (
              <div
                className="m02-alert m02-alert-warn"
                role="alert"
                style={{
                  marginBottom: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <span>{ux02UncertainMsg}</span>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  onClick={() => {
                    setUx02UncertainMsg(undefined);
                    setReloadTick((t) => t + 1);
                  }}
                >
                  Volver a consultar
                </button>
              </div>
            )}

            {conflictosOcupacion && (
              <div style={{ marginBottom: 16 }}>
                <ConflictosCompromisosPanel
                  titulo="Reservas o compromisos posteriores impiden aplicar el cambio en esa fecha"
                  explicacion="Revisa las canchas y horarios afectados. Puedes elegir otra fecha y hora de vigencia o confirmar la aplicación desde el momento sugerido."
                  detalle={conflictosOcupacion}
                  modoVigencia="fecha_hora"
                  aplicando={ux02Submitting}
                  onConfirmarVigenciaSugerida={
                    pendingConflictPayload
                      ? (vigenciaSugerida) => {
                          void runCompositeOperation({
                            payload: pendingConflictPayload.build(vigenciaSugerida),
                            rebuildWithVigencia: pendingConflictPayload.build,
                            baseSuccessMessage: pendingConflictPayload.successMessage,
                            hadExplicitVigencia: true,
                            fotosPorRefSnapshot: pendingConflictPayload.fotosPorRefSnapshot,
                            clearChosenDraftPhotos: pendingConflictPayload.clearChosenDraftPhotos,
                            onSuccessCleanup: () => {
                              setSepararTarget(null);
                              setRetirarTarget(null);
                              setAssistantOpen(false);
                              setNuevaCanchaOpen(false);
                            },
                          });
                        }
                      : undefined
                  }
                />
              </div>
            )}

            {canchasSinEspacio(estadoCanchas).length > 0 && (
              <div
                className="cf01-alert is-warn"
                style={{ marginBottom: 14, display: "grid", gap: 10 }}
                data-testid="canchas-sin-espacio"
              >
                <div>
                  <strong>Canchas sin espacio en la distribución</strong>
                  <p style={{ margin: "4px 0 0" }}>
                    {canchasSinEspacio(estadoCanchas)
                      .map((c) => c.nombre)
                      .join(", ")}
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
                    maxLength={80}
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
                <label className="up-check-label">
                  <input
                    type="checkbox"
                    checked={nuevaCanchaProgramar}
                    onChange={(e) => setNuevaCanchaProgramar(e.target.checked)}
                    disabled={ux02Submitting}
                  />
                  <span>Programar fecha y hora específicas de entrada en vigor</span>
                </label>
                {nuevaCanchaProgramar && (
                  <CivilDateTimePicker
                    label="Entrada en vigor (hora de Lima)"
                    value={nuevaCanchaVigencia}
                    onChange={setNuevaCanchaVigencia}
                    idPrefix="alta-indep-vigencia"
                  />
                )}
                <PhotoDraftSelector
                  compact
                  titulo="Fotografías de la cancha (opcional)"
                  subtitulo="Puedes elegir hasta 5 fotografías propias para esta cancha."
                  items={fotosIndependiente}
                  limites={limitesRecurso}
                  disabled={ux02Submitting}
                  onChange={setFotosIndependiente}
                />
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

            <div
              className="cf01-card-header"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
            >
              <div>
                <h2 id="canchas-registradas-title" className="cf01-card-title">
                  Canchas registradas ({estadoCanchas ? canchasEnDistribucion.length : canchasResumen.length})
                </h2>
                <p className="cf01-card-subtitle">
                  Cada cancha independiente se gestiona por separado. Puedes combinar dos canchas independientes o
                  configurar una cancha divisible de manera opcional.
                </p>
              </div>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => setAssistantOpen((prev) => !prev)}
                data-testid="toggle-asistente-divisible"
              >
                {assistantOpen ? "Ocultar asistente de divisiones" : "Configurar o combinar cancha divisible"}
              </button>
            </div>

            {estadoCanchas ? (
              canchasEnDistribucion.length === 0 ? (
                <p className="m02-muted" style={{ margin: 0 }}>
                  Aún no tienes canchas en la distribución activa. Pulsa «Añadir cancha» para crear una cancha
                  independiente.
                </p>
              ) : (
                <div className="cf01-table-wrap">
                  <table className="cf01-table" aria-label="Canchas del establecimiento">
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Papel efectivo</th>
                        <th>Vigencia</th>
                        <th>Estado comercial</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {canchasEnDistribucion.map(({ cancha: c, evalInfo }) => {
                        const canSeparate = evalInfo.enUltimaConfiguracion && c.tipo === "divisible";
                        const canRetire = evalInfo.enUltimaConfiguracion && c.tipo === "independiente";
                        const isDivisionInLatest = evalInfo.enUltimaConfiguracion && c.tipo === "division";

                        return (
                          <tr key={c.recursoId}>
                            <td>
                              <strong>{c.nombre}</strong>
                              {isDivisionInLatest && (
                                <div className="m02-hint">
                                  Para retirarla, separa primero su cancha completa.
                                </div>
                              )}
                            </td>
                            <td>
                              <div>{evalInfo.papelEfectivoLabel}</div>
                              {evalInfo.papelProgramadoLabel &&
                                evalInfo.situacion !== "alta_programada" && (
                                  <span className="cf01-badge is-warn" style={{ marginTop: 4 }}>
                                    Programado: {evalInfo.papelProgramadoLabel}
                                  </span>
                                )}
                            </td>
                            <td>
                              {evalInfo.situacion === "salida_programada" ||
                              evalInfo.situacion === "alta_programada" ||
                              evalInfo.situacion === "cambio_papel_programado" ? (
                                <span className="cf01-badge is-warn">{evalInfo.vigenciaTexto}</span>
                              ) : c.pendientes.length > 0 ? (
                                <span className="cf01-badge is-warn">
                                  {c.pendientes.map(describirPendienteCancha).join(" · ")}
                                </span>
                              ) : (
                                <span className="cf01-badge is-ok">Vigente</span>
                              )}
                            </td>
                            <td>
                              {(() => {
                                const diagUx03 = clasificarEstadoActivacionCanchaUx03({
                                  cancha: c,
                                  estadoCanchas,
                                  establecimientoSuspendido: placeAdminSuspended,
                                });
                                return (
                                  <div style={{ display: "grid", gap: 4 }}>
                                    <span
                                      className={
                                        c.publicable || (evalInfo.situacion === "salida_programada" && c.activo)
                                          ? "cf01-badge is-ok"
                                          : diagUx03.tono === "danger"
                                            ? "cf01-badge is-error"
                                            : "cf01-badge is-warn"
                                      }
                                    >
                                      {c.publicable
                                        ? "Disponible para reservas"
                                        : evalInfo.situacion === "salida_programada" && c.activo
                                          ? "Activa hasta su fecha de salida"
                                          : diagUx03.etiquetaEstado}
                                    </span>
                                    {diagUx03.accionesPendientes
                                      .filter((a) => a.codigo === "horario" || a.codigo === "politica_comercial")
                                      .map((a) => (
                                        <span key={a.codigo} className="m02-hint" style={{ fontSize: "0.78rem" }}>
                                          {a.mensaje}
                                        </span>
                                      ))}
                                  </div>
                                );
                              })()}
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <a
                                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`}
                                  className="m02-btn m02-btn-secondary m02-btn-sm"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    onNavigate(
                                      `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`,
                                    );
                                  }}
                                >
                                  Horarios
                                </a>
                                <a
                                  href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`}
                                  className="m02-btn m02-btn-secondary m02-btn-sm"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    onNavigate(
                                      `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`,
                                    );
                                  }}
                                >
                                  Tarifas y detalle
                                </a>
                                {canSeparate && (
                                  <button
                                    type="button"
                                    className="m02-btn m02-btn-secondary m02-btn-sm"
                                    disabled={ux02Submitting}
                                    onClick={() => {
                                      setSepararConservar("partes");
                                      setSepararProgramar(false);
                                      setSepararVigencia(defaultProspectiveLimaIso());
                                      setSepararDeclaracionOk(false);
                                      setSepararTarget(c);
                                    }}
                                  >
                                    Separar divisiones
                                  </button>
                                )}
                                {canRetire && (
                                  <button
                                    type="button"
                                    className="m02-btn m02-btn-danger m02-btn-sm"
                                    disabled={ux02Submitting}
                                    onClick={() => {
                                      setRetirarProgramar(false);
                                      setRetirarVigencia(defaultProspectiveLimaIso());
                                      setRetirarDeclaracionOk(false);
                                      setRetirarTarget(c);
                                    }}
                                  >
                                    Retirar cancha
                                  </button>
                                )}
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
                        <td>
                          <strong>{c.nombre}</strong>
                        </td>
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
                                onNavigate(
                                  `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/disponibilidad`,
                                );
                              }}
                            >
                              Horarios
                            </a>
                            <a
                              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`}
                              className="m02-btn m02-btn-secondary m02-btn-sm"
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(
                                  `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`,
                                );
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

            {canchasRetiradasEfectivas.length > 0 && (
              <div
                style={{
                  marginTop: 14,
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: "1px solid var(--m02-glass-border)",
                  background: "#f8fafc",
                  display: "grid",
                  gap: 8,
                }}
                data-testid="canchas-retiradas-historial"
              >
                <strong style={{ fontSize: "0.92rem" }}>
                  Canchas retiradas de la distribución ({canchasRetiradasEfectivas.length})
                </strong>
                <span className="m02-hint">
                  Ya no reciben nuevas reservas, pero su registro se conserva intacto para el historial de reservas.
                </span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {canchasRetiradasEfectivas.map(({ cancha: c }) => (
                    <a
                      key={c.recursoId}
                      href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`}
                      className="m02-badge is-neutral"
                      style={{ textDecoration: "none" }}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(
                          `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/recursos/${encodeURIComponent(c.recursoId)}`,
                        );
                      }}
                    >
                      {c.nombre} · Fuera de distribución
                    </a>
                  ))}
                </div>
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
                      Vigencia: {formatLimaHuman(estadoCanchas.declaracion.ventana.inicio)} –{" "}
                      {formatLimaHuman(estadoCanchas.declaracion.ventana.fin)}
                    </span>
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {/* ADM01 (D-07): renovar cubre las horas que haya abierto un cambio de horario posterior. */}
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        disabled={ux02Submitting}
                        onClick={() => {
                          const vigente = estadoCanchas.declaracion;
                          if (vigente.estado === "vigente" && vigente.tipo !== "requiere_revision") {
                            void handleEmitirDeclaracion(vigente.tipo, true);
                          }
                        }}
                      >
                        Renovar manifestación
                      </button>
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
                    </span>
                    <span className="m02-hint" style={{ flexBasis: "100%" }}>
                      Si amplías tu horario de atención, renueva la manifestación: las horas nuevas no quedan cubiertas
                      por una manifestación anterior.
                    </span>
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
                  <strong>Configurar o combinar cancha divisible · Paso {assistantStep} de 5</strong>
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
                    {canchasIndependientesElegibles.length > 0 && (
                      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                        <label className="up-check-label">
                          <input
                            type="radio"
                            name="modo-principal"
                            checked={modoPrincipal === "nueva"}
                            onChange={() => setModoPrincipal("nueva")}
                          />
                          <span>Crear nueva cancha completa</span>
                        </label>
                        <label className="up-check-label">
                          <input
                            type="radio"
                            name="modo-principal"
                            checked={modoPrincipal === "existente"}
                            onChange={() => {
                              setModoPrincipal("existente");
                              if (!principalExistenteId && canchasIndependientesElegibles[0]) {
                                setPrincipalExistenteId(canchasIndependientesElegibles[0].recursoId);
                              }
                            }}
                          />
                          <span>Usar una cancha independiente existente</span>
                        </label>
                      </div>
                    )}

                    {modoPrincipal === "existente" && canchasIndependientesElegibles.length > 0 ? (
                      <label>
                        Cancha independiente que actuará como cancha completa
                        <select
                          value={principalExistenteId}
                          onChange={(e) => setPrincipalExistenteId(e.target.value)}
                        >
                          <option value="">Selecciona una cancha…</option>
                          {canchasIndependientesElegibles.map((c) => (
                            <option key={c.recursoId} value={c.recursoId}>
                              {c.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div style={{ display: "grid", gap: 10 }}>
                        <label>
                          Nombre de la cancha completa
                          <input
                            type="text"
                            maxLength={80}
                            value={nombreCompleta}
                            onChange={(e) => setNombreCompleta(e.target.value)}
                            placeholder="Ej. Cancha Principal"
                          />
                        </label>
                        <PhotoDraftSelector
                          compact
                          titulo="Fotografías de la cancha completa (opcional)"
                          subtitulo="Hasta 5 fotografías para la cancha completa."
                          items={fotosAssistantPrincipal}
                          limites={limitesRecurso}
                          disabled={ux02Submitting}
                          onChange={setFotosAssistantPrincipal}
                        />
                      </div>
                    )}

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
                        disabled={modoPrincipal === "existente"}
                        onChange={(e) => setEsDivisible(e.target.checked)}
                      />
                      <span>Esta cancha se compone de dos partes (divisible o combinación)</span>
                    </label>
                    <p className="m02-hint" style={{ margin: 0 }}>
                      {esDivisible
                        ? "Podrás crear dos divisiones nuevas o combinar canchas independientes ya registradas."
                        : "La cancha funcionará como una superficie independiente."}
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
                  <div style={{ display: "grid", gap: 12 }}>
                    {!esDivisible ? (
                      <p className="m02-hint" style={{ margin: 0 }}>
                        Esta cancha está configurada como independiente. Activa la opción divisible en el paso anterior
                        si deseas definir dos partes.
                      </p>
                    ) : (
                      <div
                        style={{
                          display: "grid",
                          gap: 12,
                          gridTemplateColumns: "repeat(auto-fit, minmax(min(230px, 100%), 1fr))",
                        }}
                      >
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            background: "#ffffff",
                            border: "1px solid var(--m02-glass-border)",
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <strong>Primera parte (División A)</strong>
                          {canchasIndependientesElegibles.length > 0 && (
                            <select
                              value={modoDivA}
                              onChange={(e) => setModoDivA(e.target.value as "nueva" | "existente")}
                              aria-label="Origen de la primera parte"
                            >
                              <option value="nueva">Crear nueva división</option>
                              <option value="existente">Combinar cancha independiente existente</option>
                            </select>
                          )}
                          {modoDivA === "existente" ? (
                            <select
                              value={divAExistenteId}
                              onChange={(e) => setDivAExistenteId(e.target.value)}
                              aria-label="Seleccionar cancha existente para la primera parte"
                            >
                              <option value="">Selecciona una cancha…</option>
                              {canchasIndependientesElegibles
                                .filter((c) => modoPrincipal !== "existente" || c.recursoId !== principalExistenteId)
                                .map((c) => (
                                  <option key={c.recursoId} value={c.recursoId}>
                                    {c.nombre}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <div style={{ display: "grid", gap: 8 }}>
                              <input
                                type="text"
                                maxLength={80}
                                aria-label="Nombre de la primera división"
                                value={nombreDivA}
                                onChange={(e) => setNombreDivA(e.target.value)}
                                placeholder="Cancha A"
                              />
                              <PhotoDraftSelector
                                compact
                                titulo="Fotografías de la primera parte (opcional)"
                                subtitulo="Hasta 5 fotografías para esta división."
                                items={fotosDivA}
                                limites={limitesRecurso}
                                disabled={ux02Submitting}
                                onChange={setFotosDivA}
                              />
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            background: "#ffffff",
                            border: "1px solid var(--m02-glass-border)",
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <strong>Segunda parte (División B)</strong>
                          {canchasIndependientesElegibles.length > 0 && (
                            <select
                              value={modoDivB}
                              onChange={(e) => setModoDivB(e.target.value as "nueva" | "existente")}
                              aria-label="Origen de la segunda parte"
                            >
                              <option value="nueva">Crear nueva división</option>
                              <option value="existente">Combinar cancha independiente existente</option>
                            </select>
                          )}
                          {modoDivB === "existente" ? (
                            <select
                              value={divBExistenteId}
                              onChange={(e) => setDivBExistenteId(e.target.value)}
                              aria-label="Seleccionar cancha existente para la segunda parte"
                            >
                              <option value="">Selecciona una cancha…</option>
                              {canchasIndependientesElegibles
                                .filter(
                                  (c) =>
                                    (modoPrincipal !== "existente" || c.recursoId !== principalExistenteId) &&
                                    (modoDivA !== "existente" || c.recursoId !== divAExistenteId),
                                )
                                .map((c) => (
                                  <option key={c.recursoId} value={c.recursoId}>
                                    {c.nombre}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <div style={{ display: "grid", gap: 8 }}>
                              <input
                                type="text"
                                maxLength={80}
                                aria-label="Nombre de la segunda división"
                                value={nombreDivB}
                                onChange={(e) => setNombreDivB(e.target.value)}
                                placeholder="Cancha B"
                              />
                              <PhotoDraftSelector
                                compact
                                titulo="Fotografías de la segunda parte (opcional)"
                                subtitulo="Hasta 5 fotografías para esta división."
                                items={fotosDivB}
                                limites={limitesRecurso}
                                disabled={ux02Submitting}
                                onChange={setFotosDivB}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setAssistantStep(2)}>
                        ← Anterior
                      </button>
                      <button type="button" className="m02-btn m02-btn-primary" onClick={() => setAssistantStep(4)}>
                        Siguiente: Ver esquema →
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
                        ? `Una reserva de ${effectivePrincipalName} bloquea ${effectiveDivAName} y ${effectiveDivBName}. Una reserva de ${effectiveDivAName} permite reservar ${effectiveDivBName} en el mismo horario.`
                        : `${effectivePrincipalName} funciona de manera independiente.`}
                    </p>
                    <label className="up-check-label">
                      <input
                        type="checkbox"
                        checked={assistantProgramar}
                        onChange={(e) => setAssistantProgramar(e.target.checked)}
                      />
                      <span>Programar fecha y hora específicas de entrada en vigor</span>
                    </label>
                    {assistantProgramar && (
                      <CivilDateTimePicker
                        label="Entrada en vigor (hora de Lima)"
                        value={assistantVigencia}
                        onChange={setAssistantVigencia}
                        idPrefix="assistant-vigencia"
                      />
                    )}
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
                        checked={declaracionAssistantConfirmada}
                        onChange={(e) => setDeclaracionAssistantConfirmada(e.target.checked)}
                        disabled={ux02Submitting}
                      />
                      <span>{TEXTO_DECLARACION_A}</span>
                    </label>
                    <div>
                      <strong>Resumen de la configuración</strong>
                      <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                        {esDivisible
                          ? `${effectivePrincipalName} compuesta por ${effectiveDivAName} y ${effectiveDivBName}.`
                          : `${effectivePrincipalName} como cancha independiente.`}
                      </p>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setAssistantStep(4)}>
                        ← Anterior
                      </button>
                      <button
                        type="button"
                        className="m02-btn m02-btn-primary"
                        disabled={ux02Submitting || !declaracionAssistantConfirmada}
                        onClick={() => void handleConfirmarAsistenteDivisible()}
                      >
                        {ux02Submitting ? "Guardando…" : "Confirmar configuración"}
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

          <div className="cf01-two-col">
            <div className="cf01-col-main">
              <SpatialLayoutDiagram
                unidades={effectiveUnits}
                asignaciones={effectiveAsignaciones}
                resourceNames={resourceNames}
                categoria={placeCategory}
                unitLabels={unitLabels}
              />
            </div>

            <div className="cf01-col-side">
              <section className="m02-glass-card cf01-card" aria-labelledby="p18-relations-summary">
                <div className="cf01-card-header">
                  <div className="cf01-card-title-group">
                    <span className="cf01-card-icon" aria-hidden="true">
                      <Cf01Icon kind="space" size={20} />
                    </span>
                    <h2 id="p18-relations-summary" className="cf01-card-title">
                      Resumen de distribución efectiva
                    </h2>
                  </div>
                </div>
                <div className="cf01-relation-pill">
                  <span>Modalidad actual:</span>
                  <strong>{kindCommercialLabel}</strong>
                </div>
                <div className="cf01-kpi-pair">
                  <div className="cf01-kpi-mini">
                    <span className="cf01-status-label">Superficies en uso</span>
                    <strong>{effectiveUnits.length}</strong>
                  </div>
                  <div className="cf01-kpi-mini">
                    <span className="cf01-status-label">Canchas vigentes</span>
                    <strong>{effectiveAsignaciones.length}</strong>
                  </div>
                </div>
              </section>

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
                      <p className="cf01-card-subtitle">Cambios aplicados y programados por fecha de entrada en vigor.</p>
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
                            <tr key={h.vigenteDesde}>
                              <td>
                                <span
                                  className={
                                    isCurrent ? "cf01-badge is-ok" : isFuture ? "cf01-badge is-warn" : "cf01-badge is-neutral"
                                  }
                                >
                                  {isCurrent ? "Vigente" : isFuture ? "Programada" : "Anterior"}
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
              </section>
            </div>
          </div>
        </>
      )}

      {/* Confirmación expresa para separar una cancha divisible (2 variantes) */}
      <ConfirmModal
        open={separarTarget !== null}
        title={separarTarget ? `Separar «${separarTarget.nombre}»` : "Separar cancha divisible"}
        onClose={() => {
          if (!ux02Submitting) setSepararTarget(null);
        }}
      >
        {separarTarget && (
          <div style={{ display: "grid", gap: 12 }}>
            <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.92rem" }}>
              Elige cómo deseas reorganizar esta cancha divisible. Los recursos que salgan de la distribución conservarán
              su historial de reservas anteriores.
            </p>

            <div style={{ display: "grid", gap: 10 }}>
              <label
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: separarConservar === "partes" ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
                  background: separarConservar === "partes" ? "#faf7ff" : "#ffffff",
                  display: "grid",
                  gap: 4,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <input
                    type="radio"
                    name="separar-conservar"
                    checked={separarConservar === "partes"}
                    onChange={() => setSepararConservar("partes")}
                  />
                  <span>Conservar las partes como canchas independientes</span>
                </div>
                <span className="m02-hint">
                  Las dos divisiones pasan a ser canchas independientes con sus propios espacios; la cancha completa sale
                  de la distribución.
                </span>
              </label>

              <label
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: separarConservar === "completa" ? "2px solid #7c3aed" : "1px solid var(--m02-glass-border)",
                  background: separarConservar === "completa" ? "#faf7ff" : "#ffffff",
                  display: "grid",
                  gap: 4,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <input
                    type="radio"
                    name="separar-conservar"
                    checked={separarConservar === "completa"}
                    onChange={() => setSepararConservar("completa")}
                  />
                  <span>Conservar la cancha completa como independiente</span>
                </div>
                <span className="m02-hint">
                  «{separarTarget.nombre}» pasa a ser una cancha independiente; sus dos divisiones salen de la
                  distribución.
                </span>
              </label>
            </div>

            <label className="up-check-label">
              <input
                type="checkbox"
                checked={separarProgramar}
                onChange={(e) => setSepararProgramar(e.target.checked)}
                disabled={ux02Submitting}
              />
              <span>Programar una fecha y hora específicas para la separación</span>
            </label>
            {separarProgramar ? (
              <CivilDateTimePicker
                label="Entrada en vigor (hora de Lima)"
                value={separarVigencia}
                onChange={setSepararVigencia}
                idPrefix="separar-vigencia"
              />
            ) : (
              <span className="m02-hint">
                Si existen reservas confirmadas posteriores en la cancha que sale, el cambio se programará
                automáticamente para después de la última reserva.
              </span>
            )}

            <label className="up-check-label">
              <input
                type="checkbox"
                checked={separarDeclaracionOk}
                onChange={(e) => setSepararDeclaracionOk(e.target.checked)}
                disabled={ux02Submitting}
              />
              <span>{TEXTO_DECLARACION_A}</span>
            </label>

            <div className="m02-modal-actions">
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={ux02Submitting}
                onClick={() => setSepararTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-primary"
                disabled={ux02Submitting || !separarDeclaracionOk}
                onClick={() => void handleConfirmarSeparacion()}
              >
                {ux02Submitting ? "Aplicando…" : "Confirmar separación"}
              </button>
            </div>
          </div>
        )}
      </ConfirmModal>

      {/* Confirmación expresa para retirar una cancha independiente */}
      <ConfirmModal
        open={retirarTarget !== null}
        title={retirarTarget ? `Retirar «${retirarTarget.nombre}»` : "Retirar cancha"}
        onClose={() => {
          if (!ux02Submitting) setRetirarTarget(null);
        }}
      >
        {retirarTarget && (
          <div style={{ display: "grid", gap: 12 }}>
            <p style={{ margin: 0, color: "var(--m02-muted)", fontSize: "0.92rem" }}>
              ¿Confirmas retirar la cancha independiente <strong>{retirarTarget.nombre}</strong> de la distribución? No
              volverá a ofrecerse para nuevas reservas a partir de su vigencia, pero conservará intacto todo su historial
              de reservas anteriores.
            </p>

            <label className="up-check-label">
              <input
                type="checkbox"
                checked={retirarProgramar}
                onChange={(e) => setRetirarProgramar(e.target.checked)}
                disabled={ux02Submitting}
              />
              <span>Programar una fecha y hora específicas de retiro</span>
            </label>
            {retirarProgramar ? (
              <CivilDateTimePicker
                label="Retiro efectivo desde (hora de Lima)"
                value={retirarVigencia}
                onChange={setRetirarVigencia}
                idPrefix="retirar-vigencia"
              />
            ) : (
              <span className="m02-hint">
                Si existen reservas confirmadas futuras en esta cancha, el retiro se programará automáticamente para
                después de la última reserva y la cancha seguirá activa hasta entonces.
              </span>
            )}

            <label className="up-check-label">
              <input
                type="checkbox"
                checked={retirarDeclaracionOk}
                onChange={(e) => setRetirarDeclaracionOk(e.target.checked)}
                disabled={ux02Submitting}
              />
              <span>{TEXTO_DECLARACION_A}</span>
            </label>

            <div className="m02-modal-actions">
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={ux02Submitting}
                onClick={() => setRetirarTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="m02-btn m02-btn-danger-solid"
                disabled={ux02Submitting || !retirarDeclaracionOk}
                onClick={() => void handleConfirmarRetiro()}
              >
                {ux02Submitting ? "Retirando…" : "Confirmar retiro"}
              </button>
            </div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
