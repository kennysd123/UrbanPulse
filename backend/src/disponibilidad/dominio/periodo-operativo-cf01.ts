const zonaLima = "America/Lima";
const formatoCivil = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zonaLima, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function instanteCivilCf01(valor: unknown): number | undefined {
  if (typeof valor !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(valor)) return;
  const instante = Date.parse(valor + "-05:00");
  if (!Number.isFinite(instante) || formatoCivil.format(instante).replace(" ", "T") !== valor) return;
  return instante;
}

/** Hora civil de Lima (`YYYY-MM-DDTHH:mm:ss`) de un instante; inversa de `instanteCivilCf01` al segundo. */
export function civilCf01(instante: number): string {
  return formatoCivil.format(instante).replace(" ", "T");
}

export type PeriodoOperativo = Readonly<{
  inicio: number;
  fin: number;
  civil: { inicio: string; fin: string; zona: typeof zonaLima };
}>;

export function periodoOperativo(inicio: unknown, fin: unknown, zona: unknown): PeriodoOperativo | undefined {
  if (zona !== zonaLima || typeof inicio !== "string" || typeof fin !== "string") return;
  const desde = instanteCivilCf01(inicio);
  const hasta = instanteCivilCf01(fin);
  if (desde !== undefined && hasta !== undefined && desde < hasta) {
    return { inicio: desde, fin: hasta, civil: { inicio, fin, zona } };
  }
}
