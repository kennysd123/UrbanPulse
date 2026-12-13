import type { DatabaseSync } from "node:sqlite";

/**
 * D-06/D-08 (ADM01): universo de compromisos que un cambio de horario o una salida de cancha debe respetar, leído
 * dentro del corte transaccional de quien escribe: Reservas confirmadas (M05-B), retenciones vigentes sin Reserva
 * (M05-A) y ocupaciones CF01 vigentes en su revisión actual. Solo devuelve periodo, cancha y tipo: nunca datos del
 * cliente, importes ni identificadores de pago. No modifica nada.
 */
export type TipoCompromisoOperativo = "reserva" | "retencion" | "compromiso_externo" | "bloqueo_operativo";
export type CompromisoOperativo = Readonly<{ inicioMs: number; finMs: number; recursoId: string; recursoNombre: string;
  tipo: TipoCompromisoOperativo }>;
export type ConsultaCompromisos = Readonly<{ recursos?: readonly string[]; incluirBloqueos?: boolean; incluirMantenimiento?: boolean }>;

export interface LecturaCompromisosOperativos {
  /** Compromisos del establecimiento cuyo fin es posterior a `desdeMs`, ordenados por inicio. */
  listar(establecimientoId: string, desdeMs: number, ahoraMs: number, consulta?: ConsultaCompromisos): CompromisoOperativo[];
}

function existe(db: DatabaseSync, tabla: string): boolean {
  return db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(tabla) !== undefined;
}

export function crearLecturaCompromisosOperativos(db: DatabaseSync): LecturaCompromisosOperativos {
  return {
    listar(establecimientoId, desdeMs, ahoraMs, consulta = {}) {
      if (!db.isTransaction) throw new Error("Se requiere una transacción");
      const partes: string[] = [];
      const valores: (string | number)[] = [];
      if (existe(db, "m05_b_reservas_gras")) {
        partes.push(`SELECT r.inicio_uso_ms AS inicio, r.fin_uso_ms AS fin, i.recurso_id AS recurso, 'reserva' AS tipo
          FROM m05_b_reservas_gras b JOIN m05_a_retenciones_gras r ON r.proceso_id = b.proceso_id
          JOIN m05_a_inicios_gras i ON i.proceso_id = b.proceso_id WHERE b.establecimiento_id = ? AND r.fin_uso_ms > ?`);
        valores.push(establecimientoId, desdeMs);
      }
      if (existe(db, "m05_a_retenciones_gras")) {
        const sinReserva = existe(db, "m05_b_reservas_gras")
          ? " AND NOT EXISTS (SELECT 1 FROM m05_b_reservas_gras b WHERE b.proceso_id = r.proceso_id)" : "";
        // El vencimiento de la retención no resuelve una obligación incierta.
        // Solo protege la edición operativa. No prolonga la retención ni habilita confirmación.
        const pagoAbierto = existe(db, "m08_c_intentos")
          ? " OR EXISTS (SELECT 1 FROM m08_c_intentos t WHERE t.proceso_id=r.proceso_id AND t.estado IN ('preparado','pendiente','incierto'))"
          : "";
        partes.push(`SELECT r.inicio_uso_ms AS inicio, r.fin_uso_ms AS fin, i.recurso_id AS recurso, 'retencion' AS tipo FROM m05_a_retenciones_gras r
          JOIN m05_a_inicios_gras i ON i.proceso_id = r.proceso_id
          WHERE i.establecimiento_id = ? AND r.fin_uso_ms > ? AND (r.vence_en_ms > ?${pagoAbierto})${sinReserva}`);
        valores.push(establecimientoId, desdeMs, ahoraMs);
      }
      if (existe(db, "cf01_ocupaciones")) {
        // D-06: la limpieza no exige apertura. UX03 protege además el mantenimiento programado.
        // D-08 y revisión geográfica conservan el inventario completo de bloqueos.
        const alcance = consulta.incluirBloqueos ? "" :
          " AND (json_extract(o.datos,'$.tipo')='compromiso_externo'" +
          (consulta.incluirMantenimiento ? " OR json_extract(o.datos,'$.categoria')='mantenimiento'" : "") + ")";
        partes.push(`SELECT o.inicio, o.fin, o.recurso_id AS recurso,
            CASE json_extract(o.datos, '$.tipo') WHEN 'compromiso_externo' THEN 'compromiso_externo' ELSE 'bloqueo_operativo' END AS tipo
          FROM cf01_ocupaciones o WHERE o.establecimiento_id = ? AND o.estado = 'vigente' AND o.fin > ?${alcance}
            AND o.revision = (SELECT MAX(x.revision) FROM cf01_ocupaciones x WHERE x.establecimiento_id = o.establecimiento_id AND x.id = o.id)`);
        valores.push(establecimientoId, desdeMs);
      }
      if (!partes.length) return [];
      const filas = db.prepare(`SELECT c.inicio, c.fin, c.recurso, c.tipo, COALESCE(rc.nombre, c.recurso) AS nombre
        FROM (${partes.join(" UNION ALL ")}) c LEFT JOIN recursos rc ON rc.id = c.recurso ORDER BY c.inicio, c.recurso`).all(...valores);
      const recursos = consulta.recursos ? new Set(consulta.recursos) : undefined;
      return filas.map(f => ({ inicioMs: Number(f.inicio), finMs: Number(f.fin), recursoId: String(f.recurso),
        recursoNombre: String(f.nombre), tipo: f.tipo as TipoCompromisoOperativo }))
        .filter(c => !recursos || recursos.has(c.recursoId));
    },
  };
}
