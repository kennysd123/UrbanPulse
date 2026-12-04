import type { DatabaseSync } from "node:sqlite";
import { ErrorFinanciero, MAXIMO_CENTIMOS } from "../dominio/dinero.js";

const ESTADOS = "'preparado','pendiente','incierto','aprobado_verificado','rechazado_verificado'";
const OBSERVACIONES = "'pendiente','aprobado_verificado','rechazado_verificado'";

export const ESQUEMA_PAGOS = `
CREATE TABLE IF NOT EXISTS m08_obligaciones (
  id TEXT PRIMARY KEY,
  autoridad TEXT NOT NULL CHECK (autoridad IN ('M05','M06')),
  proceso_id TEXT NOT NULL,
  modalidad TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  propietario_id TEXT NOT NULL,
  receptor_id TEXT NOT NULL,
  recurso_id TEXT NOT NULL,
  version_condiciones TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda = 'PEN'),
  total_centimos INTEGER NOT NULL CHECK (total_centimos BETWEEN 1 AND ${MAXIMO_CENTIMOS}),
  adelanto_centimos INTEGER CHECK (adelanto_centimos BETWEEN 1 AND total_centimos),
  opcion TEXT NOT NULL CHECK (opcion IN ('total','adelanto')),
  requerido_centimos INTEGER NOT NULL,
  CHECK ((autoridad = 'M05' AND modalidad IN ('gras','karaoke')) OR
    (autoridad = 'M06' AND modalidad IN ('salon','recreo'))),
  CHECK ((opcion = 'total' AND requerido_centimos = total_centimos) OR
    (opcion = 'adelanto' AND adelanto_centimos IS NOT NULL AND requerido_centimos = adelanto_centimos)),
  UNIQUE (autoridad, proceso_id)
) STRICT;

CREATE INDEX IF NOT EXISTS m08_obligaciones_cliente ON m08_obligaciones (cliente_id, id);
CREATE INDEX IF NOT EXISTS m08_obligaciones_propietario ON m08_obligaciones (propietario_id, receptor_id, id);

CREATE TABLE IF NOT EXISTS m08_operaciones (
  id TEXT PRIMARY KEY,
  obligacion_id TEXT NOT NULL UNIQUE REFERENCES m08_obligaciones(id),
  momento INTEGER NOT NULL,
  UNIQUE (id, obligacion_id)
) STRICT;

CREATE INDEX IF NOT EXISTS m08_operaciones_fecha ON m08_operaciones (momento, id);

CREATE TABLE IF NOT EXISTS m08_intentos (
  secuencia INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  operacion_id TEXT NOT NULL REFERENCES m08_operaciones(id),
  correlacion TEXT NOT NULL UNIQUE,
  estado TEXT NOT NULL CHECK (estado IN (${ESTADOS})),
  UNIQUE (id, operacion_id)
) STRICT;

CREATE INDEX IF NOT EXISTS m08_intentos_operacion ON m08_intentos (operacion_id, secuencia DESC);
CREATE UNIQUE INDEX IF NOT EXISTS m08_intentos_con_posible_efecto
  ON m08_intentos (operacion_id) WHERE estado <> 'rechazado_verificado';

CREATE TABLE IF NOT EXISTS m08_pagos_externos (
  intento_id TEXT PRIMARY KEY REFERENCES m08_intentos(id),
  proveedor TEXT NOT NULL,
  entorno TEXT NOT NULL,
  receptor_id TEXT NOT NULL,
  pago_id TEXT NOT NULL,
  UNIQUE (proveedor, entorno, receptor_id, pago_id)
) STRICT;

CREATE TABLE IF NOT EXISTS m08_evidencias (
  secuencia INTEGER PRIMARY KEY,
  intento_id TEXT NOT NULL REFERENCES m08_intentos(id),
  proveedor TEXT NOT NULL,
  entorno TEXT NOT NULL,
  receptor_id TEXT NOT NULL,
  evento_id TEXT,
  pago_id TEXT NOT NULL,
  importe_centimos INTEGER NOT NULL CHECK (importe_centimos BETWEEN 1 AND ${MAXIMO_CENTIMOS}),
  moneda TEXT NOT NULL CHECK (moneda = 'PEN'),
  estado_observado TEXT NOT NULL CHECK (estado_observado IN (${OBSERVACIONES})),
  huella TEXT NOT NULL,
  estado_resultante TEXT NOT NULL CHECK (estado_resultante IN (${ESTADOS})),
  incidencia INTEGER NOT NULL CHECK (incidencia IN (0,1))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS m08_evidencias_evento
  ON m08_evidencias (proveedor, entorno, receptor_id, evento_id) WHERE evento_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS m08_evidencias_intento ON m08_evidencias (intento_id, secuencia);

CREATE TABLE IF NOT EXISTS m08_aplicaciones (
  id TEXT PRIMARY KEY,
  obligacion_id TEXT NOT NULL UNIQUE,
  operacion_id TEXT NOT NULL UNIQUE,
  intento_id TEXT NOT NULL UNIQUE REFERENCES m08_pagos_externos(intento_id),
  destino_id TEXT NOT NULL,
  importe_centimos INTEGER NOT NULL CHECK (importe_centimos BETWEEN 1 AND ${MAXIMO_CENTIMOS}),
  FOREIGN KEY (intento_id, operacion_id) REFERENCES m08_intentos(id, operacion_id),
  FOREIGN KEY (operacion_id, obligacion_id) REFERENCES m08_operaciones(id, obligacion_id)
) STRICT;

CREATE TRIGGER IF NOT EXISTS m08_aplicacion_acreditada BEFORE INSERT ON m08_aplicaciones
WHEN NOT EXISTS (
  SELECT 1 FROM m08_intentos i JOIN m08_obligaciones o ON o.id = NEW.obligacion_id
  JOIN m08_evidencias e ON e.intento_id = i.id
  WHERE i.id = NEW.intento_id AND i.estado = 'aprobado_verificado'
    AND o.requerido_centimos = NEW.importe_centimos
    AND e.estado_observado = 'aprobado_verificado' AND e.incidencia = 0
)
BEGIN
  SELECT RAISE(ABORT, 'Aplicación sin evidencia acreditada');
END;

CREATE TABLE IF NOT EXISTS m08_idempotencia (
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL,
  comando TEXT NOT NULL,
  clave TEXT NOT NULL,
  huella TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK (json_valid(resultado)),
  PRIMARY KEY (actor_id, rol, comando, clave)
) STRICT;

CREATE TABLE IF NOT EXISTS m08_historial (
  secuencia INTEGER PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES m08_operaciones(id),
  intento_id TEXT,
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL,
  momento INTEGER NOT NULL,
  causa TEXT NOT NULL,
  anterior TEXT CHECK (anterior IN (${ESTADOS})),
  siguiente TEXT CHECK (siguiente IN (${ESTADOS})),
  FOREIGN KEY (intento_id, operacion_id) REFERENCES m08_intentos(id, operacion_id)
) STRICT;

CREATE INDEX IF NOT EXISTS m08_historial_operacion ON m08_historial (operacion_id, secuencia);
CREATE INDEX IF NOT EXISTS m08_historial_recuperacion ON m08_historial (causa, momento);
`;

// Punto de preparación aislado de R1. La composición del piloto no lo carga.
export function prepararEsquemaPagos(db: DatabaseSync): void {
  const version = db.prepare("PRAGMA user_version").get()?.user_version;
  const identidad = db.prepare("PRAGMA application_id").get()?.application_id;
  const vacia = version === 0 && identidad === 0 && !db.prepare(
    "SELECT 1 FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB 'm08_*'",
  ).get();
  const pilotoV4 = version === 4 && identidad === 0x55504d31;
  if ((!vacia && !pilotoV4) || db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) {
    throw new ErrorFinanciero("invalido");
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(ESQUEMA_PAGOS);
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}
