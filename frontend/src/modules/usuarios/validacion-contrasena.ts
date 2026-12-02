const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

export const PASSWORD_LENGTH_HINT = `Usa entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`;
export const PASSWORD_LENGTH_ERROR = `La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`;

export function isPasswordLengthValid(password: string): boolean {
  const length = [...password].length;
  return length >= PASSWORD_MIN && length <= PASSWORD_MAX && !/[\uD800-\uDFFF]/u.test(password);
}
