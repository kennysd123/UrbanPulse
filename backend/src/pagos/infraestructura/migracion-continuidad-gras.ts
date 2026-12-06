// Se aplica antes del tramo M05, dentro de la migración conjunta aún sin registrar.
export const DDL_M08_CONTINUIDAD_GRAS = `
CREATE TABLE m08_c_intentos (
  intento_id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL,
  obligacion_id TEXT NOT NULL,
  proceso_id TEXT NOT NULL,
  secuencia INTEGER NOT NULL CHECK (secuencia > 0),
  correlacion TEXT NOT NULL UNIQUE,
  proveedor TEXT NOT NULL,
  entorno TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('preparado','incierto','pendiente','aprobado_verificado','rechazado_verificado')),
  UNIQUE (operacion_id, secuencia),
  UNIQUE (intento_id, operacion_id),
  UNIQUE (intento_id, proveedor, entorno),
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id)
) STRICT;
CREATE UNIQUE INDEX m08_c_un_intento_con_efecto
  ON m08_c_intentos(operacion_id) WHERE estado <> 'rechazado_verificado';

CREATE TABLE m08_c_referencias (
  intento_id TEXT PRIMARY KEY,
  proveedor TEXT NOT NULL,
  entorno TEXT NOT NULL,
  pago_id TEXT NOT NULL,
  UNIQUE (proveedor, entorno, pago_id),
  UNIQUE (intento_id, pago_id),
  FOREIGN KEY (intento_id, proveedor, entorno)
    REFERENCES m08_c_intentos(intento_id, proveedor, entorno)
) STRICT;

CREATE TABLE m08_c_evidencias (
  evidencia_id INTEGER PRIMARY KEY,
  intento_id TEXT NOT NULL REFERENCES m08_c_intentos(intento_id),
  evento_id TEXT,
  contenido TEXT NOT NULL CHECK (json_valid(contenido)),
  registrada_en_ms INTEGER NOT NULL,
  incidencia INTEGER NOT NULL CHECK (incidencia IN (0,1)),
  UNIQUE (intento_id, contenido),
  UNIQUE (evidencia_id, intento_id)
) STRICT;
CREATE INDEX m08_c_evidencias_evento ON m08_c_evidencias(intento_id, evento_id);

CREATE TABLE m08_c_aplicaciones (
  aplicacion_id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  proceso_id TEXT NOT NULL,
  intento_id TEXT NOT NULL UNIQUE,
  evidencia_id INTEGER NOT NULL UNIQUE,
  pago_id TEXT NOT NULL,
  aplicada_en_ms INTEGER NOT NULL,
  UNIQUE (aplicacion_id, operacion_id),
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id),
  FOREIGN KEY (intento_id, operacion_id) REFERENCES m08_c_intentos(intento_id, operacion_id),
  FOREIGN KEY (intento_id, pago_id) REFERENCES m08_c_referencias(intento_id, pago_id),
  FOREIGN KEY (evidencia_id, intento_id) REFERENCES m08_c_evidencias(evidencia_id, intento_id)
) STRICT;

CREATE TABLE m08_c_comandos (
  operacion_id TEXT NOT NULL,
  principal TEXT NOT NULL,
  clave TEXT NOT NULL,
  intento_id TEXT NOT NULL,
  PRIMARY KEY (operacion_id, principal, clave),
  FOREIGN KEY (intento_id, operacion_id) REFERENCES m08_c_intentos(intento_id, operacion_id)
) STRICT;

CREATE TABLE m08_c_historial (
  historial_id INTEGER PRIMARY KEY,
  intento_id TEXT NOT NULL REFERENCES m08_c_intentos(intento_id),
  registrada_en_ms INTEGER NOT NULL,
  causa TEXT NOT NULL,
  principal TEXT NOT NULL
) STRICT;
CREATE INDEX m08_c_historial_intento ON m08_c_historial(intento_id);
${["referencias", "evidencias", "aplicaciones", "comandos", "historial"].map(tabla =>
  ["UPDATE", "DELETE"].map(evento => `
CREATE TRIGGER m08_c_${tabla}_${evento.toLowerCase()} BEFORE ${evento} ON m08_c_${tabla}
BEGIN SELECT RAISE(ABORT, 'historial M08 inmutable'); END;`).join("\n")).join("\n")}
`;
