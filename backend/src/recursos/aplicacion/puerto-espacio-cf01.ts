import type { RevisionFisica } from "../dominio/configuracion-espacial.js";

export interface PuertoEspacioCf01 {
  revisiones(establecimientoId: string): RevisionFisica[];
  unidades(establecimientoId: string): string[];
  recursos(establecimientoId: string): { id: string; activo: boolean }[];
  guardar(establecimientoId: string, revision: RevisionFisica, altas: readonly string[], actor: string, ahora: number, propuesta: string): void;
}
