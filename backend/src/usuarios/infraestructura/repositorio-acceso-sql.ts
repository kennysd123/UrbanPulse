import { closeSync, openSync } from "node:fs";
import { isAbsolute } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CredencialDerivada, RepositorioAcceso, SesionPersistida } from "../aplicacion/acceso-usuarios.js";
import type { PrincipalAutenticado, RolUsuario } from "../aplicacion/puerto-identidad.js";

const APLICACION = 0x55504d31;
const MIGRACIONES = [
  `CREATE TABLE usuarios_cuenta (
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
  ) STRICT;`,
];

function atomico<T>(db: DatabaseSync, operacion: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const resultado = operacion();
    db.exec("COMMIT");
    return resultado;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function abrirBaseUsuarios(ruta: string): DatabaseSync {
  if (!isAbsolute(ruta)) throw new Error("La base de Usuarios requiere una ruta absoluta");
  let nueva = false;
  try {
    closeSync(openSync(ruta, "wx", 0o600));
    nueva = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }

  const db = new DatabaseSync(ruta, { timeout: 1000 });
  try {
    if (!nueva && db.prepare("PRAGMA application_id").get()?.application_id !== APLICACION) {
      throw new Error("Base ajena a Usuarios");
    }
    atomico(db, () => {
      const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
      if (!Number.isInteger(version) || version < 0 || version > MIGRACIONES.length) {
        throw new Error("Versión de base incompatible");
      }
      if (nueva) db.exec(`PRAGMA application_id = ${APLICACION}`);
      for (let i = version; i < MIGRACIONES.length; i++) {
        db.exec(MIGRACIONES[i]);
        db.exec(`PRAGMA user_version = ${i + 1}`);
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export class RepositorioAccesoSql implements RepositorioAcceso {
  constructor(private readonly db: DatabaseSync) {}

  crearCuenta(id: string, correo: string, rol: RolUsuario, credencial: CredencialDerivada,
    fecha: number, operador?: string): boolean {
    return atomico(this.db, () => {
      const alta = this.db.prepare(`INSERT INTO usuarios_cuenta(id, correo, creada_en) VALUES (?, ?, ?)
        ON CONFLICT(correo) DO NOTHING`).run(id, correo, fecha);
      if (!alta.changes) return false;
      this.db.prepare("INSERT INTO usuarios_rol VALUES (?, ?)").run(id, rol);
      this.db.prepare("INSERT INTO usuarios_credencial VALUES (?, ?, ?, ?)")
        .run(id, credencial.version, credencial.sal, credencial.derivada);
      if (operador !== undefined) {
        this.db.prepare("INSERT INTO usuarios_provision VALUES (?, ?, ?, ?)").run(id, rol, operador, fecha);
      }
      return true;
    });
  }

  buscarCredencial(correo: string) {
    const fila = this.db.prepare(`SELECT c.id, d.version, d.sal, d.derivada
      FROM usuarios_cuenta c JOIN usuarios_credencial d ON d.cuenta_id = c.id
      WHERE c.correo = ? AND c.habilitada = 1`).get(correo);
    if (!fila) return;
    return {
      id: fila.id as string,
      credencial: { version: fila.version as number, sal: fila.sal as Uint8Array, derivada: fila.derivada as Uint8Array },
    };
  }

  reemplazarSesion(id: string, nueva: SesionPersistida, anterior?: string): PrincipalAutenticado | undefined {
    return atomico(this.db, () => {
      const cuenta = this.db.prepare("SELECT id FROM usuarios_cuenta WHERE id = ? AND habilitada = 1").get(id);
      if (!cuenta) return;
      if (anterior) this.revocarSesion(anterior, nueva.emitidaEn);
      this.db.prepare(`INSERT INTO usuarios_sesion(huella, cuenta_id, emitida_en, vence_en)
        VALUES (?, ?, ?, ?)`).run(nueva.huella, id, nueva.emitidaEn, nueva.venceEn);
      return this.buscarPrincipal(nueva.huella, nueva.emitidaEn);
    });
  }

  buscarPrincipal(huella: string, ahora: number): PrincipalAutenticado | undefined {
    const filas = this.db.prepare(`SELECT c.id, r.rol FROM usuarios_sesion s
      JOIN usuarios_cuenta c ON c.id = s.cuenta_id
      LEFT JOIN usuarios_rol r ON r.cuenta_id = c.id
      WHERE s.huella = ? AND s.revocada_en IS NULL AND s.vence_en > ? AND c.habilitada = 1
      ORDER BY r.rol`).all(huella, ahora);
    if (!filas.length) return;
    const roles = filas.flatMap(fila => fila.rol === null ? [] : [fila.rol as RolUsuario]);
    return Object.freeze({ usuarioId: filas[0].id as string, roles: Object.freeze(roles) });
  }

  revocarSesion(huella: string, ahora: number): void {
    this.db.prepare("UPDATE usuarios_sesion SET revocada_en = ? WHERE huella = ? AND revocada_en IS NULL")
      .run(ahora, huella);
  }

  esPropietarioElegible(id: string): boolean {
    return !!this.db.prepare(`SELECT 1 FROM usuarios_cuenta c JOIN usuarios_rol r ON r.cuenta_id = c.id
      WHERE c.id = ? AND c.habilitada = 1 AND r.rol = 'propietario'`).get(id);
  }
}
