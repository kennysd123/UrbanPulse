export type M04DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface M04Intervalo {
  horaApertura: string;
  horaCierre: string;
  diaSiguiente: boolean;
}

export interface M04Dia {
  diaSemana: M04DiaSemana;
  intervalos: M04Intervalo[];
}

export interface M04Edicion {
  revisionEsperada: string | null;
  vigenteDesde: string;
  dias: M04Dia[];
}

export type M04Horario =
  | {
      establecimientoId: string;
      referenciaTemporal: "America/Lima";
      revisionVigente: string | null;
      estadoHorario: "ausente";
      estadoVigenciaUltima: "sin_programacion";
      dias: M04Dia[];
    }
  | {
      establecimientoId: string;
      referenciaTemporal: "America/Lima";
      revisionVigente: string | null;
      estadoHorario: "registrado";
      estadoVigenciaUltima: "vigente" | "pendiente";
      revisionHorario: string;
      vigenteDesde: string;
      dias: M04Dia[];
    };

export interface M04HorarioEditado {
  establecimientoId: string;
  referenciaTemporal: "America/Lima";
  revisionVigente: string | null;
  estadoHorario: "registrado";
  estadoVigenciaUltima: "vigente" | "pendiente";
  revisionHorario: string;
  vigenteDesde: string;
  dias: M04Dia[];
  cambioAplicado: boolean;
}

export type M04ConflictoCode =
  | "establecimiento_retirado"
  | "modalidad_incompatible"
  | "revision_desactualizada"
  | "configuracion_ya_registrada"
  | "vigencia_invalida"
  | "solapamiento_entre_vigencias"
  | "compromisos_no_acreditados";

export interface M04Revision {
  revisionHorario: string;
  vigenteDesde: string;
}

export interface M04Extremo {
  fecha: string;
  hora: string;
}

export interface M04Bloque {
  bloqueId: string;
  inicio: M04Extremo;
  fin: M04Extremo;
}

export type M04MotivoIndeterminada =
  | "horario_ausente"
  | "sin_revision_aplicable"
  | "procedencia_no_acreditada";

export type M04Bloques =
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      estadoConfiguracion: "generada" | "cerrada";
      bloques: M04Bloque[];
      revisionesHorario: M04Revision[];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      estadoConfiguracion: "indeterminada";
      motivo: M04MotivoIndeterminada;
      bloques: M04Bloque[];
      revisionesHorario: M04Revision[];
    };

export const ISO_DAY_LABELS: ReadonlyArray<{ dia: M04DiaSemana; nombre: string; corto: string }> = [
  { dia: 1, nombre: "Lunes", corto: "Lun" },
  { dia: 2, nombre: "Martes", corto: "Mar" },
  { dia: 3, nombre: "Miércoles", corto: "Mié" },
  { dia: 4, nombre: "Jueves", corto: "Jue" },
  { dia: 5, nombre: "Viernes", corto: "Vie" },
  { dia: 6, nombre: "Sábado", corto: "Sáb" },
  { dia: 7, nombre: "Domingo", corto: "Dom" },
];

export const EXACT_HOURS_HH00: readonly string[] = Array.from(
  { length: 24 },
  (_, h) => `${String(h).padStart(2, "0")}:00`,
);

/**
 * Obtiene la fecha civil actual YYYY-MM-DD en America/Lima sin derivarla de UTC.
 */
export function limaTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Suma o resta días civiles sobre una fecha YYYY-MM-DD usando aritmética pura de calendario gregoriano.
 */
export function addCivilDaysIso(dateIso: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return dateIso;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

export function isValidIsoDate(dateIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
