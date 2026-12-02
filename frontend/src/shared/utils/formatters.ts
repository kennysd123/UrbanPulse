import type { Tariff } from "../types/common";

const criteriaShort = { por_hora: "hora", por_evento: "evento", por_persona: "persona" } as const;
const criteriaLabels: Record<Tariff["criterio"], string> = {
  por_hora: "por hora",
  por_evento: "por evento",
  por_persona: "por persona",
};
const money = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });

export function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

export function isIsoDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export function todayLima(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function tariffText(tariff: Tariff) {
  return money.format(tariff.montoCentimos / 100) + " / " + criteriaShort[tariff.criterio];
}

export function formatTariff(tariff: Tariff) {
  return `S/ ${(tariff.montoCentimos / 100).toFixed(2)} (${criteriaLabels[tariff.criterio]}) · ${tariff.concepto}`;
}
