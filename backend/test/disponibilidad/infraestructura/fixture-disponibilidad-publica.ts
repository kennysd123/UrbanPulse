import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { SembradorDatosSinteticos } from "../../../src/establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { sembrarEvidenciaDisponibilidadDemo } from "../../../src/disponibilidad/infraestructura/sembrar-disponibilidad-cancha-demo.js";

export const CANCHA_DEMO = "demo-rec-cancha-01-a";
export const FECHA_DEMO = "2028-02-29";

export function abrirBaseDisponibilidadDemo(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-disponibilidad-test-"));
  const ruta = join(dir, "demo.sqlite");
  const conexiones: DatabaseSync[] = [];
  t.after(() => {
    for (const db of conexiones) db.close();
    rmSync(dir, { recursive: true });
  });
  new SembradorDatosSinteticos().sembrarRutaNueva(ruta);
  function abrir() {
    const db = new DatabaseSync(ruta);
    conexiones.push(db);
    return db;
  }
  const inicial = abrir();
  sembrarEvidenciaDisponibilidadDemo(inicial);
  return { inicial, abrir };
}
