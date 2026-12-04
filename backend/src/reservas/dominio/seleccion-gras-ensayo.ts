import { compararExtremos, evaluarPeriodo, type ExtremoCompleto } from "../../disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../disponibilidad/dominio/referencia-temporal.js";

export type ExtremoCivil = Readonly<{ fecha: string; hora: string }>;
export type BloqueGras = Readonly<{
  id: string;
  recurso: string;
  inicio: ExtremoCivil;
  fin: ExtremoCivil;
  revision?: string;
}>;
export type PeticionEnsayo = Readonly<{
  ambito: string;
  actor: string;
  clave: string;
  recurso: string;
  bloques: readonly BloqueGras[];
  revisionEspacio?: string;
}>;
export type PeriodoGras = Readonly<{ inicio: number; fin: number }>;
export type SeleccionBloques = Readonly<{
  periodo: PeriodoGras;
  bloques: readonly BloqueGras[];
  canonica: string;
}>;
type Composicion = Readonly<{
  ambito: string;
  revision: string;
  completa: boolean;
  unidades: readonly string[];
}>;
export type AutoridadesEnsayo = Readonly<{
  ambito: string;
  recurso: string;
  cobertura?: PeriodoGras;
  composiciones: readonly Composicion[];
  inventario: readonly Readonly<{ id: string; ambito: string }>[];
  horario: readonly (BloqueGras & { revision: string })[];
}>;
export type AmbitoOcupacion = Readonly<{
  unidades: readonly string[];
  revisionEspacio: string;
  revisionesHorario: readonly string[];
}>;

export function esIdentidadEnsayo(valor: unknown): valor is string {
  return typeof valor === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(valor);
}

function extremo(valor: ExtremoCivil): ExtremoCompleto | undefined {
  if (!valor || typeof valor.fecha !== "string" || typeof valor.hora !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor.fecha) || !/^\d{2}:00$/.test(valor.hora)) return;
  const [anio, mes, dia] = valor.fecha.split("-").map(Number);
  return { fecha: { anio, mes, dia }, hora: { hora: Number(valor.hora.slice(0, 2)), minuto: 0 } };
}

// Coordenada civil comparable, sin conversión de huso ni representación de un instante.
function minutoCivil(valor: ExtremoCompleto): number {
  const { anio, mes, dia } = valor.fecha;
  const fecha = new Date(0);
  fecha.setUTCFullYear(anio, mes - 1, dia);
  fecha.setUTCHours(valor.hora.hora, valor.hora.minuto);
  return fecha.getTime() / 60_000;
}

export function seleccionarBloques(peticion: PeticionEnsayo): SeleccionBloques | undefined {
  if (![peticion.ambito, peticion.actor, peticion.clave, peticion.recurso].every(esIdentidadEnsayo)
    || (peticion.revisionEspacio !== undefined && !esIdentidadEnsayo(peticion.revisionEspacio))
    || !Array.isArray(peticion.bloques) || peticion.bloques.length === 0) return;
  const ids = new Set<string>();
  const periodos = [];
  for (const bloque of peticion.bloques as readonly BloqueGras[]) {
    if (!bloque || bloque.recurso !== peticion.recurso || !esIdentidadEnsayo(bloque.id) || ids.has(bloque.id)
      || (bloque.revision !== undefined && !esIdentidadEnsayo(bloque.revision))) return;
    const periodo = evaluarPeriodo({ inicio: extremo(bloque.inicio), fin: extremo(bloque.fin), referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL } });
    if (periodo.estado !== "valido") return;
    const inicio = minutoCivil(periodo.periodo.inicio);
    const fin = minutoCivil(periodo.periodo.fin);
    if (fin - inicio !== 60) return;
    ids.add(bloque.id);
    periodos.push({ bloque: { ...bloque, inicio: { ...bloque.inicio }, fin: { ...bloque.fin } }, inicio, fin, civil: periodo.periodo.inicio });
  }
  periodos.sort((a, b) => compararExtremos(a.civil, b.civil));
  for (let i = 1; i < periodos.length; i++) {
    if (periodos[i - 1].fin !== periodos[i].inicio) return;
  }
  const bloques = periodos.map(({ bloque }) => bloque);
  const canonica = JSON.stringify([1, peticion.ambito, peticion.recurso, peticion.revisionEspacio ?? null,
    bloques.map(b => [b.id, b.inicio.fecha, b.inicio.hora, b.fin.fecha, b.fin.hora, b.revision ?? null])]);
  return { periodo: { inicio: periodos[0].inicio, fin: periodos.at(-1)!.fin }, bloques, canonica };
}

export function acreditarAmbito(
  peticion: PeticionEnsayo,
  seleccion: SeleccionBloques,
  autoridad: AutoridadesEnsayo | undefined,
): AmbitoOcupacion | undefined {
  if (!autoridad || autoridad.ambito !== peticion.ambito || autoridad.recurso !== peticion.recurso
    || !autoridad.cobertura || !Number.isSafeInteger(autoridad.cobertura.inicio) || !Number.isSafeInteger(autoridad.cobertura.fin)
    || autoridad.cobertura.inicio > seleccion.periodo.inicio || autoridad.cobertura.fin < seleccion.periodo.fin
    || autoridad.composiciones.length !== 1) return;
  const [espacio] = autoridad.composiciones;
  if (!espacio.completa || espacio.ambito !== peticion.ambito || !esIdentidadEnsayo(espacio.revision)
    || (peticion.revisionEspacio !== undefined && espacio.revision !== peticion.revisionEspacio)
    || espacio.unidades.length === 0 || new Set(espacio.unidades).size !== espacio.unidades.length) return;
  for (const unidad of espacio.unidades) {
    const candidatas = autoridad.inventario.filter(x => x.id === unidad);
    if (!esIdentidadEnsayo(unidad) || candidatas.length !== 1 || candidatas[0].ambito !== peticion.ambito) return;
  }
  const revisionesHorario: string[] = [];
  for (const bloque of seleccion.bloques) {
    const candidatos = autoridad.horario.filter(x => x.id === bloque.id);
    if (candidatos.length !== 1) return;
    const [vigente] = candidatos;
    if (vigente.recurso !== bloque.recurso || !esIdentidadEnsayo(vigente.revision)
      || (bloque.revision !== undefined && vigente.revision !== bloque.revision)
      || vigente.inicio.fecha !== bloque.inicio.fecha || vigente.inicio.hora !== bloque.inicio.hora
      || vigente.fin.fecha !== bloque.fin.fecha || vigente.fin.hora !== bloque.fin.hora) return;
    revisionesHorario.push(vigente.revision);
  }
  return { unidades: [...espacio.unidades].sort(), revisionEspacio: espacio.revision, revisionesHorario };
}
