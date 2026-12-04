import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import type { AsignacionFisica, RevisionFisica } from "../dominio/configuracion-espacial.js";

export class RepositorioEspacioCf01 {
  constructor(private readonly db: DatabaseSync) {}

  revisiones(establecimientoId: string): RevisionFisica[] {
    return this.db.prepare("SELECT revision,desde,asignaciones FROM cf01_espacio WHERE establecimiento_id=? ORDER BY revision")
      .all(establecimientoId).map(fila => ({
        revision: Number(fila.revision), desde: Number(fila.desde),
        asignaciones: JSON.parse(String(fila.asignaciones)) as AsignacionFisica[],
      }));
  }

  unidades(establecimientoId: string): string[] {
    return this.db.prepare("SELECT id FROM cf01_unidades WHERE establecimiento_id=? ORDER BY id")
      .all(establecimientoId).map(fila => String(fila.id));
  }

  recursos(establecimientoId: string): { id: string; activo: boolean }[] {
    return this.db.prepare("SELECT id,activo FROM recursos WHERE establecimiento_id=? AND modalidad='gras_sintetico' ORDER BY id")
      .all(establecimientoId).map(fila => ({ id: String(fila.id), activo: fila.activo === 1 }));
  }

  guardar(establecimientoId: string, revision: RevisionFisica, altas: readonly string[], actor: string, ahora: number, propuesta: string): void {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    const insertar = this.db.prepare("INSERT INTO cf01_unidades VALUES (?,?)");
    for (const id of altas) insertar.run(id, establecimientoId);
    const huella = createHash("sha256").update(JSON.stringify(propuesta)).digest("hex");
    this.db.prepare("INSERT INTO cf01_espacio VALUES (?,?,?,?,?,?,?)")
      .run(establecimientoId, revision.revision, revision.desde, JSON.stringify(revision.asignaciones), huella, actor, ahora);
  }
}
