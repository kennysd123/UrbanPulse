import type { RecursoInformativoDto } from "../dominio/establecimiento.js";

export interface PuertoLecturaRecursosPublicos {
  obtenerRecursosPublicosPorEstablecimiento(
    establecimientoId: string,
  ): Promise<readonly RecursoInformativoDto[]>;

  obtenerRecursosPublicosPorEstablecimientos(
    establecimientoIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly RecursoInformativoDto[]>>;
}
