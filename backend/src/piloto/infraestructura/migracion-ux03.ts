// UX03-GEO01. Los pares anteriores no acreditan consentimiento para difundir un marcador.
export const MIGRACION_UX03 = `
ALTER TABLE establecimientos ADD COLUMN version_edicion INTEGER NOT NULL DEFAULT 0 CHECK(version_edicion >= 0);
ALTER TABLE establecimientos ADD COLUMN ubicacion_confirmada INTEGER NOT NULL DEFAULT 0
  CHECK(ubicacion_confirmada IN (0,1) AND (ubicacion_confirmada=0 OR (latitud IS NOT NULL AND longitud IS NOT NULL)));
ALTER TABLE establecimientos ADD COLUMN atencion_informativa TEXT
  CHECK(atencion_informativa IS NULL OR (categoria <> 'cancha' AND json_valid(atencion_informativa)
    AND json_type(atencion_informativa)='array' AND json_array_length(atencion_informativa)=7));

CREATE TABLE establecimientos_correcciones (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  version_base INTEGER NOT NULL CHECK(version_base >= 0),
  propuesta TEXT NOT NULL CHECK(json_valid(propuesta)),
  anterior TEXT NOT NULL CHECK(json_valid(anterior)),
  solicitante TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  creada_en INTEGER NOT NULL,
  estado TEXT NOT NULL CHECK(estado IN ('pendiente','aprobada','rechazada','invalidada')),
  revisor TEXT REFERENCES usuarios_cuenta(id),
  resuelta_en INTEGER,
  version_decision INTEGER,
  motivo TEXT NOT NULL CHECK(length(trim(motivo)) BETWEEN 1 AND 500),
  motivo_decision TEXT,
  CHECK(estado NOT IN ('aprobada','rechazada') OR
    (revisor IS NOT NULL AND resuelta_en IS NOT NULL AND version_decision IS NOT NULL
     AND motivo_decision IS NOT NULL AND length(trim(motivo_decision)) BETWEEN 1 AND 500)),
  CHECK(estado <> 'pendiente' OR (revisor IS NULL AND resuelta_en IS NULL AND version_decision IS NULL))
) STRICT;
CREATE UNIQUE INDEX correccion_pendiente ON establecimientos_correcciones(establecimiento_id) WHERE estado='pendiente';
CREATE INDEX correcciones_ficha ON establecimientos_correcciones(establecimiento_id, creada_en);

CREATE UNIQUE INDEX recurso_establecimiento_par ON recursos(establecimiento_id,id);
CREATE TABLE disponibilidad_limites_recurso (
  id TEXT PRIMARY KEY,
  establecimiento_id TEXT NOT NULL,
  recurso_id TEXT NOT NULL,
  desde TEXT NOT NULL CHECK(date(desde) IS NOT NULL AND date(desde)=desde),
  semana TEXT CHECK(semana IS NULL OR (json_valid(semana) AND json_type(semana)='array' AND json_array_length(semana)=7)),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  registrada_en INTEGER NOT NULL,
  antecedente TEXT,
  UNIQUE(establecimiento_id,recurso_id,id),
  FOREIGN KEY(establecimiento_id,recurso_id) REFERENCES recursos(establecimiento_id,id),
  FOREIGN KEY(establecimiento_id,recurso_id,antecedente) REFERENCES disponibilidad_limites_recurso(establecimiento_id,recurso_id,id)
) STRICT;
CREATE INDEX limites_por_vigencia ON disponibilidad_limites_recurso(establecimiento_id,recurso_id,desde,registrada_en);
CREATE TRIGGER limite_no_editar BEFORE UPDATE ON disponibilidad_limites_recurso
BEGIN SELECT RAISE(ABORT, 'Revisión inmutable'); END;
CREATE TRIGGER limite_no_borrar BEFORE DELETE ON disponibilidad_limites_recurso
BEGIN SELECT RAISE(ABORT, 'Revisión inmutable'); END;
`;
