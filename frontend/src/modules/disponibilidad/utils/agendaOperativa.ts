// UX02 R3 (OBS-VP-10/11): presentación de la agenda operativa centralizada.
// Las relaciones espaciales (cancha completa y divisiones) llegan calculadas por el backend en `canchasRelacionadas`;
// aquí solo se ordenan, se proyectan al calendario y se explican. No se recalcula la compatibilidad CF01.

import type { Cf01IconKind } from "../../../shared/components/Cf01Ui";
import { formatearHora } from "../../../shared/format/fechaHora";
import { formatLimaDateLabel } from "../../../shared/utils/civilDateTime";
import type { AgendaCancha, AgendaEntrada, AgendaOrigen } from "../types/ocupaciones.https";
import { parseCivilEpochSeconds } from "./timelineLayout";

export type FiltroOrigenAgenda = "" | AgendaOrigen;

export const FILTROS_ORIGEN_AGENDA: { value: FiltroOrigenAgenda; label: string }[] = [
  { value: "", label: "Todos los tipos" },
  { value: "reserva_urbanpulse", label: "Reservas confirmadas" },
  { value: "retencion_temporal", label: "Reservas temporales en curso" },
  { value: "restriccion", label: "Restricciones operativas" },
  { value: "compromiso_externo", label: "Alquileres fuera de UrbanPulse" },
];

export const CANALES_AGENDA: Record<string, string> = {
  presencial: "Presencial",
  telefono: "Teléfono",
  whatsapp: "WhatsApp",
  otro: "Otro canal",
};

/** Canchas en orden de lectura: cada cancha completa seguida de sus divisiones; después las independientes. */
export function ordenarCanchasAgenda(canchas: AgendaCancha[]): { cancha: AgendaCancha; grupo: string | null }[] {
  const porId = new Map(canchas.map((c) => [c.recursoId, c]));
  const usadas = new Set<string>();
  const salida: { cancha: AgendaCancha; grupo: string | null }[] = [];
  const porNombre = (a: AgendaCancha, b: AgendaCancha) => a.nombre.localeCompare(b.nombre, "es");
  for (const completa of canchas.filter((c) => c.tipo === "completa").sort(porNombre)) {
    salida.push({ cancha: completa, grupo: completa.recursoId });
    usadas.add(completa.recursoId);
    const divisiones = (completa.divisiones ?? []).map((id) => porId.get(id)).filter((d): d is AgendaCancha => !!d).sort(porNombre);
    for (const division of divisiones) {
      const id = division.recursoId;
      if (!usadas.has(id)) {
        salida.push({ cancha: division, grupo: completa.recursoId });
        usadas.add(id);
      }
    }
  }
  for (const c of [...canchas].sort(porNombre)) {
    if (!usadas.has(c.recursoId)) salida.push({ cancha: c, grupo: null });
  }
  return salida;
}

export function describirEntradaAgenda(e: AgendaEntrada): { toneClass: string; icon: Cf01IconKind; label: string } {
  switch (e.origen) {
    case "reserva_urbanpulse":
      return { toneClass: "is-reserva", icon: "coverage", label: "Reserva confirmada UrbanPulse" };
    case "retencion_temporal":
      return { toneClass: "is-retencion", icon: "clock", label: "Reserva temporal en curso" };
    case "compromiso_externo":
      return {
        toneClass: "is-compromiso",
        icon: "commitment",
        label: e.canal && e.canal !== "otro" ? `Alquiler por ${CANALES_AGENDA[e.canal] ?? e.canal}` : "Alquiler fuera de UrbanPulse",
      };
    default:
      switch (e.categoria) {
        case "mantenimiento":
          return { toneClass: "is-mantenimiento", icon: "maintenance", label: "Mantenimiento" };
        case "limpieza":
          return { toneClass: "is-limpieza", icon: "cleaning", label: "Limpieza" };
        case "reparacion":
          return { toneClass: "is-reparacion", icon: "repair", label: "Reparación" };
        case "cierre_temporal":
          return { toneClass: "is-cierre", icon: "closure", label: "Cierre temporal" };
        default:
          return { toneClass: "is-otra", icon: "other", label: "Otra restricción" };
      }
  }
}

/** Etiqueta breve para el bloque del calendario; la completa va en el título, la etiqueta accesible y el detalle. */
export function etiquetaBreveEntrada(e: AgendaEntrada, relacionada: boolean): string {
  if (relacionada) return "Uso compartido";
  if (e.origen === "reserva_urbanpulse") return "Reserva confirmada";
  if (e.origen === "retencion_temporal") return "Reserva temporal";
  return describirEntradaAgenda(e).label;
}

/** «8:00 AM – 9:00 AM», con la fecha del fin cuando cruza la medianoche. */
export function rangoHorasCivil(inicio: string, fin: string): string {
  const h = (civil: string) => formatearHora(civil.slice(11, 16));
  const mismoDia = inicio.slice(0, 10) === fin.slice(0, 10);
  return mismoDia ? `${h(inicio)} – ${h(fin)}` : `${h(inicio)} – ${formatLimaDateLabel(fin)}, ${h(fin)}`;
}

export function duracionCivil(inicio: string, fin: string): string {
  const a = parseCivilEpochSeconds(inicio);
  const b = parseCivilEpochSeconds(fin);
  if (a === null || b === null || b <= a) return "";
  const minutos = Math.round((b - a) / 60);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  if (resto === 0) return horas === 1 ? "1 hora" : `${horas} horas`;
  return `${horas} h ${resto} min`;
}

export interface BloqueAgenda {
  entrada: AgendaEntrada;
  recursoId: string;
  /** Bloque derivado: la entrada pertenece a otra cancha que comparte espacio con esta. No es otra ocupación. */
  relacionada: boolean;
  topPct: number;
  heightPct: number;
  recortada: boolean;
}

/** Proyecta las entradas a las columnas visibles, con los bloques derivados por espacio compartido. */
export function proyectarAgenda(entradas: AgendaEntrada[], desde: string, hasta: string, columnas: string[]): BloqueAgenda[] {
  const ini = parseCivilEpochSeconds(desde);
  const finVentana = parseCivilEpochSeconds(hasta);
  if (ini === null || finVentana === null || finVentana <= ini) return [];
  const total = finVentana - ini;
  const visibles = new Set(columnas);
  const bloques: BloqueAgenda[] = [];
  for (const entrada of entradas) {
    const a = parseCivilEpochSeconds(entrada.periodo.inicio);
    const b = parseCivilEpochSeconds(entrada.periodo.fin);
    if (a === null || b === null) continue;
    const desdeSeg = Math.max(ini, a);
    const hastaSeg = Math.min(finVentana, b);
    if (hastaSeg <= desdeSeg) continue;
    const topPct = ((desdeSeg - ini) / total) * 100;
    const heightPct = Math.min(Math.max(((hastaSeg - desdeSeg) / total) * 100, 3.6), Math.max(3.6, 100 - topPct));
    const base = { entrada, topPct, heightPct, recortada: a < ini || b > finVentana };
    if (visibles.has(entrada.recursoId)) bloques.push({ ...base, recursoId: entrada.recursoId, relacionada: false });
    for (const otra of entrada.canchasRelacionadas) {
      if (visibles.has(otra)) bloques.push({ ...base, recursoId: otra, relacionada: true });
    }
  }
  return bloques;
}

const solapa = (e: AgendaEntrada, inicio: string, fin: string) => e.periodo.inicio < fin && e.periodo.fin > inicio;

/** Entradas que explican un rechazo `ocupacion_incompatible` sobre la cancha y el periodo indicados. */
export function entradasEnConflicto(entradas: AgendaEntrada[], recursoId: string, inicio: string, fin: string): AgendaEntrada[] {
  return entradas.filter((e) => solapa(e, inicio, fin)
    && (e.recursoId === recursoId || e.canchasRelacionadas.includes(recursoId)));
}

/**
 * Mensaje de conflicto comprensible: «No se puede registrar este mantenimiento. La cancha tiene una reserva confirmada
 * entre las 8:00 AM y las 9:00 AM. Selecciona otro horario.»
 */
export function explicarConflicto(
  accion: string,
  conflictos: AgendaEntrada[],
  recursoId: string,
  nombres: Record<string, string>,
): string {
  if (conflictos.length === 0) {
    return `No se puede registrar ${accion}: el horario coincide con una reserva u otra ocupación de esta cancha o de una cancha que comparte su espacio. Actualiza la agenda y selecciona otro horario.`;
  }
  const detalles = conflictos.slice(0, 3).map((e) => {
    const tipo = describirEntradaAgenda(e).label.toLowerCase();
    const donde = e.recursoId === recursoId ? "" : ` en ${nombres[e.recursoId] ?? "otra cancha"} (comparte espacio)`;
    const [a, b] = rangoHorasCivil(e.periodo.inicio, e.periodo.fin).split(" – ");
    return `${tipo === "reserva confirmada urbanpulse" ? "una reserva confirmada" : tipo === "reserva temporal en curso" ? "una reserva temporal en curso" : `«${describirEntradaAgenda(e).label}»`}${donde} entre las ${a} y las ${b}`;
  });
  const extra = conflictos.length > 3 ? ` y ${conflictos.length - 3} registro(s) más` : "";
  return `No se puede registrar ${accion}. La cancha tiene ${detalles.join("; ")}${extra}. Selecciona otro horario.`;
}

/**
 * OBS-VP-02: explica por qué no se puede cambiar el horario de atención. Con compromisos desde ahora, los nombra
 * (la regla vigente impide el cambio hasta que concluyan); sin ellos, el rechazo se debe a la validación técnica.
 */
export function explicarBloqueoHorario(
  futuros: { total: number; completo: boolean; proximos: AgendaEntrada[] },
  nombres: Record<string, string>,
): { motivo: "compromisos" | "validacion"; texto: string } {
  if (futuros.total === 0) {
    return {
      motivo: "validacion",
      texto: "No hay reservas ni ocupaciones pendientes, pero falta la validación técnica vigente del operador de UrbanPulse para aplicar cambios de horario en este establecimiento. Tus cambios siguen en el formulario; solicita la validación al operador y vuelve a guardar.",
    };
  }
  const p = futuros.proximos[0];
  const cantidad = futuros.completo ? String(futuros.total) : `más de ${futuros.total}`;
  const proximo = p
    ? ` El más próximo: ${describirEntradaAgenda(p).label} en ${nombres[p.recursoId] ?? "una cancha"}, ${formatLimaDateLabel(p.periodo.inicio)}, ${rangoHorasCivil(p.periodo.inicio, p.periodo.fin)}.`
    : "";
  return {
    motivo: "compromisos",
    texto: `No puedes cambiar el horario mientras haya reservas u ocupaciones desde hoy en adelante (${cantidad} ${futuros.total === 1 && futuros.completo ? "registro" : "registros"}).${proximo} Podrás cambiarlo cuando concluyan; tus cambios siguen en el formulario. Revísalos en «Agenda operativa».`,
  };
}
