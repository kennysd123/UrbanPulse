import { ApiError } from "./httpClient";

const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
const STORAGE_PREFIX = "up:cf01:pending:";

export interface PendingIdempotentOp<T> {
  idempotencyKey: string;
  actorKey: string;
  establecimientoId: string;
  scope: string;
  payload: T;
  createdAt: string;
  uncertainReason: string;
}

/**
 * Genera una Idempotency-Key válida (1–64 caracteres [A-Za-z0-9_-]) para una
 * operación deliberada.
 */
export function createIdempotencyKey(): string {
  const raw = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  const key = raw.slice(0, 64);
  return KEY_RE.test(key) ? key : `op_${Date.now().toString(36)}`;
}

function storageKey(actorKey: string, establecimientoId: string, scope: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(actorKey)}:${encodeURIComponent(establecimientoId)}:${encodeURIComponent(scope)}`;
}

/**
 * Conserva en sessionStorage una operación incierta (503, timeout o fallo de red)
 * vinculada estrictamente al actor y establecimiento, sin credenciales ni PII.
 */
export function savePendingOperation<T>(op: PendingIdempotentOp<T>): void {
  try {
    sessionStorage.setItem(storageKey(op.actorKey, op.establecimientoId, op.scope), JSON.stringify(op));
  } catch {
    // Si sessionStorage no está disponible, se conserva al menos en memoria de la vista.
  }
}

export function loadPendingOperation<T>(
  actorKey: string,
  establecimientoId: string,
  scope: string,
): PendingIdempotentOp<T> | null {
  try {
    const raw = sessionStorage.getItem(storageKey(actorKey, establecimientoId, scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingIdempotentOp<T>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.actorKey !== actorKey ||
      parsed.establecimientoId !== establecimientoId ||
      parsed.scope !== scope ||
      !KEY_RE.test(parsed.idempotencyKey ?? "")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingOperation(actorKey: string, establecimientoId: string, scope: string): void {
  try {
    sessionStorage.removeItem(storageKey(actorKey, establecimientoId, scope));
  } catch {
    // noop
  }
}

export function isUncertainOutcome(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 503 || error.status === 502 || error.status === 504;
  }
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "TypeError");
}

export function describeCf01Error(error: unknown): {
  message: string;
  code?: string;
  status?: number;
  requiresReload?: boolean;
  uncertain?: boolean;
  requiresRelogin?: boolean;
} {
  if (error instanceof ApiError) {
    const code = error.code;
    if (error.status === 401) {
      return {
        status: 401,
        code,
        requiresRelogin: true,
        message: "Tu sesión HTTPS expiró o no está autenticada. Inicia sesión nuevamente para continuar.",
      };
    }
    if (error.status === 403) {
      return {
        status: 403,
        code,
        message: "No tienes permiso de propietario titular sobre este establecimiento o el origen HTTPS no está autorizado.",
      };
    }
    if (error.status === 404) {
      return {
        status: 404,
        code,
        message: "El establecimiento o registro solicitado no existe en tu ámbito visible.",
      };
    }
    if (error.status === 409) {
      const map: Record<string, string> = {
        revision_desactualizada: "La información cambió antes de guardar. Recarga el estado actual e inténtalo de nuevo.",
        vigencia_invalida: "La fecha y hora de entrada en vigor deben ser posteriores al momento actual.",
        compromisos_no_acreditados: "Aún no se puede registrar en este periodo: falta tu declaración vigente sobre reservas tomadas fuera de UrbanPulse o la acreditación operativa del operador de UrbanPulse. Renueva tu declaración en «Configuración de canchas» y vuelve a intentarlo; tus datos se conservan.",
        ocupacion_incompatible: "El periodo o cancha entra en conflicto con una ocupación o reserva existente.",
        clave_idempotencia_reutilizada: "Esta solicitud ya fue procesada con datos distintos. Recarga la página antes de intentar nuevamente.",
        establecimiento_retirado: "El establecimiento fue retirado y no admite nuevos cambios.",
        modalidad_incompatible: "La cancha debe estar activa y ser de gras compatible con esta operación.",
        nombre_duplicado: "Ya existe una cancha con ese nombre en este establecimiento.",
        division_invalida: "No es posible deshacer o reorganizar una división existente; solo puedes dividir una cancha independiente en dos partes.",
        declaracion_incompleta: "La declaración de compromisos externos requiere al menos un compromiso vigente en la ventana indicada.",
        declaracion_inactiva: "La declaración seleccionada ya no está vigente o fue revocada.",
      };
      return {
        status: 409,
        code,
        requiresReload: code === "revision_desactualizada",
        message: (code && map[code]) ?? "La operación no pudo completarse por una precondición de negocio (409).",
      };
    }
    if (error.status === 503) {
      return {
        status: 503,
        code,
        uncertain: true,
        message: "El servidor reportó contención temporal o indisponibilidad (503). Conservamos la misma clave y datos para reintentar sin duplicar.",
      };
    }
    if (error.status === 413 || error.status === 415 || error.status === 400) {
      return {
        status: error.status,
        code,
        message: "Revisa que todos los campos obligatorios tengan un formato válido.",
      };
    }
    return { status: error.status, code, message: `No se pudo completar la operación (código ${error.status}).` };
  }
  if (error instanceof Error && error.name === "AbortError") {
    return { uncertain: false, message: "Consulta cancelada por cambio de contexto." };
  }
  return {
    uncertain: true,
    message: "No sabemos si se completó por tiempo de espera o fallo de conexión. Puedes reintentar de forma segura: no se duplicará.",
  };
}
