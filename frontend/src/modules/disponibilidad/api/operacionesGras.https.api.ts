import { call } from "../../../shared/api/httpClient";
import type { AdelantoConfigGras, ModalidadPagoGras } from "../../establecimientos";

export type OpcionPagoGras = "total" | "adelanto";

export type CoberturaCondicionesGras = "Libre" | "No disponible" | "Por verificar";

export type DesgloseBloqueGras = {
  claveDeBloque: string;
  franja: "diurna" | "nocturna";
  tarifaCentimos: number;
};

export type CondicionesGrasRespuesta = {
  recursoId: string;
  cobertura: CoberturaCondicionesGras;
  moneda: "PEN";
  condicionesVersion?: string;
  desglose?: DesgloseBloqueGras[];
  totalCentimos?: number;
  modalidadPago?: ModalidadPagoGras;
  adelanto?: AdelantoConfigGras | null;
  motivo?: string;
};

export type IniciarOperacionGrasPayload = {
  establecimientoId: string;
  recursoId: string;
  clavesDeBloque: string[];
  condicionesVersion: string;
  opcion?: OpcionPagoGras;
};

export type OperacionGrasRespuesta = {
  procesoId: string;
  retencionId: string;
  obligacionId: string;
  operacionId: string;
  estado: "retenida" | "expirada" | "confirmada" | string;
  reservaId?: string | null;
  estadoObligacion: "pendiente" | string;
  adquiridaEn: string;
  venceEn: string;
  moneda: "PEN";
  totalCentimos: number;
  adelantoCentimos: number | null;
  modalidadPago: ModalidadPagoGras;
  opcion: OpcionPagoGras;
  requeridoCentimos: number;
  condicionesVersion: string;
  clavesDeBloque: string[];
  desglose: DesgloseBloqueGras[];
};

const CLAVE_RE = /^g1\.([A-Za-z0-9_-]{1,64})\.(\d{4}-\d{2}-\d{2})\.([01]\d|2[0-3])$/;

export function parseClaveBloque(
  clave: string,
): { recursoId: string; fecha: string; hora: number } | null {
  const m = CLAVE_RE.exec(clave);
  if (!m) return null;
  return { recursoId: m[1], fecha: m[2], hora: Number.parseInt(m[3], 10) };
}

export function buildClaveBloque(recursoId: string, fecha: string, hora: number): string {
  return `g1.${recursoId}.${fecha}.${String(hora).padStart(2, "0")}`;
}

function nextCivilDate(fecha: string): string {
  const [y, m, d] = fecha.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

/**
 * Valida en UI que la nueva selección tenga entre 1 y 24 bloques únicos y consecutivos
 * del mismo recurso (incluyendo cruce de medianoche 23:00 → 00:00).
 * La validación autoritativa siempre la realiza el backend.
 */
export function isContiguousGrasSelection(claves: readonly string[]): boolean {
  if (claves.length < 1 || claves.length > 24) return false;
  const parsed = claves.map(parseClaveBloque);
  if (parsed.some((p) => p === null)) return false;
  const items = parsed as { recursoId: string; fecha: string; hora: number }[];
  const recurso = items[0].recursoId;
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    if (items[i].recursoId !== recurso) return false;
    if (seen.has(claves[i])) return false;
    seen.add(claves[i]);
    if (i > 0) {
      const prev = items[i - 1];
      const curr = items[i];
      const expectedSameDay = curr.fecha === prev.fecha && curr.hora === prev.hora + 1;
      const expectedMidnight =
        prev.hora === 23 && curr.hora === 0 && curr.fecha === nextCivilDate(prev.fecha);
      if (!expectedSameDay && !expectedMidnight) return false;
    }
  }
  return true;
}

export async function getCondicionesGrasHttps(
  recursoId: string,
  fecha: string,
  clavesDeBloque: readonly string[],
  opcion?: OpcionPagoGras,
  signal?: AbortSignal,
): Promise<CondicionesGrasRespuesta> {
  const params = new URLSearchParams();
  params.set("fecha", fecha);
  for (const clave of clavesDeBloque) {
    params.append("clavesDeBloque", clave);
  }
  if (opcion) {
    params.set("opcion", opcion);
  }
  return call<CondicionesGrasRespuesta>(
    `/v1/recursos/${encodeURIComponent(recursoId)}/condiciones-gras?${params.toString()}`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

export async function postIniciarOperacionGrasHttps(
  payload: IniciarOperacionGrasPayload,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<OperacionGrasRespuesta> {
  return call<OperacionGrasRespuesta>("/v1/operaciones-gras", [200, 201], {
    method: "POST",
    credentials: "include",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
}

export async function getOperacionGrasHttps(
  procesoId: string,
  signal?: AbortSignal,
): Promise<OperacionGrasRespuesta> {
  return call<OperacionGrasRespuesta>(
    `/v1/operaciones-gras/${encodeURIComponent(procesoId)}`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}
