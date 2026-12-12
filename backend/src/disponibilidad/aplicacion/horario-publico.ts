import { hoyLima, vigente, type Horario } from "../dominio/horarios-https.js";

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export type HorarioAtencionPublico = Readonly<{ dias: string; horaApertura: string; horaCierre: string; diaSiguiente?: boolean }>;

/**
 * ADM01-E (corrección 24.1): proyección pública del horario semanal vigente de M04 para la ficha del establecimiento.
 *
 * Solo el horario cuya vigencia ya empezó (America/Lima); uno programado a futuro no se muestra todavía. Agrupa días
 * consecutivos con los mismos intervalos («Lunes a viernes»); los días sin intervalos (cerrados) se omiten. Las horas
 * conservan el formato técnico HH:MM; la aplicación web las presenta en 12 horas con AM/PM. No altera la autoridad de
 * disponibilidad: la agenda de cada cancha sigue siendo la única fuente de bloques reservables.
 */
export function horariosAtencionPublicos(historia: readonly Horario[], ahoraMs: number): HorarioAtencionPublico[] {
  const actual = vigente(historia, hoyLima(ahoraMs));
  if (!actual) return [];
  const dias = [...actual.dias].sort((a, b) => a.diaSemana - b.diaSemana);
  const resultado: HorarioAtencionPublico[] = [];
  let i = 0;
  while (i < dias.length) {
    const firma = JSON.stringify(dias[i].intervalos);
    let j = i;
    while (j + 1 < dias.length && dias[j + 1].diaSemana === dias[j].diaSemana + 1 && JSON.stringify(dias[j + 1].intervalos) === firma) j++;
    if (dias[i].intervalos.length) {
      const desde = DIAS[dias[i].diaSemana - 1];
      const hasta = DIAS[dias[j].diaSemana - 1].toLowerCase();
      const etiqueta = i === j ? desde : j === i + 1 ? `${desde} y ${hasta}` : `${desde} a ${hasta}`;
      for (const intervalo of dias[i].intervalos) {
        resultado.push({ dias: etiqueta, horaApertura: intervalo.horaApertura, horaCierre: intervalo.horaCierre,
          ...(intervalo.diaSiguiente ? { diaSiguiente: true } : {}) });
      }
    }
    i = j + 1;
  }
  return resultado;
}
