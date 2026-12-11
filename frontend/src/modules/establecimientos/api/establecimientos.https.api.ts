import { ApiError, call, callRaw } from "../../../shared/api/httpClient";
import type {
  M02AdminRevisionQuery,
  M02Alta,
  M02CambioEstadoAdministrativo,
  M02Catalogo,
  M02CatalogoQuery,
  M02ColeccionPropia,
  M02ColeccionRevision,
  M02Edicion,
  M02Observacion,
  M02PageQuery,
  M02Propia,
  M02RespuestaFicha,
  M02ResultadoEstado,
  M02ResultadoEstadoAdministrativo,
  M02Revision,
  M02Transicion,
} from "../types/establecimiento.https";

const TIMEOUT_MS = 12000;

export class M02HttpError extends ApiError {
  readonly mensaje?: string;
  readonly detalle: Readonly<Record<string, unknown>>;

  constructor(status: number, code?: string, mensaje?: string, detalle: Record<string, unknown> = {}) {
    super(status, [], code);
    this.name = "M02HttpError";
    this.mensaje = mensaje;
    this.detalle = detalle;
  }
}

export function isUncertainM02MutationError(err: unknown): boolean {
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

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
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

async function callM02Admin<T>(
  path: string,
  expectedStatus: number | number[],
  options: RequestInit,
): Promise<T> {
  const response = await callRaw(path, options);
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(response.status)) {
    const rawBody = await response.json().catch(() => null);
    const bodyObj =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    // Precisión ADM01: interpretar errores por `error`, nunca por `codigo`.
    const code = typeof bodyObj.error === "string" ? bodyObj.error : undefined;
    const mensaje = typeof bodyObj.mensaje === "string" ? bodyObj.mensaje : undefined;
    throw new M02HttpError(response.status, code, mensaje, bodyObj);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function getPublicCatalogHttps(query: M02CatalogoQuery, signal?: AbortSignal): Promise<M02Catalogo> {
  const qs = buildQuery({
    q: query.q,
    categoria: query.categoria,
    distrito: query.distrito,
    ubicacion: query.ubicacion,
    limite: query.limite,
    desplazamiento: query.desplazamiento,
  });
  return call<M02Catalogo>(`/v1/establecimientos${qs}`, 200, {
    method: "GET",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function getPublicEstablishmentHttps(establecimientoId: string, signal?: AbortSignal): Promise<M02RespuestaFicha> {
  return call<M02RespuestaFicha>(`/v1/establecimientos/${encodeURIComponent(establecimientoId)}`, 200, {
    method: "GET",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function listOwnerEstablishmentsHttps(query: M02PageQuery, signal?: AbortSignal): Promise<M02ColeccionPropia> {
  const qs = buildQuery({ limite: query.limite, desplazamiento: query.desplazamiento });
  return call<M02ColeccionPropia>(`/v1/propietario/establecimientos${qs}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function getOwnerEstablishmentHttps(establecimientoId: string, signal?: AbortSignal): Promise<M02Propia> {
  return call<M02Propia>(`/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function createOwnerEstablishmentHttps(body: M02Alta, signal?: AbortSignal): Promise<M02Propia> {
  return call<M02Propia>("/v1/propietario/establecimientos", 201, {
    method: "POST",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function patchOwnerEstablishmentHttps(
  establecimientoId: string,
  body: M02Edicion,
  signal?: AbortSignal,
): Promise<M02Propia> {
  return call<M02Propia>(`/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}`, 200, {
    method: "PATCH",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function revokeOwnerWhatsAppHttps(establecimientoId: string, signal?: AbortSignal): Promise<M02Propia> {
  return patchOwnerEstablishmentHttps(establecimientoId, { contactoWhatsApp: null }, signal);
}

/** E1 · GET /api/v1/admin/establecimientos */
export function listAdminEstablishmentsHttps(
  query: M02AdminRevisionQuery,
  signal?: AbortSignal,
): Promise<M02ColeccionRevision> {
  const qs = buildQuery({
    q: query.q,
    ubicacion: query.ubicacion,
    distrito: query.distrito,
    estado: query.estado,
    estadoAdministrativo: query.estadoAdministrativo,
    observacion: query.observacion,
    limite: query.limite,
    desplazamiento: query.desplazamiento,
  });
  return callM02Admin<M02ColeccionRevision>(`/v1/admin/establecimientos${qs}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

/** E2 · GET /api/v1/admin/establecimientos/{id} */
export function getAdminEstablishmentHttps(establecimientoId: string, signal?: AbortSignal): Promise<M02Revision> {
  return callM02Admin<M02Revision>(`/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

/** E4 · PATCH /api/v1/admin/establecimientos/{id}/estado-publicacion */
export function transitionAdminEstablishmentHttps(
  establecimientoId: string,
  body: M02Transicion,
  signal?: AbortSignal,
): Promise<M02ResultadoEstado> {
  return callM02Admin<M02ResultadoEstado>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}/estado-publicacion`,
    200,
    {
      method: "PATCH",
      credentials: "include",
      signal: withTimeout(signal),
      redirect: "error",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
    },
  );
}

/** N10 · PATCH /api/v1/admin/establecimientos/{id}/estado-administrativo */
export function patchAdminEstablishmentAdminStateHttps(
  establecimientoId: string,
  body: M02CambioEstadoAdministrativo,
  signal?: AbortSignal,
): Promise<M02ResultadoEstadoAdministrativo> {
  const payload = {
    estadoEsperado: body.estadoEsperado,
    estado: body.estado,
    motivo: body.motivo.trim(),
  };
  return callM02Admin<M02ResultadoEstadoAdministrativo>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}/estado-administrativo`,
    200,
    {
      method: "PATCH",
      credentials: "include",
      signal: withTimeout(signal),
      redirect: "error",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    },
  );
}

/** N11 · POST /api/v1/admin/establecimientos/{id}/observaciones */
export function postAdminEstablishmentObservationHttps(
  establecimientoId: string,
  texto: string,
  signal?: AbortSignal,
): Promise<M02Observacion> {
  return callM02Admin<M02Observacion>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}/observaciones`,
    201,
    {
      method: "POST",
      credentials: "include",
      signal: withTimeout(signal),
      redirect: "error",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ texto: texto.trim() }),
    },
  );
}
