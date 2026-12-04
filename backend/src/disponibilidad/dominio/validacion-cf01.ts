export function idCf01(valor: unknown): valor is string {
  return typeof valor === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(valor);
}

export function revisionCf01(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0;
}

export function textRef(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length > 0 && valor.length <= 256
    && valor === valor.trim() && !/[\u0000-\u001f\u007f]/.test(valor);
}

export function objetoCf01(valor: unknown, requeridos: readonly string[], opcionales: readonly string[] = []): valor is Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor)
    && requeridos.every(k => Object.hasOwn(valor, k))
    && Object.keys(valor).every(k => requeridos.includes(k) || opcionales.includes(k));
}

