import { ApiError, callRaw } from "../../../shared/api/httpClient";
import { formatearHora } from "../../../shared/format/fechaHora";
import type {
  AdelantoConfigGras,
  DraftPhotoItem,
  FranjaTarifaGras,
  ModalidadPagoGras,
} from "../../establecimientos";
import {
  getConfiguracionComercialGrasHttps,
  putConfiguracionComercialGrasHttps,
  type ConfiguracionComercialGras,
} from "../api/configuracionComercialGras.https.api";
import { patchOwnerResourceHttps } from "../api/recursos.https.api";
import type {
  UX02CanchaEstado,
  UX02ConfiguracionCanchasRequest,
  UX02EstadoCanchas,
  UX02PendienteCancha,
  UX02ResultadoConfiguracion,
} from "../types/canchasUx02.https";
import type { CF01Asignacion } from "../types/espacio.https";
import type { M03Recurso } from "../types/recurso.https";
import { evaluarEstadoEfectivoCancha } from "./canchasConfigAssistant";

type UX02RecursoCreadoItem = UX02ResultadoConfiguracion["resultado"]["recursosCreados"][number];

export type Ux03DiaSemanaIso = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Ux03IntervaloSimple {
  horaApertura: string;
  horaCierre: string;
  diaSiguiente: boolean;
}

export interface Ux03DiaSimple {
  diaSemana: Ux03DiaSemanaIso;
  intervalos: Ux03IntervaloSimple[];
}

export interface LimiteHorarioCanchaDto {
  establecimientoId: string;
  recursoId: string;
  estadoLimite: "heredado" | "personalizado";
  revisionGeneral: string;
  revisionLimite: string | null;
  vigenteDesde: string | null;
  dias: Ux03DiaSimple[] | null;
  actualizadoEn?: string | null;
}

export interface HorarioGeneralResumenDto {
  establecimientoId: string;
  estadoHorario: "ausente" | "registrado";
  revisionHorario: string | null;
  vigenteDesde: string | null;
  dias: Ux03DiaSimple[];
}

export interface PoliticaBaseGrasResumenDto {
  establecimientoId: string;
  registrada: boolean;
  revision: number | null;
  vigenteDesde: string | null;
  modalidadPago: ModalidadPagoGras;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[];
}

export interface CanchaWizardCardDraft {
  localKey: string;
  ref: string;
  nombre: string;
  capacidadTexto: string;
  fotos: DraftPhotoItem[];
  activarAlGuardar: boolean;
}

export interface DivisionGroupWizardDraft {
  groupKey: string;
  modoPrincipal: "nueva_del_paso1" | "existente";
  principalRefOrId: string;
  modoParteA: "nueva" | "existente";
  parteARefOrId: string;
  parteANombre: string;
  parteAFotos: DraftPhotoItem[];
  modoParteB: "nueva" | "existente";
  parteBRefOrId: string;
  parteBNombre: string;
  parteBFotos: DraftPhotoItem[];
}

export type EstadoActivacionCanchaUx03 =
  | "Activo"
  | "Registrado"
  | "Inactivo"
  | "Configuración pendiente"
  | "Activación programada"
  | "Restricción administrativa"
  | "Requiere revisión operativa";

export interface DiagnosticoActivacionCanchaUx03 {
  recursoId: string;
  nombre: string;
  etiquetaEstado: EstadoActivacionCanchaUx03;
  tono: "ok" | "warn" | "neutral" | "danger";
  accionesPendientes: Array<{
    codigo: UX02PendienteCancha | "suspendido_admin";
    mensaje: string;
    accionLabel: string | null;
    ruta: string | null;
  }>;
  explicacionBreve: string;
}

export interface VinculoRefRecursoCreado {
  ref: string;
  nombreEsperado: string;
  estado: "vinculado" | "detenido_sin_ref" | "detenido_ref_duplicada";
  recursoId: string | null;
  capacidadSolicitada?: number;
  fotos: DraftPhotoItem[];
  motivoDetencion?: string;
}

export type EstadoColaCompartida = "guardado" | "omitido" | "conflicto" | "fallido" | "incierto";

export interface ResultadoItemCompartidoCancha {
  recursoId: string;
  nombre: string;
  seccion: "horario" | "tarifa";
  estado: EstadoColaCompartida;
  detalle: string;
}

export const DIAS_SEMANA_LABELS: ReadonlyArray<{ dia: Ux03DiaSemanaIso; nombre: string }> = [
  { dia: 1, nombre: "Lunes" },
  { dia: 2, nombre: "Martes" },
  { dia: 3, nombre: "Miércoles" },
  { dia: 4, nombre: "Jueves" },
  { dia: 5, nombre: "Viernes" },
  { dia: 6, nombre: "Sábado" },
  { dia: 7, nombre: "Domingo" },
];

export const HORAS_EXACTAS_24: readonly string[] = Array.from(
  { length: 24 },
  (_, h) => `${String(h).padStart(2, "0")}:00`,
);

export function crearSemanaHorarioPorDefecto(apertura = "08:00", cierre = "22:00"): Ux03DiaSimple[] {
  return DIAS_SEMANA_LABELS.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [{ horaApertura: apertura, horaCierre: cierre, diaSiguiente: false }],
  }));
}

export function crearSemanaCerrada(): Ux03DiaSimple[] {
  return DIAS_SEMANA_LABELS.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [],
  }));
}

export function formatearIntervaloLegible(it: Ux03IntervaloSimple): string {
  const base = `${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)}`;
  return it.diaSiguiente ? `${base} del día siguiente` : base;
}

/**
 * Genera `ref` deterministas que nunca colisionan con `recursoId` existentes.
 */
export function generarRefUnicaCancha(indice1Based: number, idsExistentes: ReadonlySet<string>): string {
  let candidato = `cancha_ux03_${indice1Based}`;
  let sufijo = 1;
  while (idsExistentes.has(candidato)) {
    candidato = `cancha_ux03_${indice1Based}_${sufijo}`;
    sufijo += 1;
  }
  return candidato;
}

export function ajustarTarjetasCanchasBorrador(
  actuales: readonly CanchaWizardCardDraft[],
  cantidadObjetivo: number,
  idsExistentes: readonly string[],
  cantidadExistentes = 0,
): CanchaWizardCardDraft[] {
  const n = Math.max(1, Math.min(20, Math.trunc(cantidadObjetivo) || 1));
  const ocupados = new Set<string>(idsExistentes);
  for (const row of actuales) ocupados.add(row.ref);

  const resultado = actuales.slice(0, n).map((r) => ({ ...r }));
  while (resultado.length < n) {
    const idx = resultado.length + 1;
    const numeroVisible = cantidadExistentes + idx;
    const ref = generarRefUnicaCancha(idx, ocupados);
    ocupados.add(ref);
    resultado.push({
      localKey: `card_${idx}_${ref}`,
      ref,
      nombre: `Cancha ${numeroVisible}`,
      capacidadTexto: "",
      fotos: [],
      activarAlGuardar: true,
    });
  }
  return resultado;
}

export function validarCapacidadOpcionalCancha(texto: string): {
  ok: boolean;
  capacidad?: number;
  error?: string;
} {
  const limpio = texto.trim();
  if (!limpio) return { ok: true };
  if (!/^\d+$/.test(limpio)) {
    return { ok: false, error: "La capacidad debe ser un número entero positivo (por ejemplo, 12)." };
  }
  const num = Number.parseInt(limpio, 10);
  if (!Number.isSafeInteger(num) || num < 1 || num > 5000) {
    return { ok: false, error: "Ingresa una capacidad válida entre 1 y 5000 personas." };
  }
  return { ok: true, capacidad: num };
}

/**
 * Construye el payload compuesto para `POST P/configuracion-canchas` respetando
 * `altas`, `divisiones`, `activar` y `declaracion`, además del mapa de acciones posteriores por `ref`.
 */
export function construirOperacionAsistenteCanchas(params: {
  revisionEsperada: number | null;
  tarjetas: readonly CanchaWizardCardDraft[];
  usarDivisiones: boolean;
  grupoDivision?: DivisionGroupWizardDraft | null;
  idsExistentes: readonly string[];
  vigenciaDesde?: string;
}): {
  ok: true;
  payload: UX02ConfiguracionCanchasRequest;
  metasPorRef: Record<
    string,
    {
      ref: string;
      nombre: string;
      capacidad?: number;
      fotos: DraftPhotoItem[];
    }
  >;
} | {
  ok: false;
  error: string;
} {
  if (params.tarjetas.length === 0) {
    return { ok: false, error: "Indica al menos una cancha para continuar." };
  }
  const existingSet = new Set(params.idsExistentes);
  const refsUsadas = new Set<string>();
  const altas: Array<{ ref: string; nombre: string }> = [];
  const activar: string[] = [];
  const metasPorRef: Record<
    string,
    { ref: string; nombre: string; capacidad?: number; fotos: DraftPhotoItem[] }
  > = {};

  for (let i = 0; i < params.tarjetas.length; i += 1) {
    const card = params.tarjetas[i]!;
    const nombre = card.nombre.trim();
    if (!nombre) {
      return { ok: false, error: `Escribe el nombre de la cancha ${i + 1}.` };
    }
    if (!card.ref || existingSet.has(card.ref) || refsUsadas.has(card.ref)) {
      return { ok: false, error: `La referencia interna de «${nombre}» está duplicada; recarga el asistente.` };
    }
    const cap = validarCapacidadOpcionalCancha(card.capacidadTexto);
    if (!cap.ok) {
      return { ok: false, error: `En «${nombre}»: ${cap.error}` };
    }
    refsUsadas.add(card.ref);
    altas.push({ ref: card.ref, nombre });
    if (card.activarAlGuardar) activar.push(card.ref);
    metasPorRef[card.ref] = {
      ref: card.ref,
      nombre,
      ...(cap.capacidad !== undefined ? { capacidad: cap.capacidad } : {}),
      fotos: card.fotos.filter((f) => !f.clientError),
    };
  }

  const divisiones: Array<{ principal: string; partes: [string, string] }> = [];
  if (params.usarDivisiones && params.grupoDivision) {
    const g = params.grupoDivision;
    const principal = g.principalRefOrId.trim();
    if (!principal) {
      return { ok: false, error: "Selecciona cuál cancha completa podrá dividirse o combinarse." };
    }

    let refA = g.parteARefOrId.trim();
    if (g.modoParteA === "nueva") {
      const nomA = g.parteANombre.trim();
      if (!nomA) return { ok: false, error: "Escribe el nombre de la primera mitad o división." };
      refA = generarRefUnicaCancha(altas.length + 1, new Set([...existingSet, ...refsUsadas]));
      refsUsadas.add(refA);
      altas.push({ ref: refA, nombre: nomA });
      activar.push(refA);
      metasPorRef[refA] = {
        ref: refA,
        nombre: nomA,
        fotos: g.parteAFotos.filter((f) => !f.clientError),
      };
    } else if (!refA) {
      return { ok: false, error: "Selecciona la cancha existente para la primera mitad." };
    }

    let refB = g.parteBRefOrId.trim();
    if (g.modoParteB === "nueva") {
      const nomB = g.parteBNombre.trim();
      if (!nomB) return { ok: false, error: "Escribe el nombre de la segunda mitad o división." };
      refB = generarRefUnicaCancha(altas.length + 1, new Set([...existingSet, ...refsUsadas]));
      refsUsadas.add(refB);
      altas.push({ ref: refB, nombre: nomB });
      activar.push(refB);
      metasPorRef[refB] = {
        ref: refB,
        nombre: nomB,
        fotos: g.parteBFotos.filter((f) => !f.clientError),
      };
    } else if (!refB) {
      return { ok: false, error: "Selecciona la cancha existente para la segunda mitad." };
    }

    if (new Set([principal, refA, refB]).size !== 3) {
      return {
        ok: false,
        error: "La cancha completa y sus dos partes deben ser tres canchas distintas.",
      };
    }

    if (g.modoPrincipal === "existente" && !activar.includes(principal)) {
      activar.push(principal);
    }
    divisiones.push({ principal, partes: [refA, refB] });
  }

  return {
    ok: true,
    payload: {
      revisionEsperada: params.revisionEsperada,
      ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
      altas,
      ...(divisiones.length > 0 ? { divisiones } : {}),
      ...(activar.length > 0 ? { activar } : {}),
      declaracion: {
        tipo: "sin_compromisos_pendientes",
        compromisos: [],
      },
    },
    metasPorRef,
  };
}

/**
 * Vista previa espacial para `SpatialLayoutDiagram` en el Paso 2 del asistente.
 */
export function generarVistaPreviaAsistenteCanchas(params: {
  tarjetas: readonly CanchaWizardCardDraft[];
  usarDivisiones: boolean;
  grupoDivision?: DivisionGroupWizardDraft | null;
  nombresExistentes: Record<string, string>;
}): {
  unidades: string[];
  unitLabels: Record<string, string>;
  resourceNames: Record<string, string>;
  asignaciones: CF01Asignacion[];
} {
  const unidades: string[] = [];
  const unitLabels: Record<string, string> = {};
  const resourceNames: Record<string, string> = { ...params.nombresExistentes };
  const asignaciones: CF01Asignacion[] = [];

  for (const card of params.tarjetas) {
    resourceNames[card.ref] = card.nombre.trim() || "Cancha nueva";
  }

  const principalDiv =
    params.usarDivisiones && params.grupoDivision ? params.grupoDivision.principalRefOrId : "";

  for (let i = 0; i < params.tarjetas.length; i += 1) {
    const card = params.tarjetas[i]!;
    if (params.usarDivisiones && params.grupoDivision && card.ref === principalDiv) {
      continue;
    }
    const uId = `u_ind_${i + 1}`;
    unidades.push(uId);
    unitLabels[uId] = card.nombre.trim() || `Espacio ${i + 1}`;
    asignaciones.push({ recursoId: card.ref, unidades: [uId] });
  }

  if (params.usarDivisiones && params.grupoDivision && principalDiv) {
    const g = params.grupoDivision;
    const idA = g.modoParteA === "nueva" ? "preview_div_a" : g.parteARefOrId || "preview_div_a";
    const idB = g.modoParteB === "nueva" ? "preview_div_b" : g.parteBRefOrId || "preview_div_b";
    const nomA =
      g.modoParteA === "nueva"
        ? g.parteANombre.trim() || "Mitad A"
        : resourceNames[idA] || "Mitad A";
    const nomB =
      g.modoParteB === "nueva"
        ? g.parteBNombre.trim() || "Mitad B"
        : resourceNames[idB] || "Mitad B";
    resourceNames[idA] = nomA;
    resourceNames[idB] = nomB;
    if (!resourceNames[principalDiv]) {
      resourceNames[principalDiv] = "Cancha completa";
    }

    const uA = "u_div_mitad_a";
    const uB = "u_div_mitad_b";
    unidades.push(uA, uB);
    unitLabels[uA] = nomA;
    unitLabels[uB] = nomB;

    // Si alguna parte apuntaba a una tarjeta del paso 1, reemplazamos su asignación previa para evitar duplicarla
    const filtradas = asignaciones.filter((a) => a.recursoId !== idA && a.recursoId !== idB);
    asignaciones.length = 0;
    asignaciones.push(
      ...filtradas,
      { recursoId: principalDiv, unidades: [uA, uB] },
      { recursoId: idA, unidades: [uA] },
      { recursoId: idB, unidades: [uB] },
    );
  }

  return { unidades, unitLabels, resourceNames, asignaciones };
}

/**
 * Regla contractual R1.1 (Mandato §13 y CONTRATOS §Correlación por `ref`):
 * Vincula `recursosCreados` EXCLUSIVAMENTE mediante `ref -> recursoId`.
 * Jamás empareja por índice de array ni por nombre. Si falta `ref` o llega duplicada,
 * detiene las acciones posteriores de esa fila e informa con claridad.
 */
export function vincularRecursosCreadosPorRef(
  recursosCreados: readonly UX02RecursoCreadoItem[],
  metasPorRef: Record<
    string,
    {
      ref: string;
      nombre: string;
      capacidad?: number;
      fotos: DraftPhotoItem[];
    }
  >,
): VinculoRefRecursoCreado[] {
  const conteoPorRef = new Map<string, number>();
  const recursoPorRef = new Map<string, UX02RecursoCreadoItem>();

  for (const creado of recursosCreados) {
    const r = typeof creado.ref === "string" ? creado.ref.trim() : "";
    if (!r) continue;
    conteoPorRef.set(r, (conteoPorRef.get(r) ?? 0) + 1);
    recursoPorRef.set(r, creado);
  }

  const resultados: VinculoRefRecursoCreado[] = [];
  for (const meta of Object.values(metasPorRef)) {
    const tieneAccionesPosteriores = meta.capacidad !== undefined || meta.fotos.length > 0;
    const apariciones = conteoPorRef.get(meta.ref) ?? 0;

    if (apariciones === 0) {
      if (tieneAccionesPosteriores) {
        resultados.push({
          ref: meta.ref,
          nombreEsperado: meta.nombre,
          estado: "detenido_sin_ref",
          recursoId: null,
          capacidadSolicitada: meta.capacidad,
          fotos: meta.fotos,
          motivoDetencion: `No recibimos la referencia de «${meta.nombre}» para asociar su capacidad o fotografías de forma segura. Ábrela desde tu lista de canchas para completar esos datos.`,
        });
      }
      continue;
    }

    if (apariciones > 1) {
      resultados.push({
        ref: meta.ref,
        nombreEsperado: meta.nombre,
        estado: "detenido_ref_duplicada",
        recursoId: null,
        capacidadSolicitada: meta.capacidad,
        fotos: meta.fotos,
        motivoDetencion: `Se recibió una referencia duplicada para «${meta.nombre}»; detuvimos las cargas adicionales para evitar mezclar fotografías o capacidades entre canchas.`,
      });
      continue;
    }

    const creado = recursoPorRef.get(meta.ref)!;
    resultados.push({
      ref: meta.ref,
      nombreEsperado: creado.nombre || meta.nombre,
      estado: "vinculado",
      recursoId: creado.recursoId,
      capacidadSolicitada: meta.capacidad,
      fotos: meta.fotos,
    });
  }

  return resultados;
}

/**
 * Clasificador comercial y comprensible de activación por cancha (Mandato §16):
 * Distingue Registrado, Activo, Inactivo, Configuración pendiente, Activación programada,
 * Restricción administrativa y Requiere revisión operativa, con las frases exactas solicitadas.
 */
export function clasificarEstadoActivacionCanchaUx03(params: {
  cancha: UX02CanchaEstado;
  estadoCanchas: UX02EstadoCanchas;
  establecimientoSuspendido?: boolean;
  recienRegistradaIds?: ReadonlySet<string>;
}): DiagnosticoActivacionCanchaUx03 {
  const { cancha, estadoCanchas, establecimientoSuspendido, recienRegistradaIds } = params;
  const evalInfo = evaluarEstadoEfectivoCancha(cancha, estadoCanchas);
  const est = encodeURIComponent(estadoCanchas.establecimientoId);
  const rec = encodeURIComponent(cancha.recursoId);
  const accionesPendientes: DiagnosticoActivacionCanchaUx03["accionesPendientes"] = [];

  if (establecimientoSuspendido) {
    accionesPendientes.push({
      codigo: "suspendido_admin",
      mensaje: "El establecimiento tiene una suspensión administrativa temporal.",
      accionLabel: "Ver estado del establecimiento",
      ruta: `/cuenta/establecimientos/${est}`,
    });
  }

  for (const p of cancha.pendientes) {
    if (p === "horario") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Configura el horario de esta cancha",
        accionLabel: "Configurar horarios",
        ruta: `/cuenta/establecimientos/${est}/disponibilidad`,
      });
    } else if (p === "politica_comercial") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Establece sus precios de reserva",
        accionLabel: "Configurar precios",
        ruta: `/cuenta/establecimientos/${est}/recursos/${rec}`,
      });
    } else if (p === "declaracion_propietario") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Confirma que tus reservas externas y horarios ocupados están al día",
        accionLabel: "Confirmar preparación operativa",
        ruta: `/cuenta/establecimientos/${est}/espacio`,
      });
    } else if (p === "validacion_tecnica") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Revisa la agenda operativa y la habilitación de compromisos del establecimiento",
        accionLabel: "Revisar agenda operativa",
        ruta: `/cuenta/establecimientos/${est}/ocupaciones`,
      });
    } else if (p === "asignacion_espacial") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Asigna un espacio a esta cancha en la distribución del establecimiento",
        accionLabel: "Incorporar cancha",
        ruta: `/cuenta/establecimientos/${est}/espacio`,
      });
    } else if (p === "activacion") {
      accionesPendientes.push({
        codigo: p,
        mensaje: "Activa esta cancha cuando quieras empezar a recibir reservas",
        accionLabel: null,
        ruta: null,
      });
    } else if (p === "vigencia_programada") {
      accionesPendientes.push({
        codigo: p,
        mensaje: evalInfo.vigenciaTexto,
        accionLabel: null,
        ruta: null,
      });
    }
  }

  if (establecimientoSuspendido) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Restricción administrativa",
      tono: "danger",
      accionesPendientes,
      explicacionBreve: "Las reservas públicas están pausadas mientras dure la restricción administrativa.",
    };
  }

  if (evalInfo.situacion === "alta_programada" || cancha.pendientes.includes("vigencia_programada")) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Activación programada",
      tono: "warn",
      accionesPendientes,
      explicacionBreve: `${evalInfo.vigenciaTexto}. Aún no está activa en este momento.`,
    };
  }

  if (
    cancha.pendientes.includes("declaracion_propietario") ||
    cancha.pendientes.includes("validacion_tecnica")
  ) {
    if (!cancha.pendientes.includes("horario") && !cancha.pendientes.includes("politica_comercial")) {
      return {
        recursoId: cancha.recursoId,
        nombre: cancha.nombre,
        etiquetaEstado: "Requiere revisión operativa",
        tono: "warn",
        accionesPendientes,
        explicacionBreve: "Falta completar la preparación operativa de compromisos externos para habilitar reservas.",
      };
    }
  }

  if (
    cancha.pendientes.includes("horario") ||
    cancha.pendientes.includes("politica_comercial") ||
    cancha.pendientes.includes("asignacion_espacial")
  ) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Configuración pendiente",
      tono: "warn",
      accionesPendientes,
      explicacionBreve: cancha.activo
        ? "Registrada, pero aún requiere completar horarios o precios para recibir reservas."
        : "Registrada e inactiva hasta que completes los pasos pendientes.",
    };
  }

  if (cancha.activo && cancha.publicable) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Activo",
      tono: "ok",
      accionesPendientes,
      explicacionBreve: "Lista y activa para ofrecer disponibilidad de reserva.",
    };
  }

  if (cancha.activo) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Activo",
      tono: "ok",
      accionesPendientes,
      explicacionBreve: "Cancha activa en tu inventario.",
    };
  }

  if (recienRegistradaIds?.has(cancha.recursoId)) {
    return {
      recursoId: cancha.recursoId,
      nombre: cancha.nombre,
      etiquetaEstado: "Registrado",
      tono: "neutral",
      accionesPendientes,
      explicacionBreve: "Cancha registrada correctamente (actualmente inactiva).",
    };
  }

  return {
    recursoId: cancha.recursoId,
    nombre: cancha.nombre,
    etiquetaEstado: "Inactivo",
    tono: "neutral",
    accionesPendientes,
    explicacionBreve: "Cancha registrada e inactiva; actívala cuando desees habilitarla.",
  };
}

// ─── Clientes HTTP locales R1.1 dentro de `recursos` (sin cruzar frontera a `disponibilidad`) ───

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function esErrorInciertoUx03Recursos(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof Error && err.name !== "AbortError";
}

function parseDiasSimple(raw: unknown): Ux03DiaSimple[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((row) => ({
    diaSemana: Number(row.diaSemana) as Ux03DiaSemanaIso,
    intervalos: (Array.isArray(row.intervalos) ? row.intervalos : [])
      .filter(isRecord)
      .map((it) => ({
        horaApertura: String(it.horaApertura ?? "08:00"),
        horaCierre: String(it.horaCierre ?? "22:00"),
        diaSiguiente: Boolean(it.diaSiguiente),
      })),
  }));
}

async function readJsonObj(res: Response): Promise<Record<string, unknown>> {
  const parsed: unknown = await res.json().catch(() => null);
  return isRecord(parsed) ? parsed : {};
}

export async function leerHorarioGeneralEstablecimientoUx03(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<HorarioGeneralResumenDto | null> {
  const path = `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/horarios-atencion`;
  const res = await callRaw(path, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal,
  });
  const d = await readJsonObj(res);
  if (!res.ok) {
    if (d.error === "modalidad_incompatible") return null;
    throw new ApiError(
      res.status,
      [],
      typeof d.error === "string" ? d.error : "http_error",
      undefined,
      typeof d.mensaje === "string" ? d.mensaje : undefined,
    );
  }
  const estadoHorario = d.estadoHorario === "registrado" ? "registrado" : "ausente";
  return {
    establecimientoId,
    estadoHorario,
    revisionHorario:
      typeof d.revisionHorario === "string"
        ? d.revisionHorario
        : typeof d.revisionHorario === "number"
          ? String(d.revisionHorario)
          : null,
    vigenteDesde: typeof d.vigenteDesde === "string" ? d.vigenteDesde : null,
    dias: parseDiasSimple(d.dias),
  };
}

export async function leerLimiteCanchaRecurso(
  establecimientoId: string,
  recursoId: string,
  signal?: AbortSignal,
): Promise<LimiteHorarioCanchaDto> {
  const qs = new URLSearchParams({ recursoId });
  const path = `/v1/propietario/establecimientos/${encodeURIComponent(
    establecimientoId,
  )}/horarios-atencion?${qs.toString()}`;
  const res = await callRaw(path, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal,
  });
  const d = await readJsonObj(res);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      [],
      typeof d.error === "string" ? d.error : "http_error",
      undefined,
      typeof d.mensaje === "string" ? d.mensaje : undefined,
    );
  }
  const diasRaw = Array.isArray(d.dias) ? parseDiasSimple(d.dias) : null;
  const estadoLimite = diasRaw !== null ? "personalizado" : "heredado";
  const revLim = d.revisionHorario ?? d.revisionLimite;
  return {
    establecimientoId,
    recursoId,
    estadoLimite,
    revisionGeneral:
      typeof d.revisionGeneral === "string"
        ? d.revisionGeneral
        : typeof d.revisionGeneral === "number"
          ? String(d.revisionGeneral)
          : "",
    revisionLimite:
      typeof revLim === "string" ? revLim : typeof revLim === "number" ? String(revLim) : null,
    vigenteDesde: typeof d.vigenteDesde === "string" ? d.vigenteDesde : null,
    dias: estadoLimite === "heredado" ? null : diasRaw,
    actualizadoEn: typeof d.actualizadoEn === "string" ? d.actualizadoEn : null,
  };
}

export async function guardarLimiteCanchaRecurso(
  establecimientoId: string,
  recursoId: string,
  input: {
    revisionEsperada: string | null;
    revisionGeneralEsperada: string;
    vigenteDesde: string;
    dias: Ux03DiaSimple[] | null;
  },
  signal?: AbortSignal,
): Promise<LimiteHorarioCanchaDto> {
  const qs = new URLSearchParams({ recursoId });
  const path = `/v1/propietario/establecimientos/${encodeURIComponent(
    establecimientoId,
  )}/horarios-atencion?${qs.toString()}`;
  const body = {
    recursoId,
    revisionEsperada: input.revisionEsperada,
    revisionGeneralEsperada: input.revisionGeneralEsperada,
    vigenteDesde: input.vigenteDesde,
    dias: input.dias,
  };
  const res = await callRaw(path, {
    method: "PUT",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
    signal,
  });
  const d = await readJsonObj(res);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      [],
      typeof d.error === "string" ? d.error : "http_error",
      undefined,
      typeof d.mensaje === "string" ? d.mensaje : undefined,
    );
  }
  const diasRaw = Array.isArray(d.dias) ? parseDiasSimple(d.dias) : null;
  const revLim = d.revisionHorario ?? d.revisionLimite;
  return {
    establecimientoId,
    recursoId,
    estadoLimite: diasRaw === null ? "heredado" : "personalizado",
    revisionGeneral:
      typeof d.revisionGeneral === "string"
        ? d.revisionGeneral
        : input.revisionGeneralEsperada,
    revisionLimite:
      typeof revLim === "string" ? revLim : typeof revLim === "number" ? String(revLim) : null,
    vigenteDesde: typeof d.vigenteDesde === "string" ? d.vigenteDesde : input.vigenteDesde,
    dias: diasRaw,
  };
}

export async function leerPoliticaBaseGrasUx03(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<PoliticaBaseGrasResumenDto | null> {
  const path = `/v1/establecimientos/${encodeURIComponent(
    establecimientoId,
  )}/politica-comercial-gras`;
  const res = await callRaw(path, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal,
  });
  const d = await readJsonObj(res);
  if (!res.ok) {
    if (res.status === 404) {
      return {
        establecimientoId,
        registrada: false,
        revision: null,
        vigenteDesde: null,
        modalidadPago: "eleccion",
        adelanto: { tipo: "fijo", valor: 3000 },
        franjas: [],
      };
    }
    if (d.error === "modalidad_incompatible") return null;
    throw new ApiError(
      res.status,
      [],
      typeof d.error === "string" ? d.error : "http_error",
    );
  }
  if (d.estadoPolitica === "ausente" || d.registrada === false) {
    return {
      establecimientoId,
      registrada: false,
      revision: null,
      vigenteDesde: null,
      modalidadPago: "eleccion",
      adelanto: { tipo: "fijo", valor: 3000 },
      franjas: [],
    };
  }
  const franjas: FranjaTarifaGras[] = (Array.isArray(d.franjas) ? d.franjas : [])
    .filter(isRecord)
    .map((f) => ({
      tipo: f.tipo === "nocturna" ? "nocturna" : "diurna",
      inicioHora: String(f.inicioHora ?? "06:00"),
      finHora: String(f.finHora ?? "18:00"),
      cruceMedianoche: Boolean(f.cruceMedianoche),
      tarifaCentimos: Number(f.tarifaCentimos ?? 5000),
    }));
  const adRaw = isRecord(d.adelanto) ? d.adelanto : null;
  const adelanto: AdelantoConfigGras | null = adRaw
    ? {
        tipo: adRaw.tipo === "porcentaje_pb" ? "porcentaje_pb" : "fijo",
        valor: Number(adRaw.valor ?? 3000),
      }
    : null;
  return {
    establecimientoId,
    registrada: franjas.length > 0 || typeof d.revision === "number",
    revision: typeof d.revision === "number" ? d.revision : null,
    vigenteDesde: typeof d.vigenteDesde === "string" ? d.vigenteDesde : null,
    modalidadPago:
      d.modalidadPago === "adelanto" || d.modalidadPago === "total" ? d.modalidadPago : "eleccion",
    adelanto,
    franjas,
  };
}

export async function guardarPoliticaBaseGrasUx03(
  establecimientoId: string,
  input: {
    revisionEsperada: number | null;
    vigenteDesde: string;
    modalidadPago: ModalidadPagoGras;
    adelanto: AdelantoConfigGras | null;
    franjas: FranjaTarifaGras[];
  },
  signal?: AbortSignal,
): Promise<void> {
  const path = `/v1/establecimientos/${encodeURIComponent(
    establecimientoId,
  )}/politica-comercial-gras`;
  const res = await callRaw(path, {
    method: "PUT",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(input),
    signal,
  });
  if (!res.ok) {
    const d = await readJsonObj(res);
    throw new ApiError(
      res.status,
      [],
      typeof d.error === "string" ? d.error : "http_error",
    );
  }
}

export async function aplicarCapacidadTrasCreacionPorRef(
  establecimientoId: string,
  vinculos: readonly VinculoRefRecursoCreado[],
): Promise<Array<{ recursoId: string; nombre: string; ok: boolean; mensaje?: string }>> {
  const resultados: Array<{ recursoId: string; nombre: string; ok: boolean; mensaje?: string }> = [];
  for (const v of vinculos) {
    if (v.estado !== "vinculado" || !v.recursoId || v.capacidadSolicitada === undefined) continue;
    try {
      await patchOwnerResourceHttps(establecimientoId, v.recursoId, {
        capacidadReferencial: v.capacidadSolicitada,
      });
      resultados.push({ recursoId: v.recursoId, nombre: v.nombreEsperado, ok: true });
    } catch (err) {
      resultados.push({
        recursoId: v.recursoId,
        nombre: v.nombreEsperado,
        ok: false,
        mensaje:
          err instanceof ApiError
            ? err.message
            : "La cancha quedó creada, pero no pudimos guardar su capacidad referencial. Edítala desde su detalle.",
      });
    }
  }
  return resultados;
}

/**
 * Ejecuta secuencialmente la aplicación compartida de horarios y/o tarifas comerciales sobre las canchas elegidas.
 * Conserva escrituras exitosas, omite personalizadas si el propietario no confirmó sustituirlas, y marca respuestas
 * inciertas sin reintentar automáticamente.
 */
export async function aplicarConfiguracionCompartidaCanchas(params: {
  establecimientoId: string;
  revisionGeneralHorario: string;
  canchasSeleccionadas: ReadonlyArray<{
    recursoId: string;
    nombre: string;
    tieneHorarioPersonalizado: boolean;
    revisionLimite: string | null;
    revisionGeneralCancha?: string;
    configComercialActual: ConfiguracionComercialGras | null;
  }>;
  confirmarSustitucionPersonalizadas: boolean;
  horarioCompartido?: {
    vigenteDesde: string;
    dias: Ux03DiaSimple[] | null;
  };
  tarifaCompartida?: {
    vigenteDesde: string;
    modalidadPago: ModalidadPagoGras | null;
    adelanto: AdelantoConfigGras | null;
    franjas: FranjaTarifaGras[] | null;
  };
}): Promise<ResultadoItemCompartidoCancha[]> {
  const resultados: ResultadoItemCompartidoCancha[] = [];

  for (const cancha of params.canchasSeleccionadas) {
    if (params.horarioCompartido) {
      if (cancha.tieneHorarioPersonalizado && !params.confirmarSustitucionPersonalizadas) {
        resultados.push({
          recursoId: cancha.recursoId,
          nombre: cancha.nombre,
          seccion: "horario",
          estado: "omitido",
          detalle: "Omitida para conservar su horario personalizado.",
        });
      } else if (!params.revisionGeneralHorario && !cancha.revisionGeneralCancha) {
        resultados.push({
          recursoId: cancha.recursoId,
          nombre: cancha.nombre,
          seccion: "horario",
          estado: "conflicto",
          detalle: "Configura primero el horario general del establecimiento antes de personalizar horarios por cancha.",
        });
      } else {
        try {
          await guardarLimiteCanchaRecurso(params.establecimientoId, cancha.recursoId, {
            revisionEsperada: cancha.revisionLimite,
            revisionGeneralEsperada:
              cancha.revisionGeneralCancha || params.revisionGeneralHorario,
            vigenteDesde: params.horarioCompartido.vigenteDesde,
            dias: params.horarioCompartido.dias,
          });
          resultados.push({
            recursoId: cancha.recursoId,
            nombre: cancha.nombre,
            seccion: "horario",
            estado: "guardado",
            detalle:
              params.horarioCompartido.dias === null
                ? "Ahora utiliza el horario general del establecimiento."
                : "Horario aplicado correctamente.",
          });
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "horario",
              estado: "conflicto",
              detalle: err.message || "Conflicto con reservas o cambios recientes; recarga antes de reintentar.",
            });
          } else if (esErrorInciertoUx03Recursos(err)) {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "horario",
              estado: "incierto",
              detalle: "Respuesta interrumpida o incierta. Reconcilia el estado actual antes de reintentar.",
            });
          } else {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "horario",
              estado: "fallido",
              detalle: err instanceof ApiError ? err.message : "No se pudo guardar el horario de esta cancha.",
            });
          }
        }
      }
    }

    if (params.tarifaCompartida) {
      const tieneTarifaPropia = cancha.configComercialActual !== null;
      if (tieneTarifaPropia && !params.confirmarSustitucionPersonalizadas) {
        resultados.push({
          recursoId: cancha.recursoId,
          nombre: cancha.nombre,
          seccion: "tarifa",
          estado: "omitido",
          detalle: "Omitida para conservar sus precios personalizados.",
        });
      } else {
        try {
          await putConfiguracionComercialGrasHttps(cancha.recursoId, {
            revisionEsperada: cancha.configComercialActual ? cancha.configComercialActual.revision : null,
            vigenteDesde: params.tarifaCompartida.vigenteDesde,
            modalidadPago: params.tarifaCompartida.modalidadPago,
            adelanto: params.tarifaCompartida.adelanto,
            franjas: params.tarifaCompartida.franjas,
          });
          resultados.push({
            recursoId: cancha.recursoId,
            nombre: cancha.nombre,
            seccion: "tarifa",
            estado: "guardado",
            detalle:
              params.tarifaCompartida.franjas === null &&
              params.tarifaCompartida.modalidadPago === null &&
              params.tarifaCompartida.adelanto === null
                ? "Ahora utiliza los precios base del establecimiento."
                : "Precios comerciales de reserva en S/ (PEN) aplicados.",
          });
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "tarifa",
              estado: "conflicto",
              detalle:
                err.code === "politica_no_registrada"
                  ? "Registra primero la tarifa base del establecimiento antes de personalizar canchas."
                  : err.message || "Conflicto de vigencia o versión; recarga antes de reintentar.",
            });
          } else if (esErrorInciertoUx03Recursos(err)) {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "tarifa",
              estado: "incierto",
              detalle: "Respuesta interrumpida o incierta. Reconcilia el estado actual antes de reintentar.",
            });
          } else {
            resultados.push({
              recursoId: cancha.recursoId,
              nombre: cancha.nombre,
              seccion: "tarifa",
              estado: "fallido",
              detalle: err instanceof ApiError ? err.message : "No se pudieron guardar los precios de esta cancha.",
            });
          }
        }
      }
    }
  }

  return resultados;
}

export async function cargarEstadoActualCanchasParaCompartir(
  establecimientoId: string,
  canchas: ReadonlyArray<Pick<UX02CanchaEstado | M03Recurso, "recursoId" | "nombre">>,
  signal?: AbortSignal,
): Promise<
  Array<{
    recursoId: string;
    nombre: string;
    limiteHorario: LimiteHorarioCanchaDto | null;
    configComercial: ConfiguracionComercialGras | null;
  }>
> {
  return Promise.all(
    canchas.map(async (c) => {
      const [limiteHorario, configComercial] = await Promise.all([
        leerLimiteCanchaRecurso(establecimientoId, c.recursoId, signal).catch(() => null),
        getConfiguracionComercialGrasHttps(c.recursoId, signal).catch(() => null),
      ]);
      return {
        recursoId: c.recursoId,
        nombre: c.nombre,
        limiteHorario,
        configComercial,
      };
    }),
  );
}
