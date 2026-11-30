import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { PuertoIdentidad, ResultadoPrincipal, RolUsuario } from "./puerto-identidad.js";

const BYTES_CREDENCIAL = 32;
const VIGENCIA_PREDETERMINADA_MS = 60 * 60 * 1000;

export interface RegistroCredencialDemo {
  readonly credencialId: string;
  readonly huella: string;
  readonly usuarioId: string;
  readonly emitidaEn: number;
  readonly venceEn: number;
}

export interface RepositorioIdentidadDemo {
  guardarCredencialSiCuentaHabilitada(registro: RegistroCredencialDemo): boolean;
  revocarCredencial(credencialId: string, instante: number): boolean;
  buscarCuentaPorCredencial(
    huella: string,
    instante: number,
  ): { usuarioId: string; roles: RolUsuario[] } | undefined;
  esPropietarioElegible(usuarioId: string): boolean;
}

type ResultadoEmision =
  | { estado: "emitida"; credencial: string; credencialId: string; venceEn: number }
  | { estado: "denegada" | "fallo-tecnico" };

type ResultadoRevocacion = "revocada" | "denegada" | "fallo-tecnico";

export class ServicioIdentidadDemo implements PuertoIdentidad {
  private readonly vigenciaMs: number;

  constructor(
    private readonly repositorio: RepositorioIdentidadDemo,
    private readonly operadorAutorizado: symbol,
    private readonly ahora: () => number = Date.now,
    vigenciaMs: number = VIGENCIA_PREDETERMINADA_MS,
  ) {
    if (!Number.isSafeInteger(vigenciaMs) || vigenciaMs <= 0) {
      throw new Error("Vigencia de credencial inválida");
    }
    this.vigenciaMs = vigenciaMs;
  }

  emitir(operador: symbol, usuarioId: string): ResultadoEmision {
    if (operador !== this.operadorAutorizado) return { estado: "denegada" };

    try {
      const emitidaEn = this.instanteActual();
      const venceEn = emitidaEn + this.vigenciaMs;
      if (!Number.isSafeInteger(venceEn)) return { estado: "fallo-tecnico" };

      const bytes = randomBytes(BYTES_CREDENCIAL);
      const credencialId = randomUUID();
      const huella = createHash("sha256").update(bytes).digest("hex");
      if (!this.repositorio.guardarCredencialSiCuentaHabilitada({
        credencialId, huella, usuarioId, emitidaEn, venceEn,
      })) {
        return { estado: "denegada" };
      }
      return { estado: "emitida", credencial: bytes.toString("base64url"), credencialId, venceEn };
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }

  revocar(operador: symbol, credencialId: string): ResultadoRevocacion {
    if (operador !== this.operadorAutorizado) return "denegada";
    try {
      return this.repositorio.revocarCredencial(credencialId, this.instanteActual())
        ? "revocada"
        : "denegada";
    } catch {
      return "fallo-tecnico";
    }
  }

  resolverPrincipal(credencial: string | undefined): ResultadoPrincipal {
    if (typeof credencial !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(credencial)) {
      return { estado: "credencial-invalida" };
    }

    const bytes = Buffer.from(credencial, "base64url");
    if (bytes.length !== BYTES_CREDENCIAL || bytes.toString("base64url") !== credencial) {
      return { estado: "credencial-invalida" };
    }

    try {
      const huella = createHash("sha256").update(bytes).digest("hex");
      const cuenta = this.repositorio.buscarCuentaPorCredencial(huella, this.instanteActual());
      if (!cuenta) return { estado: "credencial-invalida" };

      const principal = Object.freeze({
        usuarioId: cuenta.usuarioId,
        roles: Object.freeze([...cuenta.roles]),
      });
      return { estado: "autenticado", principal };
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }

  esPropietarioElegible(usuarioId: string): boolean {
    try {
      return this.repositorio.esPropietarioElegible(usuarioId);
    } catch {
      throw new Error("Autoridad de identidad no disponible");
    }
  }

  private instanteActual(): number {
    const instante = this.ahora();
    if (!Number.isSafeInteger(instante) || instante < 0) {
      throw new Error("Reloj de identidad inválido");
    }
    return instante;
  }
}
