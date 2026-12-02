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
    || longitud < 15 || longitud > 128) return undefined;
  return { correo: normalizado, contrasena };
}
