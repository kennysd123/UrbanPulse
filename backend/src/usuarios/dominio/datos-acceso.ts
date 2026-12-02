export const LONGITUD_MINIMA_CONTRASENA = 8;
export const LONGITUD_MAXIMA_CONTRASENA = 128;

export interface DatosAcceso {
  readonly correo: string;
  readonly contrasena: string;
}

export function validarDatosAcceso(valor: unknown): DatosAcceso | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)
    || Object.keys(valor).length !== 2 || !Object.hasOwn(valor, "correo")
    || !Object.hasOwn(valor, "contrasena")) return undefined;

  const { correo, contrasena } = valor as Record<string, unknown>;
  if (typeof correo !== "string" || typeof contrasena !== "string"
    || /[\uD800-\uDFFF]/u.test(contrasena)) return undefined;
  const normalizado = correo.trim().toLowerCase();
  const longitud = [...contrasena].length;
  if (normalizado.length > 254 || !/^[^@\s\p{Cc}]+@[^@\s\p{Cc}]+\.[^@\s\p{Cc}]+$/u.test(normalizado)
    || longitud < LONGITUD_MINIMA_CONTRASENA || longitud > LONGITUD_MAXIMA_CONTRASENA) return undefined;
  return { correo: normalizado, contrasena };
}
