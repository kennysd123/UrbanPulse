import { call } from "../../../shared/api/httpClient";
import { formatearFecha, formatearRangoHoras } from "../../../shared/format/fechaHora";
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

export type FiltrosServidorReservasPropietario = {
  limite?: number;
  cursor?: string;
  desde?: string;
  hasta?: string;
  recursoId?: string;
};

export function buildOwnerReservasQuery(params?: FiltrosServidorReservasPropietario): string {
  const sp = new URLSearchParams();
  if (params?.limite !== undefined) {
    sp.set("limite", String(params.limite));
  }
  if (params?.cursor) {
    sp.set("cursor", params.cursor);
  }
  if (params?.desde) {
    sp.set("desde", params.desde);
    if (params.hasta) {
      sp.set("hasta", params.hasta);
    }
  }
  if (params?.recursoId) {
    sp.set("recursoId", params.recursoId);
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export async function listEstablecimientoReservasGrasHttps(
  establecimientoId: string,
  params?: FiltrosServidorReservasPropietario,
  signal?: AbortSignal,
): Promise<PaginaReservasPropietario> {
  const qs = buildOwnerReservasQuery(params);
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

const CLAVE_BLOQUE_RE = /^g1\.([A-Za-z0-9_-]{1,64})\.(\d{4}-\d{2}-\d{2})\.([01]\d|2[0-3])$/;

export function formatClaveBloqueLegible(clave: string): string {
  const m = CLAVE_BLOQUE_RE.exec(clave);
  if (!m) return clave;
  const fecha = m[2];
  const hora = Number.parseInt(m[3], 10);
  const horaIni = `${String(hora).padStart(2, "0")}:00`;
  const horaFin = `${String((hora + 1) % 24).padStart(2, "0")}:00`;
  const fechaLegible = formatearFecha(fecha);
  return `${fechaLegible} · ${formatearRangoHoras(horaIni, horaFin)}`;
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
  return {
    fechaLabel: formatearFecha(ini),
    horarioLabel: formatearRangoHoras(ini, fin),
  };
}
