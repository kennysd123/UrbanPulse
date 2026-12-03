export const MIGRACION_RECURSOS = `
CREATE TABLE recursos (
  id TEXT PRIMARY KEY NOT NULL,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  modalidad TEXT NOT NULL CHECK (modalidad IN ('gras_sintetico','karaoke_box','salon','recreo')),
  activo INTEGER NOT NULL CHECK (activo IN (0,1)),
  capacidad_referencial INTEGER CHECK (capacidad_referencial IS NULL OR capacidad_referencial > 0),
  tarifa_concepto TEXT,
  tarifa_monto_centimos INTEGER,
  tarifa_moneda TEXT,
  tarifa_criterio TEXT,
  CHECK (
    (tarifa_concepto IS NULL AND tarifa_monto_centimos IS NULL AND tarifa_moneda IS NULL AND tarifa_criterio IS NULL)
    OR (
      tarifa_concepto IS NOT NULL AND length(trim(tarifa_concepto)) > 0
      AND tarifa_monto_centimos IS NOT NULL AND tarifa_monto_centimos >= 0
      AND tarifa_moneda = 'PEN'
      AND tarifa_criterio IN ('por_hora','por_evento','por_persona')
    )
  )
) STRICT;
CREATE INDEX recursos_por_establecimiento ON recursos(establecimiento_id, id COLLATE BINARY);`;
