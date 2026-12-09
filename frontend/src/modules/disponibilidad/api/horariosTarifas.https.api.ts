import { ApiError, call } from "../../../shared/api/httpClient";
import type { UX02HorariosTarifas } from "../types/horariosTarifas.https";

export async function getHorariosTarifasHttps(
  recursoId: string,
  fecha: string,
  signal?: AbortSignal,
): Promise<UX02HorariosTarifas> {
  const sp = new URLSearchParams({ fecha });
  return call<UX02HorariosTarifas>(
    `/v1/canchas/${encodeURIComponent(recursoId)}/horarios-tarifas?${sp.toString()}`,
    200,
    {
      method: "GET",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export function describeHorariosTarifasError(err: unknown): {
  kind: "not_found" | "bad_request" | "unavailable" | "error";
  title: string;
  detail: string;
} {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return {
        kind: "not_found",
        title: "Cancha no disponible",
        detail: "La cancha solicitada no está disponible o fue desactivada.",
      };
    }
    if (err.status === 400) {
      return {
        kind: "bad_request",
        title: "Fecha inválida",
        detail: "Selecciona una fecha válida dentro de los próximos 30 días.",
      };
    }
    if (err.status === 503) {
      return {
        kind: "unavailable",
        title: "Servicio ocupado",
        detail: "El servicio de horarios está temporalmente ocupado. Intenta nuevamente.",
      };
    }
  }
  return {
    kind: "error",
    title: "No pudimos cargar los horarios",
    detail: "Ocurrió un problema de conexión al consultar los horarios y tarifas.",
  };
}
