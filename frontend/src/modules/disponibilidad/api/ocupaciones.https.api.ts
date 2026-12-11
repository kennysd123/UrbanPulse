import { ApiError, callRaw } from "../../../shared/api/httpClient";
import {
  isValidAgendaOperativa,
  type AgendaOperativa,
  isValidCf01Ocupacion,
  isValidCf01Ventana,
  type CF01Alta,
  type CF01Ocupacion,
  type CF01OcupacionTipo,
  type CF01Revision,
  type CF01Revocacion,
  type CF01Ventana,
} from "../types/ocupaciones.https";

const TIMEOUT_MS = 12000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export const occupationsEntryHttpsRoute = "/cuenta/ocupaciones";

export function ownerOccupationsHttpsRoute(establecimientoId: string): string {
  return `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`;
}

function occupationsBasePath(establecimientoId: string): string {
  return `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/ocupaciones`;
}

async function parseError(response: Response): Promise<never> {
  const body = await response.json().catch(() => null);
  const code =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : undefined;
  throw new ApiError(response.status, [], code);
}

export async function listOccupationsHttps(
  establecimientoId: string,
  params: {
    desde: string;
    hasta: string;
    recursoId?: string;
    tipo?: CF01OcupacionTipo;
    cursor?: string;
    limite?: number;
  },
  signal?: AbortSignal,
): Promise<CF01Ventana> {
  const qs = new URLSearchParams({
    desde: params.desde,
    hasta: params.hasta,
    zona: "America/Lima",
  });
  if (params.recursoId) qs.set("recursoId", params.recursoId);
  if (params.tipo) qs.set("tipo", params.tipo);
  if (params.cursor) qs.set("cursor", params.cursor);
  if (params.limite !== undefined) qs.set("limite", String(params.limite));

  const response = await callRaw(`${occupationsBasePath(establecimientoId)}?${qs.toString()}`, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
  if (response.status !== 200) await parseError(response);
  const data = await response.json().catch(() => null);
  if (!isValidCf01Ventana(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return data;
}

export async function createOccupationHttps(
  establecimientoId: string,
  body: CF01Alta,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<CF01Ocupacion> {
  const response = await callRaw(occupationsBasePath(establecimientoId), {
    method: "POST",
    credentials: "include",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 201 && response.status !== 200) await parseError(response);
  const data = await response.json().catch(() => null);
  if (!isValidCf01Ocupacion(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return data;
}

export async function updateOccupationHttps(
  establecimientoId: string,
  ocupacionId: string,
  body: CF01Revision,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<CF01Ocupacion> {
  const path = `${occupationsBasePath(establecimientoId)}/${encodeURIComponent(ocupacionId)}`;
  const response = await callRaw(path, {
    method: "PATCH",
    credentials: "include",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 200) await parseError(response);
  const data = await response.json().catch(() => null);
  if (!isValidCf01Ocupacion(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return data;
}

export async function revokeOccupationHttps(
  establecimientoId: string,
  ocupacionId: string,
  body: CF01Revocacion,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<CF01Ocupacion> {
  const path = `${occupationsBasePath(establecimientoId)}/${encodeURIComponent(ocupacionId)}/revocacion`;
  const response = await callRaw(path, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 200) await parseError(response);
  const data = await response.json().catch(() => null);
  if (!isValidCf01Ocupacion(data)) {
    throw new ApiError(502, [], "respuesta_invalida_cf01");
  }
  return data;
}

/** UX02 R3 (OBS-VP-10): agenda operativa centralizada [desde, hasta) — máximo 7 días, respuesta completa. */
export async function getAgendaOperativaHttps(
  establecimientoId: string,
  params: { desde: string; hasta: string },
  signal?: AbortSignal,
): Promise<AgendaOperativa> {
  const qs = new URLSearchParams({ desde: params.desde, hasta: params.hasta, zona: "America/Lima" });
  const response = await callRaw(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/agenda-operativa?${qs.toString()}`,
    { method: "GET", credentials: "include", redirect: "error", signal: withTimeout(signal) },
  );
  if (response.status !== 200) await parseError(response);
  const data = await response.json().catch(() => null);
  if (!isValidAgendaOperativa(data)) throw new ApiError(502, [], "respuesta_invalida_agenda");
  return data;
}
