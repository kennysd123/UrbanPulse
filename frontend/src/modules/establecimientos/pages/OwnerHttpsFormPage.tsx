import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import { loginRoute } from "../../usuarios";
import { isUncertainM02MutationError } from "../api/establecimientos.https.api";
import { LocationMapPicker } from "../components/LocationMapPicker";
import {
  CategoryPlaceholderArt,
  ConfirmModal,
  EstablishmentFormStepper,
  EstablishmentStatusBadge,
  M02Icon,
} from "../components/M02Ui";
import { PhotoDraftSelector } from "../components/PhotoDraftSelector";
import { ServerPhotoGallerySection } from "../components/ServerPhotoGallerySection";
import { WeeklyScheduleEditor } from "../components/WeeklyScheduleEditor";
import { useOptionalOwnerEstablishmentContext } from "../context/OwnerEstablishmentContext";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  M02_CATEGORIAS,
  M02_DISTRITOS,
  type M02Categoria,
  type M02Coordenadas,
  type M02Distrito,
  type M02Edicion,
  type M02Propia,
} from "../types/establecimiento.https";
import {
  limitesGaleriaPorDefecto,
  type DraftPhotoItem,
} from "../types/multimedia.https";
import {
  ejecutarColaFotografiasBorrador,
  revocarUrlsBorrador,
  type BatchDraftUploadResult,
} from "../utils/multimediaQueue";
import {
  crearEstablecimientoUx03Https,
  describirErrorEdicionEstablecimiento,
  editarEstablecimientoPropioUx03Https,
  leerEstablecimientoPropioUx03Https,
  type Ux03Alta,
  type Ux03Edicion,
  type Ux03Lugar,
  type Ux03Propia,
} from "../utils/ux03EstablecimientosAdapter";
import {
  clonarSemanaUx03,
  crearSemanaPredeterminadaUx03,
  validarSemanaUx03,
  type Ux03DiaHorario,
} from "../utils/ux03HorarioAtencion";
import {
  coordenadasIguales,
  esParCoordenadasValido,
  type Ux03ConfiguracionMapas,
} from "../utils/ux03MapConfig";
import {
  PREFIJOS_PAIS_WHATSAPP,
  aplicarEntradaNumeroWhatsApp,
  describirEstadoWhatsApp,
  descomponerNumeroWhatsApp,
  normalizarYValidarWhatsApp,
} from "../utils/ux03WhatsApp";

export type SeccionEdicionEstablecimiento =
  | "general"
  | "ubicacion"
  | "contacto"
  | "horarios"
  | "fotografias";

const SECCIONES_EDICION: ReadonlyArray<{ id: SeccionEdicionEstablecimiento; label: string }> = [
  { id: "general", label: "Información general" },
  { id: "ubicacion", label: "Ubicación" },
  { id: "contacto", label: "Contacto" },
  { id: "horarios", label: "Horarios" },
  { id: "fotografias", label: "Fotografías" },
];

export interface FormDraftState {
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica: string;
  distrito: M02Distrito;
  direccionCivil: string;
  referencia: string;
  latitud: string;
  longitud: string;
  numeroWhatsApp: string;
  autorizarPublicacion: boolean;
}

function emptyDraft(): FormDraftState {
  return {
    nombrePublico: "",
    categoria: "cancha",
    descripcionPublica: "",
    distrito: "ayacucho",
    direccionCivil: "",
    referencia: "",
    latitud: "",
    longitud: "",
    numeroWhatsApp: "",
    autorizarPublicacion: false,
  };
}

function fromPropia(p: M02Propia): FormDraftState {
  return {
    nombrePublico: p.nombrePublico,
    categoria: p.categoria,
    descripcionPublica: p.descripcionPublica ?? "",
    distrito: p.ubicacion.distrito,
    direccionCivil: p.ubicacion.direccionCivil,
    referencia: p.ubicacion.referencia ?? "",
    latitud: p.ubicacion.coordenadas ? String(p.ubicacion.coordenadas.latitud) : "",
    longitud: p.ubicacion.coordenadas ? String(p.ubicacion.coordenadas.longitud) : "",
    numeroWhatsApp: p.contactoWhatsApp?.numero ?? "",
    autorizarPublicacion: p.contactoWhatsApp?.autorizarPublicacion ?? false,
  };
}

/**
 * Conserva la función histórica acreditada en ADM01 (`buildOwnerEditDiff`) para compatibilidad de regresión D-12.
 */
export function buildOwnerEditDiff(initial: M02Propia, form: FormDraftState): M02Edicion {
  const patch: M02Edicion = {};
  const cleanName = form.nombrePublico.trim();
  if (cleanName !== initial.nombrePublico) patch.nombrePublico = cleanName;

  const cleanDesc = form.descripcionPublica.trim();
  const prevDesc = initial.descripcionPublica ?? "";
  if (cleanDesc !== prevDesc) {
    patch.descripcionPublica = cleanDesc ? cleanDesc : null;
  }

  const cleanRef = form.referencia.trim();
  const prevRef = initial.ubicacion.referencia ?? "";

  if (initial.estadoPublicacion === "publicado") {
    if (cleanRef !== prevRef) {
      patch.ubicacion = { referencia: cleanRef ? cleanRef : null };
    }
    return patch;
  }

  const ubicPatch: NonNullable<M02Edicion["ubicacion"]> = {};
  if (form.distrito !== initial.ubicacion.distrito) ubicPatch.distrito = form.distrito;
  const cleanDir = form.direccionCivil.trim();
  if (cleanDir !== initial.ubicacion.direccionCivil) ubicPatch.direccionCivil = cleanDir;

  if (cleanRef !== prevRef) {
    ubicPatch.referencia = cleanRef ? cleanRef : null;
  }

  const hasCoords = form.latitud.trim() !== "" && form.longitud.trim() !== "";
  const prevLat = initial.ubicacion.coordenadas?.latitud;
  const prevLng = initial.ubicacion.coordenadas?.longitud;
  if (hasCoords) {
    const lat = Number(form.latitud);
    const lng = Number(form.longitud);
    if (lat !== prevLat || lng !== prevLng) {
      ubicPatch.coordenadas = { latitud: lat, longitud: lng };
    }
  } else if (initial.ubicacion.coordenadas) {
    ubicPatch.coordenadas = null;
  }

  if (Object.keys(ubicPatch).length > 0) patch.ubicacion = ubicPatch;

  const cleanPhone = form.numeroWhatsApp.trim();
  const prevPhone = initial.contactoWhatsApp?.numero ?? "";
  const prevAuth = initial.contactoWhatsApp?.autorizarPublicacion ?? false;
  if (cleanPhone) {
    if (cleanPhone !== prevPhone || form.autorizarPublicacion !== prevAuth) {
      patch.contactoWhatsApp = { numero: cleanPhone, autorizarPublicacion: form.autorizarPublicacion };
    }
  } else if (initial.contactoWhatsApp) {
    patch.contactoWhatsApp = null;
  }

  return patch;
}

/* ============================================================================
 * Constructores puros por operación separada según contrato R1.1
 * ============================================================================ */

export function buildOwnerCreatePayloadUx03(params: {
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica: string;
  distrito: M02Distrito;
  direccionCivil: string;
  referencia: string;
  coordenadas: M02Coordenadas | null;
  ubicacionConfirmada: boolean;
  codigoPaisWhatsApp: string;
  numeroNacionalWhatsApp: string;
  autorizarPublicacion: boolean;
}): { ok: true; payload: Ux03Alta } | { ok: false; error: string } {
  const nombre = params.nombrePublico.trim();
  if (!nombre) return { ok: false, error: "El nombre comercial del establecimiento es obligatorio." };

  const direccion = params.direccionCivil.trim();
  if (!direccion) return { ok: false, error: "La dirección del establecimiento es obligatoria." };

  if (params.coordenadas !== null) {
    if (!esParCoordenadasValido(params.coordenadas)) {
      return { ok: false, error: "La ubicación seleccionada en el mapa no es válida." };
    }
    if (!params.ubicacionConfirmada) {
      return {
        ok: false,
        error: "Confirma la ubicación de entrada seleccionada en el mapa o quita el punto antes de guardar.",
      };
    }
  }

  let contactoWhatsApp: Ux03Alta["contactoWhatsApp"];
  if (params.numeroNacionalWhatsApp.trim()) {
    const validPhone = normalizarYValidarWhatsApp(params.codigoPaisWhatsApp, params.numeroNacionalWhatsApp);
    if (!validPhone.valido) return { ok: false, error: validPhone.error };
    contactoWhatsApp = {
      numero: validPhone.normalizado,
      autorizarPublicacion: params.autorizarPublicacion,
    };
  } else if (params.autorizarPublicacion) {
    return {
      ok: false,
      error: "Ingresa un número de WhatsApp válido si deseas autorizar su publicación.",
    };
  }

  const payload: Ux03Alta = {
    nombrePublico: nombre,
    categoria: params.categoria,
    ubicacion: {
      distrito: params.distrito,
      direccionCivil: direccion,
      ...(params.referencia.trim() ? { referencia: params.referencia.trim() } : {}),
      ...(params.coordenadas ? { coordenadas: params.coordenadas } : {}),
    },
    ...(params.coordenadas ? { ubicacionConfirmada: true } : {}),
    ...(params.descripcionPublica.trim() ? { descripcionPublica: params.descripcionPublica.trim() } : {}),
    ...(contactoWhatsApp ? { contactoWhatsApp } : {}),
  };

  return { ok: true, payload };
}

export function buildOwnerGeneralSectionDiffUx03(
  initial: Ux03Propia,
  nombrePublico: string,
  descripcionPublica: string,
): { ok: true; patch: Ux03Edicion } | { ok: false; error: string } {
  const cleanName = nombrePublico.trim();
  if (!cleanName) return { ok: false, error: "El nombre comercial del establecimiento es obligatorio." };

  const patch: M02Edicion & { versionEsperada?: number } = {};
  if (cleanName !== initial.nombrePublico) {
    patch.nombrePublico = cleanName;
  }
  const cleanDesc = descripcionPublica.trim();
  const prevDesc = initial.descripcionPublica ?? "";
  if (cleanDesc !== prevDesc) {
    patch.descripcionPublica = cleanDesc ? cleanDesc : null;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: "No hay cambios pendientes en la información general." };
  }
  if (typeof initial.versionEdicion === "number") {
    patch.versionEsperada = initial.versionEdicion;
  }
  return { ok: true, patch };
}

export function buildOwnerDraftLocationDiffUx03(
  initial: Ux03Propia,
  params: {
    distrito: M02Distrito;
    direccionCivil: string;
    referencia: string;
    coordenadas: M02Coordenadas | null;
    ubicacionConfirmada: boolean;
  },
): { ok: true; patch: Ux03Edicion } | { ok: false; error: string } {
  const cleanDir = params.direccionCivil.trim();
  if (!cleanDir) return { ok: false, error: "La dirección del establecimiento es obligatoria." };

  if (params.coordenadas !== null) {
    if (!esParCoordenadasValido(params.coordenadas)) {
      return { ok: false, error: "Las coordenadas seleccionadas no son válidas." };
    }
    if (!params.ubicacionConfirmada) {
      return {
        ok: false,
        error: "Confirma la entrada seleccionada en el mapa o quita el punto antes de guardar la ubicación.",
      };
    }
  }

  const ubicPatch: NonNullable<M02Edicion["ubicacion"]> = {};
  if (params.distrito !== initial.ubicacion.distrito) {
    ubicPatch.distrito = params.distrito;
  }
  if (cleanDir !== initial.ubicacion.direccionCivil) {
    ubicPatch.direccionCivil = cleanDir;
  }
  const cleanRef = params.referencia.trim();
  const prevRef = initial.ubicacion.referencia ?? "";
  if (cleanRef !== prevRef) {
    ubicPatch.referencia = cleanRef ? cleanRef : null;
  }

  const prevCoords = initial.ubicacion.coordenadas ?? null;
  const prevConfirmed = Boolean(initial.ubicacionConfirmada);
  let includeConfirmFlag: boolean | undefined;

  if (params.coordenadas) {
    if (!coordenadasIguales(params.coordenadas, prevCoords) || !prevConfirmed) {
      ubicPatch.coordenadas = params.coordenadas;
      includeConfirmFlag = true;
    }
  } else if (prevCoords) {
    ubicPatch.coordenadas = null;
    includeConfirmFlag = false;
  }

  if (Object.keys(ubicPatch).length === 0 && includeConfirmFlag === undefined) {
    return { ok: false, error: "No hay cambios pendientes en la ubicación." };
  }

  const patch: M02Edicion & { versionEsperada?: number; ubicacionConfirmada?: boolean } = {
    ...(typeof initial.versionEdicion === "number" ? { versionEsperada: initial.versionEdicion } : {}),
    ...(Object.keys(ubicPatch).length > 0 ? { ubicacion: ubicPatch } : {}),
    ...(includeConfirmFlag !== undefined ? { ubicacionConfirmada: includeConfirmFlag } : {}),
  };
  return { ok: true, patch };
}

export function buildOwnerLocationCorrectionRequestUx03(
  initial: Ux03Propia,
  params: {
    distrito: M02Distrito;
    direccionCivil: string;
    referencia: string;
    coordenadas: M02Coordenadas | null;
    ubicacionConfirmada: boolean;
    motivo: string;
  },
): {
  ok: true;
  patch: { versionEsperada: number; solicitarCorreccion: { ubicacion: Ux03Lugar; motivo: string } };
  cambiosResumen: string[];
} | { ok: false; error: string } {
  const cleanDir = params.direccionCivil.trim();
  if (!cleanDir) return { ok: false, error: "Ingresa la dirección propuesta." };

  const cleanMotivo = params.motivo.trim();
  const motivoLen = [...cleanMotivo].length;
  if (motivoLen < 1 || motivoLen > 500) {
    return { ok: false, error: "Explica el motivo de la corrección geográfica (entre 1 y 500 caracteres)." };
  }

  if (params.coordenadas !== null) {
    if (!esParCoordenadasValido(params.coordenadas)) {
      return { ok: false, error: "El punto seleccionado en el mapa no es válido." };
    }
    if (!params.ubicacionConfirmada) {
      return {
        ok: false,
        error: "Confirma el punto de entrada propuesto o quítalo antes de enviar la solicitud.",
      };
    }
  }

  const cleanRef = params.referencia.trim();
  const cambiosResumen: string[] = [];

  if (params.distrito !== initial.ubicacion.distrito) {
    cambiosResumen.push(
      `Distrito: ${formatM02Distrito(initial.ubicacion.distrito)} → ${formatM02Distrito(params.distrito)}`,
    );
  }
  if (cleanDir !== initial.ubicacion.direccionCivil) {
    cambiosResumen.push(`Dirección: «${initial.ubicacion.direccionCivil}» → «${cleanDir}»`);
  }
  const prevRef = initial.ubicacion.referencia ?? "";
  if (cleanRef !== prevRef) {
    cambiosResumen.push(
      cleanRef
        ? `Referencia: ${prevRef ? `«${prevRef}»` : "sin referencia"} → «${cleanRef}»`
        : `Referencia: se retirará la referencia actual («${prevRef}»)`,
    );
  }

  const prevCoords = initial.ubicacion.coordenadas ?? null;
  const prevConf = Boolean(initial.ubicacionConfirmada);
  if (params.coordenadas) {
    if (!coordenadasIguales(params.coordenadas, prevCoords) || !prevConf) {
      cambiosResumen.push(
        prevCoords && !prevConf
          ? "Entrada en mapa: se confirmará la ubicación exacta de ingreso"
          : "Entrada en mapa: se actualizará el marcador confirmado de ingreso",
      );
    }
  } else if (prevCoords) {
    cambiosResumen.push("Entrada en mapa: se retirará el marcador actual de la ubicación propuesta");
  }

  if (cambiosResumen.length === 0) {
    return {
      ok: false,
      error: "La ubicación propuesta es idéntica a la ubicación vigente del establecimiento.",
    };
  }

  const lugar: Ux03Lugar = {
    distrito: params.distrito,
    direccionCivil: cleanDir,
    ...(cleanRef ? { referencia: cleanRef } : {}),
    ...(params.coordenadas ? { coordenadas: params.coordenadas } : {}),
    ubicacionConfirmada: Boolean(params.coordenadas && params.ubicacionConfirmada),
  };

  return {
    ok: true,
    patch: {
      versionEsperada: initial.versionEdicion ?? 0,
      solicitarCorreccion: {
        ubicacion: lugar,
        motivo: cleanMotivo,
      },
    },
    cambiosResumen,
  };
}

export function buildOwnerWhatsAppPatchUx03(
  initial: Ux03Propia,
  params: {
    codigoPais: string;
    numeroNacional: string;
    autorizarPublicacion: boolean;
  },
): { ok: true; patch: Ux03Edicion; normalizado: string } | { ok: false; error: string } {
  const valid = normalizarYValidarWhatsApp(params.codigoPais, params.numeroNacional);
  if (!valid.valido) {
    return { ok: false, error: valid.error };
  }

  const prevNum = initial.contactoWhatsApp?.numero ?? "";
  const prevAuth = initial.contactoWhatsApp?.autorizarPublicacion ?? false;
  if (valid.normalizado === prevNum && params.autorizarPublicacion === prevAuth) {
    return { ok: false, error: "El contacto de WhatsApp ya tiene exactamente esa configuración." };
  }

  // En ficha publicada o cuando existe versionEdicion, el contrato R1.1 exige versionEsperada en contacto no nulo.
  const versionEsperada =
    initial.estadoPublicacion === "publicado" || typeof initial.versionEdicion === "number"
      ? (initial.versionEdicion ?? 0)
      : undefined;

  return {
    ok: true,
    normalizado: valid.normalizado,
    patch: {
      ...(versionEsperada !== undefined ? { versionEsperada } : {}),
      contactoWhatsApp: {
        numero: valid.normalizado,
        autorizarPublicacion: params.autorizarPublicacion,
      },
    },
  };
}

export function buildOwnerInformativeSchedulePatchUx03(
  initial: Ux03Propia,
  dias: Ux03DiaHorario[] | null,
): { ok: true; patch: Ux03Edicion } | { ok: false; error: string } {
  if (initial.categoria === "cancha") {
    return {
      ok: false,
      error: "Para establecimientos de canchas, el horario general se gestiona en el editor operativo de disponibilidad.",
    };
  }
  if (dias !== null) {
    const errs = validarSemanaUx03(dias);
    if (errs.length > 0) {
      return { ok: false, error: errs[0] };
    }
  }
  return {
    ok: true,
    patch: {
      versionEsperada: initial.versionEdicion ?? 0,
      atencionInformativa: dias,
    },
  };
}

function leerSeccionInicialUrl(): SeccionEdicionEstablecimiento {
  if (typeof window === "undefined") return "general";
  const raw = new URLSearchParams(window.location.search).get("seccion");
  if (raw === "ubicacion" || raw === "contacto" || raw === "horarios" || raw === "fotografias") {
    return raw;
  }
  return "general";
}

export function OwnerHttpsFormPage({
  mode,
  establecimientoId,
  onNavigate,
  modoDobleMapa = false,
  mapConfigOverride,
}: {
  mode: "create" | "edit";
  establecimientoId?: string;
  onNavigate: (to: string) => void;
  modoDobleMapa?: boolean;
  mapConfigOverride?: Ux03ConfiguracionMapas;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");
  const ownerCtx = useOptionalOwnerEstablishmentContext();

  // Estado del asistente de alta (6 pasos acreditados)
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormDraftState>(() => emptyDraft());
  const [createCoords, setCreateCoords] = useState<M02Coordenadas | null>(null);
  const [createCoordsConfirmed, setCreateCoordsConfirmed] = useState(false);
  const [waCodigoPais, setWaCodigoPais] = useState("+51");
  const [waNumeroNacional, setWaNumeroNacional] = useState("");
  const [waAutorizar, setWaAutorizar] = useState(false);

  // Estado de edición integrada por 5 secciones
  const [activeSection, setActiveSection] = useState<SeccionEdicionEstablecimiento>(() => leerSeccionInicialUrl());
  const [initial, setInitial] = useState<Ux03Propia | null>(null);

  // Estados locales por sección en edición (aislados para no mezclar mutaciones)
  const [editNombre, setEditNombre] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");

  const [editDistrito, setEditDistrito] = useState<M02Distrito>("ayacucho");
  const [editDireccion, setEditDireccion] = useState("");
  const [editReferencia, setEditReferencia] = useState("");
  const [editCoords, setEditCoords] = useState<M02Coordenadas | null>(null);
  const [editCoordsConfirmed, setEditCoordsConfirmed] = useState(false);

  // Propuesta de corrección geográfica en publicado
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrDistrito, setCorrDistrito] = useState<M02Distrito>("ayacucho");
  const [corrDireccion, setCorrDireccion] = useState("");
  const [corrReferencia, setCorrReferencia] = useState("");
  const [corrCoords, setCorrCoords] = useState<M02Coordenadas | null>(null);
  const [corrCoordsConfirmed, setCorrCoordsConfirmed] = useState(false);
  const [corrMotivo, setCorrMotivo] = useState("");

  // Horario informativo (no cancha)
  const [editHorarioDias, setEditHorarioDias] = useState<Ux03DiaHorario[]>(() => crearSemanaPredeterminadaUx03());

  // Mensajes y diálogos
  const [loading, setLoading] = useState(mode === "edit");
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [successMsg, setSuccessMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  // Fotografías en alta de borrador
  const [draftPhotos, setDraftPhotos] = useState<DraftPhotoItem[]>([]);
  const [createdDraft, setCreatedDraft] = useState<Ux03Propia | null>(null);
  const [uploadSummary, setUploadSummary] = useState<BatchDraftUploadResult | null>(null);
  const draftPhotosRef = useRef<DraftPhotoItem[]>([]);
  draftPhotosRef.current = draftPhotos;
  const lockRef = useRef(false);
  const limitesEstablecimiento = limitesGaleriaPorDefecto("establecimiento");

  useEffect(() => {
    return () => {
      revocarUrlsBorrador(draftPhotosRef.current);
    };
  }, []);

  function hydrateEditStates(data: Ux03Propia) {
    setInitial(data);
    setForm(fromPropia(data));
    setEditNombre(data.nombrePublico);
    setEditDescripcion(data.descripcionPublica ?? "");

    setEditDistrito(data.ubicacion.distrito);
    setEditDireccion(data.ubicacion.direccionCivil);
    setEditReferencia(data.ubicacion.referencia ?? "");
    setEditCoords(data.ubicacion.coordenadas ?? null);
    setEditCoordsConfirmed(Boolean(data.ubicacion.coordenadas && data.ubicacionConfirmada));

    setCorrDistrito(data.ubicacion.distrito);
    setCorrDireccion(data.ubicacion.direccionCivil);
    setCorrReferencia(data.ubicacion.referencia ?? "");
    setCorrCoords(data.ubicacion.coordenadas ?? null);
    setCorrCoordsConfirmed(Boolean(data.ubicacion.coordenadas && data.ubicacionConfirmada));
    setCorrMotivo("");
    setCorrOpen(false);

    const parsedPhone = descomponerNumeroWhatsApp(data.contactoWhatsApp?.numero);
    setWaCodigoPais(parsedPhone.codigoPais);
    setWaNumeroNacional(parsedPhone.numeroNacional);
    setWaAutorizar(Boolean(data.contactoWhatsApp?.autorizarPublicacion));

    if (Array.isArray(data.atencionInformativa) && data.atencionInformativa.length === 7) {
      setEditHorarioDias(clonarSemanaUx03(data.atencionInformativa));
    } else {
      setEditHorarioDias(crearSemanaPredeterminadaUx03());
    }
  }

  useEffect(() => {
    revocarUrlsBorrador(draftPhotosRef.current);
    setDraftPhotos([]);
    setCreatedDraft(null);
    setUploadSummary(null);
    setForm(emptyDraft());
    setCreateCoords(null);
    setCreateCoordsConfirmed(false);
    setWaCodigoPais("+51");
    setWaNumeroNacional("");
    setWaAutorizar(false);
    setInitial(null);
    setErrorMsg(undefined);
    setSuccessMsg(undefined);
    setUncertainMsg(undefined);
    setNotFound(false);
    setStep(0);
    setActiveSection(leerSeccionInicialUrl());
  }, [identityKey, mode, establecimientoId]);

  useEffect(() => {
    if (mode !== "edit" || !establecimientoId) {
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId)) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);
    setNotFound(false);

    leerEstablecimientoPropioUx03Https(establecimientoId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        hydrateEditStates(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else {
          setErrorMsg("No se pudo cargar la ficha del establecimiento.");
        }
      })
      .finally(() => req.finish());
  }, [mode, establecimientoId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  const corrPreview = useMemo(() => {
    if (!initial || initial.estadoPublicacion !== "publicado") return null;
    return buildOwnerLocationCorrectionRequestUx03(initial, {
      distrito: corrDistrito,
      direccionCivil: corrDireccion,
      referencia: corrReferencia,
      coordenadas: corrCoords,
      ubicacionConfirmada: corrCoordsConfirmed,
      motivo: corrMotivo || "Motivo pendiente",
    });
  }, [initial, corrDistrito, corrDireccion, corrReferencia, corrCoords, corrCoordsConfirmed, corrMotivo]);

  if (status === "loading" || loading) return <Loading text="Cargando información del establecimiento…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">{mode === "create" ? "Registrar establecimiento" : "Editar establecimiento"}</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con tu cuenta de propietario para continuar.
        </p>
        <div>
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
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: se requiere rol de propietario.
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>El establecimiento solicitado no está disponible para tu cuenta.</p>
        <div>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </div>
      </div>
    );
  }

  if (mode === "edit" && initial && initial.estadoPublicacion === "retirado") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <h1 className="m02-page-title">Edición no disponible</h1>
          <EstablishmentStatusBadge estado={initial.estadoPublicacion} />
        </div>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Este establecimiento se encuentra <strong>retirado</strong> y solo admite consulta privada.
        </p>
        <div>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`);
            }}
          >
            Ir al detalle del establecimiento
          </a>
        </div>
      </div>
    );
  }

  const validDraftPhotos = draftPhotos.filter((item) => !item.clientError);
  const coverDraftPhoto = validDraftPhotos.find((item) => item.portada) ?? validDraftPhotos[0];

  function handleWhatsAppNationalChange(nextInput: string) {
    const parsed = aplicarEntradaNumeroWhatsApp(waCodigoPais, nextInput);
    const prevNorm = normalizarYValidarWhatsApp(waCodigoPais, waNumeroNacional);
    const nextNorm = normalizarYValidarWhatsApp(parsed.codigoPais, parsed.numeroNacional);
    const initialNum = initial?.contactoWhatsApp?.numero ?? "";

    setWaCodigoPais(parsed.codigoPais);
    setWaNumeroNacional(parsed.numeroNacional);

    // R1.1: cambiar el número reinicia el consentimiento en la interfaz para exigir autorización expresa por número.
    if (mode === "edit") {
      const nextVal = nextNorm.valido ? nextNorm.normalizado : `${parsed.codigoPais}${parsed.numeroNacional.trim()}`;
      if (nextVal !== initialNum) {
        setWaAutorizar(false);
      }
    } else if (prevNorm.valido && (!nextNorm.valido || nextNorm.normalizado !== prevNorm.normalizado)) {
      setWaAutorizar(false);
    }
  }

  function handleWhatsAppPrefixChange(nextPrefix: string) {
    setWaCodigoPais(nextPrefix);
    const nextNorm = normalizarYValidarWhatsApp(nextPrefix, waNumeroNacional);
    const initialNum = initial?.contactoWhatsApp?.numero ?? "";
    if (!nextNorm.valido || nextNorm.normalizado !== initialNum) {
      setWaAutorizar(false);
    }
  }

  async function handleRetryDraftPhoto(targetLocalId?: string) {
    if (!createdDraft || lockRef.current || saving || operationsSuspended) return;
    const req = beginRequest();
    lockRef.current = true;
    setSaving(true);
    setErrorMsg(undefined);
    try {
      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "establecimiento", establecimientoId: createdDraft.establecimientoId },
        items: draftPhotosRef.current,
        targetLocalId,
        onUpdateItems: setDraftPhotos,
        signal: req.signal,
      });
      if (!req.isCurrent()) return;
      setUploadSummary(batch);
      if (batch.pendientesORechazadas === 0) {
        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSaving(false);
    }
  }

  async function handleCreateSubmit() {
    if (lockRef.current || saving || operationsSuspended) return;
    if (mode === "create" && createdDraft) {
      await handleRetryDraftPhoto();
      return;
    }

    const built = buildOwnerCreatePayloadUx03({
      nombrePublico: form.nombrePublico,
      categoria: form.categoria,
      descripcionPublica: form.descripcionPublica,
      distrito: form.distrito,
      direccionCivil: form.direccionCivil,
      referencia: form.referencia,
      coordenadas: createCoords,
      ubicacionConfirmada: createCoordsConfirmed,
      codigoPaisWhatsApp: waCodigoPais,
      numeroNacionalWhatsApp: waNumeroNacional,
      autorizarPublicacion: waAutorizar,
    });

    if (!built.ok) {
      setErrorMsg(built.error);
      return;
    }

    setErrorMsg(undefined);
    setUncertainMsg(undefined);

    const req = beginRequest();
    lockRef.current = true;
    setSaving(true);
    let draftTarget: Ux03Propia | null = null;

    try {
      // Regla obligatoria: el borrador se crea una sola vez; un fallo en fotografías nunca recrea el borrador.
      const created = await crearEstablecimientoUx03Https(built.payload, req.signal);
      if (!req.isCurrent()) return;
      draftTarget = created;
      setCreatedDraft(created);
      ownerCtx?.upsertEstablishment(created, true);

      const toUpload = draftPhotosRef.current.filter((item) => !item.clientError);
      if (toUpload.length === 0) {
        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(created.establecimientoId)}`);
        return;
      }

      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "establecimiento", establecimientoId: created.establecimientoId },
        items: draftPhotosRef.current,
        onUpdateItems: setDraftPhotos,
        signal: req.signal,
      });
      if (!req.isCurrent()) return;
      setUploadSummary(batch);

      if (batch.pendientesORechazadas === 0) {
        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(created.establecimientoId)}`);
      }
    } catch (err) {
      if (!req.isCurrent()) return;
      if (handleAuthError(err, req.isCurrent)) return;
      if (draftTarget) {
        setErrorMsg(
          "El borrador ya fue creado, pero ocurrió un inconveniente al transferir algunas fotografías. Puedes reintentarlas aquí o continuar en la edición.",
        );
      } else if (err instanceof ApiError && [400, 403, 413, 415].includes(err.status)) {
        setErrorMsg(describirErrorEdicionEstablecimiento(err));
      } else {
        setUncertainMsg(
          "No pudimos confirmar si el establecimiento fue creado por el servidor. Para evitar duplicados, no reenviamos la solicitud automáticamente. Consulta tu listado antes de intentar nuevamente.",
        );
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSaving(false);
    }
  }

  async function executeSectionPatch(patch: Ux03Edicion, mensajeExito: string) {
    if (!initial || lockRef.current || saving || operationsSuspended) return;
    const req = beginRequest();
    lockRef.current = true;
    setSaving(true);
    setErrorMsg(undefined);
    setSuccessMsg(undefined);
    setUncertainMsg(undefined);

    try {
      const updated = await editarEstablecimientoPropioUx03Https(initial.establecimientoId, patch, req.signal);
      if (!req.isCurrent()) return;
      const fresh = await leerEstablecimientoPropioUx03Https(initial.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      const effective = fresh ?? updated;
      hydrateEditStates(effective);
      ownerCtx?.upsertEstablishment(effective, false);
      setSuccessMsg(mensajeExito);
      setRevokeModalOpen(false);
    } catch (err) {
      if (!req.isCurrent()) return;
      setRevokeModalOpen(false);
      if (handleAuthError(err, req.isCurrent)) return;

      if (err instanceof ApiError && err.status === 409) {
        const msgNegocio = describirErrorEdicionEstablecimiento(err);
        try {
          const fresh = await leerEstablecimientoPropioUx03Https(initial.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          hydrateEditStates(fresh);
          setErrorMsg(msgNegocio);
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("Ocurrió un conflicto y no pudimos recargar el estado actual del establecimiento.");
        }
      } else if (isUncertainM02MutationError(err)) {
        try {
          const observed = await leerEstablecimientoPropioUx03Https(initial.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          hydrateEditStates(observed);
          setUncertainMsg(
            "No pudimos confirmar la respuesta de guardado. Mostramos los datos observados actualmente en el servidor para que verifiques si el cambio ya quedó aplicado antes de intentar de nuevo.",
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado del guardado ni volver a consultar la ficha. Tus datos en pantalla se conservan sin reenviar automáticamente.",
          );
        }
      } else {
        setErrorMsg(describirErrorEdicionEstablecimiento(err));
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSaving(false);
    }
  }

  /* ==========================================================================
   * MODO ALTA: asistente de 6 pasos acreditado en ADM01-E + mejoras UX03-GEO01
   * ========================================================================== */
  if (mode === "create") {
    const previewPhone = waNumeroNacional.trim()
      ? normalizarYValidarWhatsApp(waCodigoPais, waNumeroNacional)
      : null;

    return (
      <section aria-labelledby="form-page-title" style={{ display: "grid", gap: 18 }}>
        <div className="m02-page-head">
          <div>
            <h1 id="form-page-title" className="m02-page-title">
              Registrar establecimiento
            </h1>
            <p className="m02-page-subtitle">
              Completa los 6 pasos para crear tu establecimiento en Huamanga. Las fotografías, el mapa y WhatsApp son opcionales.
            </p>
          </div>
        </div>

        <EstablishmentFormStepper currentStep={step} onSelectStep={setStep} />

        {errorMsg && (
          <div className="m02-alert m02-alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {uncertainMsg && (
          <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
            <span>{uncertainMsg}</span>
            <div>
              <a
                href="/cuenta/establecimientos"
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/cuenta/establecimientos");
                }}
              >
                Consultar mis establecimientos
              </a>
            </div>
          </div>
        )}

        <div className="m02-two-col">
          <div className="m02-glass-card" style={{ display: "grid", gap: 16 }}>
            {step === 0 && (
              <div className="m02-form-grid">
                <div className="m02-field">
                  <label className="m02-label" htmlFor="f-nombre">
                    Nombre comercial del establecimiento *
                  </label>
                  <input
                    id="f-nombre"
                    className="m02-input"
                    placeholder="Ej. Complejo Deportivo Los Andes"
                    value={form.nombrePublico}
                    onChange={(e) => setForm((f) => ({ ...f, nombrePublico: e.target.value }))}
                  />
                </div>
                <div className="m02-field">
                  <label className="m02-label" htmlFor="f-categoria">
                    Categoría *
                  </label>
                  <select
                    id="f-categoria"
                    className="m02-select"
                    value={form.categoria}
                    onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value as M02Categoria }))}
                  >
                    {M02_CATEGORIAS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="m02-field is-full">
                  <label className="m02-label" htmlFor="f-desc">
                    Descripción pública (opcional)
                  </label>
                  <textarea
                    id="f-desc"
                    rows={4}
                    className="m02-textarea"
                    placeholder="Cuéntales a tus clientes qué ofrece tu establecimiento…"
                    value={form.descripcionPublica}
                    onChange={(e) => setForm((f) => ({ ...f, descripcionPublica: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
                <div className="m02-form-grid">
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-distrito">
                      Distrito *
                    </label>
                    <select
                      id="f-distrito"
                      className="m02-select"
                      value={form.distrito}
                      onChange={(e) => {
                        const nextDistrito = e.target.value as M02Distrito;
                        setForm((f) => ({ ...f, distrito: nextDistrito }));
                        if (createCoords) setCreateCoordsConfirmed(false);
                      }}
                    >
                      {M02_DISTRITOS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-dir">
                      Dirección *
                    </label>
                    <input
                      id="f-dir"
                      className="m02-input"
                      placeholder="Ej. Av. Mariscal Cáceres 420"
                      value={form.direccionCivil}
                      onChange={(e) => {
                        const nextDir = e.target.value;
                        setForm((f) => ({ ...f, direccionCivil: nextDir }));
                        if (createCoords) setCreateCoordsConfirmed(false);
                      }}
                    />
                  </div>
                  <div className="m02-field is-full">
                    <label className="m02-label" htmlFor="f-ref">
                      Referencia de llegada (opcional)
                    </label>
                    <input
                      id="f-ref"
                      className="m02-input"
                      placeholder="Ej. A media cuadra del arco o frente al parque"
                      value={form.referencia}
                      onChange={(e) => setForm((f) => ({ ...f, referencia: e.target.value }))}
                    />
                  </div>
                </div>

                <LocationMapPicker
                  coordenadas={createCoords}
                  ubicacionConfirmada={createCoordsConfirmed}
                  disabled={saving}
                  modoDobleControlado={modoDobleMapa}
                  configOverride={mapConfigOverride}
                  onChange={(next) => {
                    setCreateCoords(next.coordenadas);
                    setCreateCoordsConfirmed(next.ubicacionConfirmada);
                  }}
                />
              </div>
            )}

            {step === 2 && (
              <div style={{ display: "grid", gap: 14 }}>
                <div className="m02-form-grid">
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-wa-prefix">
                      Código de país
                    </label>
                    <select
                      id="f-wa-prefix"
                      className="m02-select"
                      value={waCodigoPais}
                      onChange={(e) => handleWhatsAppPrefixChange(e.target.value)}
                    >
                      {PREFIJOS_PAIS_WHATSAPP.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.etiqueta}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-wa">
                      Número de WhatsApp (opcional)
                    </label>
                    <input
                      id="f-wa"
                      className="m02-input"
                      inputMode="tel"
                      placeholder="966 123 456"
                      value={waNumeroNacional}
                      onChange={(e) => handleWhatsAppNationalChange(e.target.value)}
                    />
                    <span className="m02-hint">
                      Puedes pegar un número completo con +51; lo formateamos automáticamente sin duplicar el código.
                    </span>
                  </div>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={waAutorizar}
                    style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                    onChange={(e) => setWaAutorizar(e.target.checked)}
                  />
                  <span>Autorizar mostrar el botón de WhatsApp en mi ficha pública cuando esté publicada</span>
                </label>
              </div>
            )}

            {step === 3 && (
              <div style={{ display: "grid", gap: 12 }}>
                <PhotoDraftSelector
                  titulo="Fotografías del establecimiento (opcional)"
                  subtitulo="Elige hasta 10 fotografías para la galería de tu establecimiento y define cuál será la portada. Si prefieres, puedes omitir este paso y agregarlas más adelante."
                  items={draftPhotos}
                  limites={limitesEstablecimiento}
                  disabled={saving || Boolean(createdDraft)}
                  onChange={setDraftPhotos}
                  onRetryItem={createdDraft ? (localId) => void handleRetryDraftPhoto(localId) : undefined}
                  onSkip={!createdDraft ? () => setStep(4) : undefined}
                />
              </div>
            )}

            {step === 4 && (
              <div style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Vista previa</h2>
                <div style={{ display: "grid", gap: 10 }}>
                  {coverDraftPhoto?.previewUrl ? (
                    <div
                      style={{
                        position: "relative",
                        borderRadius: 16,
                        overflow: "hidden",
                        border: "1px solid rgba(124, 58, 237, 0.2)",
                        aspectRatio: "16 / 9",
                        maxHeight: 240,
                        background: "#f8fafc",
                      }}
                    >
                      <img
                        src={coverDraftPhoto.previewUrl}
                        alt={`Foto de ${form.nombrePublico || "establecimiento"}`}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                      <span
                        className="m02-badge is-publicado"
                        style={{ position: "absolute", top: 10, left: 10, boxShadow: "0 2px 8px rgba(15,23,42,0.22)" }}
                      >
                        Portada seleccionada ({validDraftPhotos.length}/{limitesEstablecimiento.maximoFotografias})
                      </span>
                    </div>
                  ) : (
                    <CategoryPlaceholderArt categoria={form.categoria} />
                  )}

                  {validDraftPhotos.length > 1 && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} aria-label="Miniaturas seleccionadas">
                      {validDraftPhotos.map((photo, idx) => (
                        <div
                          key={photo.localId}
                          style={{
                            width: 68,
                            height: 52,
                            borderRadius: 10,
                            overflow: "hidden",
                            border: photo.portada
                              ? "2px solid var(--m02-violet)"
                              : "1px solid rgba(124, 58, 237, 0.2)",
                          }}
                        >
                          <img
                            src={photo.previewUrl}
                            alt={`Vista previa ${idx + 1}`}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <p style={{ margin: 0 }}>
                  <strong>Nombre:</strong> {form.nombrePublico || "—"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Categoría:</strong> {formatM02Categoria(form.categoria)}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Descripción:</strong> {form.descripcionPublica || "Sin descripción"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Ubicación:</strong> {form.direccionCivil || "—"} · {formatM02Distrito(form.distrito)}
                  {form.referencia ? ` (${form.referencia})` : ""}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Entrada en mapa:</strong>{" "}
                  {createCoords
                    ? createCoordsConfirmed
                      ? "Entrada confirmada para mostrar en el mapa"
                      : "Punto seleccionado pendiente de confirmar (regresa al paso Ubicación para confirmarlo o quitarlo)"
                    : "Sin punto en mapa (opcional)"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Contacto WhatsApp:</strong>{" "}
                  {previewPhone
                    ? previewPhone.valido
                      ? `${previewPhone.normalizado} (${
                          waAutorizar ? "autorizado al publicar" : "guardado en privado, no visible al público"
                        })`
                      : "Número pendiente de corregir"
                    : "Sin contacto (opcional)"}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Fotografías:</strong>{" "}
                  {validDraftPhotos.length > 0
                    ? `${validDraftPhotos.length} seleccionada${validDraftPhotos.length === 1 ? "" : "s"}`
                    : "Sin fotografías por ahora (opcional)"}
                </p>
              </div>
            )}

            {step === 5 && (
              <div style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Confirmación de guardado</h2>
                {createdDraft ? (
                  <div style={{ display: "grid", gap: 12 }} data-testid="draft-created-photo-recovery">
                    <div className="m02-alert m02-alert-warn" role="status" style={{ display: "grid", gap: 6 }}>
                      <strong>
                        Borrador creado · {uploadSummary?.cargadas ?? draftPhotos.filter((i) => i.status === "cargada").length} de{" "}
                        {uploadSummary?.totalValidas ?? validDraftPhotos.length} fotografías cargadas
                      </strong>
                      <span>
                        Tu establecimiento <strong>{createdDraft.nombrePublico}</strong> ya quedó registrado en borrador.
                        {uploadSummary?.avisoGeneral
                          ? ` ${uploadSummary.avisoGeneral}`
                          : " Algunas fotografías no pudieron completarse. Puedes reintentarlas aquí sin duplicar el borrador o continuar hacia la ficha del establecimiento."}
                      </span>
                    </div>

                    <PhotoDraftSelector
                      titulo="Estado de carga de fotografías"
                      subtitulo="Reintenta las fotografías pendientes o continúa hacia la edición del establecimiento."
                      items={draftPhotos}
                      limites={limitesEstablecimiento}
                      disabled={saving}
                      onChange={setDraftPhotos}
                      onRetryItem={(localId) => void handleRetryDraftPhoto(localId)}
                    />

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <a
                        href={`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}/editar`}
                        className="m02-btn m02-btn-secondary"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}/editar`);
                        }}
                      >
                        Continuar en edición del establecimiento
                      </a>
                      <a
                        href={`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`}
                        className="m02-btn m02-btn-primary"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
                        }}
                      >
                        Ir al detalle del establecimiento
                      </a>
                    </div>
                  </div>
                ) : (
                  <>
                    <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                      {validDraftPhotos.length > 0
                        ? `Al confirmar se registrará tu establecimiento en estado borrador y se cargarán ${validDraftPhotos.length} fotografía${validDraftPhotos.length === 1 ? "" : "s"} respetando tu portada y orden elegidos.`
                        : "Al confirmar se registrará tu establecimiento en estado borrador para que continúes configurando tus recursos y horarios."}
                    </p>
                    {saving && validDraftPhotos.length > 0 && (
                      <PhotoDraftSelector
                        titulo="Cargando fotografías del borrador…"
                        subtitulo="Espera mientras transferimos cada fotografía seleccionada."
                        items={draftPhotos}
                        limites={limitesEstablecimiento}
                        disabled
                        compact
                        onChange={setDraftPhotos}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            <div className="ux03-form-footer-safe">
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                style={{ minHeight: 44 }}
                disabled={saving}
                onClick={() => {
                  if (createdDraft) {
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
                    return;
                  }
                  setLeaveModalOpen(true);
                }}
              >
                {createdDraft ? "Ir al borrador creado" : "Cancelar"}
              </button>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {step > 0 && !createdDraft && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    style={{ minHeight: 44 }}
                    disabled={saving}
                    onClick={() => setStep((s) => s - 1)}
                  >
                    ← Anterior
                  </button>
                )}
                {step < 5 ? (
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    style={{ minHeight: 44 }}
                    disabled={saving}
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Siguiente →
                  </button>
                ) : (
                  (!createdDraft || draftPhotos.some((i) => !i.clientError && i.status !== "cargada" && i.retryable)) && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-primary"
                      style={{ minHeight: 44 }}
                      disabled={saving || operationsSuspended}
                      onClick={() => void handleCreateSubmit()}
                    >
                      <M02Icon kind="check" size={16} />
                      <span>
                        {saving
                          ? validDraftPhotos.length > 0
                            ? "Guardando y cargando fotografías…"
                            : "Guardando…"
                          : createdDraft
                            ? "Reintentar fotografías pendientes"
                            : "Guardar borrador"}
                      </span>
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <aside className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: "1.06rem", color: "var(--m02-violet-deep)" }}>
              Registro paso a paso
            </h2>
            <p className="m02-hint" style={{ margin: 0 }}>
              Revisa cada paso con tranquilidad; tus datos se conservan al avanzar o retroceder y el borrador se crea una sola vez al confirmar.
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", color: "var(--m02-muted)", display: "grid", gap: 6 }}>
              <li>Solo nombre, categoría, distrito y dirección son obligatorios.</li>
              <li>Luego podrás registrar tus canchas o salas, horarios y tarifas desde el detalle.</li>
              <li>La publicación en el catálogo se realiza tras la revisión administrativa.</li>
            </ul>
          </aside>
        </div>

        <ConfirmModal open={leaveModalOpen} title="Cambios sin guardar" onClose={() => setLeaveModalOpen(false)}>
          <p style={{ margin: 0, color: "var(--m02-muted)" }}>
            ¿Deseas salir del asistente? Los datos no guardados se descartarán.
          </p>
          <div className="m02-modal-actions">
            <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setLeaveModalOpen(false)}>
              Seguir completando
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              onClick={() => {
                setLeaveModalOpen(false);
                onNavigate("/cuenta/establecimientos");
              }}
            >
              Salir sin guardar
            </button>
          </div>
        </ConfirmModal>
      </section>
    );
  }

  /* ==========================================================================
   * MODO EDICIÓN: pantalla integrada y reanudable en 5 secciones (Mandato §§7–9, 22)
   * ========================================================================== */
  if (!initial) return null;

  const isPublished = initial.estadoPublicacion === "publicado";
  const isAdminSuspended = initial.estadoAdministrativo === "suspendido";
  const openObservations = (initial.observaciones ?? []).filter((o) => o.estado === "abierta");
  const solicitudCorreccion = initial.correccionUbicacion ?? null;
  const haySolicitudPendiente = solicitudCorreccion?.estado === "pendiente";
  const waStatusInfo = describirEstadoWhatsApp(
    initial.contactoWhatsApp,
    initial.estadoPublicacion,
    isAdminSuspended,
  );
  const teniaParHistoricoSinConfirmar = Boolean(
    initial.ubicacion.coordenadas && !initial.ubicacionConfirmada,
  );

  return (
    <section aria-labelledby="form-page-title" style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0 }}>
        <a
          href={`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`}
          className="text-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`);
          }}
        >
          ← Volver al detalle de {initial.nombrePublico}
        </a>
      </p>

      <div className="m02-page-head">
        <div>
          <h1 id="form-page-title" className="m02-page-title">
            Editar establecimiento
          </h1>
          <p className="m02-page-subtitle">
            {initial.nombrePublico} · {formatM02Categoria(initial.categoria)} · Guarda cada sección por separado sin perder tus demás configuraciones.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <EstablishmentStatusBadge estado={initial.estadoPublicacion} />
          {isAdminSuspended && <span className="m02-badge is-retirado">Suspendido administrativamente</span>}
        </div>
      </div>

      {isAdminSuspended && (
        <div className="m02-alert m02-alert-warn" role="status" data-testid="edit-suspended-notice">
          <strong>Establecimiento suspendido temporalmente por administración:</strong> puedes actualizar el nombre, la descripción y las fotografías, así como ocultar o eliminar tu contacto de WhatsApp. Los cambios de ubicación, nuevas altas de teléfono y horarios permanecen pausados hasta su reactivación.
        </div>
      )}

      {openObservations.length > 0 && (
        <div className="m02-alert m02-alert-warn" role="note" style={{ display: "grid", gap: 6 }}>
          <strong>Observaciones abiertas del administrador:</strong>
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
            {openObservations.map((obs) => (
              <li key={obs.observacionId}>
                {obs.texto} <span style={{ fontWeight: 400 }}>({formatearFechaHora(obs.creadaEn)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Navegación integrada de 5 secciones (sin añadir entradas al menú lateral) */}
      <nav
        className="ux03-section-tabs"
        aria-label="Secciones de edición del establecimiento"
        data-testid="ux03-edit-sections-nav"
      >
        {SECCIONES_EDICION.map((sec) => {
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              className={`ux03-section-tab${active ? " is-active" : ""}`}
              aria-current={active ? "true" : undefined}
              onClick={() => {
                setActiveSection(sec.id);
                setErrorMsg(undefined);
                setSuccessMsg(undefined);
                setUncertainMsg(undefined);
              }}
              data-testid={`ux03-tab-${sec.id}`}
            >
              <span>{sec.label}</span>
            </button>
          );
        })}
      </nav>

      {successMsg && (
        <div className="m02-alert m02-alert-success" role="status" data-testid="ux03-edit-success">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert" data-testid="ux03-edit-error">
          {errorMsg}
        </div>
      )}
      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>{uncertainMsg}</span>
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            onClick={() => {
              setUncertainMsg(undefined);
              setReloadTick((t) => t + 1);
            }}
          >
            Volver a consultar ficha
          </button>
        </div>
      )}

      {/* SECCIÓN 1: INFORMACIÓN GENERAL */}
      {activeSection === "general" && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 16 }} data-testid="ux03-section-general">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Información general</h2>
            <p className="m02-hint" style={{ margin: "4px 0 0" }}>
              Actualiza el nombre comercial y la descripción que verán tus clientes. La categoría del establecimiento no cambia.
            </p>
          </div>

          <div className="m02-form-grid">
            <div className="m02-field">
              <label className="m02-label" htmlFor="ed-nombre">
                Nombre comercial *
              </label>
              <input
                id="ed-nombre"
                className="m02-input"
                disabled={saving}
                value={editNombre}
                onChange={(e) => setEditNombre(e.target.value)}
              />
            </div>

            <div className="m02-field">
              <label className="m02-label" htmlFor="ed-categoria">
                Categoría (solo lectura)
              </label>
              <input
                id="ed-categoria"
                className="m02-input"
                disabled
                readOnly
                value={formatM02Categoria(initial.categoria)}
              />
            </div>

            <div className="m02-field is-full">
              <label className="m02-label" htmlFor="ed-desc">
                Descripción pública (opcional)
              </label>
              <textarea
                id="ed-desc"
                rows={4}
                className="m02-textarea"
                disabled={saving}
                value={editDescripcion}
                onChange={(e) => setEditDescripcion(e.target.value)}
              />
              {editDescripcion && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  style={{ justifySelf: "start" }}
                  disabled={saving}
                  onClick={() => setEditDescripcion("")}
                >
                  Quitar descripción
                </button>
              )}
            </div>
          </div>

          <div className="ux03-form-footer-safe">
            <span className="m02-hint" style={{ alignSelf: "center" }}>
              {isPublished
                ? "Los cambios descriptivos se actualizan sin afectar tus reservas confirmadas."
                : "Los demás campos de tu borrador se conservan intactos."}
            </span>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              style={{ minHeight: 44 }}
              disabled={saving}
              onClick={() => {
                const res = buildOwnerGeneralSectionDiffUx03(initial, editNombre, editDescripcion);
                if (!res.ok) {
                  setErrorMsg(res.error);
                  return;
                }
                void executeSectionPatch(res.patch, "Información general actualizada correctamente.");
              }}
            >
              <M02Icon kind="check" size={16} />
              <span>{saving ? "Guardando…" : "Guardar información general"}</span>
            </button>
          </div>
        </div>
      )}

      {/* SECCIÓN 2: UBICACIÓN */}
      {activeSection === "ubicacion" && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 18 }} data-testid="ux03-section-ubicacion">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Ubicación del establecimiento</h2>
            <p className="m02-hint" style={{ margin: "4px 0 0" }}>
              {isPublished
                ? "Consulta tu ubicación vigente publicada, ajusta la referencia de llegada o solicita una corrección geográfica."
                : "Configura el distrito, la dirección, la referencia y confirma en el mapa la entrada para tus clientes."}
            </p>
          </div>

          {isAdminSuspended ? (
            <div className="m02-alert m02-alert-info" role="status">
              <p style={{ margin: 0 }}>
                <strong>Ubicación actual:</strong> {initial.ubicacion.direccionCivil} · {formatM02Distrito(initial.ubicacion.distrito)}
                {initial.ubicacion.referencia ? ` (${initial.ubicacion.referencia})` : ""}
              </p>
              <p style={{ margin: "6px 0 0", fontWeight: 500 }}>
                Los cambios de ubicación están deshabilitados mientras el establecimiento se encuentre suspendido administrativamente.
              </p>
            </div>
          ) : !isPublished ? (
            /* BORRADOR: edición directa de ubicación y confirmación de entrada */
            <>
              <div className="m02-form-grid">
                <div className="m02-field">
                  <label className="m02-label" htmlFor="ed-distrito">
                    Distrito *
                  </label>
                  <select
                    id="ed-distrito"
                    className="m02-select"
                    disabled={saving}
                    value={editDistrito}
                    onChange={(e) => {
                      setEditDistrito(e.target.value as M02Distrito);
                      if (editCoords) setEditCoordsConfirmed(false);
                    }}
                  >
                    {M02_DISTRITOS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="m02-field">
                  <label className="m02-label" htmlFor="ed-dir">
                    Dirección *
                  </label>
                  <input
                    id="ed-dir"
                    className="m02-input"
                    disabled={saving}
                    value={editDireccion}
                    onChange={(e) => {
                      setEditDireccion(e.target.value);
                      if (editCoords) setEditCoordsConfirmed(false);
                    }}
                  />
                </div>

                <div className="m02-field is-full">
                  <label className="m02-label" htmlFor="ed-ref">
                    Referencia de llegada (opcional)
                  </label>
                  <input
                    id="ed-ref"
                    className="m02-input"
                    disabled={saving}
                    value={editReferencia}
                    onChange={(e) => setEditReferencia(e.target.value)}
                  />
                </div>
              </div>

              <LocationMapPicker
                coordenadas={editCoords}
                ubicacionConfirmada={editCoordsConfirmed}
                teniaParPrevioSinConfirmar={teniaParHistoricoSinConfirmar}
                disabled={saving}
                modoDobleControlado={modoDobleMapa}
                configOverride={mapConfigOverride}
                onChange={(next) => {
                  setEditCoords(next.coordenadas);
                  setEditCoordsConfirmed(next.ubicacionConfirmada);
                }}
              />

              <div className="ux03-form-footer-safe">
                <span className="m02-hint" style={{ alignSelf: "center" }}>
                  Si cambias la dirección o el distrito y tenías un punto en el mapa, vuelve a confirmarlo o quítalo.
                </span>
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  style={{ minHeight: 44 }}
                  disabled={saving}
                  onClick={() => {
                    const built = buildOwnerDraftLocationDiffUx03(initial, {
                      distrito: editDistrito,
                      direccionCivil: editDireccion,
                      referencia: editReferencia,
                      coordenadas: editCoords,
                      ubicacionConfirmada: editCoordsConfirmed,
                    });
                    if (!built.ok) {
                      setErrorMsg(built.error);
                      return;
                    }
                    void executeSectionPatch(built.patch, "Ubicación del borrador actualizada correctamente.");
                  }}
                >
                  <M02Icon kind="check" size={16} />
                  <span>{saving ? "Guardando…" : "Guardar ubicación"}</span>
                </button>
              </div>
            </>
          ) : (
            /* PUBLICADO: ubicación vigente, referencia directa (D-12) y solicitud de corrección geográfica revisada */
            <div style={{ display: "grid", gap: 16 }}>
              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: "#f8fafc",
                  border: "1px solid var(--m02-glass-border)",
                  display: "grid",
                  gap: 6,
                }}
                data-testid="ux03-published-current-location"
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>Ubicación vigente en la ficha pública</strong>
                  <span className={initial.ubicacion.coordenadas && initial.ubicacionConfirmada ? "m02-badge is-ok" : "m02-badge is-neutral"}>
                    {initial.ubicacion.coordenadas && initial.ubicacionConfirmada
                      ? "Entrada confirmada en mapa"
                      : initial.ubicacion.coordenadas
                        ? "Punto previo sin confirmar (oculto en público)"
                        : "Solo dirección textual"}
                  </span>
                </div>
                <p style={{ margin: 0 }}>
                  <strong>Distrito:</strong> {formatM02Distrito(initial.ubicacion.distrito)} ·{" "}
                  <strong>Dirección:</strong> {initial.ubicacion.direccionCivil}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Referencia:</strong> {initial.ubicacion.referencia ?? "Sin referencia registrada"}
                </p>
              </div>

              {/* Estado de la última solicitud de corrección geográfica si existe */}
              {solicitudCorreccion && (
                <div
                  className={`m02-alert ${
                    solicitudCorreccion.estado === "pendiente"
                      ? "m02-alert-info"
                      : solicitudCorreccion.estado === "aprobada"
                        ? "m02-alert-success"
                        : "m02-alert-warn"
                  }`}
                  role="status"
                  style={{ display: "grid", gap: 6 }}
                  data-testid="ux03-owner-correction-status"
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>
                      {solicitudCorreccion.estado === "pendiente"
                        ? "Solicitud de corrección geográfica pendiente de revisión"
                        : solicitudCorreccion.estado === "aprobada"
                          ? "Última solicitud de corrección aprobada"
                          : solicitudCorreccion.estado === "rechazada"
                            ? "Última solicitud de corrección rechazada"
                            : "Solicitud anterior invalidada por cambio de referencia"}
                    </strong>
                    <span className="m02-badge is-neutral">{solicitudCorreccion.estado.toUpperCase()}</span>
                  </div>
                  <span>
                    <strong>Ubicación propuesta:</strong> {solicitudCorreccion.ubicacion.direccionCivil} ·{" "}
                    {formatM02Distrito(solicitudCorreccion.ubicacion.distrito)}
                    {solicitudCorreccion.ubicacion.referencia
                      ? ` (${solicitudCorreccion.ubicacion.referencia})`
                      : " (sin referencia)"}{" "}
                    ·{" "}
                    {solicitudCorreccion.ubicacion.ubicacionConfirmada && solicitudCorreccion.ubicacion.coordenadas
                      ? "Con punto de entrada confirmado"
                      : "Sin marcador de mapa"}
                  </span>
                  <span>
                    <strong>Tu motivo enviado:</strong> {solicitudCorreccion.motivo}
                  </span>
                  {solicitudCorreccion.motivoDecision && (
                    <span>
                      <strong>Respuesta de administración:</strong> {solicitudCorreccion.motivoDecision}
                    </span>
                  )}
                  {solicitudCorreccion.estado === "pendiente" && (
                    <span style={{ fontWeight: 500 }}>
                      Mientras esté pendiente, el portal público conserva tu dirección y marcador actuales sin cambios.
                    </span>
                  )}
                </div>
              )}

              {/* Edición directa únicamente de la referencia de llegada (D-12) */}
              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  border: "1px solid var(--m02-glass-border)",
                  background: "#ffffff",
                  display: "grid",
                  gap: 10,
                }}
              >
                <strong>Actualizar referencia de llegada (efecto inmediato)</strong>
                {haySolicitudPendiente && (
                  <div className="m02-alert m02-alert-warn" role="note">
                    Atención: tienes una corrección geográfica pendiente. Si guardas aquí un cambio directo en la referencia, tu solicitud pendiente quedará invalidada.
                  </div>
                )}
                <div className="m02-field">
                  <label className="m02-label" htmlFor="ed-pub-ref">
                    Referencia para orientar a tus clientes (opcional)
                  </label>
                  <input
                    id="ed-pub-ref"
                    className="m02-input"
                    disabled={saving}
                    value={editReferencia}
                    onChange={(e) => setEditReferencia(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    disabled={saving || editReferencia.trim() === (initial.ubicacion.referencia ?? "")}
                    onClick={() => {
                      const cleanRef = editReferencia.trim();
                      void executeSectionPatch(
                        {
                          ...(typeof initial.versionEdicion === "number"
                            ? { versionEsperada: initial.versionEdicion }
                            : {}),
                          ubicacion: { referencia: cleanRef ? cleanRef : null },
                        },
                        "Referencia de ubicación actualizada.",
                      );
                    }}
                  >
                    Guardar solo referencia
                  </button>
                </div>
              </div>

              {/* Solicitud formal de corrección de dirección / distrito / entrada en mapa */}
              {!haySolicitudPendiente && (
                <div
                  style={{
                    padding: 16,
                    borderRadius: 14,
                    border: "1px solid rgba(124, 58, 237, 0.28)",
                    background: "rgba(237, 233, 254, 0.28)",
                    display: "grid",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <strong>¿Necesitas corregir la dirección, el distrito o el punto en el mapa?</strong>
                      <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                        En establecimientos publicados, estos cambios pasan por una revisión administrativa rápida para proteger a los clientes con reservas vigentes.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary"
                      onClick={() => setCorrOpen((v) => !v)}
                      data-testid="ux03-btn-toggle-correction-form"
                    >
                      {corrOpen ? "Ocultar solicitud" : "Solicitar corrección geográfica"}
                    </button>
                  </div>

                  {corrOpen && (
                    <div style={{ display: "grid", gap: 14 }} data-testid="ux03-correction-request-form">
                      <div className="m02-form-grid">
                        <div className="m02-field">
                          <label className="m02-label" htmlFor="corr-distrito">
                            Distrito propuesto *
                          </label>
                          <select
                            id="corr-distrito"
                            className="m02-select"
                            disabled={saving}
                            value={corrDistrito}
                            onChange={(e) => {
                              setCorrDistrito(e.target.value as M02Distrito);
                              if (corrCoords) setCorrCoordsConfirmed(false);
                            }}
                          >
                            {M02_DISTRITOS.map((d) => (
                              <option key={d.value} value={d.value}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="m02-field">
                          <label className="m02-label" htmlFor="corr-dir">
                            Dirección propuesta *
                          </label>
                          <input
                            id="corr-dir"
                            className="m02-input"
                            disabled={saving}
                            value={corrDireccion}
                            onChange={(e) => {
                              setCorrDireccion(e.target.value);
                              if (corrCoords) setCorrCoordsConfirmed(false);
                            }}
                          />
                        </div>

                        <div className="m02-field is-full">
                          <label className="m02-label" htmlFor="corr-ref">
                            Referencia propuesta (si la dejas vacía se retirará la referencia actual)
                          </label>
                          <input
                            id="corr-ref"
                            className="m02-input"
                            disabled={saving}
                            value={corrReferencia}
                            onChange={(e) => setCorrReferencia(e.target.value)}
                          />
                        </div>
                      </div>

                      <LocationMapPicker
                        coordenadas={corrCoords}
                        ubicacionConfirmada={corrCoordsConfirmed}
                        teniaParPrevioSinConfirmar={teniaParHistoricoSinConfirmar}
                        disabled={saving}
                        modoDobleControlado={modoDobleMapa}
                        configOverride={mapConfigOverride}
                        onChange={(next) => {
                          setCorrCoords(next.coordenadas);
                          setCorrCoordsConfirmed(next.ubicacionConfirmada);
                        }}
                      />

                      <div className="m02-field">
                        <label className="m02-label" htmlFor="corr-motivo">
                          Motivo de la corrección (obligatorio, 1 a 500 caracteres) *
                        </label>
                        <textarea
                          id="corr-motivo"
                          rows={3}
                          className="m02-textarea"
                          placeholder="Ej. Corregir numeración exacta de la puerta principal y confirmar entrada en el mapa."
                          disabled={saving}
                          value={corrMotivo}
                          onChange={(e) => setCorrMotivo(e.target.value)}
                        />
                      </div>

                      {corrPreview && corrPreview.ok && (
                        <div className="m02-alert m02-alert-info" role="note" style={{ display: "grid", gap: 4 }}>
                          <strong>Resumen de cambios que revisará administración:</strong>
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {corrPreview.cambiosResumen.map((linea, idx) => (
                              <li key={idx}>{linea}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        <button
                          type="button"
                          className="m02-btn m02-btn-primary"
                          style={{ minHeight: 44 }}
                          disabled={saving}
                          onClick={() => {
                            const built = buildOwnerLocationCorrectionRequestUx03(initial, {
                              distrito: corrDistrito,
                              direccionCivil: corrDireccion,
                              referencia: corrReferencia,
                              coordenadas: corrCoords,
                              ubicacionConfirmada: corrCoordsConfirmed,
                              motivo: corrMotivo,
                            });
                            if (!built.ok) {
                              setErrorMsg(built.error);
                              return;
                            }
                            void executeSectionPatch(
                              built.patch,
                              "Solicitud de corrección geográfica enviada. Mientras se revisa, se mantiene tu ubicación vigente.",
                            );
                          }}
                        >
                          {saving ? "Enviando solicitud…" : "Enviar solicitud de corrección"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECCIÓN 3: CONTACTO WHATSAPP */}
      {activeSection === "contacto" && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 16 }} data-testid="ux03-section-contacto">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Comunicación por WhatsApp</h2>
              <p className="m02-hint" style={{ margin: "4px 0 0" }}>
                Decide si deseas mostrar un botón de contacto directo en tu ficha pública. Puedes desactivarlo temporalmente sin borrar tu número o eliminar el número y retirar el permiso.
              </p>
            </div>
            <span
              className={
                waStatusInfo.estado === "activado"
                  ? "m02-badge is-ok"
                  : waStatusInfo.estado === "desactivado"
                    ? "m02-badge is-warn"
                    : "m02-badge is-neutral"
              }
              data-testid="ux03-whatsapp-status-badge"
            >
              {waStatusInfo.titulo}
            </span>
          </div>

          {/* Estado actual claro diferenciando Activado / Desactivado / Eliminado */}
          <div
            className={`m02-alert ${
              waStatusInfo.estado === "activado"
                ? "m02-alert-success"
                : waStatusInfo.estado === "desactivado"
                  ? "m02-alert-info"
                  : "m02-alert-warn"
            }`}
            role="status"
            data-testid="ux03-whatsapp-status-panel"
          >
            <strong>{waStatusInfo.titulo}:</strong> {waStatusInfo.detalle}
            {initial.contactoWhatsApp?.numero && (
              <div style={{ marginTop: 4 }}>
                Número registrado: <strong>{initial.contactoWhatsApp.numero}</strong>
              </div>
            )}
          </div>

          {!isAdminSuspended && (
            <div style={{ display: "grid", gap: 14 }}>
              <div className="m02-form-grid">
                <div className="m02-field">
                  <label className="m02-label" htmlFor="ed-wa-prefix">
                    Código de país
                  </label>
                  <select
                    id="ed-wa-prefix"
                    className="m02-select"
                    disabled={saving}
                    value={waCodigoPais}
                    onChange={(e) => handleWhatsAppPrefixChange(e.target.value)}
                  >
                    {PREFIJOS_PAIS_WHATSAPP.map((p) => (
                      <option key={p.codigo} value={p.codigo}>
                        {p.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="m02-field">
                  <label className="m02-label" htmlFor="ed-wa-num">
                    Número de WhatsApp
                  </label>
                  <input
                    id="ed-wa-num"
                    className="m02-input"
                    inputMode="tel"
                    placeholder="966 123 456"
                    disabled={saving}
                    value={waNumeroNacional}
                    onChange={(e) => handleWhatsAppNationalChange(e.target.value)}
                  />
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={waAutorizar}
                  disabled={saving}
                  style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                  onChange={(e) => setWaAutorizar(e.target.checked)}
                  data-testid="ux03-wa-consent-checkbox"
                />
                <span>
                  Autorizo publicar este número como enlace oficial de WhatsApp en la ficha pública de mi establecimiento
                </span>
              </label>
            </div>
          )}

          <div className="ux03-form-footer-safe">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {initial.contactoWhatsApp && initial.contactoWhatsApp.autorizarPublicacion && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  style={{ minHeight: 44 }}
                  disabled={saving}
                  onClick={() => {
                    void executeSectionPatch(
                      {
                        versionEsperada: initial.versionEdicion ?? 0,
                        contactoWhatsApp: {
                          numero: initial.contactoWhatsApp!.numero,
                          autorizarPublicacion: false,
                        },
                      },
                      "WhatsApp desactivado: tu número sigue guardado en privado y ya no se muestra en la ficha pública.",
                    );
                  }}
                  data-testid="ux03-btn-deactivate-whatsapp"
                >
                  Desactivar WhatsApp (ocultar del público)
                </button>
              )}

              {initial.contactoWhatsApp && (
                <button
                  type="button"
                  className="m02-btn m02-btn-danger"
                  style={{ minHeight: 44 }}
                  disabled={saving}
                  onClick={() => setRevokeModalOpen(true)}
                  data-testid="ux03-btn-revoke-whatsapp"
                >
                  Eliminar número
                </button>
              )}
            </div>

            {!isAdminSuspended && (
              <button
                type="button"
                className="m02-btn m02-btn-primary"
                style={{ minHeight: 44 }}
                disabled={saving}
                onClick={() => {
                  const built = buildOwnerWhatsAppPatchUx03(initial, {
                    codigoPais: waCodigoPais,
                    numeroNacional: waNumeroNacional,
                    autorizarPublicacion: waAutorizar,
                  });
                  if (!built.ok) {
                    setErrorMsg(built.error);
                    return;
                  }
                  void executeSectionPatch(
                    built.patch,
                    waAutorizar
                      ? "WhatsApp guardado y activado para la ficha pública."
                      : "Número de WhatsApp guardado en privado (desactivado para la ficha pública).",
                  );
                }}
                data-testid="ux03-btn-save-whatsapp"
              >
                <M02Icon kind="whatsapp" size={16} />
                <span>
                  {saving
                    ? "Guardando…"
                    : waAutorizar
                      ? "Guardar y activar WhatsApp"
                      : "Guardar número sin publicar"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* SECCIÓN 4: HORARIOS */}
      {activeSection === "horarios" && (
        <div className="m02-glass-card" style={{ display: "grid", gap: 16 }} data-testid="ux03-section-horarios">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Horarios de atención</h2>
            <p className="m02-hint" style={{ margin: "4px 0 0" }}>
              Configura tus días y horas de atención en hora de Lima (formato 12 h AM/PM). El horario de atención es distinto de la disponibilidad efectiva de reservas.
            </p>
          </div>

          {initial.categoria === "cancha" ? (
            <div style={{ display: "grid", gap: 12 }}>
              <div className="m02-alert m02-alert-info" role="note">
                <strong>Establecimiento de canchas:</strong> en esta categoría el horario semanal de atención define además los bloques de 60 minutos de tus canchas, protege las reservas ya confirmadas y permite configurar horarios individuales por cancha.
              </div>
              <div>
                <a
                  href={`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}/disponibilidad`}
                  className="m02-btn m02-btn-primary"
                  style={{ minHeight: 44 }}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}/disponibilidad`);
                  }}
                >
                  Abrir editor de horarios general y por cancha →
                </a>
              </div>
            </div>
          ) : isAdminSuspended ? (
            <div className="m02-alert m02-alert-warn" role="status">
              La edición de horarios permanece deshabilitada mientras el establecimiento esté suspendido administrativamente.
            </div>
          ) : (
            <>
              <div className="m02-alert m02-alert-info" role="note">
                Este horario semanal es <strong>informativo</strong> para orientar a los visitantes en tu ficha pública; no genera bloques automáticos ni disponibilidad ficticia de reserva.
              </div>

              <WeeklyScheduleEditor
                dias={editHorarioDias}
                onChange={setEditHorarioDias}
                disabled={saving}
                idPrefix="ux03-est-sched"
              />

              <div className="ux03-form-footer-safe">
                <div>
                  {initial.atencionInformativa && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-danger"
                      style={{ minHeight: 44 }}
                      disabled={saving}
                      onClick={() => {
                        const built = buildOwnerInformativeSchedulePatchUx03(initial, null);
                        if (!built.ok) {
                          setErrorMsg(built.error);
                          return;
                        }
                        void executeSectionPatch(
                          built.patch,
                          "Horario informativo retirado de la ficha.",
                        );
                      }}
                    >
                      Quitar horario publicado
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  style={{ minHeight: 44 }}
                  disabled={saving}
                  onClick={() => {
                    const built = buildOwnerInformativeSchedulePatchUx03(initial, editHorarioDias);
                    if (!built.ok) {
                      setErrorMsg(built.error);
                      return;
                    }
                    void executeSectionPatch(
                      built.patch,
                      "Horario semanal de atención guardado correctamente.",
                    );
                  }}
                >
                  <M02Icon kind="check" size={16} />
                  <span>{saving ? "Guardando…" : "Guardar horario de atención"}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* SECCIÓN 5: FOTOGRAFÍAS */}
      {activeSection === "fotografias" && (
        <div data-testid="ux03-section-fotografias">
          <ServerPhotoGallerySection
            refGaleria={{ entidad: "establecimiento", establecimientoId: initial.establecimientoId }}
            nombreEntidad={editNombre || initial.nombrePublico}
            titulo="Fotografías del establecimiento"
            soloLectura={operationsSuspended}
            onAuthError={handleAuthError}
          />
        </div>
      )}

      {/* Modal de confirmación para revocar y eliminar contacto WhatsApp */}
      <ConfirmModal
        open={revokeModalOpen}
        title="Confirmar eliminación del contacto de WhatsApp"
        onClose={() => {
          if (!saving) setRevokeModalOpen(false);
        }}
      >
        <p style={{ margin: 0 }}>
          ¿Quieres quitar el permiso y eliminar el número de WhatsApp registrado en <strong>{initial.nombrePublico}</strong>?
        </p>
        <div className="m02-alert m02-alert-info">
          Si solo quieres ocultarlo temporalmente del público conservando el número guardado, cancela este diálogo y usa «Desactivar WhatsApp». Al confirmar aquí, el contacto vigente se eliminará y dejará de mostrarse en tu ficha pública.
        </div>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={saving}
            onClick={() => setRevokeModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-danger-solid"
            disabled={saving}
            onClick={() => {
              void executeSectionPatch(
                { contactoWhatsApp: null },
                "Contacto de WhatsApp revocado y eliminado.",
              );
            }}
          >
            {saving ? "Eliminando…" : "Confirmar eliminación"}
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
