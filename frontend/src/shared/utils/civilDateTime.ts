const CIVIL_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)$/;

export function splitCivilDateTime(value: string): { date: string; time: string } {
  const trimmed = value.trim();
  const match = CIVIL_PREFIX_RE.exec(trimmed);
  if (!match) return { date: "", time: "" };
  const time = match[2].length === 5 ? `${match[2]}:00` : match[2];
  return { date: match[1], time };
}

export function normalizeCivilTime(time: string): string {
  const trimmed = time.trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return "";
}

export function joinCivilDateTime(date: string, time: string): string {
  const d = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const t = normalizeCivilTime(time || "00:00:00");
  if (!t) return "";
  return `${d}T${t}`;
}

export function formatLimaHuman(isoOrCivil: string): string {
  const trimmed = isoOrCivil.trim();
  if (!trimmed) return "";
  // Civil ISO without offset: interpret as America/Lima (-05:00)
  const target = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}-05:00`
    : trimmed;
  const parsed = new Date(target);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const dateStr = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
  const timeStr = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(parsed);
  return `${dateStr} · ${timeStr}`;
}

export function formatLimaDateLabel(civilIso: string): string {
  const { date } = splitCivilDateTime(civilIso);
  if (!date) return civilIso;
  const parsed = new Date(`${date}T12:00:00-05:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function isFutureTimestamp(isoOrCivil: string, nowMs = Date.now()): boolean {
  const trimmed = isoOrCivil.trim();
  if (!trimmed) return false;
  const target = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}-05:00`
    : trimmed;
  const parsed = new Date(target);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() > nowMs;
}
