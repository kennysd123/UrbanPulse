/**
 * ADM01 (D-05, SQLite v9): acreditación técnica de ámbito de instancia emitida por el operador.
 *
 * Como máximo una vigente. El registro y su huella son inmutables; la única transición admitida es de vigente a un
 * estado final (revocada, sustituida, invalidada o vencida) con instante, principal y motivo. No se borra nada.
 */
export const MIGRACION_ACREDITACION_INSTANCIA = `
CREATE TABLE disponibilidad_acreditacion_instancia (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  registro TEXT NOT NULL CHECK (json_valid(registro) AND json_extract(registro, '$.id') = id
    AND json_extract(registro, '$.manifiesto.ambito') = 'instancia'),
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  emitida_en INTEGER NOT NULL CHECK (emitida_en >= 0 AND emitida_en = json_extract(registro, '$.emitidaEn')),
  vence_en INTEGER NOT NULL CHECK (vence_en > emitida_en AND vence_en = json_extract(registro, '$.manifiesto.venceEn')),
  vigente INTEGER UNIQUE CHECK (vigente IS NULL OR vigente = 1),
  estado_final TEXT CHECK (estado_final IS NULL OR estado_final IN ('revocada','sustituida','invalidada','vencida')),
  finalizada_en INTEGER,
  finalizada_por TEXT,
  motivo TEXT,
  CHECK ((vigente IS NULL) = (estado_final IS NOT NULL)),
  CHECK ((estado_final IS NULL) = (finalizada_en IS NULL)),
  CHECK ((estado_final IS NULL) = (finalizada_por IS NULL)),
  CHECK ((estado_final IS NULL) = (motivo IS NULL)),
  CHECK (motivo IS NULL OR length(trim(motivo)) BETWEEN 1 AND 256)
) STRICT;
CREATE TRIGGER disponibilidad_acreditacion_instancia_alta BEFORE INSERT ON disponibilidad_acreditacion_instancia
WHEN NEW.vigente IS NOT 1
BEGIN SELECT RAISE(ABORT, 'acreditacion de instancia: alta solo vigente'); END;
CREATE TRIGGER disponibilidad_acreditacion_instancia_final BEFORE UPDATE ON disponibilidad_acreditacion_instancia
WHEN OLD.vigente IS NOT 1 OR NEW.vigente IS NOT NULL OR NEW.id IS NOT OLD.id OR NEW.registro IS NOT OLD.registro
  OR NEW.huella IS NOT OLD.huella OR NEW.emitida_en IS NOT OLD.emitida_en OR NEW.vence_en IS NOT OLD.vence_en
BEGIN SELECT RAISE(ABORT, 'acreditacion de instancia: transicion invalida'); END;
CREATE TRIGGER disponibilidad_acreditacion_instancia_historica BEFORE DELETE ON disponibilidad_acreditacion_instancia
BEGIN SELECT RAISE(ABORT, 'acreditacion de instancia: historica'); END;
`;
