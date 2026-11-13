export const REFERENCIA_FUNCIONAL = "America/Lima";

export type CausaComparabilidad =
  | "ambigua"
  | "contradictoria"
  | "sin-acreditar";

export type ReferenciaTemporal =
  | Readonly<{ estado: "acreditada"; zona: typeof REFERENCIA_FUNCIONAL }>
  | Readonly<{ estado: CausaComparabilidad }>;

export function causaDeComparabilidad(
  referencia: ReferenciaTemporal | undefined,
): CausaComparabilidad | undefined {
  if (referencia?.estado === "acreditada") {
    return referencia.zona === REFERENCIA_FUNCIONAL
      ? undefined
      : "sin-acreditar";
  }

  return referencia?.estado ?? "sin-acreditar";
}
