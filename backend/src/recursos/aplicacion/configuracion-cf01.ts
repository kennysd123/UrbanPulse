import { componerAsignaciones, type AsignacionFisica, type RevisionFisica } from "../dominio/configuracion-espacial.js";
import type { PuertoEspacioCf01 } from "./puerto-espacio-cf01.js";

export type PropuestaEspacialCf01 = Readonly<{
  revisionEsperada: number | null;
  vigenciaDesde: string;
  altasUnidades: readonly string[];
  asignaciones: readonly AsignacionFisica[];
}>;

export function canonizarPropuestaEspacial(propuesta: PropuestaEspacialCf01): string {
  const asignaciones = propuesta.asignaciones.map(a => ({ recursoId: a.recursoId, unidades: [...a.unidades].sort() }))
    .sort((a, b) => a.recursoId.localeCompare(b.recursoId));
  return JSON.stringify({
    revisionEsperada: propuesta.revisionEsperada,
    vigenciaDesde: propuesta.vigenciaDesde,
    altasUnidades: [...propuesta.altasUnidades].sort(),
    asignaciones,
  });
}

export function prepararRevisionEspacial(
  almacen: PuertoEspacioCf01, id: string, propuesta: PropuestaEspacialCf01, desde: number, nuevaUnidad: () => string,
  /** D-08 (ADM01): canchas fuera de la distribución (retiradas o separadas); no se asignan y conservan su historial. */
  fuera: ReadonlySet<string> = new Set(),
): { revision: RevisionFisica; altas: readonly string[] } | undefined {
  const recursos = new Set(almacen.recursos(id).map(recurso => recurso.id).filter(recurso => !fuera.has(recurso)));
  const conocidas = new Set(almacen.unidades(id));
  const altas = new Map(propuesta.altasUnidades.map(alias => [alias, nuevaUnidad()]));
  if (altas.size !== propuesta.altasUnidades.length || [...altas.keys()].some(alias => conocidas.has(alias))) return;
  const asignaciones = componerAsignaciones(propuesta.asignaciones.map(asignacion => ({
    recursoId: asignacion.recursoId,
    unidades: asignacion.unidades.map(referencia => altas.get(referencia) ?? referencia),
  })), recursos, new Set([...conocidas, ...altas.values()]));
  if (!asignaciones) return;
  return { revision: { revision: (propuesta.revisionEsperada ?? 0) + 1, desde, asignaciones }, altas: [...altas.values()] };
}
