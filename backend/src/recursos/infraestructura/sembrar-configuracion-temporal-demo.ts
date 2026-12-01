import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { componerRegistroPrivadoDemo } from "../../app-demo-establecimientos.js";
import { DDL_BLOQUES_CONFIGURADOS_CANCHA } from "../../disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { SembradorDatosSinteticos } from "../../establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { sembrarUnidadesEventoDemo, UNIDADES_EVENTO_DEMO } from "../../solicitudes/infraestructura/sembrar-solicitudes-contextuales-demo.js";

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(process.argv[2]);
  const db = new DatabaseSync(ruta);
  try {
    const establecimientoId = "demo-est-cancha-01";
    const recursoId = "demo-rec-cancha-01-a";
    db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
    const perfil = componerRegistroPrivadoDemo(db);
    for (const id of [establecimientoId, ...UNIDADES_EVENTO_DEMO.map(unidad => unidad.establecimientoId)]) {
      if (perfil.asignarTitularSintetico(id) !== "asignada") throw new Error("No se pudo asignar titularidad sintética");
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      sembrarUnidadesEventoDemo(db);
      const revision = db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)");
      revision.run(recursoId, "2028-02-29", "r1");
      revision.run(recursoId, "2028-03-01", "r1");
      revision.run(recursoId, "2028-03-03", "r1");
      revision.run(recursoId, "2028-03-03", "r2");
      const bloque = db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, 'r1', ?, ?, ?, ?)");
      bloque.run(recursoId, "2028-02-29", "interno-manana", 420, "2028-02-29", 540);
      bloque.run(recursoId, "2028-02-29", "interno-noche", 1380, "2028-03-01", 60);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    console.log(JSON.stringify({ sqlite: ruta, establecimientoId, recursoId }, null, 2));
  } finally {
    db.close();
  }
}
