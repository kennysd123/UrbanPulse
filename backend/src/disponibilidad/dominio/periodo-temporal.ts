import {
  REFERENCIA_FUNCIONAL,
  causaDeComparabilidad,
} from "./referencia-temporal.js";
import type {
  CausaComparabilidad,
  ReferenciaTemporal,
} from "./referencia-temporal.js";

export type FechaCivil = Readonly<{
  anio: number;
  mes: number;
  dia: number;
}>;

export type HoraCivil = Readonly<{
  hora: number;
  minuto: number;
}>;

export type ExtremoCompleto = Readonly<{
  fecha: FechaCivil;
  hora: HoraCivil;
}>;

type Posicion = "inicio" | "fin";

export type EntradaPeriodo = Readonly<{
  inicio?: Partial<ExtremoCompleto>;
  fin?: Partial<ExtremoCompleto>;
  referencia?: ReferenciaTemporal;
}>;

export type CausaPeriodo =
  | Readonly<{
      tipo: "dato-ausente" | "dato-invalido";
      extremo: Posicion;
      campo: "fecha" | "hora";
    }>
  | Readonly<{ tipo: "comparabilidad"; causa: CausaComparabilidad }>
  | Readonly<{ tipo: "duracion-cero" | "extremos-invertidos" }>;

const validado: unique symbol = Symbol("periodo-validado");

export type PeriodoValidado = Readonly<{
  inicio: ExtremoCompleto;
  fin: ExtremoCompleto;
  referencia: typeof REFERENCIA_FUNCIONAL;
  [validado]: true;
}>;

export type EvaluacionPeriodo =
  | Readonly<{ estado: "valido"; periodo: PeriodoValidado }>
  | Readonly<{ estado: "no-acreditado"; causas: readonly CausaPeriodo[] }>;

function enteroEntre(valor: number, minimo: number, maximo: number): boolean {
  return Number.isInteger(valor) && valor >= minimo && valor <= maximo;
}

function diasDelMes(fecha: FechaCivil): number {
  if (fecha.mes === 2) {
    const bisiesto =
      fecha.anio % 4 === 0 &&
      (fecha.anio % 100 !== 0 || fecha.anio % 400 === 0);
    return bisiesto ? 29 : 28;
  }

  return [4, 6, 9, 11].includes(fecha.mes) ? 30 : 31;
}

export function esFechaCivilValida(fecha: FechaCivil): boolean {
  return (
    enteroEntre(fecha.anio, 1, 9999) &&
    enteroEntre(fecha.mes, 1, 12) &&
    enteroEntre(fecha.dia, 1, diasDelMes(fecha))
  );
}

function evaluarExtremo(
  entrada: Partial<ExtremoCompleto> | undefined,
  extremo: Posicion,
  causas: CausaPeriodo[],
): ExtremoCompleto | undefined {
  const fecha = entrada?.fecha;
  const hora = entrada?.hora;
  const fechaValida = fecha !== undefined && esFechaCivilValida(fecha);
  const horaValida =
    hora !== undefined &&
    enteroEntre(hora.hora, 0, 23) &&
    enteroEntre(hora.minuto, 0, 59);

  if (!fechaValida) {
    causas.push({
      tipo: fecha === undefined ? "dato-ausente" : "dato-invalido",
      extremo,
      campo: "fecha",
    });
  }

  if (!horaValida) {
    causas.push({
      tipo: hora === undefined ? "dato-ausente" : "dato-invalido",
      extremo,
      campo: "hora",
    });
  }

  if (fecha === undefined || hora === undefined || !fechaValida || !horaValida) {
    return undefined;
  }

  return Object.freeze({
    fecha: Object.freeze({ ...fecha }),
    hora: Object.freeze({ ...hora }),
  });
}

export function compararExtremos(
  a: ExtremoCompleto,
  b: ExtremoCompleto,
): number {
  return (
    a.fecha.anio - b.fecha.anio ||
    a.fecha.mes - b.fecha.mes ||
    a.fecha.dia - b.fecha.dia ||
    a.hora.hora - b.hora.hora ||
    a.hora.minuto - b.hora.minuto
  );
}

export function evaluarPeriodo(entrada: EntradaPeriodo): EvaluacionPeriodo {
  const causas: CausaPeriodo[] = [];
  const inicio = evaluarExtremo(entrada.inicio, "inicio", causas);
  const fin = evaluarExtremo(entrada.fin, "fin", causas);
  const referencia = causaDeComparabilidad(entrada.referencia);

  if (referencia !== undefined) {
    causas.push({ tipo: "comparabilidad", causa: referencia });
  }

  if (inicio === undefined || fin === undefined || referencia !== undefined) {
    return { estado: "no-acreditado", causas };
  }

  const orden = compararExtremos(inicio, fin);
  if (orden >= 0) {
    return {
      estado: "no-acreditado",
      causas: [{ tipo: orden === 0 ? "duracion-cero" : "extremos-invertidos" }],
    };
  }

  const periodo: PeriodoValidado = Object.freeze({
    inicio,
    fin,
    referencia: REFERENCIA_FUNCIONAL,
    [validado]: true as const,
  });
  return { estado: "valido", periodo };
}
