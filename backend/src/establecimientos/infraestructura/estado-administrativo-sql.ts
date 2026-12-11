import type { DatabaseSync } from "node:sqlite";

/**
 * D-04 (ADM01): el estado administrativo vive en `establecimientos_estado_administrativo` (SQLite v9). Las bases
 * anteriores a v9 que todavía abren algunas pruebas históricas no tienen la tabla: allí ningún establecimiento está
 * suspendido. La composición oficial siempre abre v9.
 */
export function tieneEstadoAdministrativo(db: DatabaseSync): boolean {
  return db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='establecimientos_estado_administrativo'").get() !== undefined;
}

/** Condición SQL «la ficha `alias` no está suspendida»; vacía en bases anteriores a v9. */
export function condicionNoSuspendido(db: DatabaseSync, alias: string): string {
  return tieneEstadoAdministrativo(db)
    ? ` AND NOT EXISTS (SELECT 1 FROM establecimientos_estado_administrativo ea WHERE ea.establecimiento_id = ${alias}.id AND ea.estado = 'suspendido')`
    : "";
}
