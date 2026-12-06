import { call } from "../../../shared/api/httpClient";
import type {
  PaginaReservasCliente,
  PaginaReservasPropietario,
  ReservaGrasCliente,
} from "../types/reservasGras.https";

export const misReservasGrasRoute = "/reservas-gras";
export const detalleReservaGrasRoute = (reservaId: string) =>
  `/reservas-gras/${encodeURIComponent(reservaId)}`;
export const ownerReservasGrasEntryRoute = "/cuenta/reservas-gras";
export const ownerReservasGrasRoute = (establecimientoId: string) =>
  `/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/reservas-gras`;

function buildPaginationQuery(params?: { limite?: number; cursor?: string }): string {
  const sp = new URLSearchParams();
  if (params?.limite !== undefined) {
    sp.set("limite", String(params.limite));
  }
  if (params?.cursor) {
    sp.set("cursor", params.cursor);
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export async function listMisReservasGrasHttps(
  params?: { limite?: number; cursor?: string },
  signal?: AbortSignal,
): Promise<PaginaReservasCliente> {
  const qs = buildPaginationQuery(params);
  return call<PaginaReservasCliente>(`/v1/reservas-gras${qs}`, 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
}

export async function getDetalleReservaGrasHttps(
  reservaId: string,
  signal?: AbortSignal,
): Promise<ReservaGrasCliente> {
  return call<ReservaGrasCliente>(`/v1/reservas-gras/${encodeURIComponent(reservaId)}`, 200, {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
}

export async function listEstablecimientoReservasGrasHttps(
  establecimientoId: string,
  params?: { limite?: number; cursor?: string },
  signal?: AbortSignal,
): Promise<PaginaReservasPropietario> {
  const qs = buildPaginationQuery(params);
  return call<PaginaReservasPropietario>(
    `/v1/establecimientos/${encodeURIComponent(establecimientoId)}/reservas-gras${qs}`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}

const LIMA_DATE_FMT = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const LIMA_TIME_FMT = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const CLAVE_BLOQUE_RE = /^g1\.([A-Za-z0-9_-]{1,64})\.(\d{4}-\d{2}-\d{2})\.([01]\d|2[0-3])$/;

export function formatClaveBloqueLegible(clave: string): string {
  const m = CLAVE_BLOQUE_RE.exec(clave);
  if (!m) return clave;
  const fecha = m[2];
  const hora = Number.parseInt(m[3], 10);
  const horaIni = `${String(hora).padStart(2, "0")}:00`;
  const horaFin = `${String((hora + 1) % 24).padStart(2, "0")}:00`;
  const dt = new Date(`${fecha}T12:00:00-05:00`);
  const fechaLegible = Number.isNaN(dt.getTime()) ? fecha : LIMA_DATE_FMT.format(dt);
  return `${fechaLegible} · ${horaIni} – ${horaFin}`;
}

export function formatPeriodoReserva(inicioIso: string, finIso: string): {
  fechaLabel: string;
  horarioLabel: string;
} {
  const ini = new Date(inicioIso);
  const fin = new Date(finIso);
  if (Number.isNaN(ini.getTime()) || Number.isNaN(fin.getTime())) {
    return { fechaLabel: inicioIso, horarioLabel: finIso };
  }
  const fechaIni = LIMA_DATE_FMT.format(ini);
  const fechaFin = LIMA_DATE_FMT.format(fin);
  const horaIni = LIMA_TIME_FMT.format(ini);
  const horaFin = LIMA_TIME_FMT.format(fin);
  const horarioLabel =
    fechaIni === fechaFin
      ? `${horaIni} – ${horaFin} · Hora de Lima`
      : `${horaIni} – ${fechaFin} ${horaFin} · Hora de Lima`;
  return { fechaLabel: fechaIni, horarioLabel };
}
