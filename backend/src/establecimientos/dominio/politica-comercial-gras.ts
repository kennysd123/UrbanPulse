// M02 · Política comercial general de gras (R3 Backend First, DF-A04/DF-A05/DF-A06).
// Dominio puro: valida los DTO cerrados ratificados y expresa reglas de vigencia, franjas y adelanto.
// No conoce HTTP, SQLite ni el serializador canónico.

export const ZONA_COMERCIAL = "America/Lima";
export const MAX_CENTIMOS = Number.MAX_SAFE_INTEGER;
export const MAX_PUNTOS_BASICOS = 10_000;
export const MAX_FRANJAS = 24;
export const PATRON_ID_COMERCIAL = /^[A-Za-z0-9_-]{1,64}$/;
const PATRON_HORA = /^([01]\d|2[0-3]):00$/;
const PATRON_VIGENCIA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;

export type Modo = "total" | "adelanto" | "eleccion";
export type Opcion = "total" | "adelanto";
export type Adelanto = Readonly<{ tipo: "fijo" | "porcentaje_pb"; valor: number }>;
export type Franja = Readonly<{
  tipo: "diurna" | "nocturna"; inicioHora: string; finHora: string;
  cruceMedianoche: boolean; tarifaCentimos: number;
}>;
export type PoliticaGras = Readonly<{ modalidadPago: Modo; adelanto: Adelanto | null; franjas: readonly Franja[] }>;
export type VigenciaCivil = Readonly<{ texto: string; fecha: string; hora: number }>;
export type PoliticaPut = Readonly<{
  revisionEsperada: number | null; vigenteDesde: VigenciaCivil; politica: PoliticaGras;
}>;
export type RevisionPolitica = Readonly<{
  revision: number; desdeMs: number; politica: PoliticaGras;
  actorId: string; registradaEnMs: number; revisionTitular: string;
}>;

const MODOS: readonly Modo[] = ["total", "adelanto", "eleccion"];
const OPCIONES_POR_MODO: Readonly<Record<Modo, readonly Opcion[]>> = {
  total: ["total"], adelanto: ["adelanto"], eleccion: ["total", "adelanto"],
};

export function formaCerrada(valor: unknown, claves: readonly string[]): valor is Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor)
    && Object.getPrototypeOf(valor) === Object.prototype
    && Object.keys(valor).length === claves.length && claves.every(k => Object.hasOwn(valor, k));
}

export function enteroEnRango(valor: unknown, minimo: number, maximo: number): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && !Object.is(valor, -0)
    && valor >= minimo && valor <= maximo;
}

export function esModo(valor: unknown): valor is Modo {
  return typeof valor === "string" && (MODOS as readonly string[]).includes(valor);
}

export function esOpcion(valor: unknown): valor is Opcion {
  return valor === "total" || valor === "adelanto";
}

/** Opciones efectivas que habilita una modalidad; la de M02 acota cualquier específico M03. */
export function opcionesDeModo(modo: Modo): readonly Opcion[] {
  return OPCIONES_POR_MODO[modo];
}

export function modoAcotado(especifico: Modo, general: Modo): boolean {
  const permitidas = opcionesDeModo(general);
  return opcionesDeModo(especifico).every(o => permitidas.includes(o));
}

// ---------------------------------------------------------------------------------------------
// Tiempo civil America/Lima ↔ instante UTC en milisegundos.

const formatoLima = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_COMERCIAL, calendar: "gregory", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export type PartesCiviles = Readonly<{ fecha: string; hora: number; minuto: number; segundo: number }>;

export function partesLima(instanteMs: number): PartesCiviles {
  const p = Object.fromEntries(formatoLima.formatToParts(instanteMs).map(x => [x.type, x.value]));
  return {
    fecha: [p.year.padStart(4, "0"), p.month, p.day].join("-"),
    hora: Number(p.hour), minuto: Number(p.minute), segundo: Number(p.second),
  };
}

function utcDePartes(fecha: string, hora: number, minuto: number, segundo: number): number {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(0);
  d.setUTCFullYear(anio, mes - 1, dia);
  d.setUTCHours(hora, minuto, segundo, 0);
  return d.getTime();
}

export function fechaCivilValida(fecha: unknown): fecha is string {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  if (anio < 1 || mes < 1 || mes > 12 || dia < 1) return false;
  const d = new Date(0);
  d.setUTCFullYear(anio, mes - 1, dia);
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/**
 * Convierte una hora civil completa de Lima en instante UTC. Devuelve undefined cuando la hora civil
 * no existe o es ambigua (vigencias ambiguas se rechazan).
 */
export function civilLimaAMs(fecha: string, hora: number, minuto = 0, segundo = 0): number | undefined {
  if (!fechaCivilValida(fecha) || !enteroEnRango(hora, 0, 23) || !enteroEnRango(minuto, 0, 59)
    || !enteroEnRango(segundo, 0, 59)) return;
  const base = utcDePartes(fecha, hora, minuto, segundo);
  const desfases = new Set<number>();
  for (const sondeo of [base - 86_400_000, base, base + 86_400_000]) {
    const p = partesLima(sondeo);
    desfases.add(utcDePartes(p.fecha, p.hora, p.minuto, p.segundo) - sondeo);
  }
  const candidatos = new Set<number>();
  for (const desfase of desfases) {
    const instante = base - desfase;
    const p = partesLima(instante);
    if (p.fecha === fecha && p.hora === hora && p.minuto === minuto && p.segundo === segundo) candidatos.add(instante);
  }
  return candidatos.size === 1 ? [...candidatos][0] : undefined;
}

export function textoVigencia(instanteMs: number): string {
  const p = partesLima(instanteMs);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${p.fecha}T${dos(p.hora)}:${dos(p.minuto)}:${dos(p.segundo)}`;
}

/** vigenteDesde civil completa, alineada a la hora de la malla de 60 min (DF-A03/DF-A04). */
export function interpretarVigencia(valor: unknown): VigenciaCivil | undefined {
  if (typeof valor !== "string") return;
  const m = PATRON_VIGENCIA.exec(valor);
  if (!m) return;
  const fecha = `${m[1]}-${m[2]}-${m[3]}`;
  const hora = Number(m[4]);
  if (!fechaCivilValida(fecha) || hora > 23 || m[5] !== "00" || m[6] !== "00") return;
  if (civilLimaAMs(fecha, hora) === undefined) return;
  return { texto: valor, fecha, hora };
}

export function instanteVigencia(vigencia: VigenciaCivil): number | undefined {
  return civilLimaAMs(vigencia.fecha, vigencia.hora);
}

// ---------------------------------------------------------------------------------------------
// Franjas tarifarias y adelanto.

export const horaDe = (texto: string) => Number(texto.slice(0, 2));

/** Horas civiles [inicio, fin) cubiertas por la franja, con arrastre cíclico al cruzar medianoche. */
export function horasDeFranja(franja: Franja): readonly number[] {
  const inicio = horaDe(franja.inicioHora);
  const fin = horaDe(franja.finHora);
  const largo = franja.cruceMedianoche ? 24 - inicio + fin : fin - inicio;
  return Array.from({ length: largo }, (_, i) => (inicio + i) % 24);
}

export function interpretarFranja(valor: unknown): Franja | undefined {
  if (!formaCerrada(valor, ["tipo", "inicioHora", "finHora", "cruceMedianoche", "tarifaCentimos"])) return;
  const { tipo, inicioHora, finHora, cruceMedianoche, tarifaCentimos } = valor;
  if ((tipo !== "diurna" && tipo !== "nocturna") || typeof inicioHora !== "string" || !PATRON_HORA.test(inicioHora)
    || typeof finHora !== "string" || !PATRON_HORA.test(finHora) || typeof cruceMedianoche !== "boolean"
    || !enteroEnRango(tarifaCentimos, 1, MAX_CENTIMOS)) return;
  const inicio = horaDe(inicioHora);
  const fin = horaDe(finHora);
  // Sin extremos iguales: un día completo o vacío sería ambiguo. El cruce debe declararse con exactitud.
  if (inicio === fin || cruceMedianoche !== fin < inicio) return;
  return { tipo, inicioHora, finHora, cruceMedianoche, tarifaCentimos };
}

/** Conjunto completo de franjas sin solapamientos, en orden determinista por hora de inicio. */
export function interpretarFranjas(valor: unknown): readonly Franja[] | undefined {
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > MAX_FRANJAS) return;
  const franjas: Franja[] = [];
  const ocupadas = new Set<number>();
  for (const item of valor) {
    const franja = interpretarFranja(item);
    if (!franja) return;
    for (const h of horasDeFranja(franja)) {
      if (ocupadas.has(h)) return;
      ocupadas.add(h);
    }
    franjas.push(franja);
  }
  return franjas.sort((a, b) => horaDe(a.inicioHora) - horaDe(b.inicioHora));
}

export function interpretarAdelanto(valor: unknown): Adelanto | undefined {
  if (!formaCerrada(valor, ["tipo", "valor"])) return;
  const { tipo, valor: monto } = valor;
  if (tipo === "fijo" && enteroEnRango(monto, 1, MAX_CENTIMOS)) return { tipo, valor: monto };
  if (tipo === "porcentaje_pb" && enteroEnRango(monto, 1, MAX_PUNTOS_BASICOS)) return { tipo, valor: monto };
}

/** Coherencia modalidad/adelanto: total sin par; adelanto y elección exigen par válido. */
export function modalidadCoherente(modo: Modo, adelanto: Adelanto | null): boolean {
  return modo === "total" ? adelanto === null : adelanto !== null;
}

export function interpretarPoliticaPut(valor: unknown): PoliticaPut | undefined {
  if (!formaCerrada(valor, ["revisionEsperada", "vigenteDesde", "modalidadPago", "adelanto", "franjas"])) return;
  const { revisionEsperada, modalidadPago } = valor;
  if (revisionEsperada !== null && !enteroEnRango(revisionEsperada, 1, MAX_CENTIMOS)) return;
  const vigenteDesde = interpretarVigencia(valor.vigenteDesde);
  if (!vigenteDesde || !esModo(modalidadPago)) return;
  const adelanto = valor.adelanto === null ? null : interpretarAdelanto(valor.adelanto);
  const franjas = interpretarFranjas(valor.franjas);
  if (adelanto === undefined || !franjas || !modalidadCoherente(modalidadPago, adelanto)) return;
  return { revisionEsperada, vigenteDesde, politica: { modalidadPago, adelanto, franjas } };
}

/** Lectura defensiva de la forma persistida; un documento alterado no se interpreta. */
export function interpretarPoliticaPersistida(valor: unknown): PoliticaGras | undefined {
  if (!formaCerrada(valor, ["modalidadPago", "adelanto", "franjas"]) || !esModo(valor.modalidadPago)) return;
  const adelanto = valor.adelanto === null ? null : interpretarAdelanto(valor.adelanto);
  const franjas = interpretarFranjas(valor.franjas);
  if (adelanto === undefined || !franjas || !modalidadCoherente(valor.modalidadPago, adelanto)) return;
  return { modalidadPago: valor.modalidadPago, adelanto, franjas };
}

// ---------------------------------------------------------------------------------------------
// Vigencias semiabiertas [desde, siguiente.desde): historial de solo alta, sin reasignar evidencia pasada.

export function revisionAplicable<T extends Readonly<{ desdeMs: number }>>(
  revisiones: readonly T[], instanteMs: number,
): T | undefined {
  let aplicable: T | undefined;
  for (const r of revisiones) {
    if (r.desdeMs <= instanteMs && (!aplicable || r.desdeMs > aplicable.desdeMs)) aplicable = r;
  }
  return aplicable;
}

export function finDeVigencia(revisiones: readonly Readonly<{ desdeMs: number }>[], desdeMs: number): number | null {
  const posteriores = revisiones.map(r => r.desdeMs).filter(d => d > desdeMs);
  return posteriores.length ? Math.min(...posteriores) : null;
}

export type MotivoVigencia = "revision_desactualizada" | "vigencia_invalida";

/**
 * Regla común M02/M03 para una revisión nueva: revisión esperada exacta, inicio no retroactivo y
 * estrictamente posterior a la última vigencia registrada (sin solapamientos ambiguos).
 */
export function validarNuevaRevision(
  ultima: Readonly<{ revision: number; desdeMs: number }> | undefined,
  revisionEsperada: number | null, desdeMs: number, ahoraMs: number,
): MotivoVigencia | undefined {
  if (revisionEsperada !== (ultima?.revision ?? null)) return "revision_desactualizada";
  if (desdeMs < ahoraMs || (ultima && desdeMs <= ultima.desdeMs)) return "vigencia_invalida";
}
