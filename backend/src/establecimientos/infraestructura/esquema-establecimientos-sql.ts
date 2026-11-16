export const DDL_ESTABLECIMIENTOS = `PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS demo_establecimientos (
  establecimiento_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(establecimiento_id) = 'text' AND length(trim(establecimiento_id)) > 0),
  nombre_publico TEXT NOT NULL CHECK (typeof(nombre_publico) = 'text' AND length(trim(nombre_publico)) > 0),
  categoria TEXT NOT NULL CHECK (typeof(categoria) = 'text' AND categoria IN ('cancha', 'karaoke', 'salon', 'recreo')),
  descripcion_publica TEXT CHECK (descripcion_publica IS NULL OR (typeof(descripcion_publica) = 'text' AND length(trim(descripcion_publica)) > 0)),
  distrito TEXT NOT NULL CHECK (typeof(distrito) = 'text' AND distrito IN ('ayacucho', 'san_juan_bautista', 'carmen_alto', 'jesus_nazareno', 'quinua', 'andres_avelino_caceres')),
  direccion_civil TEXT NOT NULL CHECK (typeof(direccion_civil) = 'text' AND length(trim(direccion_civil)) > 0),
  referencia_ubicacion TEXT CHECK (referencia_ubicacion IS NULL OR (typeof(referencia_ubicacion) = 'text' AND length(trim(referencia_ubicacion)) > 0)),
  latitud REAL CHECK (
    (latitud IS NULL AND longitud IS NULL) OR
    (latitud IS NOT NULL AND longitud IS NOT NULL AND typeof(latitud) IN ('real', 'integer') AND typeof(longitud) IN ('real', 'integer') AND latitud BETWEEN -90.0 AND 90.0 AND longitud BETWEEN -180.0 AND 180.0)
  ),
  longitud REAL CHECK (
    (latitud IS NULL AND longitud IS NULL) OR
    (latitud IS NOT NULL AND longitud IS NOT NULL AND typeof(latitud) IN ('real', 'integer') AND typeof(longitud) IN ('real', 'integer') AND latitud BETWEEN -90.0 AND 90.0 AND longitud BETWEEN -180.0 AND 180.0)
  ),
  estado_publicacion TEXT NOT NULL DEFAULT 'borrador' CHECK (typeof(estado_publicacion) = 'text' AND estado_publicacion IN ('borrador', 'publicado', 'retirado')),
  condiciones_json TEXT NOT NULL DEFAULT '[]' CHECK (typeof(condiciones_json) = 'text' AND json_valid(condiciones_json)),
  servicios_json TEXT NOT NULL DEFAULT '[]' CHECK (typeof(servicios_json) = 'text' AND json_valid(servicios_json)),
  horarios_json TEXT NOT NULL DEFAULT '[]' CHECK (typeof(horarios_json) = 'text' AND json_valid(horarios_json)),
  tarifas_json TEXT NOT NULL DEFAULT '[]' CHECK (typeof(tarifas_json) = 'text' AND json_valid(tarifas_json)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS demo_recursos_establecimiento (
  recurso_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  establecimiento_id TEXT NOT NULL CHECK (typeof(establecimiento_id) = 'text' AND length(trim(establecimiento_id)) > 0),
  nombre_recurso TEXT NOT NULL CHECK (typeof(nombre_recurso) = 'text' AND length(trim(nombre_recurso)) > 0),
  modalidad TEXT NOT NULL CHECK (typeof(modalidad) = 'text' AND length(trim(modalidad)) > 0),
  capacidad_referencial INTEGER CHECK (capacidad_referencial IS NULL OR (typeof(capacidad_referencial) = 'integer' AND capacidad_referencial > 0)),
  tarifa_monto_centimos INTEGER,
  tarifa_moneda TEXT,
  tarifa_criterio TEXT,
  tarifa_concepto TEXT,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (typeof(activo) = 'integer' AND activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (establecimiento_id) REFERENCES demo_establecimientos(establecimiento_id) ON DELETE RESTRICT,
  CONSTRAINT chk_tarifa_integridad CHECK (
    (
      tarifa_monto_centimos IS NULL AND
      tarifa_moneda IS NULL AND
      tarifa_criterio IS NULL AND
      tarifa_concepto IS NULL
    )
    OR
    (
      tarifa_monto_centimos IS NOT NULL AND
      tarifa_moneda IS NOT NULL AND
      tarifa_criterio IS NOT NULL AND
      tarifa_concepto IS NOT NULL AND
      typeof(tarifa_monto_centimos) = 'integer' AND
      tarifa_monto_centimos >= 0 AND
      typeof(tarifa_moneda) = 'text' AND
      tarifa_moneda = 'PEN' AND
      typeof(tarifa_criterio) = 'text' AND
      tarifa_criterio IN ('por_hora', 'por_evento', 'por_persona') AND
      typeof(tarifa_concepto) = 'text' AND
      length(trim(tarifa_concepto)) > 0
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_demo_est_pub_id
  ON demo_establecimientos (estado_publicacion, establecimiento_id COLLATE BINARY ASC);

CREATE INDEX IF NOT EXISTS idx_demo_est_pub_cat_id
  ON demo_establecimientos (estado_publicacion, categoria, establecimiento_id COLLATE BINARY ASC);

CREATE INDEX IF NOT EXISTS idx_demo_est_pub_dist_id
  ON demo_establecimientos (estado_publicacion, distrito, establecimiento_id COLLATE BINARY ASC);

CREATE INDEX IF NOT EXISTS idx_demo_rec_est_activo_id
  ON demo_recursos_establecimiento (establecimiento_id, activo, recurso_id COLLATE BINARY ASC);
`;
