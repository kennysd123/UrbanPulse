// Delta aditivo M03 del DDL ratificado (tramo 1, dueño A1). SHA-256 del DDL consolidado:
// c45044a84ce4ad3c22119751522c0b6ad6a0c2039223f9afcd89b5bf796e55a3.
// No se registra aquí: A4 ordena los tramos, asigna versión y lo integra al coordinador (DF-A09).
// Requiere los padres v5 `recursos` y `usuarios_cuenta`.

export const TABLA_CONFIGURACIONES_GRAS = "m03_a_configuraciones_gras";

export const MIGRACION_CONFIGURACION_COMERCIAL_GRAS = `
CREATE TABLE m03_a_configuraciones_gras (
  recurso_id TEXT NOT NULL REFERENCES recursos(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  desde_ms INTEGER NOT NULL,
  hasta_ms INTEGER CHECK (hasta_ms > desde_ms),
  especificos_json TEXT NOT NULL CHECK (json_valid(especificos_json)),
  actor_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  registrada_en_ms INTEGER NOT NULL,
  PRIMARY KEY (recurso_id, revision),
  UNIQUE (recurso_id, desde_ms)
) STRICT;`;
