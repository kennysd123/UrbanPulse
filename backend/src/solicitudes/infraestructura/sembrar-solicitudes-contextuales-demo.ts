import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { componerRegistroPrivadoDemo } from "../../app-demo-establecimientos.js";
import { SembradorDatosSinteticos } from "../../establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { sembrarEvidenciaDisponibilidadDemo } from "../../disponibilidad/infraestructura/sembrar-disponibilidad-cancha-demo.js";

export const UNIDADES_EVENTO_DEMO = [
  { establecimientoId: "demo-est-salon-01", unidadId: "demo-rec-salon-01-a", nombre: "Salón Principal Demo", modalidad: "salon" },
  { establecimientoId: "demo-est-recreo-01", unidadId: "demo-rec-recreo-01-a", nombre: "Ambiente de Eventos Demo", modalidad: "recreo" },
] as const;

export function sembrarUnidadesEventoDemo(db: DatabaseSync) {
  const agregar = db.prepare(`
    INSERT INTO demo_recursos_establecimiento (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo)
    VALUES (?, ?, ?, ?, 1)
  `);
  for (const unidad of UNIDADES_EVENTO_DEMO) {
    agregar.run(unidad.unidadId, unidad.establecimientoId, unidad.nombre, unidad.modalidad);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(process.argv[2]);
  const db = new DatabaseSync(ruta);
  try {
    sembrarEvidenciaDisponibilidadDemo(db);
    sembrarUnidadesEventoDemo(db);
    const registro = componerRegistroPrivadoDemo(db);
    for (const unidad of UNIDADES_EVENTO_DEMO) {
      if (registro.asignarTitularSintetico(unidad.establecimientoId) !== "asignada") {
        throw new Error("No se pudo asignar la titularidad sintética del establecimiento");
      }
    }
    console.log(JSON.stringify({ sqlite: ruta, unidades: UNIDADES_EVENTO_DEMO }, null, 2));
  } finally {
    db.close();
  }
}
