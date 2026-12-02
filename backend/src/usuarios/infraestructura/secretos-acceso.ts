import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { CredencialDerivada, SecretosAcceso } from "../aplicacion/acceso-usuarios.js";

const VERSION = 1;
const SAL_BYTES = 16;
const SALIDA_BYTES = 32;
const PARAMETROS = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

function derivarV1(contrasena: string, sal: Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(contrasena, sal, SALIDA_BYTES, PARAMETROS, (error, resultado) => {
      if (error) reject(error);
      else resolve(resultado);
    });
  });
}

export class SecretosUsuarios implements SecretosAcceso {
  private readonly simulada = {
    version: VERSION, sal: randomBytes(SAL_BYTES), derivada: randomBytes(SALIDA_BYTES),
  };

  async derivar(contrasena: string): Promise<CredencialDerivada> {
    const sal = randomBytes(SAL_BYTES);
    return { version: VERSION, sal, derivada: await derivarV1(contrasena, sal) };
  }

  async verificar(contrasena: string, credencial?: CredencialDerivada): Promise<boolean> {
    const referencia = credencial ?? this.simulada;
    if (referencia.version !== VERSION || referencia.sal.length !== SAL_BYTES
      || referencia.derivada.length !== SALIDA_BYTES) throw new Error("Credencial incompatible");
    const coincide = timingSafeEqual(await derivarV1(contrasena, referencia.sal), referencia.derivada);
    return coincide && credencial !== undefined;
  }

  emitirToken(): string {
    return randomBytes(32).toString("base64url");
  }

  huellaToken(token: string | undefined): string | undefined {
    if (!token || !/^[\w-]{43}$/.test(token)) return;
    const bytes = Buffer.from(token, "base64url");
    if (bytes.length !== 32 || bytes.toString("base64url") !== token) return;
    return createHash("sha256").update(bytes).digest("hex");
  }
}
