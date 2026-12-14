import { formatearHora } from "../../../shared/format/fechaHora";

export type Ux03DiaSemanaIso = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Ux03IntervaloHorario {
  horaApertura: string;
  horaCierre: string;
  diaSiguiente: boolean;
}

export interface Ux03DiaHorario {
  diaSemana: Ux03DiaSemanaIso;
  intervalos: Ux03IntervaloHorario[];
}

export interface Ux03AtencionActual {
  evaluadaEn: string;
  dias: Ux03DiaHorario[] | null;
}

export const UX03_DIAS_SEMANA: ReadonlyArray<{
  dia: Ux03DiaSemanaIso;
  nombre: string;
  corto: string;
  esLaborable: boolean;
}> = [
  { dia: 1, nombre: "Lunes", corto: "Lun", esLaborable: true },
  { dia: 2, nombre: "Martes", corto: "Mar", esLaborable: true },
  { dia: 3, nombre: "Miércoles", corto: "Mié", esLaborable: true },
  { dia: 4, nombre: "Jueves", corto: "Jue", esLaborable: true },
  { dia: 5, nombre: "Viernes", corto: "Vie", esLaborable: true },
  { dia: 6, nombre: "Sábado", corto: "Sáb", esLaborable: false },
  { dia: 7, nombre: "Domingo", corto: "Dom", esLaborable: false },
];

export const UX03_HORAS_EXACTAS: readonly string[] = Array.from(
  { length: 24 },
  (_, h) => `${String(h).padStart(2, "0")}:00`,
);

const HH00_RE = /^([01][0-9]|2[0-3]):00$/;
const HHMM_RE = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

export function crearSemanaVaciaUx03(): Ux03DiaHorario[] {
  return UX03_DIAS_SEMANA.map(({ dia }) => ({ diaSemana: dia, intervalos: [] }));
}

export function crearSemanaPredeterminadaUx03(): Ux03DiaHorario[] {
  return UX03_DIAS_SEMANA.map(({ dia }) => ({
    diaSemana: dia,
    intervalos: [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }],
  }));
}

export function clonarSemanaUx03(dias: readonly Ux03DiaHorario[]): Ux03DiaHorario[] {
  return UX03_DIAS_SEMANA.map(({ dia }) => {
    const found = dias.find((d) => d.diaSemana === dia);
    return {
      diaSemana: dia,
      intervalos: found ? found.intervalos.map((it) => ({ ...it })) : [],
    };
  });
}

export function aplicarHorarioADias(
  dias: readonly Ux03DiaHorario[],
  intervalosOrigen: readonly Ux03IntervaloHorario[],
  predicado: (dia: Ux03DiaSemanaIso) => boolean,
): Ux03DiaHorario[] {
  return clonarSemanaUx03(dias).map((d) =>
    predicado(d.diaSemana)
      ? { diaSemana: d.diaSemana, intervalos: intervalosOrigen.map((it) => ({ ...it })) }
      : d,
  );
}

export function aplicarADiasLaborablesUx03(
  dias: readonly Ux03DiaHorario[],
  diaFuente: Ux03DiaSemanaIso = 1,
): Ux03DiaHorario[] {
  const fuente = dias.find((d) => d.diaSemana === diaFuente)?.intervalos ?? [];
  return aplicarHorarioADias(dias, fuente, (d) => d >= 1 && d <= 5);
}

export function aplicarAFinDeSemanaUx03(
  dias: readonly Ux03DiaHorario[],
  diaFuente: Ux03DiaSemanaIso = 6,
): Ux03DiaHorario[] {
  const fuente = dias.find((d) => d.diaSemana === diaFuente)?.intervalos ?? [];
  return aplicarHorarioADias(dias, fuente, (d) => d === 6 || d === 7);
}

/**
 * Representa atención continua (24 horas) en un día mediante dos tramos adyacentes válidos (< 24 h cada uno),
 * sin utilizar jamás `00:00`–`00:00` que el contrato prohíbe.
 */
export function intervalosAtencionContinua24h(): Ux03IntervaloHorario[] {
  return [
    { horaApertura: "00:00", horaCierre: "12:00", diaSiguiente: false },
    { horaApertura: "12:00", horaCierre: "00:00", diaSiguiente: true },
  ];
}

export function esDiaAtencionContinua24h(intervalos: readonly Ux03IntervaloHorario[]): boolean {
  if (intervalos.length !== 2) return false;
  const [a, b] = intervalos;
  return (
    a.horaApertura === "00:00" &&
    !a.diaSiguiente &&
    b.horaApertura === a.horaCierre &&
    b.horaCierre === "00:00" &&
    b.diaSiguiente
  );
}

export function formatearIntervaloLegibleUx03(it: Ux03IntervaloHorario): string {
  const inicio = formatearHora(it.horaApertura);
  const fin = formatearHora(it.horaCierre);
  return it.diaSiguiente ? `${inicio} – ${fin} del día siguiente` : `${inicio} – ${fin}`;
}

export function formatearLineaDiaUx03(diaObj: Ux03DiaHorario): string {
  const nombre = UX03_DIAS_SEMANA.find((d) => d.dia === diaObj.diaSemana)?.nombre;
  if (!nombre) return "Horario no informado";
  if (diaObj.intervalos.length === 0) return `${nombre} · Cerrado`;
  if (esDiaAtencionContinua24h(diaObj.intervalos)) {
    return `${nombre} · Atención continua (24 horas)`;
  }
  return `${nombre} · ${diaObj.intervalos.map(formatearIntervaloLegibleUx03).join(", ")}`;
}

export function validarSemanaUx03(dias: readonly Ux03DiaHorario[]): string[] {
  const errores: string[] = [];
  if (dias.length !== 7) {
    errores.push("El horario semanal debe incluir los 7 días de lunes a domingo.");
    return errores;
  }

  const vistos = new Set<number>();
  const porDia = new Map<Ux03DiaSemanaIso, Ux03IntervaloHorario[]>();
  for (const d of dias) {
    if (vistos.has(d.diaSemana)) {
      errores.push("Hay días repetidos en la configuración semanal.");
    }
    vistos.add(d.diaSemana);
    porDia.set(d.diaSemana, d.intervalos);
  }
  for (const { dia, nombre } of UX03_DIAS_SEMANA) {
    if (!vistos.has(dia)) errores.push(`Falta configurar ${nombre}.`);
  }
  if (errores.length > 0) return errores;

  const tramos: Array<{ inicio: number; fin: number; etiqueta: string }> = [];

  for (const { dia, nombre } of UX03_DIAS_SEMANA) {
    const lista = porDia.get(dia) ?? [];
    if (lista.length > 24) {
      errores.push(`${nombre}: supera el límite permitido de tramos por día.`);
      continue;
    }
    const baseHoras = (dia - 1) * 24;
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i];
      const mIni = HH00_RE.exec(it.horaApertura);
      const mFin = HH00_RE.exec(it.horaCierre);
      if (!mIni || !mFin) {
        errores.push(`${nombre}: selecciona horas en punto válidas.`);
        continue;
      }
      const hIni = Number.parseInt(mIni[1], 10);
      const hFin = Number.parseInt(mFin[1], 10);
      if (!it.diaSiguiente) {
        if (hFin <= hIni) {
          errores.push(
            `${nombre} (${formatearHora(it.horaApertura)} – ${formatearHora(it.horaCierre)}): la hora de cierre debe ser posterior a la apertura o marcar que termina al día siguiente.`,
          );
          continue;
        }
      } else {
        const duracion = 24 - hIni + hFin;
        if (duracion <= 0 || duracion >= 24) {
          errores.push(
            `${nombre}: un tramo que cruza medianoche debe durar menos de 24 horas (para 24 horas usa la opción de atención continua).`,
          );
          continue;
        }
      }
      const start = baseHoras + hIni;
      const end = baseHoras + (it.diaSiguiente ? 24 + hFin : hFin);
      const etiqueta = `${nombre} (${formatearIntervaloLegibleUx03(it)})`;
      tramos.push({ inicio: start, fin: end, etiqueta });
      tramos.push({ inicio: start + 168, fin: end + 168, etiqueta });
    }
  }

  if (errores.length > 0) return errores;

  tramos.sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
  const solapes = new Set<string>();
  for (let i = 0; i < tramos.length - 1; i++) {
    if (tramos[i].fin > tramos[i + 1].inicio) {
      solapes.add(`Se cruzan los horarios de ${tramos[i].etiqueta} y ${tramos[i + 1].etiqueta}.`);
    }
  }
  return [...errores, ...solapes];
}

function parseMinutes(hhmm: string): number | null {
  const m = HHMM_RE.exec(hhmm.trim());
  if (!m) return null;
  return Number.parseInt(m[1], 10) * 60 + Number.parseInt(m[2], 10);
}

function formatMinOfDay12h(minuteOfDay: number): string {
  const norm = ((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hh = String(Math.floor(norm / 60)).padStart(2, "0");
  const mm = String(norm % 60).padStart(2, "0");
  return formatearHora(`${hh}:${mm}`);
}

/**
 * Extrae día ISO (1=Lunes..7=Domingo), minutos desde medianoche y fecha civil `YYYY-MM-DD`
 * en zona horaria `America/Lima` para un instante dado.
 */
export function obtenerPartesLima(instante: Date): {
  fechaCivil: string;
  diaSemana: Ux03DiaSemanaIso;
  minutosDelDia: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(instante);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const wdMap: Record<string, Ux03DiaSemanaIso> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const diaSemana = wdMap[get("weekday")] ?? 1;
  const rawHour = Number.parseInt(get("hour") || "0", 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(get("minute") || "0", 10);
  return {
    fechaCivil: `${get("year")}-${get("month")}-${get("day")}`,
    diaSemana,
    minutosDelDia: hour * 60 + minute,
  };
}

export interface ResultadoAperturaLima {
  estado: "abierto" | "cerrado" | "no_informado";
  etiquetaPrincipal: "Abierto ahora" | "Cerrado ahora" | "Horario no informado";
  detalle: string | null;
  avisoProgramado: "Según horario" | null;
  fechaCivilLima: string;
}

/**
 * Evalúa «Abierto ahora / Cerrado ahora / Horario no informado» en `America/Lima` conforme a R1.1:
 * - `atencionActual === null/undefined` o `atencionActual.dias === null` -> `Horario no informado` (nunca deduce cierre de una lista vacía sin estructura semanal de 7 días).
 * - 7 días válidos con `intervalos: []` -> cierre explícito (`Cerrado ahora` · `Cerrado hoy`).
 * - Fusiona tramos adyacentes (incluida continuidad a medianoche y atención 24/7) y considera el arrastre de la víspera.
 * - Señala siempre «Según horario» cuando existe semana estructurada, sin afirmar atención presencial garantizada ni disponibilidad de reservas.
 */
export function evaluarEstadoAperturaLima(
  atencionActual: Ux03AtencionActual | null | undefined,
  instanteEvaluacion: Date,
): ResultadoAperturaLima {
  const { fechaCivil, diaSemana, minutosDelDia } = obtenerPartesLima(instanteEvaluacion);

  if (!atencionActual || atencionActual.dias === null || !Array.isArray(atencionActual.dias)) {
    return {
      estado: "no_informado",
      etiquetaPrincipal: "Horario no informado",
      detalle: null,
      avisoProgramado: null,
      fechaCivilLima: fechaCivil,
    };
  }

  // Verificar que estén presentes los 7 días ISO 1..7; una lista vacía `[]` NO es cierre válido.
  const diasMap = new Map<Ux03DiaSemanaIso, Ux03IntervaloHorario[]>();
  for (const d of atencionActual.dias) {
    if (d && d.diaSemana >= 1 && d.diaSemana <= 7 && Array.isArray(d.intervalos)) {
      diasMap.set(d.diaSemana, d.intervalos);
    }
  }
  if (diasMap.size !== 7) {
    return {
      estado: "no_informado",
      etiquetaPrincipal: "Horario no informado",
      detalle: null,
      avisoProgramado: null,
      fechaCivilLima: fechaCivil,
    };
  }

  // Construir segmentos en una línea de 3 semanas [-10080, 20160) para cubrir arrastre domingo->lunes y siguiente apertura
  const rawSegments: Array<{ start: number; end: number }> = [];
  for (const offsetWeek of [-MINUTES_PER_WEEK, 0, MINUTES_PER_WEEK]) {
    for (let iso = 1 as Ux03DiaSemanaIso; iso <= 7; iso = (iso + 1) as Ux03DiaSemanaIso) {
      const list = diasMap.get(iso) ?? [];
      const dayStart = offsetWeek + (iso - 1) * MINUTES_PER_DAY;
      for (const it of list) {
        const openM = parseMinutes(it.horaApertura);
        const closeM = parseMinutes(it.horaCierre);
        if (openM === null || closeM === null) continue;
        const start = dayStart + openM;
        const end = dayStart + (it.diaSiguiente ? MINUTES_PER_DAY + closeM : closeM);
        if (end > start) {
          rawSegments.push({ start, end });
        }
      }
    }
  }

  if (rawSegments.length === 0) {
    return {
      estado: "cerrado",
      etiquetaPrincipal: "Cerrado ahora",
      detalle: "Cerrado hoy",
      avisoProgramado: "Según horario",
      fechaCivilLima: fechaCivil,
    };
  }

  rawSegments.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Array<{ start: number; end: number }> = [];
  for (const seg of rawSegments) {
    const last = merged[merged.length - 1];
    if (last && seg.start <= last.end) {
      last.end = Math.max(last.end, seg.end);
    } else {
      merged.push({ ...seg });
    }
  }

  const nowWeekMin = (diaSemana - 1) * MINUTES_PER_DAY + minutosDelDia;
  const todayStartMin = (diaSemana - 1) * MINUTES_PER_DAY;
  const todayEndMin = todayStartMin + MINUTES_PER_DAY;

  const activeSeg = merged.find((s) => s.start <= nowWeekMin && nowWeekMin < s.end);
  if (activeSeg) {
    const spanMinutes = activeSeg.end - activeSeg.start;
    if (spanMinutes >= MINUTES_PER_WEEK) {
      return {
        estado: "abierto",
        etiquetaPrincipal: "Abierto ahora",
        detalle: "Atención continua",
        avisoProgramado: "Según horario",
        fechaCivilLima: fechaCivil,
      };
    }
    const closeFormatted = formatMinOfDay12h(activeSeg.end);
    const closesAfterToday = activeSeg.end > todayEndMin;
    const detalle = closesAfterToday
      ? `Cierra a las ${closeFormatted} del día siguiente`
      : `Cierra a las ${closeFormatted}`;
    return {
      estado: "abierto",
      etiquetaPrincipal: "Abierto ahora",
      detalle,
      avisoProgramado: "Según horario",
      fechaCivilLima: fechaCivil,
    };
  }

  // Está cerrado en este minuto: comprobar si abre más tarde hoy mismo
  const nextToday = merged.find((s) => s.start > nowWeekMin && s.start < todayEndMin);
  if (nextToday) {
    return {
      estado: "cerrado",
      etiquetaPrincipal: "Cerrado ahora",
      detalle: `Abre a las ${formatMinOfDay12h(nextToday.start)}`,
      avisoProgramado: "Según horario",
      fechaCivilLima: fechaCivil,
    };
  }

  // No abre más durante el resto del día civil actual en Lima
  return {
    estado: "cerrado",
    etiquetaPrincipal: "Cerrado ahora",
    detalle: "Cerrado hoy",
    avisoProgramado: "Según horario",
    fechaCivilLima: fechaCivil,
  };
}
