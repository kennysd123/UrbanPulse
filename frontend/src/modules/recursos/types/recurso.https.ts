import type { M02Categoria } from "../../establecimientos";

export type M03CriterioTarifa = "por_hora" | "por_evento" | "por_persona";
export type M03Modalidad = "gras_sintetico" | "karaoke_box" | "salon" | "recreo";

export interface M03TarifaReferencial {
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: M03CriterioTarifa;
}

export interface M03AltaRecurso {
  nombre: string;
  capacidadReferencial?: number;
  tarifaReferencial?: M03TarifaReferencial;
}

export interface M03EdicionRecurso {
  nombre?: string;
  capacidadReferencial?: number | null;
  tarifaReferencial?: M03TarifaReferencial | null;
}

export interface M03Recurso {
  recursoId: string;
  establecimientoId: string;
  nombre: string;
  modalidad: M03Modalidad | string;
  activo: boolean;
  capacidadReferencial?: number;
  tarifaReferencial?: M03TarifaReferencial;
}

export interface M03Navegacion {
  limite: number;
  desplazamiento: number;
  hayMas: boolean;
  siguienteDesplazamiento: number | null;
  limiteNavegacionAlcanzado: boolean;
}

export interface M03ListadoRecursos {
  recursos: M03Recurso[];
  navegacion: M03Navegacion;
}

export interface M03RespuestaRecurso {
  recurso: M03Recurso;
}

export interface M03RespuestaActividad {
  recurso: M03Recurso;
  cambioAplicado: boolean;
}

export const M03_CRITERIOS: ReadonlyArray<{ value: M03CriterioTarifa; label: string; unitLabel: string }> = [
  { value: "por_hora", label: "Por hora", unitLabel: "hora" },
  { value: "por_evento", label: "Por evento", unitLabel: "evento" },
  { value: "por_persona", label: "Por persona", unitLabel: "persona" },
];

export const M03_MODALIDADES: ReadonlyArray<{ value: M03Modalidad; label: string }> = [
  { value: "gras_sintetico", label: "Gras sintético" },
  { value: "karaoke_box", label: "Karaoke box" },
  { value: "salon", label: "Salón de eventos" },
  { value: "recreo", label: "Recreo" },
];

export function isValidResourceId(id: string | undefined): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export function deriveModalityFromCategory(cat: M02Categoria): M03Modalidad {
  if (cat === "cancha") return "gras_sintetico";
  if (cat === "karaoke") return "karaoke_box";
  if (cat === "salon") return "salon";
  return "recreo";
}

export function formatM03Modalidad(modalidad: string): string {
  const found = M03_MODALIDADES.find((m) => m.value === modalidad);
  return found ? found.label : modalidad;
}

export function formatM03Criterio(criterio: M03CriterioTarifa): string {
  const found = M03_CRITERIOS.find((c) => c.value === criterio);
  return found ? found.unitLabel : criterio;
}

export function centimosToDecimalInput(montoCentimos: number): string {
  if (!Number.isSafeInteger(montoCentimos) || montoCentimos < 0) return "";
  const soles = Math.floor(montoCentimos / 100);
  const cents = String(montoCentimos % 100).padStart(2, "0");
  return `${soles}.${cents}`;
}

export function formatM03Tarifa(tarifa?: M03TarifaReferencial): string {
  if (!tarifa) return "Sin tarifa referencial";
  const amount = centimosToDecimalInput(tarifa.montoCentimos);
  return `S/ ${amount} / ${formatM03Criterio(tarifa.criterio)}`;
}

/**
 * Convierte un importe decimal en PEN (cadena) a céntimos enteros exactos sin usar punto flotante.
 * Devuelve undefined si la cadena es inválida o excede Number.MAX_SAFE_INTEGER.
 */
export function parseDecimalPenToCentimos(raw: string): number | undefined {
  const clean = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return undefined;
  const [wholePart, fracPart = ""] = clean.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const cents = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(cents)) return undefined;
  const total = whole * 100 + cents;
  return Number.isSafeInteger(total) && total >= 0 ? total : undefined;
}
