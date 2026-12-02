export const MIGRACION_ESTABLECIMIENTOS = `
CREATE TABLE establecimientos (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  categoria TEXT NOT NULL CHECK (categoria IN ('cancha','karaoke','salon','recreo')),
  descripcion TEXT,
  distrito TEXT NOT NULL CHECK (distrito IN ('ayacucho','san_juan_bautista','carmen_alto',
    'jesus_nazareno','quinua','andres_avelino_caceres')),
  direccion TEXT NOT NULL CHECK (length(trim(direccion)) > 0),
  referencia TEXT,
  latitud REAL,
  longitud REAL,
  estado TEXT NOT NULL CHECK (estado IN ('borrador','publicado','retirado')),
  numero TEXT,
  autoriza INTEGER NOT NULL CHECK (autoriza IN (0,1) AND (numero IS NOT NULL OR autoriza = 0)),
  CHECK ((latitud IS NULL AND longitud IS NULL) OR
    (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180))
) STRICT;
CREATE INDEX establecimientos_visibilidad ON establecimientos(estado, id);
CREATE TABLE establecimientos_titularidad (
  establecimiento_id TEXT PRIMARY KEY NOT NULL REFERENCES establecimientos(id),
  titular_id TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  referencia TEXT NOT NULL,
  origen TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  fecha INTEGER NOT NULL
) STRICT;
CREATE INDEX establecimientos_por_titular ON establecimientos_titularidad(titular_id, establecimiento_id);
CREATE TABLE establecimientos_historial_estado (
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  anterior TEXT CHECK (anterior IN ('borrador','publicado','retirado')),
  nuevo TEXT NOT NULL CHECK (nuevo IN ('borrador','publicado','retirado')),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  fecha INTEGER NOT NULL,
  motivo TEXT,
  UNIQUE (establecimiento_id, nuevo)
) STRICT;
CREATE TABLE establecimientos_historial_contacto (
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  anterior_numero TEXT,
  anterior_autoriza INTEGER NOT NULL CHECK (anterior_autoriza IN (0,1)),
  numero TEXT,
  autoriza INTEGER NOT NULL CHECK (autoriza IN (0,1)),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  fecha INTEGER NOT NULL
) STRICT;`;
