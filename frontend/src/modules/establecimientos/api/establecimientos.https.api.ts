import { call } from "../../../shared/api/httpClient";
import type {
  M02Alta,
  M02Catalogo,
  M02CatalogoQuery,
  M02ColeccionPropia,
  M02ColeccionRevision,
  M02Edicion,
  M02PageQuery,
  M02Propia,
  M02RespuestaFicha,
  M02ResultadoEstado,
  M02Revision,
  M02Transicion,
} from "../types/establecimiento.https";

const TIMEOUT_MS = 12000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      qs.set(key, String(value));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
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

export function listAdminEstablishmentsHttps(query: M02PageQuery, signal?: AbortSignal): Promise<M02ColeccionRevision> {
  const qs = buildQuery({ limite: query.limite, desplazamiento: query.desplazamiento });
  return call<M02ColeccionRevision>(`/v1/admin/establecimientos${qs}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function getAdminEstablishmentHttps(establecimientoId: string, signal?: AbortSignal): Promise<M02Revision> {
  return call<M02Revision>(`/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}`, 200, {
    method: "GET",
    credentials: "include",
    signal: withTimeout(signal),
    redirect: "error",
  });
}

export function transitionAdminEstablishmentHttps(
  establecimientoId: string,
  body: M02Transicion,
  signal?: AbortSignal,
): Promise<M02ResultadoEstado> {
  return call<M02ResultadoEstado>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}/estado-publicacion`,
    200,
    {
      method: "PATCH",
      credentials: "include",
      signal: withTimeout(signal),
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
