import type { DatabaseSync } from "node:sqlite";

/**
 * Tramo M05-B (Incremento B): Reservas confirmadas de gras y evaluaciones de confirmación.
 *
 * - Orden reservado (contrato común §13): tramo M08 (`m08_c_*`) → este tramo → registro v7 conjunto.
 * - NO está registrado en `MIGRACIONES_HTTPS_V6` ni altera `PRAGMA user_version`: el registro global
 *   corresponde a la integración conjunta (DH-B08).
 * - Reutiliza `m05_a_retencion_unidades` para la ocupación (DH-B05); no duplica tablas A3.
 * - Correspondencia A3: proceso↔retención↔instantánea por FK a `m05_a_instantaneas_gras`;
 *   proceso↔operación↔obligación por FK a `m08_a_operaciones`; aplicación por FK a
 *   `m08_c_aplicaciones(aplicacion_id, operacion_id)`. Sin ciclo de FK: M08 no referencia la Reserva.
 */
export const MIGRACION_RESERVAS_GRAS = `
CREATE TABLE m05_b_reservas_gras (
  reserva_id TEXT PRIMARY KEY NOT NULL CHECK (length(reserva_id) BETWEEN 1 AND 64),
  proceso_id TEXT NOT NULL UNIQUE REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  retencion_id TEXT NOT NULL UNIQUE,
  cliente_id TEXT NOT NULL,
  establecimiento_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella_instantanea TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  aplicacion_id TEXT NOT NULL UNIQUE,
  estado TEXT NOT NULL CHECK (estado = 'confirmada'),
  origen TEXT NOT NULL CHECK (origen IN ('cliente','servicio')),
  confirmada_en_ms INTEGER NOT NULL CHECK (confirmada_en_ms >= 0),
  FOREIGN KEY (proceso_id, cliente_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, establecimiento_id)
    REFERENCES m05_a_inicios_gras(proceso_id, establecimiento_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, retencion_id, condiciones_version, huella_instantanea)
    REFERENCES m05_a_instantaneas_gras(proceso_id, retencion_id, condiciones_version, huella) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT,
  FOREIGN KEY (aplicacion_id, operacion_id)
    REFERENCES m08_c_aplicaciones(aplicacion_id, operacion_id) ON DELETE RESTRICT
) STRICT;

CREATE INDEX m05_b_reservas_por_cliente ON m05_b_reservas_gras (cliente_id, reserva_id);
CREATE INDEX m05_b_reservas_por_establecimiento ON m05_b_reservas_gras (establecimiento_id, reserva_id);

CREATE TABLE m05_b_evaluaciones_confirmacion (
  proceso_id TEXT NOT NULL REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  resultado TEXT NOT NULL CHECK (resultado IN (
    'CONFIRMADA','PAGO_DISCORDANTE','RETENCION_EXPIRADA','TITULARIDAD_CAMBIADA',
    'DISPONIBILIDAD_INCOMPATIBLE','COBERTURA_INSUFICIENTE')),
  origen TEXT NOT NULL CHECK (origen IN ('cliente','servicio')),
  intento_id TEXT NOT NULL,
  evaluada_en_ms INTEGER NOT NULL CHECK (evaluada_en_ms >= 0),
  PRIMARY KEY (proceso_id, resultado)
) STRICT;

CREATE TRIGGER m05_b_reservas_inmutables_upd BEFORE UPDATE ON m05_b_reservas_gras
BEGIN SELECT RAISE(ABORT, 'm05_b_reservas_gras es inmutable'); END;
CREATE TRIGGER m05_b_reservas_inmutables_del BEFORE DELETE ON m05_b_reservas_gras
BEGIN SELECT RAISE(ABORT, 'm05_b_reservas_gras es inmutable'); END;
CREATE TRIGGER m05_b_evaluaciones_inmutables_upd BEFORE UPDATE ON m05_b_evaluaciones_confirmacion
BEGIN SELECT RAISE(ABORT, 'm05_b_evaluaciones_confirmacion es inmutable'); END;
CREATE TRIGGER m05_b_evaluaciones_inmutables_del BEFORE DELETE ON m05_b_evaluaciones_confirmacion
BEGIN SELECT RAISE(ABORT, 'm05_b_evaluaciones_confirmacion es inmutable'); END;
`;

export const TABLAS_TRAMO_M05B = ["m05_b_reservas_gras", "m05_b_evaluaciones_confirmacion"] as const;
export const INDICES_TRAMO_M05B = [
  "m05_b_reservas_por_cliente",
  "m05_b_reservas_por_establecimiento",
] as const;

function tieneUnicoCompuesto(db: DatabaseSync, tabla: string, columnas: readonly string[]): boolean {
  const indices = db.prepare(`PRAGMA index_list(${tabla})`).all() as Array<{ name: string; unique: number }>;
  return indices.some((idx) => {
    if (idx.unique !== 1) return false;
    const cols = (db.prepare(`PRAGMA index_info("${idx.name.replace(/"/g, '""')}")`).all() as Array<{
      seqno: number;
      name: string;
    }>)
      .sort((a, b) => a.seqno - b.seqno)
      .map((c) => c.name);
    return cols.length === columnas.length && cols.every((c, i) => c === columnas[i]);
  });
}

/**
 * Aplica el tramo M05-B dentro de una transacción abierta por el coordinador de migraciones.
 * No abre ni confirma transacciones ni modifica `PRAGMA user_version`.
 * Exige el tramo A (v6) y el tramo M08 con `m08_c_aplicaciones(aplicacion_id, operacion_id)` único.
 */
export function aplicarTramoM05B(db: DatabaseSync): void {
  if (!db.isTransaction) throw new Error("El tramo M05-B requiere una transacción activa");
  const existe = (t: string) =>
    db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(t) !== undefined;
  for (const padre of ["m05_a_resultados_inicio", "m05_a_instantaneas_gras", "m08_a_operaciones"]) {
    if (!existe(padre)) throw new Error(`Tramo A ausente: ${padre}`);
  }
  if (!existe("m08_c_aplicaciones") || !tieneUnicoCompuesto(db, "m08_c_aplicaciones", ["aplicacion_id", "operacion_id"])) {
    throw new Error("Tramo M08 ausente: m08_c_aplicaciones(aplicacion_id, operacion_id) único");
  }
  db.exec(MIGRACION_RESERVAS_GRAS);
}
