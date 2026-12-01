import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { componerRegistroPrivadoDemo } from "../../app-demo-establecimientos.js";
import { DDL_AGENDA_CANCHA_R3 } from "../../disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import { fechasAgendaDemo } from "../../disponibilidad/infraestructura/sembrar-agenda-publica-cancha-demo.js";
import { sembrarCorteDisponibilidadSintetica } from "../../disponibilidad/infraestructura/sembrar-disponibilidad-cancha-demo.js";
import { SembradorDatosSinteticos } from "../../establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import {
  DDL_REVISION_BLOQUES_PILOTO, type EfectoPiloto, type ManifiestoPiloto,
} from "./repositorio-revision-bloques-piloto-sql.js";

export const ESCENARIOS_RF09D = ["ausencia", "temporal", "referencia", "espacial", "insuficiente", "incoherente", "fallo"] as const;
export type EscenarioRF09D = typeof ESCENARIOS_RF09D[number];
const establecimiento = "demo-est-cancha-01";
const recurso = "demo-rec-cancha-01-a";
const vecino = "demo-rec-cancha-01-b";

export function sembrarRevisionBloquesPiloto(db: DatabaseSync, fecha: string, escenario: EscenarioRF09D, ahora = Date.now()) {
  const { anterior, conBloques, sinBloques, sinRevision } = fechasAgendaDemo(fecha);
  sembrarCorteDisponibilidadSintetica(db, {
    conBloques, sinBloques, sinRevision, vigenteHasta: sinRevision, efectos: [],
    bloques: [
      ["rf09d-previo", 0, fecha, 30],
      ["rf09d-tarde", 1140, fecha, 1200],
      ["rf09d-noche", 1380, sinBloques, 60],
    ],
  });
  const titular = componerRegistroPrivadoDemo(db).asignarTitularSintetico(establecimiento);
  if (titular !== "asignada") throw new Error("Titularidad del fixture no registrada");
  const fuente = `configuracion-rf09d:${recurso}:${fecha}`;
  const emisor = "backend-sintetico-rf09d";
  const corte = "corte-demo-publica";
  const concesion = `concesion-demo-configuracion-${fecha}`;
  const efectos: EfectoPiloto[] = [];
  if (escenario === "temporal" || escenario === "incoherente") efectos.push({
    id: "ocupacion-anterior", recursoId: recurso, clase: "compromiso-externo",
    periodo: { inicio: { fecha: anterior, minuto: 1425 }, fin: { fecha, minuto: 15 } },
  });
  if (escenario === "referencia") efectos.push({
    id: "ocupacion-fuera-de-bloque", recursoId: recurso, clase: "compromiso-confirmado",
    periodo: { inicio: { fecha, minuto: 720 }, fin: { fecha, minuto: 750 } },
  });
  if (escenario === "espacial") efectos.push({
    id: "ocupacion-espacial", recursoId: vecino, clase: "efecto-de-recurso-relacionado",
    periodo: { inicio: { fecha, minuto: 1170 }, fin: { fecha, minuto: 1185 } },
  });
  const manifiesto: ManifiestoPiloto = {
    ventana: { inicio: { fecha: anterior, minuto: 0 }, fin: { fecha: sinRevision, minuto: 0 } },
    espacios: [{ recursoId: recurso, relacion: "propio" },
      { recursoId: vecino, relacion: escenario === "espacial" ? "compartido" : "independiente" }],
    inventarios: {
      "compromiso-confirmado": efectos.filter(e => e.clase === "compromiso-confirmado"),
      "compromiso-externo": efectos.filter(e => e.clase === "compromiso-externo"),
      "restriccion-operativa": [],
      "efecto-de-recurso-relacionado": efectos.filter(e => e.clase === "efecto-de-recurso-relacionado"),
      ...(escenario === "insuficiente" ? {} : { "tiempo-operativo": [] }),
    },
    referencias: escenario === "referencia" ? [
      { id: "referencia-revision-sintetica", recursoId: recurso, fecha, revision: "r1", bloqueId: "rf09d-tarde" },
    ] : [],
  };
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(DDL_AGENDA_CANCHA_R3);
    db.exec(DDL_REVISION_BLOQUES_PILOTO);
    db.exec(`
      INSERT INTO demo_rf09d_revision_vigente SELECT recurso_id, fecha_inicio, revision FROM demo_configuraciones_cancha;
    `);
    db.prepare("INSERT INTO demo_versiones_corte_sintetico_cancha VALUES (?, ?, 'r1')").run(corte, fuente);
    db.prepare(`
      UPDATE demo_concesiones_sinteticas_cancha SET fuente_id = ?, emisor_id = ?, ambito_fecha_fin = ?, ambito_fin_minuto = 0
      WHERE concesion_id = ?
    `).run(fuente, emisor, sinRevision, concesion);
    db.prepare(`
      UPDATE demo_testigos_configuracion_sinteticos SET fuente_id = ?, emisor_id = ?, vigencia_fecha_fin = ?, vigencia_fin_minuto = 0
      WHERE recurso_id = ? AND fecha_inicio = ? AND revision = 'r1'
    `).run(fuente, emisor, sinRevision, recurso, fecha);
    db.prepare("INSERT INTO demo_rf09d_manifiesto VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(recurso, fecha, corte, fuente, concesion, ahora, ahora + 7 * 86_400_000, JSON.stringify(manifiesto));
    const agregarEspacio = db.prepare("INSERT INTO demo_rf09d_espacio VALUES (?, ?)");
    for (const e of manifiesto.espacios) agregarEspacio.run(e.recursoId, e.relacion);
    const agregarEfecto = db.prepare("INSERT INTO demo_rf09d_efecto VALUES (?, ?, ?)");
    if (escenario !== "incoherente") for (const e of efectos) agregarEfecto.run(e.id, e.recursoId, JSON.stringify(e));
    const agregarReferencia = db.prepare("INSERT INTO demo_rf09d_referencia VALUES (?, ?, ?, ?, ?)");
    for (const f of manifiesto.referencias ?? []) agregarReferencia.run(f.id, f.recursoId, f.fecha, f.revision, f.bloqueId);
    if (escenario === "fallo") db.exec(`
      CREATE TRIGGER demo_rf09d_fallar_testigo BEFORE INSERT ON demo_testigos_configuracion_sinteticos
      WHEN NEW.revision LIKE 'rf09d-%'
      BEGIN SELECT RAISE(ABORT, 'Fallo sintético al registrar testigo RF09-D'); END;
    `);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { establecimiento, recurso, fecha, finNocturno: sinBloques, escenario };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const [, , destino, fecha = "", nombre = "ausencia"] = process.argv;
  const escenario = ESCENARIOS_RF09D.find(e => e === nombre);
  if (!escenario) throw new Error("Escenario sintético inválido");
  fechasAgendaDemo(fecha);
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(destino);
  const db = new DatabaseSync(ruta);
  try {
    console.log(JSON.stringify({ ruta, ...sembrarRevisionBloquesPiloto(db, fecha, escenario) }));
  } finally {
    db.close();
  }
}
