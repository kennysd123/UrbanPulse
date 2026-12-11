// UX02 · C2: recuperación de la operación de reserva en curso del cliente (M05 admite una retención activa por cliente).
// Solo se recuerdan identificadores de la operación iniciada en esta pestaña; el estado se consulta siempre al backend.
import { formatearFechaLarga, formatearHora, formatearRangoHoras } from "../../../shared/format/fechaHora";

export type OperacionEnCurso = {
  procesoId: string;
  recursoId: string;
  recursoNombre: string;
  /** `YYYY-MM-DD` civil America/Lima del primer bloque. */
  fecha: string;
  /** Hora de inicio del primer bloque y de fin del último (0–24). */
  horaInicio: number;
  horaFin: number;
  /** Instante ISO (UTC) en que vence la retención. */
  venceEn: string;
};

/** Estado autoritativo de la operación, tal como lo devuelve `GET /operaciones-gras/{procesoId}`. */
export type EstadoOperacionConsultada = { estado: string; reservaId?: string | null; venceEn: string };

export type AvisoOperacionEnCurso = {
  tipo: "retenida" | "confirmada" | "desconocida";
  mensaje: string;
  accion: { etiqueta: string; ruta: string } | null;
};

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PREFIJO = "urbanpulse:ux02:operacion-en-curso:";

function almacenSesion(): Almacen | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function esOperacion(valor: unknown): valor is OperacionEnCurso {
  if (!valor || typeof valor !== "object") return false;
  const v = valor as Record<string, unknown>;
  return typeof v.procesoId === "string" && typeof v.recursoId === "string" && typeof v.recursoNombre === "string"
    && typeof v.fecha === "string" && typeof v.horaInicio === "number" && typeof v.horaFin === "number"
    && typeof v.venceEn === "string" && Number.isFinite(Date.parse(v.venceEn));
}

export function guardarOperacionEnCurso(actorKey: string, op: OperacionEnCurso, almacen = almacenSesion()): void {
  try {
    almacen?.setItem(PREFIJO + actorKey, JSON.stringify(op));
  } catch {
    // Sin almacenamiento disponible, el aviso genérico sigue orientando al cliente.
  }
}

/** Devuelve la operación recordada mientras su retención no haya vencido; la descarta si ya venció. */
export function cargarOperacionEnCurso(actorKey: string, ahoraMs: number, almacen = almacenSesion()): OperacionEnCurso | null {
  try {
    const raw = almacen?.getItem(PREFIJO + actorKey);
    if (!raw) return null;
    const op: unknown = JSON.parse(raw);
    if (!esOperacion(op) || Date.parse(op.venceEn) <= ahoraMs) {
      almacen?.removeItem(PREFIJO + actorKey);
      return null;
    }
    return op;
  } catch {
    return null;
  }
}

export function descartarOperacionEnCurso(actorKey: string, almacen = almacenSesion()): void {
  try {
    almacen?.removeItem(PREFIJO + actorKey);
  } catch {
    // Nada que descartar.
  }
}

export function rutaOperacion(procesoId: string): string {
  return `/operaciones-gras/${encodeURIComponent(procesoId)}`;
}

function horario(op: OperacionEnCurso): string {
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  return `${formatearFechaLarga(op.fecha)} · ${formatearRangoHoras(hh(op.horaInicio), hh(op.horaFin))}`;
}

/**
 * Explica por qué no se puede iniciar otra reserva (`409 RETENCION_ACTIVA_EXISTENTE`) y ofrece la acción segura.
 * - Retenida sin Reserva: volver al pago de esa misma operación (el checkout gestiona pago en proceso o incierto
 *   sin reintentos inseguros).
 * - Confirmada: desde FINAL-REMEDIATION-M05-01 la retención de una Reserva confirmada ya no cuenta, así que el
 *   bloqueo procede de otra operación pendiente (otra pestaña u otro dispositivo); no se promete una hora.
 * - Sin datos (otra pestaña u otro dispositivo): aviso genérico con el máximo de 10 minutos.
 */
export function describirBloqueoInicio(
  op: OperacionEnCurso | null,
  consulta: EstadoOperacionConsultada | null,
): AvisoOperacionEnCurso {
  if (op && consulta) {
    if (consulta.reservaId) {
      return {
        tipo: "confirmada",
        mensaje: `Tu reserva de ${op.recursoNombre} (${horario(op)}) ya está confirmada. Tienes otra reserva pendiente de pago iniciada en otra pestaña o dispositivo: complétala allí o espera a que el horario reservado temporalmente venza (como máximo 10 minutos) antes de iniciar otra.`,
        accion: { etiqueta: "Ver Mis reservas", ruta: "/reservas-gras" },
      };
    }
    if (consulta.estado === "retenida") {
      const vence = formatearHora(new Date(consulta.venceEn));
      return {
        tipo: "retenida",
        mensaje: `Tienes una reserva pendiente de pago: ${op.recursoNombre}, ${horario(op)}. Continúa con ella para pagar o consultar el estado del pago; si no se completa, el horario se libera a las ${vence} y podrás iniciar otra.`,
        accion: { etiqueta: "Continuar con mi reserva", ruta: rutaOperacion(op.procesoId) },
      };
    }
  }
  return {
    tipo: "desconocida",
    mensaje: "Tienes una reserva pendiente de pago iniciada en otra pestaña o dispositivo. Complétala allí o espera a que el horario reservado temporalmente venza (como máximo 10 minutos) antes de iniciar otra.",
    accion: { etiqueta: "Ver Mis reservas", ruta: "/reservas-gras" },
  };
}
