import { call } from "../../../shared/api/httpClient";
import type {
  UX02ConfiguracionCanchasRequest,
  UX02Declaracion,
  UX02DeclaracionesLista,
  UX02EstadoCanchas,
  UX02NuevaDeclaracionRequest,
  UX02ResultadoConfiguracion,
} from "../types/canchasUx02.https";

export async function getConfiguracionCanchasHttps(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<UX02EstadoCanchas> {
  return call<UX02EstadoCanchas>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/configuracion-canchas`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postConfiguracionCanchasHttps(
  establecimientoId: string,
  body: UX02ConfiguracionCanchasRequest,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02ResultadoConfiguracion> {
  return call<UX02ResultadoConfiguracion>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/configuracion-canchas`,
    [200, 201],
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    },
  );
}

export async function getDeclaracionesCompromisosHttps(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<UX02DeclaracionesLista> {
  return call<UX02DeclaracionesLista>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postDeclaracionCompromisosHttps(
  establecimientoId: string,
  body: UX02NuevaDeclaracionRequest,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02Declaracion> {
  return call<UX02Declaracion>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos`,
    [200, 201],
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postRevocarDeclaracionHttps(
  establecimientoId: string,
  declaracionId: string,
  motivo: string,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UX02Declaracion> {
  return call<UX02Declaracion>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/declaraciones-compromisos/${encodeURIComponent(declaracionId)}/revocacion`,
    200,
    {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ motivo }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}
