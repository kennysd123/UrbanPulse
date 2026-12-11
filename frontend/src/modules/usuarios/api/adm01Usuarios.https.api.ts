import { ApiError, callRaw } from "../../../shared/api/httpClient";
import {
  Adm01HttpError,
  type CambioEstadoUsuarioEntrada,
  type DecisionSolicitudEntrada,
  type ResumenAdmin,
  type SolicitudAdmin,
  type SolicitudesAdminLista,
  type SolicitudesAdminQuery,
  type SolicitudesPropiasLista,
  type SolicitudPropietario,
  type SolicitudPropietarioEntrada,
  type UsuarioAdmin,
  type UsuarioAdminDetalle,
  type UsuariosAdminLista,
  type UsuariosAdminQuery,
} from "../types/adm01.https";

const TIMEOUT_MS = 12000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const adminHomeRoute = "/admin";
export const adminUsersRoute = "/admin/usuarios";
export const adminOwnerRequestsRoute = "/admin/solicitudes";

export function adminUserDetailRoute(usuarioId: string): string {
  return `${adminUsersRoute}/${encodeURIComponent(usuarioId)}`;
}

export function adminOwnerRequestDetailRoute(solicitudId: string): string {
  return `${adminOwnerRequestsRoute}/${encodeURIComponent(solicitudId)}`;
}

export function isValidAdm01Id(value: string): boolean {
  return ID_PATTERN.test(value);
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const parsed = Number.parseInt(header.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (typeof value === "string") {
      const clean = value.trim();
      if (!clean) continue;
      qs.set(key, clean);
    } else {
      qs.set(key, String(value));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

async function requestAdm01<T>(
  path: string,
  expectedStatus: number | number[],
  init: RequestInit,
): Promise<T> {
  const response = await callRaw(path, {
    ...init,
    credentials: "include",
    redirect: "error",
  });
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(response.status)) {
    const rawBody = await response.json().catch(() => null);
    const bodyObj =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    // Precisión obligatoria ADM01: interpretar errores por el campo `error`, nunca `codigo`.
    const errorCode = typeof bodyObj.error === "string" ? bodyObj.error : undefined;
    const mensaje = typeof bodyObj.mensaje === "string" ? bodyObj.mensaje : undefined;
    throw new Adm01HttpError(
      response.status,
      errorCode,
      mensaje,
      bodyObj,
      parseRetryAfter(response.headers.get("retry-after")),
    );
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/** N1 · POST /api/v1/usuarios/solicitudes-propietario */
export function postOwnerRoleRequestHttps(
  entrada: SolicitudPropietarioEntrada,
  signal?: AbortSignal,
): Promise<SolicitudPropietario> {
  const cleanMessage = entrada.mensaje?.trim();
  const payload: Record<string, unknown> = {
    nombreComercial: entrada.nombreComercial.trim(),
    distrito: entrada.distrito,
    telefono: entrada.telefono.trim(),
    ...(cleanMessage ? { mensaje: cleanMessage } : {}),
  };
  return requestAdm01<SolicitudPropietario>("/v1/usuarios/solicitudes-propietario", 201, {
    method: "POST",
    signal: withTimeout(signal),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
}

/** N2 · GET /api/v1/usuarios/solicitudes-propietario */
export function listMyOwnerRoleRequestsHttps(
  signal?: AbortSignal,
): Promise<SolicitudesPropiasLista> {
  return requestAdm01<SolicitudesPropiasLista>("/v1/usuarios/solicitudes-propietario", 200, {
    method: "GET",
    signal: withTimeout(signal),
  });
}

/** N3 · GET /api/v1/admin/solicitudes-propietario */
export function listAdminOwnerRequestsHttps(
  query: SolicitudesAdminQuery,
  signal?: AbortSignal,
): Promise<SolicitudesAdminLista> {
  const qs = buildQuery({
    estado: query.estado,
    q: query.q,
    limite: query.limite,
    desplazamiento: query.desplazamiento,
  });
  return requestAdm01<SolicitudesAdminLista>(`/v1/admin/solicitudes-propietario${qs}`, 200, {
    method: "GET",
    signal: withTimeout(signal),
  });
}

/** N4 · GET /api/v1/admin/solicitudes-propietario/{solicitudId} */
export function getAdminOwnerRequestHttps(
  solicitudId: string,
  signal?: AbortSignal,
): Promise<SolicitudAdmin> {
  return requestAdm01<SolicitudAdmin>(
    `/v1/admin/solicitudes-propietario/${encodeURIComponent(solicitudId)}`,
    200,
    {
      method: "GET",
      signal: withTimeout(signal),
    },
  );
}

/**
 * N5 · PATCH /api/v1/admin/solicitudes-propietario/{solicitudId}/estado
 * Precisión contractual obligatoria:
 * - Aprobar: envía exclusivamente `{ estadoEsperado: "pendiente", estado: "aprobada" }` (sin campo `motivo`).
 * - Rechazar: envía `{ estadoEsperado: "pendiente", estado: "rechazada", motivo }`.
 */
export function decideAdminOwnerRequestHttps(
  solicitudId: string,
  decision: DecisionSolicitudEntrada,
  signal?: AbortSignal,
): Promise<SolicitudAdmin> {
  const payload =
    decision.estado === "aprobada"
      ? { estadoEsperado: "pendiente" as const, estado: "aprobada" as const }
      : {
          estadoEsperado: "pendiente" as const,
          estado: "rechazada" as const,
          motivo: decision.motivo.trim(),
        };
  return requestAdm01<SolicitudAdmin>(
    `/v1/admin/solicitudes-propietario/${encodeURIComponent(solicitudId)}/estado`,
    200,
    {
      method: "PATCH",
      signal: withTimeout(signal),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    },
  );
}

/** N6 · GET /api/v1/admin/usuarios */
export function listAdminUsersHttps(
  query: UsuariosAdminQuery,
  signal?: AbortSignal,
): Promise<UsuariosAdminLista> {
  const qs = buildQuery({
    q: query.q,
    rol: query.rol,
    estado: query.estado,
    limite: query.limite,
    desplazamiento: query.desplazamiento,
  });
  return requestAdm01<UsuariosAdminLista>(`/v1/admin/usuarios${qs}`, 200, {
    method: "GET",
    signal: withTimeout(signal),
  });
}

/** N7 · GET /api/v1/admin/usuarios/{usuarioId} */
export function getAdminUserHttps(
  usuarioId: string,
  signal?: AbortSignal,
): Promise<UsuarioAdminDetalle> {
  return requestAdm01<UsuarioAdminDetalle>(
    `/v1/admin/usuarios/${encodeURIComponent(usuarioId)}`,
    200,
    {
      method: "GET",
      signal: withTimeout(signal),
    },
  );
}

/** N8 · PATCH /api/v1/admin/usuarios/{usuarioId}/estado */
export function patchAdminUserStateHttps(
  usuarioId: string,
  entrada: CambioEstadoUsuarioEntrada,
  signal?: AbortSignal,
): Promise<UsuarioAdmin> {
  const payload = {
    estadoEsperado: entrada.estadoEsperado,
    estado: entrada.estado,
    motivo: entrada.motivo.trim(),
  };
  return requestAdm01<UsuarioAdmin>(
    `/v1/admin/usuarios/${encodeURIComponent(usuarioId)}/estado`,
    200,
    {
      method: "PATCH",
      signal: withTimeout(signal),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    },
  );
}

/** N9 · GET /api/v1/admin/resumen */
export function getAdminSummaryHttps(signal?: AbortSignal): Promise<ResumenAdmin> {
  return requestAdm01<ResumenAdmin>("/v1/admin/resumen", 200, {
    method: "GET",
    signal: withTimeout(signal),
  });
}

/**
 * Detecta resultados inciertos (timeout, fallo de red o 503/5xx).
 * Nunca debe desencadenar el reenvío automático de una mutación.
 */
export function isUncertainAdm01Error(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof DOMException) {
    return err.name === "TimeoutError" || err.name === "AbortError";
  }
  if (err instanceof Error) {
    return err.name === "TimeoutError" || err.name === "TypeError";
  }
  return false;
}

export function describeAdm01HttpError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      switch (err.code) {
        case "operaciones_en_curso":
          return "Hay una reserva o un pago pendiente de resolución en proceso. Inténtalo cuando termine.";
        case "cuenta_suspendida":
          return "La cuenta solicitante está suspendida y no puede recibir esta operación mientras permanezca suspendida.";
        case "solicitud_pendiente":
          return "Ya tienes una solicitud del rol propietario en revisión.";
        case "conflicto_estado":
          return "El estado del registro cambió recientemente. Actualizamos los datos para que revises la situación actual.";
        default:
          return err instanceof Adm01HttpError && err.mensaje
            ? err.mensaje
            : "La operación no corresponde al estado actual del registro.";
      }
    }
    if (err.status === 400) return "Revisa que los datos ingresados cumplan el formato requerido.";
    if (err.status === 401) return "Tu sesión venció o fue cerrada. Inicia sesión nuevamente.";
    if (err.status === 403) return "Acceso denegado: tu cuenta no tiene autorización para esta acción.";
    if (err.status === 404) return "No se encontró el registro solicitado.";
    if (err.status === 413) return "El texto ingresado supera el tamaño permitido.";
    if (err.status === 415) return "Formato de datos no admitido.";
    if (err.status === 503) return "El servicio no está disponible temporalmente. Inténtalo nuevamente.";
  }
  return "No pudimos comunicarnos con el servidor en este momento.";
}
