/**
 * D-06/D-08 (ADM01): representación de los compromisos en conflicto, sin datos del cliente. Fechas y horas civiles
 * de Lima (UTC−5, sin horario de verano). Se muestran los primeros 20; el total y la vigencia sugerida se calculan
 * sobre el universo completo.
 */
export const LIMITE_CONFLICTOS = 20;
const DESFASE_LIMA_MS = 5 * 3_600_000;

export type CompromisoAfectado = Readonly<{ inicioMs: number; finMs: number; recursoId: string; recursoNombre: string;
  tipo: "reserva" | "retencion" | "compromiso_externo" | "bloqueo_operativo" }>;

export function civilLima(ms: number): Readonly<{ fecha: string; hora: string; minuto: string }> {
  const iso = new Date(ms - DESFASE_LIMA_MS).toISOString();
  return { fecha: iso.slice(0, 10), hora: iso.slice(11, 13), minuto: iso.slice(14, 16) };
}

export function conflictoDto(c: CompromisoAfectado) {
  const inicio = civilLima(c.inicioMs);
  const fin = civilLima(c.finMs);
  return { fecha: inicio.fecha, inicio: `${inicio.hora}:${inicio.minuto}`, fin: `${fin.hora}:${fin.minuto}`,
    diaSiguiente: civilLima(c.finMs - 1).fecha > inicio.fecha,
    recursoId: c.recursoId, recursoNombre: c.recursoNombre, tipo: c.tipo };
}

export function detalleConflictos(lista: readonly CompromisoAfectado[]) {
  const ordenados = [...lista].sort((a, b) => a.inicioMs - b.inicioMs || a.recursoId.localeCompare(b.recursoId));
  return { conflictos: ordenados.slice(0, LIMITE_CONFLICTOS).map(conflictoDto), totalConflictos: ordenados.length,
    hayMasConflictos: ordenados.length > LIMITE_CONFLICTOS };
}

/** Fecha civil del día siguiente a aquel en que termina el último compromiso (fin exclusivo). */
export function diaSiguienteAlUltimo(lista: readonly CompromisoAfectado[]): string | undefined {
  if (!lista.length) return;
  const ultimo = Math.max(...lista.map(c => c.finMs));
  const fecha = civilLima(ultimo - 1).fecha;
  const siguiente = new Date(Date.parse(fecha + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  return siguiente;
}
