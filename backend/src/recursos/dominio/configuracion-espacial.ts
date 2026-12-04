export type AsignacionFisica = Readonly<{ recursoId: string; unidades: readonly string[] }>;
export type RevisionFisica = Readonly<{
  revision: number;
  desde: number;
  asignaciones: readonly AsignacionFisica[];
}>;

export function componerAsignaciones(
  asignaciones: readonly AsignacionFisica[],
  recursos: ReadonlySet<string>,
  unidades: ReadonlySet<string>,
): readonly AsignacionFisica[] | undefined {
  if (asignaciones.length !== recursos.size || recursos.size === 0) return;
  const vistos = new Set<string>();
  for (const { recursoId, unidades: miembros } of asignaciones) {
    if (!recursos.has(recursoId) || vistos.has(recursoId) || miembros.length === 0
      || new Set(miembros).size !== miembros.length || miembros.some(id => !unidades.has(id))) return;
    vistos.add(recursoId);
  }
  return asignaciones.map(({ recursoId, unidades: miembros }) => ({ recursoId, unidades: [...miembros].sort() }))
    .sort((a, b) => a.recursoId.localeCompare(b.recursoId));
}

export function resolverComposicion(
  revisiones: readonly RevisionFisica[], recursoId: string, inicio: number, fin: number,
): { revision: number; unidades: readonly string[] } | undefined {
  if (!(inicio < fin)) return;
  const anteriores = revisiones.filter(revision => revision.desde <= inicio).sort((a, b) => b.desde - a.desde);
  const aplicable = anteriores[0];
  if (!aplicable || anteriores[1]?.desde === aplicable.desde
    || revisiones.some(revision => revision.desde > inicio && revision.desde < fin)) return;
  const asignacion = aplicable.asignaciones.find(asignacion => asignacion.recursoId === recursoId);
  if (asignacion) return { revision: aplicable.revision, unidades: asignacion.unidades };
}
