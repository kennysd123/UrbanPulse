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
        revision_desactualizada: "La revisión cambió en el servidor antes de guardar. Vuelve a leer el estado actual antes de emitir una nueva solicitud.",
        vigencia_invalida: "La fecha y hora de vigencia debe ser prospectiva (posterior al instante actual) y válida en America/Lima.",
        compromisos_no_acreditados: "No es posible aplicar esta configuración: existen compromisos previos sin cobertura acreditada o falta acreditación operativa del operador.",
        ocupacion_incompatible: "El periodo o recurso entra en conflicto con una ocupación o restricción existente.",
        clave_idempotencia_reutilizada: "La clave de idempotencia ya fue utilizada con un payload distinto. Genera una nueva operación tras revisar el estado actual.",
        establecimiento_retirado: "El establecimiento fue retirado y no admite nuevas mutaciones.",
        modalidad_incompatible: "Esta operación solo aplica a establecimientos de cancha de gras compatibles con CF01.",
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
        message: "Los datos enviados no cumplen el contrato CF01 (formato, tamaño UTF-8 o campos requeridos).",
      };
    }
    return { status: error.status, code, message: `Error HTTP ${error.status} al comunicarse con el backend.` };
  }
  if (error instanceof Error && error.name === "AbortError") {
    return { uncertain: false, message: "Consulta cancelada por cambio de contexto." };
  }
  return {
    uncertain: true,
    message: "Tiempo de espera agotado o fallo de red. El resultado es incierto; puedes reintentar la misma operación con su Idempotency-Key.",
  };
}
