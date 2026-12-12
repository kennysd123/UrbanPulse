/**
 * ADM01-E (SQLite v10): metadatos de las galerías de establecimientos y recursos, y obligaciones de limpieza.
 *
 * Migración aditiva de dos tablas: no modifica tablas ni migraciones históricas. Los archivos viven en el
 * almacenamiento de objetos (local o Cloudflare R2); SQLite guarda solo metadatos y claves generadas por el servidor,
 * nunca BLOB, Base64 ni URL firmadas. Las restricciones impiden estados parciales: una portada y un orden únicos por
 * galería disponible, orden solo en disponibles, recurso perteneciente al establecimiento y clave idempotente única
 * mientras la carga está en curso o disponible.
 */
export const MIGRACION_MULTIMEDIA = `
CREATE TABLE multimedia_fotografias (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  galeria TEXT NOT NULL,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id),
  recurso_id TEXT REFERENCES recursos(id),
  estado TEXT NOT NULL CHECK (estado IN ('pendiente','disponible','fallida','eliminada')),
  proveedor TEXT NOT NULL CHECK (proveedor IN ('local','r2','memoria')),
  clave_principal TEXT NOT NULL UNIQUE CHECK (length(clave_principal) BETWEEN 1 AND 512),
  clave_miniatura TEXT NOT NULL UNIQUE CHECK (length(clave_miniatura) BETWEEN 1 AND 512),
  tipo_contenido TEXT NOT NULL CHECK (tipo_contenido = 'image/webp'),
  ancho INTEGER NOT NULL CHECK (ancho > 0),
  alto INTEGER NOT NULL CHECK (alto > 0),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  ancho_miniatura INTEGER NOT NULL CHECK (ancho_miniatura > 0),
  alto_miniatura INTEGER NOT NULL CHECK (alto_miniatura > 0),
  bytes_miniatura INTEGER NOT NULL CHECK (bytes_miniatura > 0),
  formato_origen TEXT NOT NULL CHECK (formato_origen IN ('jpeg','png','webp')),
  bytes_origen INTEGER NOT NULL CHECK (bytes_origen > 0),
  huella_origen TEXT NOT NULL CHECK (length(huella_origen) = 64),
  orden INTEGER,
  portada INTEGER NOT NULL DEFAULT 0 CHECK (portada IN (0,1)),
  reemplaza_id TEXT REFERENCES multimedia_fotografias(id),
  clave_idempotencia TEXT CHECK (clave_idempotencia IS NULL OR length(clave_idempotencia) BETWEEN 16 AND 64),
  creada_por TEXT NOT NULL REFERENCES usuarios_cuenta(id),
  creada_en INTEGER NOT NULL,
  disponible_en INTEGER,
  actualizada_por TEXT REFERENCES usuarios_cuenta(id),
  actualizada_en INTEGER,
  baja_por TEXT REFERENCES usuarios_cuenta(id),
  baja_en INTEGER,
  motivo_baja TEXT CHECK (motivo_baja IS NULL OR motivo_baja IN ('eliminacion','reemplazo','carga_fallida','carga_vencida')),
  CHECK (galeria = establecimiento_id || '/' || COALESCE(recurso_id, '')),
  CHECK ((estado = 'disponible') = (orden IS NOT NULL AND orden > 0)),
  CHECK (portada = 0 OR estado = 'disponible'),
  CHECK ((estado IN ('fallida','eliminada')) = (motivo_baja IS NOT NULL AND baja_en IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX multimedia_orden_unico ON multimedia_fotografias(galeria, orden) WHERE estado = 'disponible';
CREATE UNIQUE INDEX multimedia_portada_unica ON multimedia_fotografias(galeria) WHERE portada = 1;
CREATE UNIQUE INDEX multimedia_idempotencia ON multimedia_fotografias(galeria, clave_idempotencia)
  WHERE clave_idempotencia IS NOT NULL AND estado IN ('pendiente','disponible');
CREATE INDEX multimedia_por_galeria ON multimedia_fotografias(galeria, estado, orden);
CREATE INDEX multimedia_pendientes ON multimedia_fotografias(estado, creada_en) WHERE estado = 'pendiente';
CREATE TRIGGER multimedia_recurso_del_establecimiento BEFORE INSERT ON multimedia_fotografias
WHEN NEW.recurso_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM recursos r WHERE r.id = NEW.recurso_id AND r.establecimiento_id = NEW.establecimiento_id)
BEGIN SELECT RAISE(ABORT, 'recurso ajeno al establecimiento'); END;
CREATE TABLE multimedia_limpiezas (
  clave TEXT PRIMARY KEY NOT NULL CHECK (length(clave) BETWEEN 1 AND 512),
  proveedor TEXT NOT NULL CHECK (proveedor IN ('local','r2','memoria')),
  fotografia_id TEXT NOT NULL REFERENCES multimedia_fotografias(id),
  motivo TEXT NOT NULL CHECK (motivo IN ('eliminacion','reemplazo','carga_fallida','carga_vencida')),
  creada_en INTEGER NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  proximo_intento INTEGER NOT NULL,
  ultimo_error TEXT CHECK (ultimo_error IS NULL OR length(ultimo_error) <= 64),
  resuelta_en INTEGER
) STRICT;
CREATE INDEX multimedia_limpiezas_pendientes ON multimedia_limpiezas(proveedor, proximo_intento) WHERE resuelta_en IS NULL;`;
