export const MAXIMO_CENTIMOS = Number.MAX_SAFE_INTEGER;

export class ErrorFinanciero extends Error {
  constructor(readonly codigo: "invalido" | "no_encontrado" | "conflicto" | "no_verificado" | "indisponible") {
    super(codigo);
  }
}

export type Opcion = "total" | "adelanto";
export type Adelanto =
  | { tipo: "fijo"; centimos: number }
  | { tipo: "porcentual"; puntosBasicos: number };
export type PoliticaPago =
  | { modo: "total" }
  | { modo: "adelanto" | "eleccion"; adelanto: Adelanto };

type Importes = {
  moneda: "PEN";
  totalCentimos: number;
  adelantoCentimos: number | null;
  opcion: Opcion;
  requeridoCentimos: number;
};

export function centimosPositivos(valor: number): bigint {
  if (!Number.isSafeInteger(valor) || valor < 1) throw new ErrorFinanciero("invalido");
  return BigInt(valor);
}

export function sumarCentimos(importes: readonly number[]): number {
  const suma = importes.reduce((total, valor) => total + centimosPositivos(valor), 0n);
  if (suma < 1n || suma > BigInt(MAXIMO_CENTIMOS)) throw new ErrorFinanciero("invalido");
  return Number(suma);
}

export function fijarImportes(moneda: string, totalCentimos: number,
  politica: PoliticaPago, opcion: Opcion): Importes {
  const total = centimosPositivos(totalCentimos);
  if (moneda !== "PEN" || (opcion !== "total" && opcion !== "adelanto") ||
      (politica.modo !== "eleccion" && politica.modo !== opcion)) {
    throw new ErrorFinanciero("invalido");
  }
  let adelanto: bigint | null = null;
  if (politica.modo !== "total") {
    const regla = politica.adelanto;
    if (regla.tipo === "fijo") {
      adelanto = centimosPositivos(regla.centimos);
    } else {
      const puntos = regla.puntosBasicos;
      if (!Number.isInteger(puntos) || puntos < 1 || puntos > 10_000) {
        throw new ErrorFinanciero("invalido");
      }
      adelanto = (total * BigInt(puntos) + 5_000n) / 10_000n;
    }
    if (adelanto < 1n || adelanto > total) throw new ErrorFinanciero("invalido");
  }
  const adelantoCentimos = adelanto === null ? null : Number(adelanto);
  const requeridoCentimos = opcion === "total" ? totalCentimos : Number(adelanto);
  return { moneda, totalCentimos, adelantoCentimos, opcion, requeridoCentimos };
}

export function pendienteTrasAplicar(totalCentimos: number, aplicadoCentimos: number): number {
  const saldo = centimosPositivos(totalCentimos) - centimosPositivos(aplicadoCentimos);
  if (saldo < 0n) throw new ErrorFinanciero("invalido");
  return Number(saldo);
}
