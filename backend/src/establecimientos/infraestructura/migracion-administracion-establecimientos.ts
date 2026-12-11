/**
 * ADM01 (D-04/D-12, SQLite v9): estado administrativo reversible y eventos administrativos del establecimiento.
 *
 * El estado de publicación (`establecimientos.estado`) no cambia: el administrativo es otra dimensión. La ausencia
 * de fila equivale a `activo`. Cada cambio de estado alterna y coincide con su evento en la misma transacción; un
 * evento repetido o sin el estado correspondiente se rechaza. Observaciones y ediciones publicadas son eventos
 * inmutables con su detalle JSON (valores anteriores incluidos).
 */
export const MIGRACION_ADMINISTRACION_ESTABLECIMIENTOS = `
CREATE TABLE establecimientos_estado_administrativo (
  establecimiento_id TEXT PRIMARY KEY NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  estado TEXT NOT NULL CHECK (estado IN ('activo','suspendido')),
  motivo TEXT NOT NULL CHECK (length(trim(motivo)) BETWEEN 1 AND 500),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  fecha INTEGER NOT NULL CHECK (fecha >= 0)
) STRICT;
CREATE INDEX establecimientos_estado_administrativo_por_estado ON establecimientos_estado_administrativo(estado, establecimiento_id);
CREATE TRIGGER establecimientos_estado_administrativo_alta BEFORE INSERT ON establecimientos_estado_administrativo
WHEN NEW.estado <> 'suspendido'
  OR (SELECT e.estado FROM establecimientos e WHERE e.id = NEW.establecimiento_id) = 'retirado'
  OR NOT EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.actor AND r.rol = 'administrador')
BEGIN SELECT RAISE(ABORT, 'estado administrativo: alta invalida'); END;
CREATE TRIGGER establecimientos_estado_administrativo_cambio BEFORE UPDATE ON establecimientos_estado_administrativo
WHEN NEW.estado = OLD.estado OR NEW.establecimiento_id IS NOT OLD.establecimiento_id OR NEW.fecha < OLD.fecha
  OR (SELECT e.estado FROM establecimientos e WHERE e.id = NEW.establecimiento_id) = 'retirado'
  OR NOT EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = NEW.actor AND r.rol = 'administrador')
BEGIN SELECT RAISE(ABORT, 'estado administrativo: transicion invalida o repetida'); END;
CREATE TRIGGER establecimientos_estado_administrativo_historico BEFORE DELETE ON establecimientos_estado_administrativo
BEGIN SELECT RAISE(ABORT, 'estado administrativo: historico'); END;

CREATE TABLE establecimientos_evento (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('suspension','reactivacion','observacion','observacion_atendida','edicion_publicada')),
  detalle TEXT NOT NULL CHECK (json_valid(detalle) AND json_type(detalle) = 'object'),
  actor TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  fecha INTEGER NOT NULL CHECK (fecha >= 0),
  CHECK (tipo NOT IN ('suspension','reactivacion') OR length(trim(json_extract(detalle, '$.motivo'))) BETWEEN 1 AND 500),
  CHECK (tipo <> 'observacion' OR length(trim(json_extract(detalle, '$.texto'))) BETWEEN 1 AND 1000),
  CHECK (tipo <> 'observacion_atendida' OR json_type(detalle, '$.observacionId') = 'text'),
  CHECK (tipo <> 'edicion_publicada' OR (json_type(detalle, '$.anterior') = 'object' AND json_type(detalle, '$.nuevo') = 'object'))
) STRICT;
CREATE INDEX establecimientos_evento_por_ficha ON establecimientos_evento(establecimiento_id, fecha, id);
CREATE UNIQUE INDEX establecimientos_observacion_atendida_unica
  ON establecimientos_evento(json_extract(detalle, '$.observacionId')) WHERE tipo = 'observacion_atendida';
CREATE TRIGGER establecimientos_evento_coherente BEFORE INSERT ON establecimientos_evento
WHEN (NEW.tipo IN ('suspension','reactivacion') AND NOT EXISTS (SELECT 1 FROM establecimientos_estado_administrativo a
    WHERE a.establecimiento_id = NEW.establecimiento_id AND a.actor = NEW.actor AND a.fecha = NEW.fecha
      AND a.motivo = json_extract(NEW.detalle, '$.motivo')
      AND a.estado = (CASE NEW.tipo WHEN 'suspension' THEN 'suspendido' ELSE 'activo' END)))
  OR (NEW.tipo IN ('suspension','reactivacion','observacion') AND NOT EXISTS (SELECT 1 FROM usuarios_rol r
    WHERE r.cuenta_id = NEW.actor AND r.rol = 'administrador'))
  OR (NEW.tipo = 'observacion' AND (SELECT e.estado FROM establecimientos e WHERE e.id = NEW.establecimiento_id) <> 'borrador')
  OR (NEW.tipo = 'observacion_atendida' AND NOT EXISTS (SELECT 1 FROM establecimientos_evento o
    WHERE o.id = json_extract(NEW.detalle, '$.observacionId') AND o.tipo = 'observacion' AND o.establecimiento_id = NEW.establecimiento_id))
  OR (NEW.tipo = 'edicion_publicada' AND NOT EXISTS (SELECT 1 FROM establecimientos_titularidad t
    WHERE t.establecimiento_id = NEW.establecimiento_id AND t.titular_id = NEW.actor))
BEGIN SELECT RAISE(ABORT, 'evento de establecimiento incoherente'); END;
CREATE TRIGGER establecimientos_evento_inmutable_upd BEFORE UPDATE ON establecimientos_evento
BEGIN SELECT RAISE(ABORT, 'evento de establecimiento inmutable'); END;
CREATE TRIGGER establecimientos_evento_inmutable_del BEFORE DELETE ON establecimientos_evento
BEGIN SELECT RAISE(ABORT, 'evento de establecimiento inmutable'); END;
`;
