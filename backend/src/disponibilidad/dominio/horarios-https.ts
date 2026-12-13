import { esFechaCivilValida } from "./periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "./referencia-temporal.js";

export const PATRON_ID_M04 = /^[A-Za-z0-9_-]{1,64}$/;
export const PATRON_HORA_M04 = /^(?:[01][0-9]|2[0-3]):00$/;
const formatoFecha = new Intl.DateTimeFormat("en-CA", {
  timeZone: REFERENCIA_FUNCIONAL, calendar: "gregory", year: "numeric", month: "2-digit", day: "2-digit",
});

export type Intervalo = Readonly<{ horaApertura: string; horaCierre: string; diaSiguiente: boolean }>;
export type Dia = Readonly<{ diaSemana: number; intervalos: readonly Intervalo[] }>;
export type Horario = Readonly<{ id: string; desde: string; dias: readonly Dia[] }>;
export type EntradaHorario = Readonly<{ revisionEsperada: string | null; vigenteDesde: string; dias: readonly Dia[] }>;

export function formaCerrada(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

export function fechaValida(fecha: unknown): fecha is string {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return esFechaCivilValida({ anio, mes, dia });
}

export function hoyLima(ahora: number): string {
  const partes = Object.fromEntries(formatoFecha.formatToParts(ahora).map(p => [p.type, p.value]));
  return [partes.year.padStart(4, "0"), partes.month, partes.day].join("-");
}

function fechaUtc(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(0);
  d.setUTCFullYear(anio, mes - 1, dia);
  return d;
}

function diaIso(fecha: string): number { return fechaUtc(fecha).getUTCDay() || 7; }

export function desplazar(fecha: string, dias: number): string | undefined {
  const d = fechaUtc(fecha);
  d.setUTCDate(d.getUTCDate() + dias);
  const salida = d.toISOString().split("T")[0];
  return fechaValida(salida) ? salida : undefined;
}

const hora = (s: string) => Number(s.slice(0, 2));
const textoHora = (n: number) => String(n).padStart(2, "0") + ":00";
const extremos = (i: Intervalo) => [hora(i.horaApertura), hora(i.horaCierre) + (i.diaSiguiente ? 24 : 0)] as const;

function intervalo(value: unknown): Intervalo | undefined {
  if (!formaCerrada(value, ["horaApertura", "horaCierre", "diaSiguiente"])) return;
  const { horaApertura, horaCierre, diaSiguiente } = value;
  if (typeof horaApertura !== "string" || !PATRON_HORA_M04.test(horaApertura)
    || typeof horaCierre !== "string" || !PATRON_HORA_M04.test(horaCierre) || typeof diaSiguiente !== "boolean") return;
  const dato = { horaApertura, horaCierre, diaSiguiente };
  const [inicio, fin] = extremos(dato);
  if (fin <= inicio || fin - inicio >= 24) return;
  return dato;
}

export function interpretarSemana(value: unknown): readonly Dia[] | undefined {
  if (!Array.isArray(value) || value.length !== 7) return;
  const semana: Dia[] = [];
  const ocupadas = new Set<number>();
  for (const dia of value) {
    if (!formaCerrada(dia, ["diaSemana", "intervalos"]) || typeof dia.diaSemana !== "number"
      || !Number.isInteger(dia.diaSemana) || dia.diaSemana < 1 || dia.diaSemana > 7
      || semana.some(d => d.diaSemana === dia.diaSemana) || !Array.isArray(dia.intervalos)) return;
    const intervalos: Intervalo[] = [];
    for (const item of dia.intervalos) {
      const dato = intervalo(item);
      if (!dato) return;
      const [inicio, fin] = extremos(dato);
      for (let h = inicio; h < fin; h++) {
        const posicion = ((dia.diaSemana - 1) * 24 + h) % 168;
        if (ocupadas.has(posicion)) return;
        ocupadas.add(posicion);
      }
      intervalos.push(dato);
    }
    semana.push({ diaSemana: dia.diaSemana, intervalos: intervalos.sort((a, b) => hora(a.horaApertura) - hora(b.horaApertura)) });
  }
  return semana.sort((a, b) => a.diaSemana - b.diaSemana);
}

export function interpretarHorario(value: unknown): EntradaHorario | undefined {
  if (!formaCerrada(value, ["revisionEsperada", "vigenteDesde", "dias"])) return;
  const { revisionEsperada, vigenteDesde } = value;
  if ((revisionEsperada !== null && (typeof revisionEsperada !== "string" || !PATRON_ID_M04.test(revisionEsperada)))
    || !fechaValida(vigenteDesde)) return;
  const dias = interpretarSemana(value.dias);
  return dias && { revisionEsperada, vigenteDesde, dias };
}

export function vigente<T extends { desde: string }>(historia: readonly T[], fecha: string): T | undefined {
  return historia.findLast(h => h.desde <= fecha);
}

function horaCubierta(horario: Horario | undefined, fecha: string, arrastre: boolean): number[] {
  if (!horario) return [];
  const ventanas = horario.dias[diaIso(fecha) - 1].intervalos;
  return ventanas.flatMap(i => {
    const [inicio, fin] = extremos(i);
    const a = arrastre ? 24 : inicio;
    const b = arrastre ? fin : Math.min(fin, 24);
    return Array.from({ length: Math.max(0, b - a) }, (_, offset) => a + offset - (arrastre ? 24 : 0));
  });
}

export function solapaVigencia(anterior: Horario | undefined, nueva: Horario): boolean {
  const vispera = desplazar(nueva.desde, -1);
  if (!vispera) return false;
  const arrastre = new Set(horaCubierta(anterior, vispera, true));
  return horaCubierta(nueva, nueva.desde, false).some(h => arrastre.has(h));
}

/** UX03: null hereda toda la semana general. Siete días sin intervalos cierran explícitamente la cancha. */
export type LimiteCancha = Readonly<{ id: string; desde: string; dias: readonly Dia[] | null }>;

export function interpretarLimite(valor: unknown, recursoId: string) {
  if (!formaCerrada(valor, ["recursoId", "revisionEsperada", "revisionGeneralEsperada", "vigenteDesde", "dias"])
    || valor.recursoId !== recursoId || typeof valor.revisionGeneralEsperada !== "string"
    || !PATRON_ID_M04.test(valor.revisionGeneralEsperada)) return;
  const { revisionEsperada, revisionGeneralEsperada, vigenteDesde, dias } = valor;
  if ((revisionEsperada !== null && (typeof revisionEsperada !== "string" || !PATRON_ID_M04.test(revisionEsperada)))
    || !fechaValida(vigenteDesde)) return;
  const semana = dias === null ? null : interpretarSemana(dias);
  if (semana !== undefined) return { revisionEsperada, revisionGeneralEsperada, vigenteDesde, dias: semana };
}

export function comoHorario(limite: LimiteCancha | undefined): Horario | undefined {
  return limite?.dias ? { ...limite, dias: limite.dias } : undefined;
}

/** La víspera se evalúa con la revisión de su propio día, incluso al cambiar de semana o programación. */
function horasLimitadas(limites: readonly LimiteCancha[], fecha: string): Set<number> | undefined {
  const hoy = comoHorario(vigente(limites, fecha));
  if (!hoy) return;
  const ayer = desplazar(fecha, -1);
  const tramos = horaCubierta(hoy, fecha, false);
  if (ayer) tramos.push(...horaCubierta(comoHorario(vigente(limites, ayer)), ayer, true));
  if (new Set(tramos).size !== tramos.length) throw new Error("Arrastre individual incoherente");
  return new Set(tramos);
}

export function generarBloques(historia: readonly Horario[], fecha: string, recursoId: string,
  limites: readonly LimiteCancha[] = []) {
  const revision = vigente(historia, fecha);
  const vispera = desplazar(fecha, -1);
  const anterior = vispera && vigente(historia, vispera);
  if (!revision) {
    return { estadoConfiguracion: "indeterminada", motivo: historia.length ? "sin_revision_aplicable" : "horario_ausente",
      bloques: [], revisionesHorario: [] } as const;
  }
  const horas = [...(vispera && anterior ? horaCubierta(anterior, vispera, true) : []), ...horaCubierta(revision, fecha, false)]
    .sort((a, b) => a - b);
  if (new Set(horas).size !== horas.length) throw new Error("Arrastre incoherente");
  const permitidas = horasLimitadas(limites, fecha);
  const bloques = horas.filter(h => !permitidas || permitidas.has(h)).map(h => {
    const fechaFin = h === 23 ? desplazar(fecha, 1) : fecha;
    if (!fechaFin) throw new Error("Fin civil fuera de representación");
    return { bloqueId: ["g1", recursoId, fecha, textoHora(h).slice(0, 2)].join("."),
      inicio: { fecha, hora: textoHora(h) }, fin: { fecha: fechaFin, hora: textoHora((h + 1) % 24) } };
  });
  const revisiones = anterior && anterior.id !== revision.id && vispera && horaCubierta(anterior, vispera, true).length
    ? [anterior, revision] : [revision];
  return { estadoConfiguracion: bloques.length ? "generada" : "cerrada", bloques,
    revisionesHorario: revisiones.map(h => ({ revisionHorario: h.id, vigenteDesde: h.desde })) };
}
