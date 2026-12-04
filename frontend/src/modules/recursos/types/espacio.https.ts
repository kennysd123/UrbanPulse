export type CF01Cobertura = "acreditada" | "indeterminada";

export interface CF01Asignacion {
  recursoId: string;
  unidades: string[];
}

export interface CF01EspacioHistorialItem {
  revision: number;
  vigenteDesde: string;
}

export interface CF01Espacio {
  establecimientoId: string;
  revision: number | null;
  unidades: string[];
  asignaciones: CF01Asignacion[];
  revisionUltima: number | null;
  vigenteDesde: string | null;
  cobertura: CF01Cobertura;
  historial: CF01EspacioHistorialItem[];
}

export interface CF01Propuesta {
  revisionEsperada: number | null;
  vigenciaDesde: string;
  altasUnidades: string[];
  asignaciones: CF01Asignacion[];
}

export interface CF01EspacioGuardado {
  establecimientoId: string;
  revision: number;
  unidades: string[];
  asignaciones: CF01Asignacion[];
  vigenteDesde: string;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CIVIL_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export function isValidCf01Id(value: unknown): value is string {
  return typeof value === "string" && ID_RE.test(value);
}

export function isValidCivilSecondIso(value: unknown): value is string {
  if (typeof value !== "string" || !CIVIL_SEC_RE.test(value)) return false;
  const [datePart, timePart] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm, ss] = timePart.split(":").map(Number);
  if (hh > 23 || mm > 59 || ss > 59) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isAsignacion(v: unknown): v is CF01Asignacion {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    isValidCf01Id(x.recursoId) &&
    Array.isArray(x.unidades) &&
    x.unidades.length >= 1 &&
    x.unidades.every(isValidCf01Id)
  );
}

export function isValidCf01Espacio(v: unknown): v is CF01Espacio {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    isValidCf01Id(x.establecimientoId) &&
    (x.revision === null || (typeof x.revision === "number" && Number.isInteger(x.revision) && x.revision >= 1)) &&
    Array.isArray(x.unidades) &&
    x.unidades.every(isValidCf01Id) &&
    Array.isArray(x.asignaciones) &&
    x.asignaciones.every(isAsignacion) &&
    (x.revisionUltima === null || (typeof x.revisionUltima === "number" && Number.isInteger(x.revisionUltima) && x.revisionUltima >= 1)) &&
    (x.vigenteDesde === null || typeof x.vigenteDesde === "string") &&
    (x.cobertura === "acreditada" || x.cobertura === "indeterminada") &&
    Array.isArray(x.historial)
  );
}

export function isValidCf01EspacioGuardado(v: unknown): v is CF01EspacioGuardado {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    isValidCf01Id(x.establecimientoId) &&
    typeof x.revision === "number" &&
    Number.isInteger(x.revision) &&
    x.revision >= 1 &&
    Array.isArray(x.unidades) &&
    x.unidades.every(isValidCf01Id) &&
    Array.isArray(x.asignaciones) &&
    x.asignaciones.every(isAsignacion) &&
    typeof x.vigenteDesde === "string"
  );
}
