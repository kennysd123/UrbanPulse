export const MIGRACION_DISPONIBILIDAD = `
CREATE TABLE disponibilidad_instancia (
  unica INTEGER PRIMARY KEY CHECK (unica=1),
  instancia TEXT NOT NULL UNIQUE,
  huella_esquema TEXT NOT NULL,
  entorno TEXT
) STRICT;
CREATE TABLE disponibilidad_alcance_version (
  establecimiento_id TEXT PRIMARY KEY REFERENCES establecimientos(id),
  version INTEGER NOT NULL CHECK (version > 0)
) STRICT;
CREATE TRIGGER disponibilidad_cambio_espacial AFTER UPDATE OF distrito,direccion,latitud,longitud ON establecimientos
WHEN OLD.distrito IS NOT NEW.distrito OR OLD.direccion IS NOT NEW.direccion
  OR OLD.latitud IS NOT NEW.latitud OR OLD.longitud IS NOT NEW.longitud
BEGIN
  INSERT INTO disponibilidad_alcance_version VALUES (NEW.id,1)
  ON CONFLICT (establecimiento_id) DO UPDATE SET version=version+1;
END;
CREATE TABLE disponibilidad_horarios (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  desde TEXT NOT NULL,
  semana TEXT NOT NULL CHECK (json_valid(semana)),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  registrada_en INTEGER NOT NULL,
  antecedente TEXT,
  UNIQUE (establecimiento_id, id),
  FOREIGN KEY (establecimiento_id, antecedente) REFERENCES disponibilidad_horarios(establecimiento_id, id)
) STRICT;
CREATE INDEX disponibilidad_vigencias ON disponibilidad_horarios(establecimiento_id, desde);
CREATE TABLE disponibilidad_selector (
  establecimiento_id TEXT PRIMARY KEY,
  revision TEXT NOT NULL,
  FOREIGN KEY (establecimiento_id, revision) REFERENCES disponibilidad_horarios(establecimiento_id, id)
) STRICT;
CREATE TABLE disponibilidad_procedencia_recurso (
  recurso_id TEXT PRIMARY KEY REFERENCES recursos(id),
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id)
) STRICT;
CREATE TRIGGER disponibilidad_alta_recurso AFTER INSERT ON recursos
BEGIN
  INSERT INTO disponibilidad_procedencia_recurso VALUES (NEW.id, NEW.establecimiento_id);
END;
CREATE TABLE disponibilidad_acreditaciones (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  registro TEXT NOT NULL CHECK (json_valid(registro)),
  huella TEXT NOT NULL
) STRICT;
CREATE TABLE disponibilidad_acreditaciones_vigentes (
  establecimiento_id TEXT PRIMARY KEY REFERENCES establecimientos(id),
  acreditacion_id TEXT NOT NULL UNIQUE REFERENCES disponibilidad_acreditaciones(id)
) STRICT;
CREATE TABLE disponibilidad_acreditaciones_eventos (
  acreditacion_id TEXT PRIMARY KEY REFERENCES disponibilidad_acreditaciones(id),
  estado TEXT NOT NULL CHECK (estado IN ('revocada','sustituida','invalidada','vencida')),
  operador TEXT NOT NULL,
  instante INTEGER NOT NULL,
  motivo TEXT NOT NULL
) STRICT;`;
