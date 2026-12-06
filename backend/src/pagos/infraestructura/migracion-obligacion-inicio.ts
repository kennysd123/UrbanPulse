import type { DatabaseSync } from "node:sqlite";
import { MAXIMO_CENTIMOS } from "../dominio/dinero.js";

export const DDL_TRAMO_3_M08_OBLIGACION_INICIO = `
CREATE TABLE IF NOT EXISTS m08_a_receptores (
  receptor_id TEXT PRIMARY KEY NOT NULL,
  propietario_id TEXT NOT NULL UNIQUE REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  emitido_en_ms INTEGER NOT NULL,
  UNIQUE (receptor_id, propietario_id)
) STRICT;

CREATE TABLE IF NOT EXISTS m08_a_obligaciones (
  obligacion_id TEXT PRIMARY KEY NOT NULL,
  autoridad TEXT NOT NULL CHECK (autoridad = 'M05'),
  proceso_id TEXT NOT NULL UNIQUE,
  retencion_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella_instantanea TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  propietario_id TEXT NOT NULL,
  receptor_id TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria = 'gras'),
  moneda TEXT NOT NULL CHECK (moneda = 'PEN'),
  modo_pago TEXT NOT NULL CHECK (modo_pago IN ('total','adelanto','eleccion')),
  opcion TEXT NOT NULL CHECK (opcion IN ('total','adelanto')),
  total_centimos INTEGER NOT NULL CHECK (total_centimos BETWEEN 1 AND ${MAXIMO_CENTIMOS}),
  adelanto_centimos INTEGER CHECK (adelanto_centimos BETWEEN 1 AND total_centimos),
  requerido_centimos INTEGER NOT NULL,
  CHECK ((modo_pago = 'total' AND adelanto_centimos IS NULL) OR
         (modo_pago <> 'total' AND adelanto_centimos IS NOT NULL)),
  CHECK (modo_pago = 'eleccion' OR modo_pago = opcion),
  CHECK ((opcion = 'total' AND requerido_centimos = total_centimos) OR
         (opcion = 'adelanto' AND adelanto_centimos IS NOT NULL AND requerido_centimos = adelanto_centimos)),
  UNIQUE (obligacion_id, proceso_id),
  FOREIGN KEY (proceso_id, cliente_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, retencion_id, condiciones_version, huella_instantanea)
    REFERENCES m05_a_instantaneas_gras(proceso_id, retencion_id, condiciones_version, huella) ON DELETE RESTRICT,
  FOREIGN KEY (receptor_id, propietario_id)
    REFERENCES m08_a_receptores(receptor_id, propietario_id) ON DELETE RESTRICT
) STRICT;

CREATE INDEX IF NOT EXISTS m08_a_obligacion_por_actor
  ON m08_a_obligaciones (cliente_id, obligacion_id);

CREATE TABLE IF NOT EXISTS m08_a_operaciones (
  operacion_id TEXT PRIMARY KEY NOT NULL,
  obligacion_id TEXT NOT NULL UNIQUE,
  proceso_id TEXT NOT NULL,
  fijada_en_ms INTEGER NOT NULL,
  UNIQUE (operacion_id, obligacion_id, proceso_id),
  FOREIGN KEY (obligacion_id, proceso_id)
    REFERENCES m08_a_obligaciones(obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;
`;

export const DDL_TRAMO_4_M08_IDEMPOTENCIA_HISTORIAL = `
CREATE TABLE IF NOT EXISTS m08_a_idempotencia_inicio (
  perfil TEXT NOT NULL CHECK (perfil = 'https'),
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol = 'cliente'),
  comando TEXT NOT NULL CHECK (comando = 'fijar_obligacion_inicio'),
  clave_interna TEXT NOT NULL,
  version_canon INTEGER NOT NULL CHECK (version_canon = 2),
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  operacion_id TEXT NOT NULL,
  obligacion_id TEXT NOT NULL,
  proceso_id TEXT NOT NULL,
  PRIMARY KEY (perfil, actor_id, rol, comando, clave_interna),
  FOREIGN KEY (proceso_id, actor_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE IF NOT EXISTS m08_a_historial_inicio (
  operacion_id TEXT PRIMARY KEY NOT NULL REFERENCES m08_a_operaciones(operacion_id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  registrada_en_ms INTEGER NOT NULL,
  causa TEXT NOT NULL CHECK (causa = 'obligacion_fijada')
) STRICT;
`;

export const DDL_M08_INICIO_GRAS = `${DDL_TRAMO_3_M08_OBLIGACION_INICIO}\n${DDL_TRAMO_4_M08_IDEMPOTENCIA_HISTORIAL}`;

/**
 * Aplica el tramo 3 de DDL (M08 receptores, obligaciones y operaciones) dentro de la
 * transacción coordinada por A4. No inicia ni confirma transacciones ni altera PRAGMA user_version.
 */
export function aplicarTramo3M08(db: DatabaseSync): void {
  db.exec(DDL_TRAMO_3_M08_OBLIGACION_INICIO);
}

/**
 * Aplica el tramo 4 de DDL (M08 idempotencia e historial de inicio) dentro de la
 * transacción coordinada por A4. No inicia ni confirma transacciones ni altera PRAGMA user_version.
 */
export function aplicarTramo4M08(db: DatabaseSync): void {
  db.exec(DDL_TRAMO_4_M08_IDEMPOTENCIA_HISTORIAL);
}

/**
 * Aplica los tramos 3 y 4 de DDL de M08 en orden relativo. El coordinador A4 debe haber
 * aplicado previamente los padres v5 y el tramo 2 de M05 antes del tramo 3.
 */
export function aplicarMigracionObligacionInicioM08(db: DatabaseSync): void {
  aplicarTramo3M08(db);
  aplicarTramo4M08(db);
}
