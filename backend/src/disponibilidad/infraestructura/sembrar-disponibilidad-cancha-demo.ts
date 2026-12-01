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
}): void {
  const { conBloques, sinBloques, sinRevision, vigenteHasta } = datos;
  const primerDia = datos.efectos.reduce((dia, efecto) => efecto.desde < dia ? efecto.desde : dia, conBloques);
  db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
  db.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO);
  db.exec(DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
      INSERT INTO demo_cortes_sinteticos_cancha VALUES
        ('corte-demo-publica', 'conjunto-demo', 'vision-demo', 'control-demo', 'rc1', 1);
      INSERT INTO demo_versiones_corte_sintetico_cancha VALUES
        ('corte-demo-publica', 'control-demo', 'rc1'),
        ('corte-demo-publica', 'identidad-demo', 'ri1'),
        ('corte-demo-publica', 'configuracion-demo', 'r1'),
        ('corte-demo-publica', 'ocupaciones-demo', 'ro1');
    `);
    if (datos.fuenteEspacial) db.exec(`
      INSERT INTO demo_versiones_corte_sintetico_cancha VALUES ('corte-demo-publica', 'espacial-r3', 're1');
    `);
    const concesionBase = db.prepare(`
      INSERT INTO demo_concesiones_sinteticas_cancha
      VALUES (?, 'emisor-sintetico-demo', ?, ?, ?, ?, ?, ?, ?, 0, ?, 1439, 'habilitada')
    `);
    concesionBase.run("concesion-demo-identidad", "identidad-demo", "ri1", cancha, 1, 0, 0, conBloques, vigenteHasta);
    db.prepare(`
      INSERT INTO demo_testigos_identidad_sinteticos
      VALUES (?, 'hecho-demo-identidad', 'identidad-demo', 'ri1', 'emisor-sintetico-demo',
              'concesion-demo-identidad', 'vigente', ?, 0, ?, 1439)
    `).run(cancha, conBloques, vigenteHasta);

    const agregarConfiguracion = db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, 'r1')");
    const agregarTestigo = db.prepare(`
      INSERT INTO demo_testigos_configuracion_sinteticos
      VALUES (?, ?, 'r1', ?, 'configuracion-demo', 'emisor-sintetico-demo', ?, 'completa',
              ?, ?, ?, ?, 'vigente', ?, 0, ?, 1439)
    `);
    for (const [fecha, fin, minutoFin] of [[conBloques, sinBloques, 180], [sinBloques, sinRevision, 0]] as const) {
      const concesion = `concesion-demo-configuracion-${fecha}`;
      agregarConfiguracion.run(cancha, fecha);
      concesionBase.run(concesion, "configuracion-demo", "r1", cancha, 0, 1, 1, fecha, vigenteHasta);
      agregarTestigo.run(
        cancha, fecha, `hecho-configuracion-${fecha}`, concesion, `inventario-configuracion-${fecha}`,
        `universo-configuracion-${fecha}`, fin, minutoFin, fecha, vigenteHasta,
      );
    }
    const bloque = db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, 'r1', ?, ?, ?, ?)");
    for (const fila of datos.bloques) bloque.run(cancha, conBloques, ...fila);

    db.prepare(`
      INSERT INTO demo_concesiones_ocupacion_sinteticas_cancha
      VALUES ('concesion-demo-ocupacion', 'emisor-sintetico-demo', 'ocupaciones-demo', 'ro1',
              ?, 1, 1, ?, 0, ?, 1439, 'habilitada')
    `).run(cancha, primerDia, vigenteHasta);
    db.prepare(`
      INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha
      VALUES ('contenedor-demo', ?, ?, 'conocida', 'restriccion-operativa', 'inventario-restriccion-operativa',
              'ocupaciones-demo', 'ro1', 'concesion-demo-ocupacion', 0, ?, 180, NULL, NULL)
    `).run(cancha, conBloques, sinBloques);
    const agregarCobertura = db.prepare(`
      INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha
      VALUES (?, ?, ?, ?, 'completa', ?, 'enumerado', ?, 'aplica', ?, ?,
        'ocupaciones-demo', 'ro1', 'emisor-sintetico-demo', 'concesion-demo-ocupacion',
        0, ?, 180, 'vigente', ?, 0, ?, 1439, NULL)
    `);
    for (const clase of clases) {
      const miembros = JSON.stringify(datos.efectos.filter(efecto => efecto.clase === clase).map(efecto => efecto.hecho));
      agregarCobertura.run(
        `cobertura-${clase}`, cancha, conBloques, clase, `inventario-${clase}`, `universo-${clase}`,
        miembros, miembros, sinBloques, conBloques, vigenteHasta,
      );
    }
    const agregarEfecto = db.prepare(`
      INSERT INTO demo_efectos_ocupacion_sinteticas_cancha
      VALUES (?, ?, ?, 'conocida', ?, ?, ?,
        ?, ?, ?, ?, ?, 'ocupaciones-demo', 'ro1', 'emisor-sintetico-demo', 'concesion-demo-ocupacion',
        ?, 0, ?, 180, 'vigente', ?, 0, ?, 1439, NULL, NULL)
    `);
    for (const efecto of datos.efectos) agregarEfecto.run(
      efecto.registro, cancha, conBloques, efecto.id, efecto.clase, cancha, efecto.desde, efecto.inicio,
      efecto.hasta, efecto.fin, efecto.hecho, efecto.desde, sinBloques, primerDia, vigenteHasta,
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
