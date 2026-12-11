import type { DatabaseSync } from "node:sqlite";

/**
 * D-03/D-04 (ADM01): lectura de operaciones comerciales en curso para las acciones administrativas.
 *
 * Cuenta, dentro del corte transaccional de quien llama, las retenciones M05 vigentes sin Reserva confirmada y los
 * intentos M08 preparados, pendientes o inciertos de procesos sin Reserva. La ausencia de retención no basta: un
 * intento incierto conserva la obligación aunque la retención haya vencido. No modifica nada: no cancela pagos, no
 * libera retenciones y no confirma; las autoridades de recuperación existentes siguen siendo las únicas que actúan.
 */
export type OperacionesEnCurso = Readonly<{ retencionesVigentes: number; pagosEnCurso: number }>;

export interface GuardaOperacionesEnCurso {
  porCliente(clienteId: string, ahoraMs: number): OperacionesEnCurso;
  porEstablecimiento(establecimientoId: string, ahoraMs: number): OperacionesEnCurso;
}

export function hayOperacionesEnCurso(o: OperacionesEnCurso): boolean {
  return o.retencionesVigentes > 0 || o.pagosEnCurso > 0;
}

export function crearGuardaOperacionesEnCurso(db: DatabaseSync): GuardaOperacionesEnCurso {
  const consulta = (columna: "cliente_id" | "establecimiento_id") => db.prepare(`SELECT
    (SELECT COUNT(*) FROM m05_a_retenciones_gras r JOIN m05_a_inicios_gras i ON i.proceso_id = r.proceso_id
      WHERE i.${columna} = ? AND r.vence_en_ms > ?
        AND NOT EXISTS (SELECT 1 FROM m05_b_reservas_gras b WHERE b.proceso_id = r.proceso_id)) AS retenciones,
    (SELECT COUNT(*) FROM m08_c_intentos t JOIN m05_a_inicios_gras i ON i.proceso_id = t.proceso_id
      WHERE i.${columna} = ? AND t.estado IN ('preparado','pendiente','incierto')
        AND NOT EXISTS (SELECT 1 FROM m05_b_reservas_gras b WHERE b.proceso_id = t.proceso_id)) AS pagos`);
  const leer = (columna: "cliente_id" | "establecimiento_id", id: string, ahoraMs: number): OperacionesEnCurso => {
    if (!db.isTransaction) throw new Error("Se requiere una transacción");
    const fila = consulta(columna).get(id, ahoraMs, id);
    return { retencionesVigentes: Number(fila?.retenciones ?? 0), pagosEnCurso: Number(fila?.pagos ?? 0) };
  };
  return {
    porCliente: (clienteId, ahoraMs) => leer("cliente_id", clienteId, ahoraMs),
    porEstablecimiento: (establecimientoId, ahoraMs) => leer("establecimiento_id", establecimientoId, ahoraMs),
  };
}
