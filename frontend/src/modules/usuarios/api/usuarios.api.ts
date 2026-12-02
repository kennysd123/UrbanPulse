import { call, callRaw } from "../../../shared/api/httpClient";
import type { RegistrationAvailability, UserPrincipal } from "../types/session";

export const userRegisterPath = "/v1/usuarios/registro";
export const userSessionPath = "/v1/usuarios/sesion";

export const loginRoute = "/iniciar-sesion";
export const registerRoute = "/crear-cuenta";
export const accountRoute = "/cuenta";

export type CredentialsPayload = {
  correo: string;
  contrasena: string;
};

export function fetchUserSession(signal?: AbortSignal): Promise<UserPrincipal> {
  const timeout = AbortSignal.timeout(12000);
  return call<UserPrincipal>(userSessionPath, 200, {
    method: "GET",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    redirect: "error",
  });
}

export function loginUser(body: CredentialsPayload, signal?: AbortSignal): Promise<UserPrincipal> {
  const timeout = AbortSignal.timeout(12000);
  return call<UserPrincipal>(userSessionPath, 200, {
    method: "POST",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function registerUser(body: CredentialsPayload, signal?: AbortSignal): Promise<void> {
  const timeout = AbortSignal.timeout(12000);
  return call<void>(userRegisterPath, 202, {
    method: "POST",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function logoutUser(signal?: AbortSignal): Promise<void> {
  const timeout = AbortSignal.timeout(12000);
  return call<void>(userSessionPath, 204, {
    method: "DELETE",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    redirect: "error",
  });
}

export async function probeRegistrationAvailability(
  signal?: AbortSignal,
): Promise<Exclude<RegistrationAvailability, "loading">> {
  try {
    const timeout = AbortSignal.timeout(12000);
    const response = await callRaw(userRegisterPath, {
      method: "GET",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      redirect: "error",
    });
    if (response.status === 405) {
      const allow = response.headers.get("allow") ?? "";
      const methods = allow.split(",").map((entry) => entry.trim().toUpperCase());
      return methods.includes("POST") ? "enabled" : "indeterminate";
    }
    if (response.status === 404) {
      return "disabled";
    }
    return "indeterminate";
  } catch {
    return "indeterminate";
  }
}
