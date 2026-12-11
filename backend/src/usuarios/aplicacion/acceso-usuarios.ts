import type { DatosAcceso } from "../dominio/datos-acceso.js";
import type { PrincipalAutenticado, PuertoIdentidad, ResultadoPrincipal, RolUsuario } from "./puerto-identidad.js";

export interface CredencialDerivada {
  readonly version: number;
  readonly sal: Uint8Array;
  readonly derivada: Uint8Array;
}

export interface SesionPersistida {
  readonly huella: string;
  readonly emitidaEn: number;
  readonly venceEn: number;
}

export interface RepositorioAcceso {
  crearCuenta(id: string, correo: string, rol: RolUsuario, credencial: CredencialDerivada,
    fecha: number, operador?: string): boolean;
  buscarCredencial(correo: string): { id: string; credencial: CredencialDerivada } | undefined;
  reemplazarSesion(id: string, nueva: SesionPersistida, anterior?: string): PrincipalAutenticado | undefined;
  buscarPrincipal(huella: string, ahora: number): PrincipalAutenticado | undefined;
  revocarSesion(huella: string, ahora: number): void;
  esPropietarioElegible(id: string): boolean;
}

export interface SecretosAcceso {
  derivar(contrasena: string): Promise<CredencialDerivada>;
  verificar(contrasena: string, credencial?: CredencialDerivada): Promise<boolean>;
  emitirToken(): string;
  huellaToken(token: string | undefined): string | undefined;
}

export class AccesoUsuarios implements PuertoIdentidad {
  constructor(
    private readonly cuentas: RepositorioAcceso,
    private readonly secretos: SecretosAcceso,
    private readonly nuevoId: () => string,
    private readonly ahora: () => number,
    private readonly vigenciaMs: number,
  ) {
    if (!Number.isSafeInteger(vigenciaMs) || vigenciaMs <= 0) throw new Error("Vigencia inválida");
  }

  async registrar(datos: DatosAcceso): Promise<void> {
    const credencial = await this.secretos.derivar(datos.contrasena);
    this.cuentas.crearCuenta(this.nuevoId(), datos.correo, "cliente", credencial, this.ahora());
  }

  async aprovisionar(datos: DatosAcceso, rol: Exclude<RolUsuario, "cliente">, operador: string): Promise<boolean> {
    if ((rol !== "propietario" && rol !== "administrador") || !operador.trim()) {
      throw new Error("Provisión inválida");
    }
    const credencial = await this.secretos.derivar(datos.contrasena);
    return this.cuentas.crearCuenta(this.nuevoId(), datos.correo, rol, credencial, this.ahora(), operador);
  }

  async iniciar(datos: DatosAcceso, anterior?: string) {
    const cuenta = this.cuentas.buscarCredencial(datos.correo);
    const coincide = await this.secretos.verificar(datos.contrasena, cuenta?.credencial);
    if (!cuenta || !coincide) return;
    const token = this.secretos.emitirToken();
    const huella = this.secretos.huellaToken(token);
    if (!huella) throw new Error("Sesión inválida");
    const emitidaEn = this.ahora();
    const venceEn = emitidaEn + this.vigenciaMs;
    if (!Number.isSafeInteger(venceEn)) throw new Error("Vencimiento inválido");
    const principal = this.cuentas.reemplazarSesion(cuenta.id, { huella, emitidaEn, venceEn },
      this.secretos.huellaToken(anterior));
    if (principal) return { principal, token, venceEn };
  }

  resolverPrincipal(token: string | undefined): ResultadoPrincipal {
    try {
      const huella = this.secretos.huellaToken(token);
      const principal = huella && this.cuentas.buscarPrincipal(huella, this.ahora());
      return principal ? { estado: "autenticado", principal } : { estado: "credencial-invalida" };
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }

  cerrar(token: string | undefined): void {
    const huella = this.secretos.huellaToken(token);
    if (huella) this.cuentas.revocarSesion(huella, this.ahora());
  }

  esPropietarioElegible(id: string): boolean {
    return this.cuentas.esPropietarioElegible(id);
  }

  /** ADM01: huella de la cookie para revalidar la sesión dentro del corte transaccional de una escritura. */
  huellaSesion(token: string | undefined): string | undefined {
    return this.secretos.huellaToken(token);
  }
}
