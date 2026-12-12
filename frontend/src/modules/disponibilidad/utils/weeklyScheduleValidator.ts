import { formatearHora } from "../../../shared/format/fechaHora";
import {
  ISO_DAY_LABELS,
  type M04Dia,
  type M04DiaSemana,
  type M04Intervalo,
} from "../types/disponibilidad.https";

const HH00_RE = /^([01][0-9]|2[0-3]):00$/;
const MAX_INTERVALS_PER_DAY = 24;

export function createEmptyWeek(): M04Dia[] {
  return ISO_DAY_LABELS.map(({ dia }) => ({ diaSemana: dia, intervalos: [] }));
}

export function cloneWeek(dias: M04Dia[]): M04Dia[] {
  return dias.map((d) => ({
    diaSemana: d.diaSemana,
    intervalos: d.intervalos.map((it) => ({ ...it })),
  }));
}

export function copyDayToAll(dias: M04Dia[], sourceDay: M04DiaSemana): M04Dia[] {
  const source = dias.find((d) => d.diaSemana === sourceDay)?.intervalos ?? [];
  return dias.map((d) => ({
    diaSemana: d.diaSemana,
    intervalos: source.map((it) => ({ ...it })),
  }));
}

export function copyDayToWeekdays(dias: M04Dia[], sourceDay: M04DiaSemana): M04Dia[] {
  const source = dias.find((d) => d.diaSemana === sourceDay)?.intervalos ?? [];
  return dias.map((d) =>
    d.diaSemana >= 1 && d.diaSemana <= 5
      ? { diaSemana: d.diaSemana, intervalos: source.map((it) => ({ ...it })) }
      : { diaSemana: d.diaSemana, intervalos: d.intervalos.map((it) => ({ ...it })) },
  );
}

function parseHour(hh00: string): number | null {
  const m = HH00_RE.exec(hh00);
  if (!m) return null;
  return Number.parseInt(m[1], 10);
}

interface AbsoluteSegment {
  startHour: number;
  endHour: number;
  label: string;
}

export function validateWeeklySchedule(dias: M04Dia[]): string[] {
  const errors: string[] = [];
  if (dias.length !== 7) {
    errors.push("La programación semanal debe contener exactamente los 7 días ISO (lunes a domingo).");
    return errors;
  }

  const seenDays = new Set<number>();
  const byDay = new Map<M04DiaSemana, M04Intervalo[]>();
  for (const d of dias) {
    if (seenDays.has(d.diaSemana)) {
      errors.push(`Día duplicado en la semana: ${d.diaSemana}.`);
    }
    seenDays.add(d.diaSemana);
    byDay.set(d.diaSemana, d.intervalos);
  }
  for (let iso = 1 as M04DiaSemana; iso <= 7; iso = (iso + 1) as M04DiaSemana) {
    if (!seenDays.has(iso)) {
      errors.push(`Falta el día ISO ${iso} en la programación semanal.`);
    }
  }
  if (errors.length > 0) return errors;

  // Representamos cada intervalo en una línea continua semanal [0, 168) + réplica +168 para el cruce domingo->lunes
  const segments: AbsoluteSegment[] = [];

  for (const { dia, nombre } of ISO_DAY_LABELS) {
    const list = byDay.get(dia) ?? [];
    if (list.length > MAX_INTERVALS_PER_DAY) {
      errors.push(`${nombre}: supera el máximo contractual de ${MAX_INTERVALS_PER_DAY} intervalos.`);
      continue;
    }

    const dayBase = (dia - 1) * 24;
    for (let idx = 0; idx < list.length; idx++) {
      const it = list[idx];
      const openH = parseHour(it.horaApertura);
      const closeH = parseHour(it.horaCierre);
      if (openH === null || closeH === null) {
        errors.push(`${nombre} (intervalo ${idx + 1}): las horas deben tener formato exacto HH:00.`);
        continue;
      }
      if (!it.diaSiguiente) {
        if (closeH <= openH) {
          errors.push(
            `${nombre} (${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)}): la hora de cierre debe ser posterior a la apertura, o marca "+1 día" para cruce nocturno.`,
          );
          continue;
        }
      } else {
        const dur = 24 - openH + closeH;
        if (dur <= 0 || dur >= 24) {
          errors.push(
            `${nombre} (${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)} (día siguiente)): la duración del intervalo nocturno debe ser positiva e inferior a 24 horas.`,
          );
          continue;
        }
      }

      const startHour = dayBase + openH;
      const endHour = dayBase + (it.diaSiguiente ? 24 + closeH : closeH);
      const label = `${nombre} ${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)}${it.diaSiguiente ? " (día siguiente)" : ""}`;
      segments.push({ startHour, endHour, label });
      // Réplica semanal para detectar solapamiento domingo (+1 día) contra lunes
      segments.push({ startHour: startHour + 168, endHour: endHour + 168, label });
    }
  }

  if (errors.length > 0) return errors;

  segments.sort((a, b) => a.startHour - b.startHour || a.endHour - b.endHour);
  const overlapMessages = new Set<string>();
  for (let i = 0; i < segments.length - 1; i++) {
    const curr = segments[i];
    const next = segments[i + 1];
    // Adyacencia (curr.endHour === next.startHour) es válida; solo endHour > startHour es solapamiento
    if (curr.endHour > next.startHour) {
      overlapMessages.add(`Solapamiento horario entre ${curr.label} y ${next.label}.`);
    }
  }

  return [...errors, ...overlapMessages];
}

export function summarizeWeekLines(dias: M04Dia[]): string[] {
  return ISO_DAY_LABELS.map(({ dia, nombre }) => {
    const found = dias.find((d) => d.diaSemana === dia);
    if (!found || found.intervalos.length === 0) return `${nombre}: cerrado`;
    const txt = found.intervalos
      .map((it) => `${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)}${it.diaSiguiente ? " (día siguiente)" : ""}`)
      .join(", ");
    return `${nombre}: ${txt}`;
  });
}
