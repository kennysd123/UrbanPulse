const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export type ApiDocument = {
  paths?: Record<string, Record<string, { responses?: Record<string, object> }>>;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: string[] = [],
    readonly code?: string,
  ) {
    super("HTTP " + status);
  }
}

export async function call<T>(path: string, expectedStatus: number | number[], options: RequestInit): Promise<T> {
  const response = await fetch(apiBase + path, { ...options, cache: "no-store" });
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(response.status)) {
    const body = await response.json().catch(() => null);
    const reasons: unknown[] = Array.isArray(body?.motivos) ? body.motivos : [];
    const fields = reasons.flatMap((reason) => (
      reason && typeof reason === "object" && "campo" in reason && typeof reason.campo === "string"
        ? [reason.campo]
        : []
    ));
    const code = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : undefined;
    throw new ApiError(response.status, fields, code);
  }
  return await response.json() as T;
}

export function read<T>(path: string, signal?: AbortSignal, bearer?: string) {
  const timeout = AbortSignal.timeout(12000);
  return call<T>(path, 200, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(bearer && { headers: { Authorization: "Bearer " + bearer }, redirect: "error" }),
  });
}

export function writeOwner<T>(
  path: string,
  method: "POST" | "PATCH",
  expectedStatus: number | number[],
  bearer: string,
  signal: AbortSignal,
  body?: object,
) {
  return call<T>(path, expectedStatus, {
    method,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    redirect: "error",
    headers: {
      Authorization: "Bearer " + bearer,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
