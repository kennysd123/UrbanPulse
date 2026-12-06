export const MIGRACION_RESULTADO_INICIO_GRAS = `
CREATE TABLE m05_a_resultados_inicio (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE m05_a_idempotencia_inicio (
  perfil TEXT NOT NULL CHECK (perfil = 'https'),
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol = 'cliente'),
  comando TEXT NOT NULL CHECK (comando = 'iniciar_gras'),
  clave TEXT NOT NULL CHECK (length(clave) BETWEEN 16 AND 128 AND clave NOT GLOB '*[^A-Za-z0-9_-]*'),
  version_canon INTEGER NOT NULL CHECK (version_canon = 2),
  canon_json TEXT NOT NULL CHECK (json_valid(canon_json)),
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  proceso_id TEXT NOT NULL REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  PRIMARY KEY (perfil, actor_id, rol, comando, clave),
  FOREIGN KEY (proceso_id, actor_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT
) STRICT;
`;
