export interface AgendaGrasExtremo {
  fecha: string;
  hora: string;
}

export type AgendaEstadoDisponibilidad =
  | "libre"
  | "reservado"
  | "bloqueado"
  | "impedido"
  | "indeterminado";

export type AgendaEstadoConfiguracion = "generada" | "cerrada" | "indeterminada";

export type AgendaMotivoConfiguracion =
  | "horario_ausente"
  | "sin_revision_aplicable"
  | "procedencia_no_acreditada";

export interface AgendaGrasBloque {
  bloqueId: string;
  inicio: AgendaGrasExtremo;
  fin: AgendaGrasExtremo;
  estadoDisponibilidad: AgendaEstadoDisponibilidad;
}

export type AgendaGrasRespuesta =
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "generada";
      bloques: AgendaGrasBloque[];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "cerrada";
      bloques: [];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "indeterminada";
      motivoConfiguracion: AgendaMotivoConfiguracion;
      bloques: [];
    };

export const ESTADO_DISPONIBILIDAD_META: Record<
  AgendaEstadoDisponibilidad,
  { label: string; bg: string; color: string; icon: string }
> = {
  libre: { label: "Libre", bg: "#DCFCE7", color: "#166534", icon: "✓" },
  reservado: { label: "Reservado", bg: "#FEE2E2", color: "#991B1B", icon: "▦" },
  bloqueado: { label: "Bloqueado", bg: "#E2E8F0", color: "#475569", icon: "🔒" },
  impedido: { label: "No disponible", bg: "#FECDD3", color: "#9F1239", icon: "⊘" },
  indeterminado: { label: "Por verificar", bg: "#FEF3C7", color: "#92400E", icon: "?" },
};

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HH00_RE = /^([01][0-9]|2[0-3]):00$/;
const BLOQUE_ID_RE = /^g1\.[A-Za-z0-9_-]{1,64}\.\d{4}-\d{2}-\d{2}\.(?:[01][0-9]|2[0-3])$/;
const VALID_ESTADOS_DISP = new Set<AgendaEstadoDisponibilidad>([
  "libre",
  "reservado",
  "bloqueado",
  "impedido",
  "indeterminado",
]);
const VALID_MOTIVOS = new Set<AgendaMotivoConfiguracion>([
  "horario_ausente",
  "sin_revision_aplicable",
  "procedencia_no_acreditada",
]);

export function isValidResourceId(id: string): boolean {
  return ID_RE.test(id);
}

/** Valida fecha civil gregoriana real (incluyendo años bisiestos). */
export function isValidGregorianDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const year = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  const day = Number.parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/** Fecha civil actual en America/Lima sin usar toISOString().slice(0,10). */
export function limaTodayIso(nowMs: number = Date.now()): string {
  return new Date(nowMs).toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

export function addCivilDaysIso(isoDate: string, deltaDays: number): string {
  if (!isValidGregorianDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yyyy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatCivilDateLong(isoDate: string): string {
  if (!isValidGregorianDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatConsultadaEnLima(isoUtc: string): string {
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) return isoUtc;
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(ms));
}

function toCivilEpochHours(ext: AgendaGrasExtremo): number | null {
  if (!isValidGregorianDate(ext.fecha)) return null;
  const m = HH00_RE.exec(ext.hora);
  if (!m) return null;
  const [y, mo, d] = ext.fecha.split("-").map((n) => Number.parseInt(n, 10));
  const h = Number.parseInt(m[1], 10);
  return Math.floor(Date.UTC(y, mo - 1, d, h, 0, 0) / 3_600_000);
}

function hasOnlyKeys(obj: Record<string, unknown>, allowed: readonly string[]): boolean {
  const keys = Object.keys(obj);
  return keys.every((k) => allowed.includes(k));
}

export class AgendaDtoInvalidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgendaDtoInvalidoError";
  }
}

/** Valida estrictamente el DTO OpenAPI y sus invariantes normativas (OBS-M04-R2-F10). */
export function parseAgendaGrasRespuesta(
  raw: unknown,
  expectedRecursoId: string,
  expectedFecha: string,
  expectedEstablecimientoId?: string,
): AgendaGrasRespuesta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new AgendaDtoInvalidoError("La respuesta de agenda no es un objeto válido.");
  }
  const obj = raw as Record<string, unknown>;
  const {
    establecimientoId,
    recursoId,
    fecha,
    referenciaTemporal,
    consultadaEn,
    estadoConfiguracion,
    motivoConfiguracion,
    bloques,
  } = obj;

  if (typeof establecimientoId !== "string" || !ID_RE.test(establecimientoId)) {
    throw new AgendaDtoInvalidoError("Identificador de establecimiento inválido en agenda.");
  }
  if (expectedEstablecimientoId && establecimientoId !== expectedEstablecimientoId) {
    throw new AgendaDtoInvalidoError("La agenda no corresponde al establecimiento solicitado.");
  }
  if (typeof recursoId !== "string" || recursoId !== expectedRecursoId) {
    throw new AgendaDtoInvalidoError("La agenda no corresponde a la cancha seleccionada.");
  }
  if (typeof fecha !== "string" || fecha !== expectedFecha || !isValidGregorianDate(fecha)) {
    throw new AgendaDtoInvalidoError("La fecha de la agenda no coincide con la consulta.");
  }
  if (referenciaTemporal !== "America/Lima") {
    throw new AgendaDtoInvalidoError("Referencia temporal inesperada en agenda.");
  }
  if (typeof consultadaEn !== "string" || !consultadaEn.endsWith("Z") || !Number.isFinite(Date.parse(consultadaEn))) {
    throw new AgendaDtoInvalidoError("Marca temporal consultadaEn inválida.");
  }
  if (!Array.isArray(bloques)) {
    throw new AgendaDtoInvalidoError("La lista de bloques no es válida.");
  }

  if (estadoConfiguracion === "cerrada") {
    if (!hasOnlyKeys(obj, ["establecimientoId", "recursoId", "fecha", "referenciaTemporal", "consultadaEn", "estadoConfiguracion", "bloques"])) {
      throw new AgendaDtoInvalidoError("Campos inesperados en agenda cerrada.");
    }
    if (bloques.length !== 0) {
      throw new AgendaDtoInvalidoError("Una jornada cerrada no debe contener bloques.");
    }
    return {
      establecimientoId,
      recursoId,
      fecha,
      referenciaTemporal: "America/Lima",
      consultadaEn,
      estadoConfiguracion: "cerrada",
      bloques: [],
    };
  }

  if (estadoConfiguracion === "indeterminada") {
    if (!hasOnlyKeys(obj, ["establecimientoId", "recursoId", "fecha", "referenciaTemporal", "consultadaEn", "estadoConfiguracion", "motivoConfiguracion", "bloques"])) {
      throw new AgendaDtoInvalidoError("Campos inesperados en agenda indeterminada.");
    }
    if (typeof motivoConfiguracion !== "string" || !VALID_MOTIVOS.has(motivoConfiguracion as AgendaMotivoConfiguracion)) {
      throw new AgendaDtoInvalidoError("Motivo de indeterminación inválido.");
    }
    if (bloques.length !== 0) {
      throw new AgendaDtoInvalidoError("Una configuración indeterminada no debe contener bloques.");
    }
    return {
      establecimientoId,
      recursoId,
      fecha,
      referenciaTemporal: "America/Lima",
      consultadaEn,
      estadoConfiguracion: "indeterminada",
      motivoConfiguracion: motivoConfiguracion as AgendaMotivoConfiguracion,
      bloques: [],
    };
  }

  if (estadoConfiguracion === "generada") {
    if (!hasOnlyKeys(obj, ["establecimientoId", "recursoId", "fecha", "referenciaTemporal", "consultadaEn", "estadoConfiguracion", "bloques"])) {
      throw new AgendaDtoInvalidoError("Campos inesperados en agenda generada.");
    }
    if (bloques.length < 1 || bloques.length > 24) {
      throw new AgendaDtoInvalidoError("La agenda generada debe contener entre 1 y 24 bloques.");
    }

    const dayStartHours = toCivilEpochHours({ fecha, hora: "00:00" });
    if (dayStartHours === null) {
      throw new AgendaDtoInvalidoError("Fecha civil inválida.");
    }
    const dayEndHours = dayStartHours + 24;

    const seenIds = new Set<string>();
    let prevStart = -Infinity;
    const parsedBlocks: AgendaGrasBloque[] = [];

    for (const item of bloques) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new AgendaDtoInvalidoError("Bloque con estructura inválida.");
      }
      const b = item as Record<string, unknown>;
      if (!hasOnlyKeys(b, ["bloqueId", "inicio", "fin", "estadoDisponibilidad"])) {
        throw new AgendaDtoInvalidoError("Campos inesperados en bloque de agenda.");
      }
      if (typeof b.bloqueId !== "string" || !BLOQUE_ID_RE.test(b.bloqueId) || seenIds.has(b.bloqueId)) {
        throw new AgendaDtoInvalidoError("Identificador bloqueId inválido o duplicado.");
      }
      seenIds.add(b.bloqueId);

      if (
        typeof b.estadoDisponibilidad !== "string" ||
        !VALID_ESTADOS_DISP.has(b.estadoDisponibilidad as AgendaEstadoDisponibilidad)
      ) {
        throw new AgendaDtoInvalidoError("Estado de disponibilidad inválido en bloque.");
      }

      const ini = b.inicio as Record<string, unknown> | undefined;
      const fin = b.fin as Record<string, unknown> | undefined;
      if (
        !ini || typeof ini !== "object" || Array.isArray(ini) || !hasOnlyKeys(ini, ["fecha", "hora"]) ||
        !fin || typeof fin !== "object" || Array.isArray(fin) || !hasOnlyKeys(fin, ["fecha", "hora"]) ||
        typeof ini.fecha !== "string" || typeof ini.hora !== "string" ||
        typeof fin.fecha !== "string" || typeof fin.hora !== "string"
      ) {
        throw new AgendaDtoInvalidoError("Extremos inicio/fin inválidos en bloque.");
      }

      const startExt: AgendaGrasExtremo = { fecha: ini.fecha, hora: ini.hora };
      const endExt: AgendaGrasExtremo = { fecha: fin.fecha, hora: fin.hora };
      const startH = toCivilEpochHours(startExt);
      const endH = toCivilEpochHours(endExt);
      if (startH === null || endH === null || endH - startH !== 1) {
        throw new AgendaDtoInvalidoError("Duración o extremos civiles inválidos en bloque (se exige 60 min exactos).");
      }
      if (startH < dayStartHours || endH > dayEndHours) {
        throw new AgendaDtoInvalidoError("El bloque excede la jornada civil consultada.");
      }
      if (startH < prevStart) {
        throw new AgendaDtoInvalidoError("Los bloques de la agenda no están ordenados cronológicamente.");
      }
      prevStart = startH;

      parsedBlocks.push({
        bloqueId: b.bloqueId,
        inicio: startExt,
        fin: endExt,
        estadoDisponibilidad: b.estadoDisponibilidad as AgendaEstadoDisponibilidad,
      });
    }

    return {
      establecimientoId,
      recursoId,
      fecha,
      referenciaTemporal: "America/Lima",
      consultadaEn,
      estadoConfiguracion: "generada",
      bloques: parsedBlocks,
    };
  }

  throw new AgendaDtoInvalidoError("Estado de configuración de agenda desconocido.");
}
