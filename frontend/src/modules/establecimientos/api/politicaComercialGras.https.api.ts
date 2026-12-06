import { ApiError, call } from "../../../shared/api/httpClient";

export type ModalidadPagoGras = "total" | "adelanto" | "eleccion";

export type AdelantoConfigGras = {
  tipo: "fijo" | "porcentaje_pb";
  valor: number;
};

export type FranjaTarifaGras = {
  tipo: "diurna" | "nocturna";
  inicioHora: string;
  finHora: string;
  cruceMedianoche: boolean;
  tarifaCentimos: number;
};

export type PoliticaComercialGras = {
  establecimientoId: string;
  revision: number;
  vigenteDesde: string;
  modalidadPago: ModalidadPagoGras;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[];
};

export type PoliticaComercialGrasPut = {
  revisionEsperada: number | null;
  vigenteDesde: string;
  modalidadPago: ModalidadPagoGras;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[];
};

export async function getPoliticaComercialGrasHttps(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<PoliticaComercialGras | null> {
  try {
    return await call<PoliticaComercialGras>(
      `/v1/establecimientos/${encodeURIComponent(establecimientoId)}/politica-comercial-gras`,
      200,
      {
        method: "GET",
        credentials: "include",
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
      },
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404 && err.code === "politica_no_registrada") {
      return null;
    }
    throw err;
  }
}

export async function putPoliticaComercialGrasHttps(
  establecimientoId: string,
  payload: PoliticaComercialGrasPut,
  signal?: AbortSignal,
): Promise<PoliticaComercialGras> {
  return call<PoliticaComercialGras>(
    `/v1/establecimientos/${encodeURIComponent(establecimientoId)}/politica-comercial-gras`,
    [200, 201],
    {
      method: "PUT",
      credentials: "include",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

/**
 * Convierte una entrada decimal en soles (hasta 2 decimales, punto o coma) a céntimos enteros
 * mediante análisis de cadena, sin errores de punto flotante.
 */
export function solesInputToCentimos(input: string): number | null {
  const clean = input.trim().replace(",", ".");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const soles = Number.parseInt(match[1], 10);
  const dec = Number.parseInt((match[2] ?? "").padEnd(2, "0"), 10);
  if (!Number.isSafeInteger(soles) || !Number.isSafeInteger(dec)) return null;
  const total = soles * 100 + dec;
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  return total;
}

export function centimosToSolesInput(centimos: number): string {
  const abs = Math.max(0, Math.trunc(centimos));
  const soles = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, "0");
  return `${soles}.${dec}`;
}

/**
 * Convierte un porcentaje (hasta 2 decimales, ej. "50" o "12.5") a puntos básicos (1–10000)
 * sin errores de punto flotante.
 */
export function porcentajeInputToPb(input: string): number | null {
  const pb = solesInputToCentimos(input);
  if (pb === null || pb < 1 || pb > 10_000) return null;
  return pb;
}

export function pbToPorcentajeInput(pb: number): string {
  return centimosToSolesInput(pb).replace(/\.00$/, "");
}

export function formatCentimosSoles(centimos: number): string {
  const signo = centimos < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(centimos));
  const soles = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, "0");
  return `${signo}S/ ${soles}.${dec}`;
}

export function formatAdelantoResumen(adelanto: AdelantoConfigGras | null): string {
  if (!adelanto) return "Sin adelanto";
  if (adelanto.tipo === "fijo") return `Fijo (${formatCentimosSoles(adelanto.valor)})`;
  const pct = (adelanto.valor / 100).toFixed(2).replace(/\.00$/, "");
  return `Porcentaje (${pct}%)`;
}

export function formatModalidadPagoLabel(modo: ModalidadPagoGras): string {
  if (modo === "eleccion") return "Adelanto o pago total";
  if (modo === "adelanto") return "Adelanto requerido";
  return "Pago total";
}

export function formatLimaReadable(isoOrCivil: string): string {
  const ms = Date.parse(isoOrCivil);
  if (!Number.isFinite(ms)) return isoOrCivil;
  return (
    new Intl.DateTimeFormat("es-PE", {
      timeZone: "America/Lima",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(ms) + " (hora de Lima)"
  );
}
