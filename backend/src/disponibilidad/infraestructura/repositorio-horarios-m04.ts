import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type { AlmacenHorariosM04 } from "../aplicacion/gestion-horario-m04.js";
import { fechaValida, interpretarSemana, PATRON_ID_M04, type Horario, type LimiteCancha } from "../dominio/horarios-https.js";

export class RepositorioHorariosM04 implements AlmacenHorariosM04 {
  constructor(private readonly db: DatabaseSync) {}

  leer<T>(efecto: () => T): T {
    this.db.exec("BEGIN DEFERRED");
    try {
      const dato = efecto();
      this.db.exec("COMMIT");
      return dato;
    } catch (error) {
      try { if (this.db.isTransaction) this.db.exec("ROLLBACK"); } catch { this.db.close(); }
      throw error;
    }
  }

  escribir<T>(efecto: () => T): T {
    return enEscritura(this.db, efecto);
  }

  historia(id: string): readonly Horario[] {
    const filas = this.db.prepare("SELECT id,desde,semana,antecedente FROM disponibilidad_horarios"
      + " WHERE establecimiento_id=? ORDER BY rowid").all(id);
    const historia: Horario[] = [];
    for (const fila of filas) {
      const anterior = historia.at(-1);
      if (typeof fila.id !== "string" || !PATRON_ID_M04.test(fila.id) || !fechaValida(fila.desde)
        || fila.antecedente !== (anterior?.id ?? null) || (anterior && fila.desde < anterior.desde)
        || typeof fila.semana !== "string") throw new Error("Historial incoherente");
      const dias = interpretarSemana(JSON.parse(fila.semana));
      if (!dias) throw new Error("Horario incoherente");
      historia.push({ id: fila.id, desde: fila.desde, dias });
    }
    const selector = this.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id=?").get(id);
    if (selector?.revision !== historia.at(-1)?.id) throw new Error("Selector incoherente");
    return historia;
  }

  limites(id: string, recursoId: string): readonly LimiteCancha[] {
    if (Number(this.db.prepare("PRAGMA user_version").get()?.user_version) < 11) return [];
    const filas = this.db.prepare(`SELECT id,desde,semana,antecedente FROM disponibilidad_limites_recurso
      WHERE establecimiento_id=? AND recurso_id=? ORDER BY rowid`).all(id, recursoId);
    const limites: LimiteCancha[] = [];
    for (const fila of filas) {
      const previo = limites.at(-1);
      if (typeof fila.id !== "string" || !PATRON_ID_M04.test(fila.id) || !fechaValida(fila.desde)
        || fila.antecedente !== (previo?.id ?? null) || (previo && fila.desde < previo.desde)) {
        throw new Error("Historial de límites incoherente");
      }
      const dias = fila.semana === null ? null : interpretarSemana(JSON.parse(String(fila.semana)));
      if (dias === undefined) throw new Error("Límite incoherente");
      limites.push({ id: fila.id, desde: fila.desde, dias });
    }
    return limites;
  }

  guardarLimite(id: string, recursoId: string, h: LimiteCancha, anterior: string | null, actor: string, ahora: number): void {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    this.db.prepare(`INSERT INTO disponibilidad_limites_recurso
      (id, establecimiento_id, recurso_id, desde, semana, actor, registrada_en, antecedente) VALUES (?,?,?,?,?,?,?,?)`)
      .run(h.id, id, recursoId, h.desde, h.dias === null ? null : JSON.stringify(h.dias), actor, ahora, anterior);
  }

  cortesEspaciales(id: string) {
    return this.db.prepare("SELECT desde, asignaciones FROM cf01_espacio WHERE establecimiento_id=? ORDER BY desde").all(id)
      .map(f => ({ desde: Number(f.desde), asignaciones: JSON.parse(String(f.asignaciones)) as
        { recursoId: string; unidades: string[] }[] }));
  }

  procedenciaRecurso(establecimientoId: string, recursoId: string): boolean {
    return this.db.prepare("SELECT 1 FROM disponibilidad_procedencia_recurso WHERE establecimiento_id=? AND recurso_id=?")
      .get(establecimientoId, recursoId) !== undefined;
  }

  guardar(id: string, h: Horario, anterior: string | null, actor: string, ahora: number): void {
    this.db.prepare("INSERT INTO disponibilidad_horarios VALUES (?,?,?,?,?,?,?)")
      .run(h.id, id, h.desde, JSON.stringify(h.dias), actor, ahora, anterior);
    if (anterior === null) {
      this.db.prepare("INSERT INTO disponibilidad_selector VALUES (?,?)").run(id, h.id);
      return;
    }
    const cambio = this.db.prepare("UPDATE disponibilidad_selector SET revision=? WHERE establecimiento_id=? AND revision=?")
      .run(h.id, id, anterior);
    if (cambio.changes !== 1) throw new Error("Revisión concurrente");
  }
}
