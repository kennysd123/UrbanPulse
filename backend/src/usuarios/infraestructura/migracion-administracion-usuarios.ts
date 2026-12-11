/**
 * ADM01 (D-01/D-02/D-03, SQLite v9): solicitudes del rol propietario y eventos administrativos de cuentas.
 *
 * Las restricciones impiden estados parciales: una solicitud pendiente no tiene datos de decisión, una decidida
 * tiene actor y fecha, un rechazo tiene motivo y una decisión es inmutable. Los eventos de cuenta forman una
 * secuencia por cuenta, alternan suspensión y reactivación, coinciden con el estado de la cuenta y la concesión
 * del rol exige la solicitud aprobada por el mismo actor y el rol ya registrado en la misma transacción.
 */
export const DISTRITOS_SOLICITUD_PROPIETARIO = ["ayacucho", "san_juan_bautista", "carmen_alto",
  "jesus_nazareno", "quinua", "andres_avelino_caceres"] as const;

export const MIGRACION_ADMINISTRACION_USUARIOS = `
CREATE TABLE usuarios_solicitud_propietario (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  cuenta_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  estado TEXT NOT NULL CHECK (estado IN ('pendiente','aprobada','rechazada')),
  nombre_comercial TEXT NOT NULL CHECK (length(trim(nombre_comercial)) BETWEEN 1 AND 120),
  distrito TEXT NOT NULL CHECK (distrito IN (${DISTRITOS_SOLICITUD_PROPIETARIO.map(d => `'${d}'`).join(",")})),
  telefono TEXT NOT NULL CHECK (length(telefono) BETWEEN 9 AND 16 AND telefono GLOB '+[1-9]*' AND substr(telefono, 2) NOT GLOB '*[^0-9]*'),
  mensaje TEXT CHECK (mensaje IS NULL OR length(trim(mensaje)) BETWEEN 1 AND 500),
  creada_en INTEGER NOT NULL CHECK (creada_en >= 0),
  decidida_por TEXT REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  decidida_en INTEGER CHECK (decidida_en IS NULL OR decidida_en >= creada_en),
  motivo TEXT CHECK (motivo IS NULL OR length(trim(motivo)) BETWEEN 1 AND 500),
  CHECK ((estado = 'pendiente') = (decidida_por IS NULL)),
  CHECK ((estado = 'pendiente') = (decidida_en IS NULL)),
  CHECK ((estado = 'rechazada') = (motivo IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX usuarios_solicitud_pendiente_unica
  ON usuarios_solicitud_propietario(cuenta_id) WHERE estado = 'pendiente';
CREATE INDEX usuarios_solicitud_por_estado ON usuarios_solicitud_propietario(estado, creada_en, id);
CREATE INDEX usuarios_solicitud_por_cuenta ON usuarios_solicitud_propietario(cuenta_id, creada_en);
CREATE TRIGGER usuarios_solicitud_alta BEFORE INSERT ON usuarios_solicitud_propietario
WHEN NEW.estado <> 'pendiente'
BEGIN SELECT RAISE(ABORT, 'solicitud: alta solo pendiente'); END;
CREATE TRIGGER usuarios_solicitud_decision BEFORE UPDATE ON usuarios_solicitud_propietario
WHEN OLD.estado <> 'pendiente' OR NEW.estado = 'pendiente' OR NEW.id IS NOT OLD.id OR NEW.cuenta_id IS NOT OLD.cuenta_id
  OR NEW.nombre_comercial IS NOT OLD.nombre_comercial OR NEW.distrito IS NOT OLD.distrito
  OR NEW.telefono IS NOT OLD.telefono OR NEW.mensaje IS NOT OLD.mensaje OR NEW.creada_en IS NOT OLD.creada_en
  OR NEW.decidida_por = NEW.cuenta_id
  OR NOT EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.decidida_por AND r.rol = 'administrador')
BEGIN SELECT RAISE(ABORT, 'solicitud: decision invalida o repetida'); END;
CREATE TRIGGER usuarios_solicitud_historica BEFORE DELETE ON usuarios_solicitud_propietario
BEGIN SELECT RAISE(ABORT, 'solicitud: historica'); END;

CREATE TABLE usuarios_evento (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  cuenta_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  secuencia INTEGER NOT NULL CHECK (secuencia > 0),
  tipo TEXT NOT NULL CHECK (tipo IN ('suspension','reactivacion','rol_otorgado')),
  solicitud_id TEXT UNIQUE REFERENCES usuarios_solicitud_propietario(id) ON DELETE RESTRICT,
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  motivo TEXT CHECK (motivo IS NULL OR length(trim(motivo)) BETWEEN 1 AND 500),
  fecha INTEGER NOT NULL CHECK (fecha >= 0),
  UNIQUE (cuenta_id, secuencia),
  CHECK ((tipo = 'rol_otorgado') = (solicitud_id IS NOT NULL)),
  CHECK (tipo = 'rol_otorgado' OR motivo IS NOT NULL)
) STRICT;
CREATE INDEX usuarios_evento_por_cuenta ON usuarios_evento(cuenta_id, secuencia);
CREATE TRIGGER usuarios_evento_coherente BEFORE INSERT ON usuarios_evento
WHEN NEW.secuencia <> 1 + COALESCE((SELECT MAX(e.secuencia) FROM usuarios_evento e WHERE e.cuenta_id = NEW.cuenta_id), 0)
  OR NOT EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.actor AND r.rol = 'administrador')
  OR NEW.actor = NEW.cuenta_id
  OR (NEW.tipo IN ('suspension','reactivacion') AND (
    EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.cuenta_id AND r.rol = 'administrador')
    OR NEW.tipo = COALESCE((SELECT e.tipo FROM usuarios_evento e WHERE e.cuenta_id = NEW.cuenta_id
      AND e.tipo IN ('suspension','reactivacion') ORDER BY e.secuencia DESC LIMIT 1), 'reactivacion')
    OR (SELECT c.habilitada FROM usuarios_cuenta c WHERE c.id = NEW.cuenta_id) <> (CASE NEW.tipo WHEN 'suspension' THEN 0 ELSE 1 END)))
  OR (NEW.tipo = 'rol_otorgado' AND (
    NOT EXISTS (SELECT 1 FROM usuarios_solicitud_propietario s WHERE s.id = NEW.solicitud_id AND s.cuenta_id = NEW.cuenta_id
      AND s.estado = 'aprobada' AND s.decidida_por = NEW.actor AND s.decidida_en = NEW.fecha)
    OR NOT EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.cuenta_id AND r.rol = 'propietario')))
BEGIN SELECT RAISE(ABORT, 'evento de cuenta incoherente'); END;
CREATE TRIGGER usuarios_evento_inmutable_upd BEFORE UPDATE ON usuarios_evento
BEGIN SELECT RAISE(ABORT, 'evento de cuenta inmutable'); END;
CREATE TRIGGER usuarios_evento_inmutable_del BEFORE DELETE ON usuarios_evento
BEGIN SELECT RAISE(ABORT, 'evento de cuenta inmutable'); END;
`;
