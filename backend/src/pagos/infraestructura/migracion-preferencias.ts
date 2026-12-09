// Delta modular candidato de R2B sobre v7. Sin versión global asignada ni registro en la
// migración conjunta: el custodio SQLite decide orden, versión y reacreditación de huella.
// El coordinador de prueba controla la transacción.
export const DDL_VINCULOS_MP = `
CREATE TABLE m08_mp_vinculos (
  receptor_id TEXT NOT NULL,
  propietario_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version > 0),
  app TEXT NOT NULL CHECK(length(app) > 0),
  entorno TEXT NOT NULL DEFAULT 'aislado' CHECK(entorno = 'aislado'),
  vendedor TEXT NOT NULL CHECK(length(vendedor) > 0),
  ambiente TEXT NOT NULL CHECK(ambiente IN ('sandbox_explicito','identidad_sintetica')),
  alcances TEXT NOT NULL,
  secreto_ref TEXT NOT NULL UNIQUE,
  vence INTEGER NOT NULL,
  creado_en INTEGER NOT NULL CHECK(vence > creado_en),
  estado TEXT NOT NULL CHECK(estado IN ('activo','renovando','suspendido','revocado','sustituido')),
  -- public_key del vendedor (respuesta OAuth de este vínculo). NULL en vínculos históricos o sin clave coherente.
  -- Solo claves de prueba: DH-MP-04 (credenciales de producción) no está autorizada.
  clave_publica TEXT CHECK(clave_publica IS NULL OR (length(clave_publica) = 41 AND
    clave_publica GLOB 'TEST-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]-*' AND
    substr(clave_publica, 6) NOT GLOB '*[^0-9a-f-]*')),
  PRIMARY KEY(receptor_id, version),
  FOREIGN KEY(receptor_id, propietario_id) REFERENCES m08_a_receptores(receptor_id, propietario_id)
) STRICT;
CREATE UNIQUE INDEX mp_receptor_vigente ON m08_mp_vinculos(receptor_id)
  WHERE estado IN ('activo','renovando','suspendido');
CREATE UNIQUE INDEX mp_vendedor_vigente ON m08_mp_vinculos(app, entorno, vendedor)
  WHERE estado IN ('activo','renovando','suspendido');
CREATE UNIQUE INDEX mp_clave_publica_vigente ON m08_mp_vinculos(clave_publica)
  WHERE clave_publica IS NOT NULL AND estado IN ('activo','renovando','suspendido');
CREATE TRIGGER mp_vinculo_fijo BEFORE UPDATE ON m08_mp_vinculos
WHEN NEW.receptor_id <> OLD.receptor_id OR NEW.propietario_id <> OLD.propietario_id
 OR NEW.version <> OLD.version OR NEW.app <> OLD.app OR NEW.entorno <> OLD.entorno
 OR NEW.vendedor <> OLD.vendedor OR NEW.ambiente <> OLD.ambiente OR NEW.alcances <> OLD.alcances
 OR NEW.secreto_ref <> OLD.secreto_ref OR NEW.vence <> OLD.vence OR NEW.creado_en <> OLD.creado_en
 OR NEW.clave_publica IS NOT OLD.clave_publica
 OR OLD.estado IN ('revocado','sustituido')
BEGIN SELECT RAISE(ABORT,'vinculo inmutable'); END;
CREATE TRIGGER mp_vinculo_historico BEFORE DELETE ON m08_mp_vinculos
BEGIN SELECT RAISE(ABORT,'vinculo inmutable'); END;`;

export const DDL_CHECKOUT_MP = `
CREATE TABLE m08_mp_checkout (
  intento_id TEXT PRIMARY KEY,
  proveedor TEXT NOT NULL DEFAULT 'mp-preferencias' CHECK(proveedor IN ('mp-preferencias','mp-payments')),
  entorno TEXT NOT NULL DEFAULT 'aislado' CHECK(entorno = 'aislado'),
  receptor_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  desde INTEGER NOT NULL,
  vence INTEGER NOT NULL CHECK(vence > desde),
  politica TEXT NOT NULL CHECK(length(politica) > 0),
  comision INTEGER CHECK(comision >= 0),
  consumido INTEGER NOT NULL DEFAULT 0 CHECK(consumido IN (0,1)),
  preferencia TEXT UNIQUE,
  CHECK(proveedor = 'mp-preferencias' OR preferencia IS NULL),
  FOREIGN KEY(intento_id, proveedor, entorno) REFERENCES m08_c_intentos(intento_id, proveedor, entorno),
  FOREIGN KEY(receptor_id, version) REFERENCES m08_mp_vinculos(receptor_id, version)
) STRICT;
CREATE INDEX mp_checkout_vinculo ON m08_mp_checkout(receptor_id, version);
CREATE TRIGGER mp_checkout_fijo BEFORE UPDATE ON m08_mp_checkout
WHEN NEW.intento_id <> OLD.intento_id OR NEW.proveedor <> OLD.proveedor OR NEW.receptor_id <> OLD.receptor_id OR NEW.version <> OLD.version
 OR NEW.desde <> OLD.desde OR NEW.vence <> OLD.vence OR NEW.politica <> OLD.politica
 OR NEW.comision IS NOT OLD.comision OR NEW.consumido < OLD.consumido
 OR (OLD.preferencia IS NOT NULL AND NEW.preferencia IS NOT OLD.preferencia)
BEGIN SELECT RAISE(ABORT,'checkout inmutable'); END;
CREATE TRIGGER mp_checkout_historico BEFORE DELETE ON m08_mp_checkout
BEGIN SELECT RAISE(ABORT,'checkout inmutable'); END;`;

export const DDL_RECURSOS_MP = `
CREATE TABLE m08_mp_recursos (
  tipo TEXT NOT NULL CHECK(tipo IN ('preferencia','pago')),
  remoto TEXT NOT NULL CHECK(length(remoto) BETWEEN 1 AND 128),
  intento_id TEXT NOT NULL REFERENCES m08_mp_checkout(intento_id),
  observado_en INTEGER NOT NULL,
  PRIMARY KEY(tipo, remoto)
) STRICT;
CREATE INDEX mp_recursos_intento ON m08_mp_recursos(intento_id, tipo);
CREATE TRIGGER mp_recurso_fijo BEFORE UPDATE ON m08_mp_recursos
BEGIN SELECT RAISE(ABORT,'recurso inmutable'); END;
CREATE TRIGGER mp_recurso_historico BEFORE DELETE ON m08_mp_recursos
BEGIN SELECT RAISE(ABORT,'recurso inmutable'); END;`;

// Un aviso autenticado sin atribución segura conserva intento_id nulo hasta reconsultar.
export const DDL_AVISOS_MP = `
CREATE TABLE m08_mp_avisos (
  app TEXT NOT NULL,
  entrega TEXT NOT NULL,
  huella TEXT NOT NULL CHECK(length(huella) = 64),
  pago TEXT NOT NULL CHECK(length(pago) BETWEEN 1 AND 128),
  vendedor TEXT,
  intento_id TEXT REFERENCES m08_mp_checkout(intento_id),
  recibido INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','procesado','contradictorio')),
  lease_hasta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(app, entrega, huella)
) STRICT;
CREATE INDEX mp_avisos_pendientes ON m08_mp_avisos(estado, lease_hasta, recibido);
CREATE INDEX mp_avisos_intento ON m08_mp_avisos(intento_id, estado);
CREATE TRIGGER mp_aviso_fijo BEFORE UPDATE ON m08_mp_avisos
WHEN NEW.app <> OLD.app OR NEW.entrega <> OLD.entrega OR NEW.huella <> OLD.huella
 OR NEW.pago <> OLD.pago OR NEW.vendedor IS NOT OLD.vendedor OR NEW.recibido <> OLD.recibido
 OR (OLD.intento_id IS NOT NULL AND NEW.intento_id IS NOT OLD.intento_id)
 OR (OLD.estado <> 'pendiente' AND NEW.estado <> OLD.estado)
BEGIN SELECT RAISE(ABORT,'aviso inmutable'); END;
CREATE TRIGGER mp_aviso_historico BEFORE DELETE ON m08_mp_avisos
BEGIN SELECT RAISE(ABORT,'aviso inmutable'); END;`;

// Custodia OAuth durable (quinta tabla, autorizada en FUNCTIONAL-COMPLETION-01). Una fila
// verificador es la autorización pendiente y su verifier PKCE cifrado. Una fila credencial guarda
// el material delegado cifrado de un vínculo. Ningún secreto en claro: solo AES-256-GCM con clave
// externa versionada. Descartar borra nonce y cifrado y deja la fila como rastro no secreto.
export const DDL_CUSTODIA_MP = `
CREATE TABLE m08_mp_custodia (
  ref TEXT PRIMARY KEY CHECK(length(ref) BETWEEN 32 AND 64),
  clase TEXT NOT NULL CHECK(clase IN ('verificador','credencial')),
  clave_version INTEGER NOT NULL CHECK(clave_version > 0),
  nonce BLOB CHECK(nonce IS NULL OR length(nonce) = 12),
  cifrado BLOB CHECK(cifrado IS NULL OR length(cifrado) BETWEEN 17 AND 16400),
  creado INTEGER NOT NULL,
  descartado INTEGER CHECK(descartado IS NULL OR descartado >= creado),
  estado_hash TEXT UNIQUE CHECK(estado_hash IS NULL OR (length(estado_hash) = 64 AND estado_hash NOT GLOB '*[^0-9a-f]*')),
  actor_id TEXT,
  receptor_id TEXT,
  propietario_id TEXT,
  app TEXT,
  redirect_uri TEXT CHECK(redirect_uri IS NULL OR redirect_uri GLOB 'https://*'),
  vence INTEGER,
  consumido INTEGER CHECK(consumido IS NULL OR consumido >= creado),
  CHECK((descartado IS NULL) = (nonce IS NOT NULL AND cifrado IS NOT NULL)),
  CHECK(clase = 'verificador' OR estado_hash IS NULL),
  CHECK((estado_hash IS NULL AND actor_id IS NULL AND receptor_id IS NULL AND propietario_id IS NULL AND app IS NULL
      AND redirect_uri IS NULL AND vence IS NULL AND consumido IS NULL)
    OR (estado_hash IS NOT NULL AND actor_id IS NOT NULL AND receptor_id IS NOT NULL AND propietario_id IS NOT NULL
      AND length(app) > 0 AND redirect_uri IS NOT NULL AND vence > creado)),
  FOREIGN KEY(receptor_id, propietario_id) REFERENCES m08_a_receptores(receptor_id, propietario_id)
) STRICT;
CREATE INDEX mp_custodia_depuracion ON m08_mp_custodia(clase, descartado, creado);
CREATE TRIGGER mp_custodia_fija BEFORE UPDATE ON m08_mp_custodia
WHEN NEW.ref <> OLD.ref OR NEW.clase <> OLD.clase OR NEW.clave_version <> OLD.clave_version
 OR NEW.creado <> OLD.creado OR OLD.descartado IS NOT NULL
 OR (NEW.cifrado IS NOT OLD.cifrado AND NEW.cifrado IS NOT NULL)
 OR (NEW.nonce IS NOT OLD.nonce AND NEW.nonce IS NOT NULL)
 OR (OLD.estado_hash IS NOT NULL AND (NEW.estado_hash IS NOT OLD.estado_hash OR NEW.actor_id IS NOT OLD.actor_id
   OR NEW.receptor_id IS NOT OLD.receptor_id OR NEW.propietario_id IS NOT OLD.propietario_id
   OR NEW.app IS NOT OLD.app OR NEW.redirect_uri IS NOT OLD.redirect_uri OR NEW.vence IS NOT OLD.vence))
 OR (OLD.consumido IS NOT NULL AND NEW.consumido IS NOT OLD.consumido)
BEGIN SELECT RAISE(ABORT,'custodia inmutable'); END;
CREATE TRIGGER mp_custodia_historica BEFORE DELETE ON m08_mp_custodia
BEGIN SELECT RAISE(ABORT,'custodia inmutable'); END;`;

// Orden de padres: vínculos → checkout → recursos y avisos; la custodia solo depende de A3.
export const DDL_PREFERENCIAS_MP = [DDL_VINCULOS_MP, DDL_CHECKOUT_MP, DDL_RECURSOS_MP, DDL_AVISOS_MP,
  DDL_CUSTODIA_MP].join("\n");

export const TABLAS_PREFERENCIAS_MP = ["m08_mp_vinculos", "m08_mp_checkout", "m08_mp_recursos", "m08_mp_avisos",
  "m08_mp_custodia"] as const;
export const INDICES_PREFERENCIAS_MP = ["mp_receptor_vigente", "mp_vendedor_vigente", "mp_clave_publica_vigente",
  "mp_checkout_vinculo",
  "mp_recursos_intento", "mp_avisos_pendientes", "mp_avisos_intento", "mp_custodia_depuracion"] as const;
export const DISPARADORES_PREFERENCIAS_MP = ["mp_vinculo_fijo", "mp_vinculo_historico", "mp_checkout_fijo",
  "mp_checkout_historico", "mp_recurso_fijo", "mp_recurso_historico", "mp_aviso_fijo", "mp_aviso_historico",
  "mp_custodia_fija", "mp_custodia_historica"] as const;
