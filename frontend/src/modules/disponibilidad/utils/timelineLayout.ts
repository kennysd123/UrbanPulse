import type { Cf01IconKind } from "../../../shared/components/Cf01Ui";
import type { CF01OcupacionHistorica } from "../types/ocupaciones.https";

export interface TimelineTick {
  label: string;
  pct: number;
}

export interface TimelineBlock {
  ocupacion: CF01OcupacionHistorica;
  topPct: number;
  heightPct: number;
  clippedStart: boolean;
  clippedEnd: boolean;
  crossesMidnight: boolean;
  toneClass: string;
  icon: Cf01IconKind;
  categoryLabel: string;
}

const CIVIL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;

export function parseCivilEpochSeconds(iso: string): number | null {
  const match = CIVIL_RE.exec(iso.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm, ss] = match;
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
  return Math.floor(ms / 1000);
}

export function describeOccupationVisual(o: CF01OcupacionHistorica): {
  toneClass: string;
  icon: Cf01IconKind;
  categoryLabel: string;
} {
  if (o.tipo === "compromiso_externo") {
    return {
      toneClass: "is-compromiso",
      icon: "commitment",
      categoryLabel: "Alquiler fuera de UrbanPulse",
    };
  }
  switch (o.categoria) {
    case "mantenimiento":
      return { toneClass: "is-mantenimiento", icon: "maintenance", categoryLabel: "Mantenimiento" };
    case "limpieza":
      return { toneClass: "is-limpieza", icon: "cleaning", categoryLabel: "Limpieza" };
    case "reparacion":
      return { toneClass: "is-reparacion", icon: "repair", categoryLabel: "Reparación" };
    case "cierre_temporal":
      return { toneClass: "is-cierre", icon: "closure", categoryLabel: "Cierre temporal" };
    default:
      return { toneClass: "is-otra", icon: "other", categoryLabel: "Otra restricción" };
  }
}

export function buildTimelineTicks(windowStartIso: string, windowEndIso: string): TimelineTick[] {
  const startSec = parseCivilEpochSeconds(windowStartIso);
  const endSec = parseCivilEpochSeconds(windowEndIso);
  if (startSec === null || endSec === null || endSec <= startSec) return [];

  const totalSec = endSec - startSec;
  const totalHours = totalSec / 3600;
  const stepHours = totalHours <= 14 ? 1 : totalHours <= 30 ? 2 : totalHours <= 72 ? 6 : 24;
  const stepSec = stepHours * 3600;

  const ticks: TimelineTick[] = [];
  const firstTickSec = Math.ceil(startSec / stepSec) * stepSec;
  for (let t = firstTickSec; t <= endSec; t += stepSec) {
    const dt = new Date(t * 1000);
    const hh = String(dt.getUTCHours()).padStart(2, "0");
    const mm = String(dt.getUTCMinutes()).padStart(2, "0");
    const label = stepHours >= 24
      ? `${String(dt.getUTCDate()).padStart(2, "0")}/${String(dt.getUTCMonth() + 1).padStart(2, "0")} ${hh}:${mm}`
      : `${hh}:${mm}`;
    ticks.push({
      label,
      pct: ((t - startSec) / totalSec) * 100,
    });
  }
  return ticks;
}

export function projectOccupationsToTimeline(
  items: CF01OcupacionHistorica[],
  windowStartIso: string,
  windowEndIso: string,
): TimelineBlock[] {
  const winStart = parseCivilEpochSeconds(windowStartIso);
  const winEnd = parseCivilEpochSeconds(windowEndIso);
  if (winStart === null || winEnd === null || winEnd <= winStart) return [];

  const totalSec = winEnd - winStart;
  const blocks: TimelineBlock[] = [];

  for (const o of items) {
    const occStart = parseCivilEpochSeconds(o.periodo.inicio);
    const occEnd = parseCivilEpochSeconds(o.periodo.fin);
    if (occStart === null || occEnd === null) continue;

    const clippedStartSec = Math.max(winStart, occStart);
    const clippedEndSec = Math.min(winEnd, occEnd);
    if (clippedEndSec <= clippedStartSec) continue;

    const topPct = ((clippedStartSec - winStart) / totalSec) * 100;
    const rawHeightPct = ((clippedEndSec - clippedStartSec) / totalSec) * 100;
    const heightPct = Math.min(Math.max(rawHeightPct, 3.6), Math.max(3.6, 100 - topPct));
    const visual = describeOccupationVisual(o);

    blocks.push({
      ocupacion: o,
      topPct,
      heightPct,
      clippedStart: occStart < winStart,
      clippedEnd: occEnd > winEnd,
      crossesMidnight: o.periodo.inicio.slice(0, 10) !== o.periodo.fin.slice(0, 10),
      ...visual,
    });
  }

  return blocks;
}
