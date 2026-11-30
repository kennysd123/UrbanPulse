import type { DatabaseSync } from "node:sqlite";
import type { RolUsuario } from "../aplicacion/puerto-identidad.js";
import type {
  RegistroCredencialDemo,
  RepositorioIdentidadDemo,
} from "../aplicacion/servicio-identidad-demo.js";

export const DDL_IDENTIDAD_DEMO = `
CREATE TABLE IF NOT EXISTS demo_usuarios (
  usuario_id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(usuario_id)) > 0),
  habilitada INTEGER NOT NULL CHECK (habilitada IN (0, 1))
) STRICT;

CREATE TABLE IF NOT EXISTS demo_usuarios_roles (
  usuario_id TEXT NOT NULL REFERENCES demo_usuarios(usuario_id) ON DELETE RESTRICT,
  rol TEXT NOT NULL CHECK (rol IN ('cliente', 'propietario', 'administrador')),
  PRIMARY KEY (usuario_id, rol)
) STRICT;

CREATE TABLE IF NOT EXISTS demo_usuarios_credenciales (
  credencial_id TEXT PRIMARY KEY NOT NULL,
  huella TEXT NOT NULL UNIQUE CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  usuario_id TEXT NOT NULL REFERENCES demo_usuarios(usuario_id) ON DELETE RESTRICT,
  emitida_en INTEGER NOT NULL CHECK (emitida_en >= 0),
  vence_en INTEGER NOT NULL CHECK (vence_en > emitida_en),
  revocada_en INTEGER CHECK (revocada_en >= 0)
) STRICT;
`;

export class RepositorioIdentidadDemoSql implements RepositorioIdentidadDemo {
  constructor(private readonly db: DatabaseSync) {
    this.db.exec("PRAGMA foreign_keys = ON");
    if (this.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) {
      throw new Error("Integridad referencial de Usuarios no disponible");
    }
  }

  verificarParticipacion(conexion: DatabaseSync): void {
    if (this.db !== conexion || !this.db.isTransaction) {
      throw new Error("Usuarios requiere la conexión de la unidad de trabajo activa");
    }
  }

  guardarCredencialSiCuentaHabilitada(registro: RegistroCredencialDemo): boolean {
    // La emisión responde solo después de una escritura confirmada.
    if (this.db.isTransaction) {
      throw new Error("Emisión dentro de una transacción externa");
    }
    const resultado = this.db.prepare(`
      INSERT INTO demo_usuarios_credenciales
        (credencial_id, huella, usuario_id, emitida_en, vence_en)
      SELECT ?, ?, usuario_id, ?, ?
      FROM demo_usuarios
      WHERE usuario_id = ? AND habilitada = 1
      ON CONFLICT(huella) DO NOTHING
    `).run(registro.credencialId, registro.huella, registro.emitidaEn, registro.venceEn, registro.usuarioId);
    return resultado.changes === 1;
  }

  revocarCredencial(credencialId: string, instante: number): boolean {
    if (this.db.isTransaction) {
      throw new Error("Revocación dentro de una transacción externa");
    }
    const resultado = this.db.prepare(`
      UPDATE demo_usuarios_credenciales SET revocada_en = ?
      WHERE credencial_id = ? AND revocada_en IS NULL
    `).run(instante, credencialId);
    return resultado.changes === 1;
  }

  buscarCuentaPorCredencial(
    huella: string,
    instante: number,
  ): { usuarioId: string; roles: RolUsuario[] } | undefined {
    const filas = this.db.prepare(`
      SELECT u.usuario_id, r.rol
      FROM demo_usuarios_credenciales c
      JOIN demo_usuarios u ON u.usuario_id = c.usuario_id
      LEFT JOIN demo_usuarios_roles r ON r.usuario_id = u.usuario_id
      WHERE c.huella = ? AND c.emitida_en <= ? AND c.vence_en > ?
        AND c.revocada_en IS NULL AND u.habilitada = 1
      ORDER BY r.rol
    `).all(huella, instante, instante);
    const primera = filas[0];
    if (!primera) return undefined;
    if (typeof primera.usuario_id !== "string" || primera.usuario_id.trim() === "") {
      throw new Error("Cuenta de identidad inválida");
    }

    const roles: RolUsuario[] = [];
    for (const { rol } of filas) {
      if (rol === null) continue;
      if (rol !== "cliente" && rol !== "propietario" && rol !== "administrador") {
        throw new Error("Rol de identidad inválido");
      }
      roles.push(rol);
    }
    return { usuarioId: primera.usuario_id, roles };
  }

  esPropietarioElegible(usuarioId: string): boolean {
    return this.db.prepare(`
      SELECT 1 FROM demo_usuarios u
      JOIN demo_usuarios_roles r ON r.usuario_id = u.usuario_id
      WHERE u.usuario_id = ? AND u.habilitada = 1 AND r.rol = 'propietario'
    `).get(usuarioId) !== undefined;
  }
}
