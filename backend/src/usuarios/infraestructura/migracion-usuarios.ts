export const MIGRACION_USUARIOS = `CREATE TABLE usuarios_cuenta (
    id TEXT PRIMARY KEY NOT NULL,
    correo TEXT NOT NULL UNIQUE,
    habilitada INTEGER NOT NULL DEFAULT 1 CHECK (habilitada IN (0,1)),
    creada_en INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE usuarios_rol (
    cuenta_id TEXT NOT NULL REFERENCES usuarios_cuenta(id),
    rol TEXT NOT NULL CHECK (rol IN ('cliente','propietario','administrador')),
    PRIMARY KEY (cuenta_id, rol)
  ) STRICT;
  CREATE TABLE usuarios_credencial (
    cuenta_id TEXT PRIMARY KEY NOT NULL REFERENCES usuarios_cuenta(id),
    version INTEGER NOT NULL,
    sal BLOB NOT NULL,
    derivada BLOB NOT NULL
  ) STRICT;
  CREATE TABLE usuarios_sesion (
    huella TEXT PRIMARY KEY NOT NULL,
    cuenta_id TEXT NOT NULL REFERENCES usuarios_cuenta(id),
    emitida_en INTEGER NOT NULL,
    vence_en INTEGER NOT NULL CHECK (vence_en > emitida_en),
    revocada_en INTEGER
  ) STRICT;
  CREATE TABLE usuarios_provision (
    cuenta_id TEXT PRIMARY KEY NOT NULL REFERENCES usuarios_cuenta(id),
    rol TEXT NOT NULL CHECK (rol IN ('propietario','administrador')),
    operador TEXT NOT NULL,
    fecha INTEGER NOT NULL
  ) STRICT;`;
