import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Único punto de M08 con primitivas criptográficas. Ningún valor secreto sale en errores.
export class ErrorSeguridad extends Error {
  constructor(readonly motivo: string) { super(motivo); }
}

export function base64url(datos: Buffer): string {
  return datos.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function sha256Hex(texto: string): string {
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

// RFC 7636: verifier de 43 a 128 caracteres no reservados y desafío S256.
export function desafioS256(verificador: string): string {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verificador)) throw new ErrorSeguridad("verificador_invalido");
  return base64url(createHash("sha256").update(verificador, "ascii").digest());
}

export function aleatorioOpaco(bytes = 32): string {
  return base64url(randomBytes(bytes));
}

// Custodia por referencia. La clase permite a la implementación durable separar ciclos de vida:
// verifiers PKCE de un solo uso y credenciales delegadas por vínculo.
export type ClaseSecreto = "verificador" | "credencial";
export interface BovedaSecretos {
  guardar(valor: string, clase?: ClaseSecreto): string;
  leer(referencia: string): string | null;
  descartar(referencia: string): void;
}

export function generarPkce(boveda: BovedaSecretos) {
  const estado = aleatorioOpaco(32);
  const verificador = aleatorioOpaco(48);
  return { estado, estadoHash: sha256Hex(estado), verificadorRef: boveda.guardar(verificador, "verificador"),
    desafio: desafioS256(verificador) };
}

export type FirmaAviso = Readonly<{ firma: string; entrega: string; id: string }>;

// Manifiesto documentado por el proveedor: id:<data.id>;request-id:<x-request-id>;ts:<ts>;
// Se exigen las tres partes. Una ausencia se trata como entrada ambigua.
export function verificarFirmaAviso(f: FirmaAviso, clave: string, ahoraMs: number, toleranciaMs: number) {
  if (!clave) throw new ErrorSeguridad("clave_ausente");
  const partes = f.firma.split(",").map(p => p.trim());
  const valores = new Map<string, string>();
  for (const parte of partes) {
    const i = parte.indexOf("=");
    if (i < 1) throw new ErrorSeguridad("firma_ambigua");
    const k = parte.slice(0, i);
    if (valores.has(k)) throw new ErrorSeguridad("firma_ambigua");
    valores.set(k, parte.slice(i + 1));
  }
  const ts = valores.get("ts");
  const v1 = valores.get("v1");
  if (valores.size !== 2 || !ts || !v1 || !/^[0-9]{10}$|^[0-9]{13}$/.test(ts) || !/^[0-9a-f]{64}$/.test(v1)) {
    throw new ErrorSeguridad("firma_ambigua");
  }
  if (!/^[A-Za-z0-9\-]{1,128}$/.test(f.entrega) || !/^[A-Za-z0-9]{1,64}$/.test(f.id)) {
    throw new ErrorSeguridad("aviso_ambiguo");
  }
  const instante = ts.length === 10 ? Number(ts) * 1000 : Number(ts);
  if (!Number.isSafeInteger(instante) || Math.abs(ahoraMs - instante) > toleranciaMs) {
    throw new ErrorSeguridad("fuera_de_ventana");
  }
  const id = /[A-Za-z]/.test(f.id) ? f.id.toLowerCase() : f.id;
  const manifiesto = `id:${id};request-id:${f.entrega};ts:${ts};`;
  const esperado = createHmac("sha256", clave).update(manifiesto, "utf8").digest();
  const recibido = Buffer.from(v1, "hex");
  if (recibido.length !== esperado.length || !timingSafeEqual(recibido, esperado)) {
    throw new ErrorSeguridad("firma_invalida");
  }
  return { instanteMs: instante, id };
}

// Cifrado autenticado de la custodia durable: AES-256-GCM, nonce aleatorio de 96 bits y datos
// asociados que atan el texto cifrado a su fila. Las claves llegan por configuración externa
// (variable o gestor de secretos) y nunca se persisten junto a los datos.
export type ClavesCustodia = Readonly<{ actual: number; claves: ReadonlyMap<number, Buffer> }>;

export function clavesCustodiaDesdeTexto(texto: string | undefined, actual: number): ClavesCustodia {
  const claves = new Map<number, Buffer>();
  for (const parte of (texto ?? "").split(",").map(x => x.trim()).filter(Boolean)) {
    const m = /^([1-9][0-9]{0,5}):([A-Za-z0-9+/_-]{43}=?)$/.exec(parte);
    const clave = m ? Buffer.from(m[2]!.replace(/-/g, "+").replace(/_/g, "/"), "base64") : null;
    if (!m || !clave || clave.length !== 32 || claves.has(Number(m[1]))) throw new ErrorSeguridad("claves_invalidas");
    claves.set(Number(m[1]), clave);
  }
  if (!claves.has(actual)) throw new ErrorSeguridad("claves_invalidas");
  return Object.freeze({ actual, claves });
}

export type Sellado = Readonly<{ version: number; nonce: Buffer; cifrado: Buffer }>;

export function sellar(c: ClavesCustodia, asociado: string, valor: string): Sellado {
  const clave = c.claves.get(c.actual);
  if (!clave) throw new ErrorSeguridad("claves_invalidas");
  const nonce = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", clave, nonce);
  cifrador.setAAD(Buffer.from(`${asociado}|${c.actual}`, "utf8"));
  const cuerpo = Buffer.concat([cifrador.update(valor, "utf8"), cifrador.final(), cifrador.getAuthTag()]);
  return { version: c.actual, nonce, cifrado: cuerpo };
}

export function abrir(c: ClavesCustodia, asociado: string, s: Sellado): string {
  const clave = c.claves.get(s.version);
  if (!clave || s.nonce.length !== 12 || s.cifrado.length < 17) throw new ErrorSeguridad("custodia_ilegible");
  try {
    const descifrador = createDecipheriv("aes-256-gcm", clave, s.nonce);
    descifrador.setAAD(Buffer.from(`${asociado}|${s.version}`, "utf8"));
    descifrador.setAuthTag(s.cifrado.subarray(s.cifrado.length - 16));
    return Buffer.concat([descifrador.update(s.cifrado.subarray(0, s.cifrado.length - 16)), descifrador.final()])
      .toString("utf8");
  } catch {
    throw new ErrorSeguridad("custodia_ilegible");
  }
}
