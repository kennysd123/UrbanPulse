const LIMA_TZ = "America/Lima";
const CIVIL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CIVIL_DATETIME_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const TIME_ONLY_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

function capitalize(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Convierte una fecha civil (`YYYY-MM-DD`), fecha-hora civil (`YYYY-MM-DDTHH:mm(:ss)?`)
 * o timestamp ISO con zona horaria en un `Date` seguro para formateo en `America/Lima`.
 * Evita interpretar `YYYY-MM-DD` como medianoche UTC (que retrocedería al día anterior en Lima).
 */
export function parseFechaLima(valor: string | Date): Date | null {
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : valor;
  }
  const trimmed = valor.trim();
  if (!trimmed) return null;

  const dateMatch = CIVIL_DATE_RE.exec(trimmed);
  if (dateMatch) {
    const parsed = new Date(`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}T12:00:00-05:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const dtMatch = CIVIL_DATETIME_RE.exec(trimmed);
  if (dtMatch) {
    const [, datePart, hh, mm, ss = "00"] = dtMatch;
    if (hh === "24" && mm === "00" && ss === "00") {
      const base = new Date(`${datePart}T00:00:00-05:00`);
      if (Number.isNaN(base.getTime())) return null;
      return new Date(base.getTime() + 24 * 60 * 60 * 1000);
    }
    const parsed = new Date(`${datePart}T${hh}:${mm}:${ss}-05:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Devuelve la fecha civil `YYYY-MM-DD` en zona `America/Lima`.
 */
export function obtenerFechaCivilLima(valor: string | Date): string {
  if (typeof valor === "string") {
    const trimmed = valor.trim();
    const dateMatch = CIVIL_DATE_RE.exec(trimmed);
    if (dateMatch) return trimmed;
  }
  const parsed = parseFechaLima(valor);
  if (!parsed) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LIMA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Suma o resta días calendario a una fecha civil `YYYY-MM-DD`.
 */
export function sumarDiasFechaCivil(fechaCivil: string, dias: number): string {
  const parsed = parseFechaLima(fechaCivil);
  if (!parsed) return fechaCivil;
  const shifted = new Date(parsed.getTime() + dias * 24 * 60 * 60 * 1000);
  return obtenerFechaCivilLima(shifted);
}

/**
 * Formato largo legible: «Miércoles, 9 de diciembre de 2026».
 */
export function formatearFechaLarga(valor: string | Date): string {
  const parsed = parseFechaLima(valor);
  if (!parsed) return typeof valor === "string" ? valor : "";
  const formatted = new Intl.DateTimeFormat("es-PE", {
    timeZone: LIMA_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
  return capitalize(formatted);
}

/**
 * Formato estándar legible: «9 de diciembre de 2026».
 */
export function formatearFecha(valor: string | Date): string {
  const parsed = parseFechaLima(valor);
  if (!parsed) return typeof valor === "string" ? valor : "";
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: LIMA_TZ,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

/**
 * Formato corto sin año: «9 de diciembre».
 */
export function formatearFechaCorta(valor: string | Date): string {
  const parsed = parseFechaLima(valor);
  if (!parsed) return typeof valor === "string" ? valor : "";
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: LIMA_TZ,
    day: "numeric",
    month: "long",
  }).format(parsed);
}

/**
 * Formato relativo para encabezados de agenda y listas:
 * «Hoy, 9 de diciembre», «Mañana, 10 de diciembre» o «Viernes, 11 de diciembre».
 * Cuando el año difiere de la fecha de referencia, incluye el año.
 */
export function formatearFechaRelativa(
  valor: string | Date,
  referencia: string | Date = new Date(),
  incluirDiaEnHoyManana = true,
): string {
  const fechaObjetivo = obtenerFechaCivilLima(valor);
  const fechaHoy = obtenerFechaCivilLima(referencia);
  if (!fechaObjetivo || !fechaHoy) return formatearFechaLarga(valor);

  const fechaManana = sumarDiasFechaCivil(fechaHoy, 1);
  if (fechaObjetivo === fechaHoy) {
    return incluirDiaEnHoyManana ? `Hoy, ${formatearFechaCorta(fechaObjetivo)}` : "Hoy";
  }
  if (fechaObjetivo === fechaManana) {
    return incluirDiaEnHoyManana ? `Mañana, ${formatearFechaCorta(fechaObjetivo)}` : "Mañana";
  }

  const parsed = parseFechaLima(fechaObjetivo);
  if (!parsed) return fechaObjetivo;
  const mismoAnio = fechaObjetivo.slice(0, 4) === fechaHoy.slice(0, 4);
  const formatted = new Intl.DateTimeFormat("es-PE", {
    timeZone: LIMA_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(mismoAnio ? {} : { year: "numeric" }),
  }).format(parsed);
  return capitalize(formatted);
}

function formatHourMinute12(hour24: number, minute: number): string {
  const normalizedHour = ((hour24 % 24) + 24) % 24;
  const period = normalizedHour >= 12 ? "PM" : "AM";
  const hour12 = normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  const mm = String(minute).padStart(2, "0");
  return `${hour12}:${mm} ${period}`;
}

/**
 * Formatea una hora (`HH:mm`, `HH:mm:ss`, fecha-hora civil o ISO) en formato 12h sin segundos:
 * `06:00` → `6:00 AM`, `12:00` → `12:00 PM`, `18:00` → `6:00 PM`, `00:00` / `24:00` → `12:00 AM`.
 */
export function formatearHora(valor: string | Date): string {
  if (typeof valor === "string") {
    const trimmed = valor.trim();
    const timeMatch = TIME_ONLY_RE.exec(trimmed);
    if (timeMatch) {
      const hh = Number(timeMatch[1]);
      const mm = Number(timeMatch[2]);
      if (hh === 24 && mm === 0) return "12:00 AM";
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return formatHourMinute12(hh, mm);
      }
      return trimmed;
    }
    const dtMatch = CIVIL_DATETIME_RE.exec(trimmed);
    if (dtMatch) {
      const hh = Number(dtMatch[2]);
      const mm = Number(dtMatch[3]);
      if (hh === 24 && mm === 0) return "12:00 AM";
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return formatHourMinute12(hh, mm);
      }
    }
  }

  const parsed = parseFechaLima(valor);
  if (!parsed) return typeof valor === "string" ? valor : "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LIMA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(parsed);
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return formatHourMinute12(hh, mm);
}

/**
 * Formatea un rango horario en 12h: `6:00 PM – 8:00 PM`.
 * Si el rango cruza medianoche hacia un horario posterior a 12:00 AM del día siguiente,
 * indica la fecha de fin para evitar ambigüedad.
 */
export function formatearRangoHoras(inicio: string | Date, fin: string | Date): string {
  const startLabel = formatearHora(inicio);
  const endLabel = formatearHora(fin);
  if (!startLabel && !endLabel) return "";
  if (!endLabel) return startLabel;
  if (!startLabel) return endLabel;

  // Detectar cruce real de medianoche o fin 24:00.
  const finEs2400 = typeof fin === "string" && /^(?:.*T)?24:00(?::00)?$/.test(fin.trim());
  const startDate = typeof inicio === "string" && TIME_ONLY_RE.test(inicio.trim()) ? "" : obtenerFechaCivilLima(inicio);
  const endDate = typeof fin === "string" && TIME_ONLY_RE.test(fin.trim()) ? "" : obtenerFechaCivilLima(fin);

  if (startDate && endDate && endDate > startDate) {
    return `${startLabel} – ${endLabel} (${formatearFechaCorta(endDate)})`;
  }
  if (finEs2400) {
    if (startDate) {
      return `${startLabel} – ${endLabel} (${formatearFechaCorta(sumarDiasFechaCivil(startDate, 1))})`;
    }
    return `${startLabel} – ${endLabel} (día siguiente)`;
  }

  return `${startLabel} – ${endLabel}`;
}

/**
 * Formatea fecha y hora completas de manera legible: «Miércoles, 9 de diciembre de 2026 · 6:00 PM».
 */
export function formatearFechaHora(valor: string | Date): string {
  const fecha = formatearFecha(valor);
  const hora = formatearHora(valor);
  if (!fecha) return hora;
  if (!hora) return fecha;
  return `${fecha} · ${hora}`;
}
