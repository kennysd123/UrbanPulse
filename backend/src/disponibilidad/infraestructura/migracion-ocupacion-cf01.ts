export const MIGRACION_OCUPACION_CF01 = `
CREATE TABLE cf01_ocupaciones (
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision>0),
  establecimiento_id TEXT NOT NULL,
  revision_espacial INTEGER NOT NULL,
  recurso_id TEXT NOT NULL REFERENCES recursos(id),
  inicio INTEGER NOT NULL,
  fin INTEGER NOT NULL CHECK (inicio<fin),
  estado TEXT NOT NULL CHECK (estado IN ('vigente','revocada')),
  efectiva_en INTEGER NOT NULL,
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  datos TEXT NOT NULL CHECK (json_valid(datos)),
  PRIMARY KEY (id,revision),
  UNIQUE (establecimiento_id,id,revision),
  FOREIGN KEY (establecimiento_id,revision_espacial) REFERENCES cf01_espacio(establecimiento_id,revision)
) STRICT;
CREATE INDEX cf01_ocupaciones_ambito_periodo ON cf01_ocupaciones(establecimiento_id,inicio,fin);
CREATE TABLE cf01_ocupacion_unidades (
  establecimiento_id TEXT NOT NULL,
  ocupacion_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  unidad_id TEXT NOT NULL,
  PRIMARY KEY (ocupacion_id,revision,unidad_id),
  FOREIGN KEY (establecimiento_id,ocupacion_id,revision) REFERENCES cf01_ocupaciones(establecimiento_id,id,revision),
  FOREIGN KEY (establecimiento_id,unidad_id) REFERENCES cf01_unidades(establecimiento_id,id)
) STRICT;
CREATE INDEX cf01_ocupacion_unidades_unidad ON cf01_ocupacion_unidades(unidad_id,ocupacion_id,revision);
CREATE TABLE cf01_idempotencia (
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  comando TEXT NOT NULL,
  clave TEXT NOT NULL,
  peticion TEXT NOT NULL,
  respuesta TEXT NOT NULL CHECK (json_valid(respuesta)),
  PRIMARY KEY (actor,establecimiento_id,comando,clave)
) STRICT;
CREATE TABLE cf01_acreditaciones (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  registro TEXT NOT NULL CHECK (json_valid(registro)),
  huella TEXT NOT NULL,
  revocada_en INTEGER,
  revocada_por TEXT,
  motivo_revocacion TEXT
) STRICT;
CREATE INDEX cf01_acreditaciones_ambito ON cf01_acreditaciones(establecimiento_id,revocada_en);
`;
