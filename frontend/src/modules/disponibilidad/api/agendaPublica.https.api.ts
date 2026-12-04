import { ApiError, callRaw } from "../../../shared/api/httpClient";
import {
  AgendaDtoInvalidoError,
  isValidGregorianDate,
  isValidResourceId,
  parseAgendaGrasRespuesta,
  type AgendaGrasRespuesta,
} from "../types/agendaPublica.https";

const PUBLIC_TIMEOUT_MS = 12_000;

function withTimeout(parentSignal?: AbortSignal): AbortSignal {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new DOMException("Timeout", "AbortError")), PUBLIC_TIMEOUT_MS);
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      ctrl.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          ctrl.abort(parentSignal.reason);
        },
        { once: true },
      );
    }
  }
  return ctrl.signal;
}

export async function getPublicCourtAgendaHttps(
  recursoId: string,
  fecha: string,
  signal?: AbortSignal,
  expectedEstablecimientoId?: string,
): Promise<AgendaGrasRespuesta> {
  if (!isValidResourceId(recursoId) || !isValidGregorianDate(fecha)) {
    throw new ApiError(400, [], "solicitud_invalida");
  }

  const res = await callRaw(
    `/v1/canchas/${encodeURIComponent(recursoId)}/agenda?fecha=${encodeURIComponent(fecha)}`,
    {
      method: "GET",
      credentials: "omit",
      redirect: "error",
      signal: withTimeout(signal),
    },
  );

  let payload: unknown = null;
  try {
    const txt = await res.text();
    payload = txt ? JSON.parse(txt) : null;
  } catch {
    if (res.ok) {
      throw new AgendaDtoInvalidoError("La respuesta de agenda no contiene JSON válido.");
    }
  }

  if (!res.ok) {
    const errObj = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
    const code = typeof errObj.error === "string" ? errObj.error : undefined;
    throw new ApiError(res.status, [], code);
  }

  return parseAgendaGrasRespuesta(payload, recursoId, fecha, expectedEstablecimientoId);
}

export function describeAgendaPublicaError(err: unknown): {
  kind: "not_found" | "bad_request" | "service_error" | "invalid_dto";
  title: string;
  detail: string;
} {
  if (err instanceof AgendaDtoInvalidoError) {
    return {
      kind: "invalid_dto",
      title: "No pudimos interpretar los horarios",
      detail: "La respuesta del servidor no coincide con el formato esperado. Intenta actualizar nuevamente.",
    };
  }
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return {
        kind: "not_found",
        title: "No encontramos esta cancha",
        detail: "Esta cancha no está disponible para consulta pública en este momento.",
      };
    }
    if (err.status === 400) {
      return {
        kind: "bad_request",
        title: "Fecha o consulta inválida",
        detail: "Verifica que la fecha seleccionada sea una fecha civil válida e intenta nuevamente.",
      };
    }
    if (err.status === 405) {
      return {
        kind: "service_error",
        title: "Operación no permitida",
        detail: "La consulta pública de agenda solo admite lectura.",
      };
    }
  }
  return {
    kind: "service_error",
    title: "No pudimos consultar los horarios",
    detail: "El servicio no está disponible en este momento. Intenta nuevamente en unos instantes.",
  };
}
