import type { DatabaseSync } from "node:sqlite";
import { abrirBaseHttps, enEscritura } from "../../piloto/infraestructura/base-https.js";
import { MIGRACION_USUARIOS } from "./migracion-usuarios.js";
import type { CredencialDerivada, RepositorioAcceso, SesionPersistida } from "../aplicacion/acceso-usuarios.js";
import type { PrincipalAutenticado, RolUsuario } from "../aplicacion/puerto-identidad.js";

export function abrirBaseUsuarios(ruta: string): DatabaseSync {
  try {
    return abrirBaseHttps(ruta, [MIGRACION_USUARIOS]);
  } catch (error) {
    if (error instanceof Error && error.message === "Base ajena al piloto") throw new Error("Base ajena a Usuarios");
    throw error;
  }
}

export function consultarPrincipalPorHuella(
  db: DatabaseSync,
  huella: string,
  ahora: number,
): PrincipalAutenticado | undefined {
  const filas = db.prepare(`SELECT c.id, c.correo, r.rol FROM usuarios_sesion s
    JOIN usuarios_cuenta c ON c.id = s.cuenta_id
    LEFT JOIN usuarios_rol r ON r.cuenta_id = c.id
    WHERE s.huella = ? AND s.revocada_en IS NULL AND s.vence_en > ? AND c.habilitada = 1
    ORDER BY r.rol`).all(huella, ahora);
  if (!filas.length) return;
  const roles = filas.flatMap(fila => fila.rol === null ? [] : [fila.rol as RolUsuario]);
  // DH-UX02-05: el correo es el de la cuenta de la propia sesión; nunca se leen datos de otra cuenta.
  return Object.freeze({ usuarioId: filas[0].id as string, correo: filas[0].correo as string, roles: Object.freeze(roles) });
}

export class RepositorioAccesoSql implements RepositorioAcceso {
  constructor(private readonly db: DatabaseSync) {}

  crearCuenta(id: string, correo: string, rol: RolUsuario, credencial: CredencialDerivada,
    fecha: number, operador?: string): boolean {
    return enEscritura(this.db, () => {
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
    return enEscritura(this.db, () => {
      const cuenta = this.db.prepare("SELECT id FROM usuarios_cuenta WHERE id = ? AND habilitada = 1").get(id);
      if (!cuenta) return;
      if (anterior) this.revocarSesion(anterior, nueva.emitidaEn);
      this.db.prepare(`INSERT INTO usuarios_sesion(huella, cuenta_id, emitida_en, vence_en)
        VALUES (?, ?, ?, ?)`).run(nueva.huella, id, nueva.emitidaEn, nueva.venceEn);
      return this.buscarPrincipal(nueva.huella, nueva.emitidaEn);
    });
  }

  buscarPrincipal(huella: string, ahora: number): PrincipalAutenticado | undefined {
    return consultarPrincipalPorHuella(this.db, huella, ahora);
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
