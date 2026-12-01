import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { SembradorDatosSinteticos } from "../../establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { interpretarFechaPublica } from "../aplicacion/consultar-disponibilidad-publica-cancha.js";
import type { Ambito, DatosHecho, Respaldo } from "../dominio/contrato-evaluacion-cancha.js";
import type { EntradaPeriodo, FechaCivil } from "../dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";
import {
  DDL_AGENDA_CANCHA_R3, fechaIsoAgenda, type ComplementoEspacialAgenda,
} from "./repositorio-agenda-publica-cancha-sql.js";
import { sembrarCorteDisponibilidadSintetica, type EfectoSemillaCancha } from "./sembrar-disponibilidad-cancha-demo.js";

const recurso = "demo-rec-cancha-01-a";
const vecino = "demo-rec-cancha-01-b";
const corte = "corte-demo-publica";

function evidenciaEspacial(fecha: FechaCivil, recurso: string, vecino: string): ComplementoEspacialAgenda {
  const procedencia = {
    naturaleza: "sintetica", conjuntoId: "conjunto-demo", visionId: "vision-demo", fuenteId: "espacial-r3", revision: "re1",
  } as const;
  const { fuenteId, revision } = procedencia;
  const emisorId = "emisor-sintetico-espacial-r3";
  const periodo: EntradaPeriodo = {
    inicio: { fecha, hora: { hora: 0, minuto: 0 } },
    fin: { fecha, hora: { hora: 22, minuto: 0 } },
    referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
  };
  const propio = { recursoId: recurso, uso: "cancha", fecha, periodo } as const;
  const relacionado = { ...propio, recursoId: vecino };
  const hechos: ComplementoEspacialAgenda["hechos"][number][] = [];
  const concesiones: ComplementoEspacialAgenda["concesiones"][number][] = [];
  const referencias: ComplementoEspacialAgenda["referencias"][number][] = [];
  function respaldar(hechoId: string, ambito: Ambito<EntradaPeriodo>, datos: DatosHecho<EntradaPeriodo>): Respaldo {
    const concesionId = `concesion-${hechoId}`;
    const criterioRef = `criterio-${hechoId}`;
    const acreditacionRef = `acreditacion-${hechoId}`;
    const vigenciaRef = `vigencia-${hechoId}`;
    concesiones.push({ concesionId, emisorId, fuenteId, revision, clases: [datos.clase], ambito, estado: "habilitada" });
    hechos.push({ hechoId, procedencia, ambito, emisorId, vigencia: { estado: "vigente", periodo }, datos });
    referencias.push(
      { ref: criterioRef, ambito, procedencia, clase: "criterio",
        regla: datos.clase === "espacio" ? "igualdad-con-testigo" : "proyeccion-exhaustiva" },
      { ref: acreditacionRef, ambito, procedencia, clase: "acreditacion", hechoId, concesionId },
      { ref: vigenciaRef, ambito, procedencia, clase: "vigencia", hechoId },
    );
    return { evidenciaId: `evidencia-${hechoId}`, fuenteId, revision, hechoId, criterioRef, acreditacionRef, vigenciaRef };
  }
  const miembros = ["hecho-espacio-a-r3", "hecho-espacio-b-r3"] as const;
  const respaldo = respaldar(miembros[0], propio, { clase: "espacio", unidadesUso: ["superficie-a-sintetica"] });
  const respaldoVecino = respaldar(miembros[1], relacionado, { clase: "espacio", unidadesUso: ["superficie-b-sintetica"] });
  const universoId = "universo-relaciones-r3";
  const inventarioId = "inventario-relaciones-r3";
  const respaldoInventario = respaldar(inventarioId, propio, {
    clase: "inventario", consulta: "relaciones", estado: "enumerado", miembros, universoRef: universoId,
  });
  referencias.push(
    { ref: "espacio-r3", ambito: propio, procedencia, clase: "espacio", hechoId: miembros[0] },
    { ref: "cobertura-r3", ambito: propio, procedencia, clase: "cobertura", inventarioId,
      consulta: "relaciones", elementosIds: miembros, respaldoInventario },
    { ref: "alcance-r3", ambito: propio, procedencia, clase: "alcance", hechosEspaciales: miembros },
  );
  return {
    hechos, concesiones, referencias,
    universos: [{ universoId, procedencia, ambito: propio, consulta: "relaciones", aplicabilidad: "aplica", miembros }],
    espacial: {
      estado: "conocida", respaldo,
      contenido: {
        ambito: propio, espacioEvaluadoRef: "espacio-r3", coberturaRelaciones: { estado: "completa", delimitacionRef: "cobertura-r3" },
        relaciones: [{ otroRecursoId: vecino, alcanceRef: "alcance-r3", respaldo: respaldoVecino, relacion: "independencia-acreditada" }],
      },
    },
  };
}

export function fechasAgendaDemo(base: string) {
  const fecha = interpretarFechaPublica(base);
  if (!fecha) throw new Error("Indique una fecha base civil válida en formato YYYY-MM-DD.");
  const desplazar = (dias: number) => {
    const utc = new Date(0);
    utc.setUTCFullYear(fecha.anio, fecha.mes - 1, fecha.dia + dias);
    const resultado = fechaIsoAgenda({ anio: utc.getUTCFullYear(), mes: utc.getUTCMonth() + 1, dia: utc.getUTCDate() });
    if (!interpretarFechaPublica(resultado)) throw new Error("La fecha base debe admitir el día anterior y dos días posteriores.");
    return resultado;
  };
  return { fecha, anterior: desplazar(-1), conBloques: base, sinBloques: desplazar(1), sinRevision: desplazar(2) };
}

export function sembrarEvidenciaAgendaDemo(db: DatabaseSync, base: string, integ?: { recursoId: string; vecinoId: string }) {
  const cancha = integ?.recursoId ?? recurso;
  const { fecha, anterior, conBloques, sinBloques, sinRevision } = fechasAgendaDemo(base);
  const efecto = (nombre: string, clase: EfectoSemillaCancha["clase"], inicio: number, fin: number, desde = base): EfectoSemillaCancha => ({
    id: `efecto-${nombre}-r3`, registro: `registro-${nombre}-r3`, hecho: `hecho-${nombre}-r3`,
    clase, desde, inicio, hasta: base, fin,
  });
  const reserva = efecto("reserva-sintetica", "compromiso-confirmado", 540, 600);
  const bloqueo = efecto("bloqueo-sintetico", "restriccion-operativa", 600, 690);
  sembrarCorteDisponibilidadSintetica(db, {
    conBloques, sinBloques, sinRevision, vigenteHasta: sinRevision, fuenteEspacial: true, agregarRecursoAlCorte: integ?.recursoId,
    bloques: [
      ["interno-arrastre-r3", 0, base, 30],
      ["interno-manana-r3", 420, base, 540],
      ["interno-reserva-r3", 540, base, 600],
      ["interno-bloqueo-r3", 600, base, 690],
      ["interno-impedido-r3", 690, base, 750],
      ["interno-noche-r3", 1380, sinBloques, 60],
    ],
    efectos: [reserva, bloqueo, efecto("externo", "compromiso-externo", 690, 720),
      efecto("externo-arrastre", "compromiso-externo", 1410, 30, anterior)],
  });
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!integ) db.exec(DDL_AGENDA_CANCHA_R3);
    db.prepare("INSERT INTO demo_agenda_espacial_sintetica_r3 VALUES (?, ?, 'r1', ?, ?)")
      .run(cancha, base, corte, JSON.stringify(evidenciaEspacial(fecha, cancha, integ?.vecinoId ?? vecino)));
    const guardar = db.prepare(`
      INSERT INTO demo_agenda_atribucion_sintetica_r3 VALUES (?, ?, 'r1', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [e, tipo] of [[reserva, "reserva-confirmada-sintetica"], [bloqueo, "bloqueo-operativo-sintetico"]] as const) {
      guardar.run(cancha, base, corte, e.hecho, e.id, `testigo-${tipo}-r3`, tipo, e.desde, e.inicio, e.hasta, e.fin);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { recurso: cancha, conBloques, sinBloques, sinRevision };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const base = process.argv[3] ?? "";
  fechasAgendaDemo(base);
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(process.argv[2]);
  const db = new DatabaseSync(ruta);
  try {
    console.log(JSON.stringify({ ruta, ...sembrarEvidenciaAgendaDemo(db, base) }));
  } finally {
    db.close();
  }
}
