import {
  formatearFechaRelativa,
  obtenerFechaCivilLima,
  sumarDiasFechaCivil,
} from "../../../shared/format/fechaHora";
import type { ReservaGrasPropietario, ResumenFinancieroGras } from "../types/reservasGras.https";

export type FiltroFechaModo = "todas" | "hoy" | "manana" | "fecha" | "rango";
export type FiltroEstadoFinanciero = "todos" | "pagado_total" | "con_saldo" | "no_verificable";

export type FiltrosReservasPropietario = {
  modoFecha: FiltroFechaModo;
  fechaEspecifica: string;
  desde: string;
  hasta: string;
  recursoId: string;
  estadoFinanciero: FiltroEstadoFinanciero;
};

export type GrupoReservasPorFecha = {
  fechaCivil: string;
  titulo: string;
  reservas: ReservaGrasPropietario[];
};

export function clasificarEstadoFinanciero(resumen: ResumenFinancieroGras): Exclude<FiltroEstadoFinanciero, "todos"> {
  if (resumen.estado !== "verificado") return "no_verificable";
  if ((resumen.pendienteCentimos ?? 0) <= 0) return "pagado_total";
  return "con_saldo";
}

export function filtrarReservasPropietario(
  reservas: ReservaGrasPropietario[],
  filtros: FiltrosReservasPropietario,
  referencia: string | Date = new Date(),
): ReservaGrasPropietario[] {
  const hoy = obtenerFechaCivilLima(referencia);
  const manana = sumarDiasFechaCivil(hoy, 1);

  return reservas.filter((r) => {
    const fechaUso = obtenerFechaCivilLima(r.inicioUso);
    if (filtros.modoFecha === "hoy" && fechaUso !== hoy) return false;
    if (filtros.modoFecha === "manana" && fechaUso !== manana) return false;
    if (filtros.modoFecha === "fecha" && filtros.fechaEspecifica && fechaUso !== filtros.fechaEspecifica) {
      return false;
    }
    if (filtros.modoFecha === "rango") {
      if (filtros.desde && fechaUso < filtros.desde) return false;
      if (filtros.hasta && fechaUso > filtros.hasta) return false;
    }
    if (filtros.recursoId && r.recursoId !== filtros.recursoId) return false;
    if (filtros.estadoFinanciero !== "todos") {
      if (clasificarEstadoFinanciero(r.resumenFinanciero) !== filtros.estadoFinanciero) {
        return false;
      }
    }
    return true;
  });
}

export function agruparReservasPorFechaUso(
  reservas: ReservaGrasPropietario[],
  referencia: string | Date = new Date(),
): GrupoReservasPorFecha[] {
  const map = new Map<string, ReservaGrasPropietario[]>();
  for (const r of reservas) {
    const fecha = obtenerFechaCivilLima(r.inicioUso) || "sin-fecha";
    const list = map.get(fecha);
    if (list) {
      list.push(r);
    } else {
      map.set(fecha, [r]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fechaCivil, items]) => ({
      fechaCivil,
      titulo:
        fechaCivil === "sin-fecha"
          ? "Fecha por confirmar"
          : formatearFechaRelativa(fechaCivil, referencia, true),
      reservas: [...items].sort((a, b) => new Date(a.inicioUso).getTime() - new Date(b.inicioUso).getTime()),
    }));
}

export function resolverParametrosServidorReservas(
  filtros: Pick<FiltrosReservasPropietario, "modoFecha" | "fechaEspecifica" | "desde" | "hasta" | "recursoId">,
  referencia: string | Date = new Date(),
): { desde?: string; hasta?: string; recursoId?: string; rangoValido: boolean; motivoError?: string } {
  const hoy = obtenerFechaCivilLima(referencia);
  const manana = sumarDiasFechaCivil(hoy, 1);
  let desde: string | undefined;
  let hasta: string | undefined;

  if (filtros.modoFecha === "hoy") {
    desde = hoy;
    hasta = hoy;
  } else if (filtros.modoFecha === "manana") {
    desde = manana;
    hasta = manana;
  } else if (filtros.modoFecha === "fecha" && filtros.fechaEspecifica) {
    desde = filtros.fechaEspecifica;
    hasta = filtros.fechaEspecifica;
  } else if (filtros.modoFecha === "rango") {
    if (filtros.hasta && !filtros.desde) {
      return {
        recursoId: filtros.recursoId || undefined,
        rangoValido: false,
        motivoError: "Selecciona la fecha inicial (Desde) para consultar el rango.",
      };
    }
    if (filtros.desde) {
      desde = filtros.desde;
      if (filtros.hasta) {
        if (filtros.hasta < filtros.desde) {
          return {
            recursoId: filtros.recursoId || undefined,
            rangoValido: false,
            motivoError: "La fecha final no puede ser anterior a la fecha inicial.",
          };
        }
        const limite31 = sumarDiasFechaCivil(filtros.desde, 30);
        if (filtros.hasta > limite31) {
          return {
            recursoId: filtros.recursoId || undefined,
            rangoValido: false,
            motivoError: "El rango máximo permitido es de 31 días.",
          };
        }
        hasta = filtros.hasta;
      }
    }
  }

  return {
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
    ...(filtros.recursoId ? { recursoId: filtros.recursoId } : {}),
    rangoValido: true,
  };
}
