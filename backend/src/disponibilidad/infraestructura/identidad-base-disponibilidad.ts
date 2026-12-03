import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function huellaJson(valor: unknown): string {
  return createHash("sha256").update(JSON.stringify(valor)).digest("hex");
}

export function huellaEsquema(db: DatabaseSync): string {
  return huellaJson(db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").all());
}

export function identificarMigracionDisponibilidad(db: DatabaseSync): void {
  db.prepare("INSERT INTO disponibilidad_instancia (unica,instancia,huella_esquema) VALUES (1,?,?)").run(randomUUID(), huellaEsquema(db));
}
