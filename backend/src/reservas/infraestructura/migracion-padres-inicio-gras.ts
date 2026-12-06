export const MIGRACION_PADRES_INICIO_GRAS = `
CREATE TABLE m05_a_inicios_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  recurso_id TEXT NOT NULL REFERENCES recursos(id) ON DELETE RESTRICT,
  UNIQUE (proceso_id, cliente_id),
  UNIQUE (proceso_id, establecimiento_id)
) STRICT;

CREATE TABLE m05_a_retenciones_gras (
  retencion_id TEXT PRIMARY KEY NOT NULL,
  proceso_id TEXT NOT NULL UNIQUE REFERENCES m05_a_inicios_gras(proceso_id) ON DELETE RESTRICT,
  adquirida_en_ms INTEGER NOT NULL,
  vence_en_ms INTEGER NOT NULL CHECK (vence_en_ms = adquirida_en_ms + 600000),
  inicio_uso_ms INTEGER NOT NULL,
  fin_uso_ms INTEGER NOT NULL CHECK (fin_uso_ms > inicio_uso_ms),
  UNIQUE (proceso_id, retencion_id)
) STRICT;

CREATE TABLE m05_a_retencion_unidades (
  proceso_id TEXT NOT NULL,
  retencion_id TEXT NOT NULL,
  establecimiento_id TEXT NOT NULL,
  unidad_id TEXT NOT NULL,
  PRIMARY KEY (retencion_id, unidad_id),
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, establecimiento_id)
    REFERENCES m05_a_inicios_gras(proceso_id, establecimiento_id) ON DELETE RESTRICT,
  FOREIGN KEY (establecimiento_id, unidad_id)
    REFERENCES cf01_unidades(establecimiento_id, id) ON DELETE RESTRICT
) STRICT;

CREATE INDEX m05_a_retencion_por_unidad
  ON m05_a_retencion_unidades (establecimiento_id, unidad_id, retencion_id);

CREATE TABLE m05_a_instantaneas_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  instantanea_json TEXT NOT NULL CHECK (json_valid(instantanea_json)),
  UNIQUE (proceso_id, retencion_id, condiciones_version, huella),
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT
) STRICT;
`;
