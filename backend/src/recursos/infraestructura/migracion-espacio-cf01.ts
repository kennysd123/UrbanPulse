export const MIGRACION_ESPACIO_CF01 = `
CREATE TABLE cf01_unidades (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  UNIQUE (establecimiento_id,id)
) STRICT;
CREATE TABLE cf01_espacio (
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  revision INTEGER NOT NULL CHECK (revision>0),
  desde INTEGER NOT NULL,
  asignaciones TEXT NOT NULL CHECK (json_valid(asignaciones)),
  huella_propuesta TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  registrada_en INTEGER NOT NULL,
  PRIMARY KEY (establecimiento_id,revision),
  UNIQUE (establecimiento_id,desde)
) STRICT;`;
