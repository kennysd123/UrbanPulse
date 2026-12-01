import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { SembradorDatosSinteticos } from "../../establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import type { ClaseEfecto } from "../dominio/contrato-evaluacion-cancha.js";
import { DDL_BLOQUES_CONFIGURADOS_CANCHA } from "./repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ACREDITACION_SINTETICA_CANCHA_DEMO } from "./repositorio-evidencias-sinteticas-cancha-sql.js";
import { DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO } from "./repositorio-ocupaciones-sinteticas-cancha-sql.js";

const cancha = "demo-rec-cancha-01-a";
const conBloques = "2028-02-29";
const sinBloques = "2028-03-01";
const vigenteHasta = "2028-03-05";
const restriccion = "hecho-sintetico-restriccion-publica-demo";
const clases: readonly ClaseEfecto[] = [
  "compromiso-confirmado", "compromiso-externo", "restriccion-operativa",
  "efecto-de-recurso-relacionado", "tiempo-operativo",
];

export function sembrarEvidenciaDisponibilidadDemo(db: DatabaseSync): void {
  sembrarCorteDisponibilidadSintetica(db, {
    conBloques, sinBloques, sinRevision: "2028-03-02", vigenteHasta,
    bloques: [
      ["interno-manana", 420, conBloques, 540],
      ["interno-restriccion", 540, conBloques, 600],
      ["interno-noche", 1380, sinBloques, 60],
    ],
    efectos: [{
      id: "efecto-demo-restriccion", hecho: restriccion, registro: "registro-demo-restriccion",
      clase: "restriccion-operativa", desde: conBloques, inicio: 540, hasta: conBloques, fin: 600,
    }],
  });
}

export type EfectoSemillaCancha = {
  id: string; hecho: string; registro: string; clase: ClaseEfecto;
  desde: string; inicio: number; hasta: string; fin: number;
};

export function sembrarCorteDisponibilidadSintetica(db: DatabaseSync, datos: {
  conBloques: string; sinBloques: string; sinRevision: string; vigenteHasta: string;
  bloques: readonly (readonly [id: string, inicio: number, fechaFin: string, fin: number])[];
  efectos: readonly EfectoSemillaCancha[];
  fuenteEspacial?: boolean;
  agregarRecursoAlCorte?: string;
}): void {
  const { conBloques, sinBloques, sinRevision, vigenteHasta, agregarRecursoAlCorte } = datos;
  const recurso = agregarRecursoAlCorte ?? cancha;
  const id = (base: string) => agregarRecursoAlCorte ? `${base}:${recurso}` : base;
  const corte = "corte-demo-publica";
  const fuenteIdentidad = id("identidad-demo");
  const fuenteConfiguracion = id("configuracion-demo");
  const fuenteOcupaciones = id("ocupaciones-demo");
  const concesionIdentidad = id("concesion-demo-identidad");
  const concesionOcupacion = id("concesion-demo-ocupacion");
  const primerDia = datos.efectos.reduce((dia, efecto) => efecto.desde < dia ? efecto.desde : dia, conBloques);
  db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
  db.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO);
  db.exec(DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);
  db.exec("BEGIN IMMEDIATE");
  try {
    const registrarVersion = db.prepare("INSERT INTO demo_versiones_corte_sintetico_cancha VALUES (?, ?, ?)");
    if (agregarRecursoAlCorte) {
      const activo = db.prepare(`
        SELECT 1 FROM demo_cortes_sinteticos_cancha c
        JOIN demo_versiones_corte_sintetico_cancha v
          ON (v.corte_id, v.fuente_id, v.revision) = (c.corte_id, c.fuente_control_id, c.revision_control)
        WHERE c.corte_id = ? AND c.activo = 1 AND c.conjunto_id = 'conjunto-demo' AND c.vision_id = 'vision-demo'
      `).get(corte);
      if (!activo) throw new Error("El recurso adicional requiere el corte sintético de la demo");
    } else {
      db.prepare(`
        INSERT INTO demo_cortes_sinteticos_cancha VALUES (?, 'conjunto-demo', 'vision-demo', 'control-demo', 'rc1', 1)
      `).run(corte);
      registrarVersion.run(corte, "control-demo", "rc1");
    }
    registrarVersion.run(corte, fuenteIdentidad, "ri1");
    registrarVersion.run(corte, fuenteConfiguracion, "r1");
    registrarVersion.run(corte, fuenteOcupaciones, "ro1");
    if (datos.fuenteEspacial) registrarVersion.run(corte, "espacial-r3", "re1");

    const concesionBase = db.prepare(`
      INSERT INTO demo_concesiones_sinteticas_cancha
      VALUES (?, 'emisor-sintetico-demo', ?, ?, ?, ?, ?, ?, ?, 0, ?, 1439, 'habilitada')
    `);
    concesionBase.run(concesionIdentidad, fuenteIdentidad, "ri1", recurso, 1, 0, 0, conBloques, vigenteHasta);
    db.prepare(`
      INSERT INTO demo_testigos_identidad_sinteticos
      VALUES (?, ?, ?, 'ri1', 'emisor-sintetico-demo', ?, 'vigente', ?, 0, ?, 1439)
    `).run(recurso, id("hecho-demo-identidad"), fuenteIdentidad, concesionIdentidad, conBloques, vigenteHasta);

    const agregarConfiguracion = db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, 'r1')");
    const agregarTestigo = db.prepare(`
      INSERT INTO demo_testigos_configuracion_sinteticos
      VALUES (?, ?, 'r1', ?, ?, 'emisor-sintetico-demo', ?, 'completa', ?, ?, ?, ?, 'vigente', ?, 0, ?, 1439)
    `);
    for (const [fecha, fin, minutoFin] of [[conBloques, sinBloques, 180], [sinBloques, sinRevision, 0]] as const) {
      const concesion = id(`concesion-demo-configuracion-${fecha}`);
      agregarConfiguracion.run(recurso, fecha);
      concesionBase.run(concesion, fuenteConfiguracion, "r1", recurso, 0, 1, 1, fecha, vigenteHasta);
      agregarTestigo.run(recurso, fecha, id(`hecho-configuracion-${fecha}`), fuenteConfiguracion, concesion,
        id(`inventario-configuracion-${fecha}`), id(`universo-configuracion-${fecha}`), fin, minutoFin, fecha, vigenteHasta);
    }
    const bloque = db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, 'r1', ?, ?, ?, ?)");
    for (const fila of datos.bloques) bloque.run(recurso, conBloques, ...fila);

    db.prepare(`
      INSERT INTO demo_concesiones_ocupacion_sinteticas_cancha
      VALUES (?, 'emisor-sintetico-demo', ?, 'ro1', ?, 1, 1, ?, 0, ?, 1439, 'habilitada')
    `).run(concesionOcupacion, fuenteOcupaciones, recurso, primerDia, vigenteHasta);
    db.prepare(`
      INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha
      VALUES (?, ?, ?, 'conocida', 'restriccion-operativa', ?, ?, 'ro1', ?, 0, ?, 180, NULL, NULL)
    `).run(id("contenedor-demo"), recurso, conBloques, id("inventario-restriccion-operativa"),
      fuenteOcupaciones, concesionOcupacion, sinBloques);
    const agregarCobertura = db.prepare(`
      INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha
      VALUES (?, ?, ?, ?, 'completa', ?, 'enumerado', ?, 'aplica', ?, ?,
        ?, 'ro1', 'emisor-sintetico-demo', ?, 0, ?, 180, 'vigente', ?, 0, ?, 1439, NULL)
    `);
    for (const clase of clases) {
      const miembros = JSON.stringify(datos.efectos.filter(efecto => efecto.clase === clase).map(efecto => efecto.hecho));
      agregarCobertura.run(id(`cobertura-${clase}`), recurso, conBloques, clase, id(`inventario-${clase}`),
        id(`universo-${clase}`), miembros, miembros, fuenteOcupaciones, concesionOcupacion, sinBloques, conBloques, vigenteHasta);
    }
    const agregarEfecto = db.prepare(`
      INSERT INTO demo_efectos_ocupacion_sinteticas_cancha
      VALUES (?, ?, ?, 'conocida', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ro1', 'emisor-sintetico-demo', ?,
        ?, 0, ?, 180, 'vigente', ?, 0, ?, 1439, NULL, NULL)
    `);
    for (const efecto of datos.efectos) agregarEfecto.run(
      efecto.registro, recurso, conBloques, efecto.id, efecto.clase, recurso, efecto.desde, efecto.inicio,
      efecto.hasta, efecto.fin, efecto.hecho, fuenteOcupaciones, concesionOcupacion, efecto.desde, sinBloques, primerDia, vigenteHasta,
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(process.argv[2]);
  const db = new DatabaseSync(ruta);
  try {
    sembrarEvidenciaDisponibilidadDemo(db);
    console.log(`Base sintética: ${ruta}. Cancha: ${cancha}. Fechas: ${conBloques}, ${sinBloques}, 2028-03-02.`);
  } finally {
    db.close();
  }
}
