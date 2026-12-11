export type CF01OcupacionTipo = "restriccion" | "compromiso_externo";
export type CF01RestriccionCategoria =
  | "mantenimiento"
  | "limpieza"
  | "reparacion"
  | "cierre_temporal"
  | "otra";
export type CF01ExternoCanal = "presencial" | "telefono" | "whatsapp" | "otro";
export type CF01OcupacionEstado = "vigente" | "revocada";

export interface CF01Periodo {
  inicio: string;
  fin: string;
  zona: "America/Lima";
}

export interface CF01Ocupacion {
  ocupacionId: string;
  revision: number;
  revisionEspacial: number;
  recursoId: string;
  tipo: CF01OcupacionTipo;
  categoria?: CF01RestriccionCategoria;
  canal?: CF01ExternoCanal;
  motivo?: string;
  periodo: CF01Periodo;
  estado: CF01OcupacionEstado;
  efectivaEn: string;
}

export interface CF01OcupacionHistorica extends CF01Ocupacion {
  esRevisionActual: boolean;
}

export interface CF01Ventana {
  establecimientoId: string;
  periodo: CF01Periodo;
  cobertura: "acreditada" | "indeterminada";
  ocupaciones: CF01OcupacionHistorica[];
  cursorSiguiente: string | null;
}

export type CF01Alta =
  | {
      tipo: "restriccion";
      categoria: CF01RestriccionCategoria;
      recursoId: string;
      periodo: CF01Periodo;
      revisionEspacialEsperada: number;
      motivo?: string;
    }
  | {
      tipo: "compromiso_externo";
      canal: CF01ExternoCanal;
      recursoId: string;
      periodo: CF01Periodo;
      revisionEspacialEsperada: number;
      motivo?: string;
    };

export type CF01Revision =
  | {
      revisionEsperada: number;
      recursoId: string;
      periodo: CF01Periodo;
      revisionEspacialEsperada: number;
      categoria: CF01RestriccionCategoria;
      motivo: string;
    }
  | {
      revisionEsperada: number;
      recursoId: string;
      periodo: CF01Periodo;
      revisionEspacialEsperada: number;
      canal: CF01ExternoCanal;
      motivo: string;
    };

export interface CF01Revocacion {
  revisionEsperada: number;
  motivo: string;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CIVIL_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export function isValidPeriodo(v: unknown): v is CF01Periodo {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.inicio === "string" &&
    CIVIL_SEC_RE.test(p.inicio) &&
    typeof p.fin === "string" &&
    CIVIL_SEC_RE.test(p.fin) &&
    p.zona === "America/Lima"
  );
}

export function isValidCf01Ocupacion(v: unknown): v is CF01Ocupacion {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    typeof x.ocupacionId === "string" &&
    ID_RE.test(x.ocupacionId) &&
    typeof x.revision === "number" &&
    Number.isInteger(x.revision) &&
    x.revision >= 1 &&
    typeof x.revisionEspacial === "number" &&
    Number.isInteger(x.revisionEspacial) &&
    x.revisionEspacial >= 1 &&
    typeof x.recursoId === "string" &&
    ID_RE.test(x.recursoId) &&
    (x.tipo === "restriccion" || x.tipo === "compromiso_externo") &&
    isValidPeriodo(x.periodo) &&
    (x.estado === "vigente" || x.estado === "revocada") &&
    typeof x.efectivaEn === "string"
  );
}

export function isValidCf01Ventana(v: unknown): v is CF01Ventana {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    typeof x.establecimientoId === "string" &&
    ID_RE.test(x.establecimientoId) &&
    isValidPeriodo(x.periodo) &&
    (x.cobertura === "acreditada" || x.cobertura === "indeterminada") &&
    Array.isArray(x.ocupaciones) &&
    x.ocupaciones.every((o) => isValidCf01Ocupacion(o) && typeof (o as unknown as Record<string, unknown>).esRevisionActual === "boolean") &&
    (x.cursorSiguiente === null || typeof x.cursorSiguiente === "string")
  );
}

/** UX02 R3 (OBS-VP-10): agenda operativa centralizada del propietario (GET …/agenda-operativa). */
export type AgendaOrigen = "reserva_urbanpulse" | "retencion_temporal" | "restriccion" | "compromiso_externo";
export type AgendaTipoCancha = "independiente" | "completa" | "division" | "sin_espacio";

export interface AgendaCancha {
  recursoId: string;
  nombre: string;
  activo: boolean;
  tipo: AgendaTipoCancha;
  completaId?: string;
  divisiones?: string[];
}

export interface AgendaEntrada {
  origen: AgendaOrigen;
  recursoId: string;
  periodo: CF01Periodo;
  canchasRelacionadas: string[];
  reservaId?: string;
  venceEn?: string;
  ocupacionId?: string;
  revision?: number;
  revisionEspacial?: number;
  categoria?: string;
  canal?: string;
  motivo?: string;
}

export interface AgendaOperativa {
  establecimientoId: string;
  periodo: CF01Periodo;
  consultadaEn: string;
  canchas: AgendaCancha[];
  entradas: AgendaEntrada[];
  compromisosFuturos: { total: number; completo: boolean; proximos: AgendaEntrada[] };
}

export function isValidAgendaOperativa(data: unknown): data is AgendaOperativa {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  const futuros = d.compromisosFuturos as Record<string, unknown> | undefined;
  return typeof d.establecimientoId === "string" && Array.isArray(d.canchas) && Array.isArray(d.entradas)
    && d.canchas.every((c) => c && typeof c === "object" && typeof (c as AgendaCancha).recursoId === "string"
      && typeof (c as AgendaCancha).nombre === "string")
    && d.entradas.every((e) => e && typeof e === "object" && typeof (e as AgendaEntrada).recursoId === "string"
      && isValidPeriodo((e as AgendaEntrada).periodo) && Array.isArray((e as AgendaEntrada).canchasRelacionadas))
    && !!futuros && typeof futuros.total === "number" && Array.isArray(futuros.proximos);
}
