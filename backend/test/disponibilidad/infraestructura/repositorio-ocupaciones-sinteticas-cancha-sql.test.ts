import assert from "node:assert/strict";
import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { consultarDisponibilidadCancha } from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.js";
import type {
  ClaseEfecto,
  EntradaEvaluacionCancha,
} from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import type { FechaCivil, HoraCivil } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";
import {
  DDL_BLOQUES_CONFIGURADOS_CANCHA,
  RepositorioBloquesConfiguradosCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ACREDITACION_SINTETICA_CANCHA_DEMO } from "../../../src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.js";
import {
  DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO,
  RepositorioOcupacionesSinteticasCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";

const FECHA_PREVIA_ISO = "2028-02-28";
const FECHA_ISO = "2028-02-29";
const FECHA_SIG_ISO = "2028-03-01";
const FECHA: FechaCivil = { anio: 2028, mes: 2, dia: 29 };
const FECHA_SIG: FechaCivil = { anio: 2028, mes: 3, dia: 1 };

const CINCO_CLASES_EFECTO: readonly ClaseEfecto[] = [
  "compromiso-confirmado",
  "compromiso-externo",
  "restriccion-operativa",
  "efecto-de-recurso-relacionado",
  "tiempo-operativo",
];

function crearEntrada(opciones: {
  recursoId?: string;
  bloqueId?: string;
  revisionSeleccionada?: string;
  fecha?: FechaCivil;
  inicio?: { fecha: FechaCivil; hora: HoraCivil };
  fin?: { fecha: FechaCivil; hora: HoraCivil };
} = {}): EntradaEvaluacionCancha {
  const fecha = opciones.fecha ?? FECHA;
  return {
    recursoId: opciones.recursoId ?? "cancha-1",
    fecha,
    bloque: {
      bloqueId: opciones.bloqueId ?? "b1",
      revisionSeleccionada: opciones.revisionSeleccionada ?? "r1",
    },
    periodoSeleccionado: {
      inicio: opciones.inicio ?? { fecha, hora: { hora: 9, minuto: 0 } },
      fin: opciones.fin ?? { fecha, hora: { hora: 10, minuto: 0 } },
      referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
    },
  };
}

function prepararEsquemaCompleto(db: DatabaseSync): void {
  db.exec(DDL_ESTABLECIMIENTOS);
  db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
  db.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO);
  db.exec(DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);
  db.exec(`
    INSERT INTO demo_establecimientos (
      establecimiento_id, nombre_publico, categoria, distrito, direccion_civil
    ) VALUES ('est-1', 'Complejo Sintético Demo', 'cancha', 'ayacucho', 'Av. Demo 100');

    INSERT INTO demo_recursos_establecimiento (
      recurso_id, establecimiento_id, nombre_recurso, modalidad, activo
    ) VALUES
      ('cancha-1', 'est-1', 'Cancha 1', 'gras_sintetico', 1),
      ('cancha-2', 'est-1', 'Cancha 2', 'gras_sintetico', 1),
      ('karaoke-1', 'est-1', 'Box 1', 'karaoke_box', 1),
      ('salon-1', 'est-1', 'Salón 1', 'salon', 1),
      ('recreo-1', 'est-1', 'Ambiente 1', 'recreo', 1);
  `);
}

function crearBaseMemoria(t: TestContext): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    try {
      db.close();
    } catch {
      // Ya cerrada en pruebas de ciclo de conexión.
    }
  });
  prepararEsquemaCompleto(db);
  return db;
}

function limpiarArchivosSqliteTemp(rutaBase: string): void {
  for (const sufijo of ["", "-wal", "-shm", "-journal"]) {
    try {
      unlinkSync(`${rutaBase}${sufijo}`);
    } catch {
      // Puede no existir en todos los modos de journal.
    }
  }
}

function sembrarCorteActivo(
  db: DatabaseSync,
  versiones: readonly [string, string][] = [
    ["fuente-control", "vc1"],
    ["fuente-identidad", "vi1"],
    ["fuente-config", "r1"],
    ["fuente-ocupaciones", "ro1"],
  ],
  corteId = "corte-1",
): void {
  db.prepare(
    "INSERT INTO demo_cortes_sinteticos_cancha VALUES (?, ?, ?, ?, ?, 1)",
  ).run(corteId, "conj-1", "vis-1", "fuente-control", "vc1");
  const stmt = db.prepare(
    "INSERT INTO demo_versiones_corte_sintetico_cancha VALUES (?, ?, ?)",
  );
  for (const [fuenteId, revision] of versiones) {
    stmt.run(corteId, fuenteId, revision);
  }
}

function sembrarIdentidadAcreditada(
  db: DatabaseSync,
  recursoId = "cancha-1",
  hechoId = `hecho-id-${recursoId}`,
): void {
  const concesionId = `conc-id-${recursoId}`;
  db.prepare(
    `INSERT OR IGNORE INTO demo_concesiones_sinteticas_cancha VALUES (
      ?, 'emisor-demo', 'fuente-identidad', 'vi1', ?, 1, 0, 0,
      '2028-02-01', 0, '2028-03-31', 1439, 'habilitada'
    )`,
  ).run(concesionId, recursoId);

  db.prepare(
    `INSERT INTO demo_testigos_identidad_sinteticos VALUES (
      ?, ?, 'fuente-identidad', 'vi1', 'emisor-demo', ?,
      'vigente', '2028-02-01', 0, '2028-03-31', 1439
    )`,
  ).run(recursoId, hechoId, concesionId);
}

function sembrarConfiguracionAcreditada(
  db: DatabaseSync,
  opciones: {
    recursoId?: string;
    fechaIso?: string;
    revision?: string;
    bloques?: readonly {
      bloqueId: string;
      inicioMinuto: number;
      fechaFinIso?: string;
      finMinuto: number;
    }[];
    cobertura?: "completa" | "parcial";
    habilitaInventario?: 0 | 1;
    estadoConcesion?: "habilitada" | "retirada";
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
    vigenciaEstado?: "vigente" | "retirado";
    vigenciaFechaFinIso?: string;
    vigenciaFinMinuto?: number;
    hechoId?: string;
    inventarioId?: string;
    universoId?: string;
    concesionId?: string;
  } = {},
): void {
  const recursoId = opciones.recursoId ?? "cancha-1";
  const fechaIso = opciones.fechaIso ?? FECHA_ISO;
  const revision = opciones.revision ?? "r1";
  const cobertura = opciones.cobertura ?? "completa";

  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(
    recursoId,
    fechaIso,
    revision,
  );

  for (const b of opciones.bloques ?? [
    { bloqueId: "b1", inicioMinuto: 540, fechaFinIso: fechaIso, finMinuto: 600 },
  ]) {
    db.prepare(
      "INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(
      recursoId,
      fechaIso,
      revision,
      b.bloqueId,
      b.inicioMinuto,
      b.fechaFinIso ?? fechaIso,
      b.finMinuto,
    );
  }

  const concesionId = opciones.concesionId ?? `conc-cfg-${recursoId}-${revision}`;
  db.prepare(
    `INSERT INTO demo_concesiones_sinteticas_cancha VALUES (
      ?, 'emisor-cfg', 'fuente-config', ?, ?, 0, 1, ?, ?, 0, '2028-03-31', 1439, ?
    )`,
  ).run(
    concesionId,
    revision,
    recursoId,
    opciones.habilitaInventario ?? 1,
    fechaIso,
    opciones.estadoConcesion ?? "habilitada",
  );

  db.prepare(
    `INSERT INTO demo_testigos_configuracion_sinteticos VALUES (
      ?, ?, ?, ?, 'fuente-config', 'emisor-cfg', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?
    )`,
  ).run(
    recursoId,
    fechaIso,
    revision,
    opciones.hechoId ?? `hecho-cfg-${recursoId}-${revision}`,
    concesionId,
    cobertura,
    cobertura === "completa"
      ? (opciones.inventarioId ?? `inv-cfg-${recursoId}-${revision}`)
      : null,
    cobertura === "completa"
      ? (opciones.universoId ?? `univ-cfg-${recursoId}-${revision}`)
      : null,
    opciones.ambitoFechaFinIso ?? FECHA_SIG_ISO,
    opciones.ambitoFinMinuto ?? 180,
    opciones.vigenciaEstado ?? "vigente",
    fechaIso,
    opciones.vigenciaFechaFinIso ?? "2028-03-05",
    opciones.vigenciaFinMinuto ?? 1439,
  );
}

function sembrarConcesionOcupacion(
  db: DatabaseSync,
  opciones: {
    concesionId?: string;
    emisorId?: string;
    fuenteId?: string;
    revision?: string;
    recursoId?: string;
    habilitaEfecto?: 0 | 1;
    habilitaInventario?: 0 | 1;
    ambitoFechaInicioIso?: string;
    ambitoInicioMinuto?: number;
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
    estado?: "habilitada" | "retirada";
  } = {},
): string {
  const concesionId = opciones.concesionId ?? "conc-ocu-base";
  db.prepare(
    `INSERT OR IGNORE INTO demo_concesiones_ocupacion_sinteticas_cancha VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )`,
  ).run(
    concesionId,
    opciones.emisorId ?? "emisor-ocu",
    opciones.fuenteId ?? "fuente-ocupaciones",
    opciones.revision ?? "ro1",
    opciones.recursoId ?? "cancha-1",
    opciones.habilitaEfecto ?? 1,
    opciones.habilitaInventario ?? 1,
    opciones.ambitoFechaInicioIso ?? FECHA_PREVIA_ISO,
    opciones.ambitoInicioMinuto ?? 0,
    opciones.ambitoFechaFinIso ?? "2028-03-05",
    opciones.ambitoFinMinuto ?? 1439,
    opciones.estado ?? "habilitada",
  );
  return concesionId;
}

function sembrarContenedorConocido(
  db: DatabaseSync,
  opciones: {
    contenedorId?: string;
    recursoId?: string;
    fechaConsultaIso?: string;
    claseRespaldoExterior?: ClaseEfecto;
    inventarioRespaldoId?: string;
    fuenteId?: string;
    revision?: string;
    concesionId?: string;
    ambitoInicioMinuto?: number;
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
  } = {},
): void {
  const concesionId =
    opciones.concesionId ?? sembrarConcesionOcupacion(db, { recursoId: opciones.recursoId ?? "cancha-1" });
  const claseExterior = opciones.claseRespaldoExterior ?? "compromiso-confirmado";
  db.prepare(
    `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
      ?, ?, ?, 'conocida', ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL
    )`,
  ).run(
    opciones.contenedorId ?? "cont-1",
    opciones.recursoId ?? "cancha-1",
    opciones.fechaConsultaIso ?? FECHA_ISO,
    claseExterior,
    opciones.inventarioRespaldoId ?? `inv-ocu-${claseExterior}`,
    opciones.fuenteId ?? "fuente-ocupaciones",
    opciones.revision ?? "ro1",
    concesionId,
    opciones.ambitoInicioMinuto ?? 0,
    opciones.ambitoFechaFinIso ?? FECHA_SIG_ISO,
    opciones.ambitoFinMinuto ?? 180,
  );
}

function sembrarCoberturaClase(
  db: DatabaseSync,
  clase: ClaseEfecto,
  opciones: {
    coberturaId?: string;
    recursoId?: string;
    fechaConsultaIso?: string;
    estadoCobertura?: "completa" | "no-aplicable" | "parcial" | "desconocida" | "no-inicializada";
    inventarioId?: string;
    estadoInventario?: "enumerado" | "no-aplicable";
    universoId?: string;
    aplicabilidadUniverso?: "aplica" | "no-aplica";
    miembrosUniversoJson?: string;
    miembrosInventarioJson?: string;
    fuenteId?: string;
    revision?: string;
    emisorId?: string;
    concesionId?: string;
    ambitoInicioMinuto?: number;
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
    vigenciaEstado?: "vigente" | "retirado";
    vigenciaFechaInicioIso?: string;
    vigenciaInicioMinuto?: number;
    vigenciaFechaFinIso?: string;
    vigenciaFinMinuto?: number;
    faltanteId?: string;
  } = {},
): void {
  const estado = opciones.estadoCobertura ?? "completa";
  const recursoId = opciones.recursoId ?? "cancha-1";
  const fechaIso = opciones.fechaConsultaIso ?? FECHA_ISO;

  if (estado === "parcial") {
    db.prepare(
      `INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha VALUES (
        ?, ?, ?, ?, 'parcial',
        NULL, NULL, NULL, NULL, NULL, NULL,
        NULL, NULL, NULL, NULL,
        NULL, NULL, NULL,
        NULL, NULL, NULL, NULL, NULL,
        ?
      )`,
    ).run(
      opciones.coberturaId ?? `cob-${clase}`,
      recursoId,
      fechaIso,
      clase,
      opciones.faltanteId ?? `faltante-${clase}`,
    );
    return;
  }

  if (estado === "desconocida" || estado === "no-inicializada") {
    db.prepare(
      `INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha VALUES (
        ?, ?, ?, ?, ?,
        NULL, NULL, NULL, NULL, NULL, NULL,
        NULL, NULL, NULL, NULL,
        NULL, NULL, NULL,
        NULL, NULL, NULL, NULL, NULL,
        NULL
      )`,
    ).run(
      opciones.coberturaId ?? `cob-${clase}`,
      recursoId,
      fechaIso,
      clase,
      estado,
    );
    return;
  }

  const concesionId = opciones.concesionId ?? sembrarConcesionOcupacion(db, { recursoId });
  const esNoAplicable = estado === "no-aplicable";
  db.prepare(
    `INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?, ?,
      NULL
    )`,
  ).run(
    opciones.coberturaId ?? `cob-${clase}`,
    recursoId,
    fechaIso,
    clase,
    estado,
    opciones.inventarioId ?? `inv-ocu-${clase}`,
    opciones.estadoInventario ?? (esNoAplicable ? "no-aplicable" : "enumerado"),
    opciones.universoId ?? `univ-ocu-${clase}`,
    opciones.aplicabilidadUniverso ?? (esNoAplicable ? "no-aplica" : "aplica"),
    opciones.miembrosUniversoJson ?? "[]",
    opciones.miembrosInventarioJson ?? "[]",
    opciones.fuenteId ?? "fuente-ocupaciones",
    opciones.revision ?? "ro1",
    opciones.emisorId ?? "emisor-ocu",
    concesionId,
    opciones.ambitoInicioMinuto ?? 0,
    opciones.ambitoFechaFinIso ?? FECHA_SIG_ISO,
    opciones.ambitoFinMinuto ?? 180,
    opciones.vigenciaEstado ?? "vigente",
    opciones.vigenciaFechaInicioIso ?? FECHA_ISO,
    opciones.vigenciaInicioMinuto ?? 0,
    opciones.vigenciaFechaFinIso ?? "2028-03-05",
    opciones.vigenciaFinMinuto ?? 1439,
  );
}

function sembrarCincoCoberturasVaciasAcreditadas(
  db: DatabaseSync,
  miembrosPorClase: Partial<Record<ClaseEfecto, readonly string[]>> = {},
): void {
  sembrarConcesionOcupacion(db);
  for (const clase of CINCO_CLASES_EFECTO) {
    const miembros = miembrosPorClase[clase] ?? [];
    const esNoAplicable =
      miembros.length === 0 && (clase === "compromiso-externo" || clase === "tiempo-operativo");
    sembrarCoberturaClase(db, clase, {
      estadoCobertura: esNoAplicable ? "no-aplicable" : "completa",
      miembrosUniversoJson: JSON.stringify(miembros),
      miembrosInventarioJson: JSON.stringify(miembros),
    });
  }
}

function sembrarEfectoConocido(
  db: DatabaseSync,
  opciones: {
    registroEfectoId?: string;
    recursoConsultadoId?: string;
    fechaConsultaIso?: string;
    efectoId?: string;
    claseEfecto?: ClaseEfecto;
    recursoAfectadoId?: string;
    inicioFechaIso?: string;
    inicioMinuto?: number;
    finFechaIso?: string;
    finMinuto?: number;
    hechoId?: string;
    fuenteId?: string;
    revision?: string;
    emisorId?: string;
    concesionId?: string;
    ambitoFechaInicioIso?: string;
    ambitoInicioMinuto?: number;
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
    vigenciaEstado?: "vigente" | "retirado";
    vigenciaFechaInicioIso?: string;
    vigenciaInicioMinuto?: number;
    vigenciaFechaFinIso?: string;
    vigenciaFinMinuto?: number;
  } = {},
): string {
  const registroId = opciones.registroEfectoId ?? "reg-ef-1";
  const recursoAfectadoId = opciones.recursoAfectadoId ?? "cancha-1";
  const hechoId = opciones.hechoId ?? `hecho-ef-${registroId}`;
  const concesionId =
    opciones.concesionId ??
    sembrarConcesionOcupacion(db, {
      concesionId: `conc-ef-def-${recursoAfectadoId}`,
      recursoId: recursoAfectadoId,
    });
  const inicioFechaIso = opciones.inicioFechaIso ?? FECHA_ISO;
  const finFechaIso = opciones.finFechaIso ?? FECHA_ISO;

  db.prepare(
    `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
      ?, ?, ?, 'conocida',
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      NULL, NULL
    )`,
  ).run(
    registroId,
    opciones.recursoConsultadoId ?? "cancha-1",
    opciones.fechaConsultaIso ?? FECHA_ISO,
    opciones.efectoId ?? `ef-${registroId}`,
    opciones.claseEfecto ?? "compromiso-confirmado",
    recursoAfectadoId,
    inicioFechaIso,
    opciones.inicioMinuto ?? 540,
    finFechaIso,
    opciones.finMinuto ?? 600,
    hechoId,
    opciones.fuenteId ?? "fuente-ocupaciones",
    opciones.revision ?? "ro1",
    opciones.emisorId ?? "emisor-ocu",
    concesionId,
    opciones.ambitoFechaInicioIso ?? inicioFechaIso,
    opciones.ambitoInicioMinuto ?? 0,
    opciones.ambitoFechaFinIso ?? (finFechaIso > inicioFechaIso ? finFechaIso : FECHA_SIG_ISO),
    opciones.ambitoFinMinuto ?? 180,
    opciones.vigenciaEstado ?? "vigente",
    opciones.vigenciaFechaInicioIso ?? FECHA_PREVIA_ISO,
    opciones.vigenciaInicioMinuto ?? 0,
    opciones.vigenciaFechaFinIso ?? "2028-03-05",
    opciones.vigenciaFinMinuto ?? 1439,
  );
  return hechoId;
}

function sembrarBaseCanchaAcreditada(db: DatabaseSync): void {
  sembrarCorteActivo(db);
  sembrarIdentidadAcreditada(db, "cancha-1");
  sembrarConfiguracionAcreditada(db, {
    recursoId: "cancha-1",
    revision: "r1",
    bloques: [
      { bloqueId: "b-madrugada", inicioMinuto: 0, finMinuto: 60 },
      { bloqueId: "b1", inicioMinuto: 540, finMinuto: 600 },
      { bloqueId: "b-noche", inicioMinuto: 1380, fechaFinIso: FECHA_SIG_ISO, finMinuto: 60 },
    ],
  });
}

test("1.1 / 2.1 DDL de ocupaciones sintéticas impone las 4 tablas, 3 índices, CHECKs, UNIQUEs y FKs ON DELETE RESTRICT", (t) => {
  const db = crearBaseMemoria(t);
  sembrarBaseCanchaAcreditada(db);
  sembrarCincoCoberturasVaciasAcreditadas(db);
  sembrarContenedorConocido(db);
  const hEf = sembrarEfectoConocido(db, {
    registroEfectoId: "reg-ddl-1",
    recursoAfectadoId: "cancha-2",
    claseEfecto: "efecto-de-recurso-relacionado",
  });
  db.prepare(
    `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
     SET miembros_universo_json = ?, miembros_inventario_json = ?
     WHERE clase_efecto = 'efecto-de-recurso-relacionado'`,
  ).run(JSON.stringify([hEf]), JSON.stringify([hEf]));

  const objetos = db
    .prepare(
      `SELECT type, name FROM sqlite_master
       WHERE name IN (
         'demo_concesiones_ocupacion_sinteticas_cancha',
         'demo_contenedor_ocupaciones_sinteticas_cancha',
         'demo_coberturas_ocupacion_sinteticas_cancha',
         'demo_efectos_ocupacion_sinteticas_cancha',
         'idx_demo_contenedor_ocupaciones_recurso_fecha',
         'idx_demo_coberturas_ocupacion_recurso_fecha_clase',
         'idx_demo_efectos_ocupacion_consulta'
       )
       ORDER BY name ASC`,
    )
    .all() as { type: string; name: string }[];
  assert.equal(objetos.length, 7);

  // Concesión sin permisos o con periodo invertido o FK inexistente
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_concesiones_ocupacion_sinteticas_cancha VALUES (
          'c-inv-1', 'em', 'f', 'v', 'cancha-1', 0, 0, '2028-02-29', 0, '2028-02-29', 60, 'habilitada'
        )`,
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_concesiones_ocupacion_sinteticas_cancha VALUES (
          'c-inv-2', 'em', 'f', 'v', 'cancha-1', 1, 0, '2028-02-29', 120, '2028-02-29', 60, 'habilitada'
        )`,
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_concesiones_ocupacion_sinteticas_cancha VALUES (
          'c-inv-fk', 'em', 'f', 'v', 'recurso-inexistente', 1, 0, '2028-02-29', 0, '2028-02-29', 60, 'habilitada'
        )`,
      ),
    /FOREIGN KEY/,
  );

  // Contenedor CHECK de variantes y FK
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-bad-1', 'cancha-1', '2028-02-29', 'conocida',
          NULL, 'inv', 'f', 'r', 'conc-ocu-base', 0, '2028-02-29', 60, NULL, NULL
        )`,
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-bad-2', 'cancha-1', '2028-02-29', 'contradictoria',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{json-invalido'
        )`,
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-bad-fk', 'cancha-1', '2028-02-29', 'conocida',
          'compromiso-confirmado', 'inv', 'f', 'r', 'conc-inexistente', 0, '2028-02-29', 60, NULL, NULL
        )`,
      ),
    /FOREIGN KEY/,
  );

  // Coberturas CHECK y UNIQUE (inventario_id, universo_id, faltante_id)
  assert.throws(
    () =>
      sembrarCoberturaClase(db, "compromiso-confirmado", {
        coberturaId: "cob-dup-inv",
        recursoId: "cancha-2",
        inventarioId: "inv-ocu-compromiso-confirmado",
        universoId: "univ-unico-x",
      }),
    /UNIQUE/,
  );
  assert.throws(
    () =>
      db.exec(
        `INSERT INTO demo_coberturas_ocupacion_sinteticas_cancha VALUES (
          'cob-mismo-id', 'cancha-2', '2028-02-29', 'compromiso-confirmado', 'completa',
          'mismo-id', 'enumerado', 'mismo-id', 'aplica', '[]', '[]',
          'fuente-ocupaciones', 'ro1', 'emisor-ocu', 'conc-ocu-base',
          0, '2028-02-29', 120, 'vigente', '2028-02-29', 0, '2028-02-29', 120, NULL
        )`,
      ),
    /CHECK/,
  );

  // Efectos UNIQUE en hecho_id y FK en recurso_afectado_id
  assert.throws(
    () =>
      sembrarEfectoConocido(db, {
        registroEfectoId: "reg-dup-hecho",
        hechoId: hEf,
      }),
    /UNIQUE/,
  );
  assert.throws(
    () =>
      sembrarEfectoConocido(db, {
        registroEfectoId: "reg-fk-afectado",
        recursoAfectadoId: "recurso-fantasma",
        concesionId: "conc-ocu-base",
      }),
    /FOREIGN KEY/,
  );

  // ON DELETE RESTRICT sobre recursos y concesiones referenciadas
  assert.throws(
    () => db.exec("DELETE FROM demo_recursos_establecimiento WHERE recurso_id = 'cancha-1'"),
    /FOREIGN KEY/,
  );
  assert.throws(
    () => db.exec("DELETE FROM demo_recursos_establecimiento WHERE recurso_id = 'cancha-2'"),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "DELETE FROM demo_concesiones_ocupacion_sinteticas_cancha WHERE concesion_id = 'conc-ocu-base'",
      ),
    /FOREIGN KEY/,
  );
});

test("1.2 / 2.1 Escenario 1: cinco coberturas vacías acreditadas (completa [] y no-aplicable) alcanzan Etapa 12 evidencia-espacial-insuficiente y jamás compatible-segun-evidencia", async (t) => {
  const db = crearBaseMemoria(t);
  sembrarBaseCanchaAcreditada(db);
  sembrarIdentidadAcreditada(db, "karaoke-1");
  sembrarCincoCoberturasVaciasAcreditadas(db);
  sembrarContenedorConocido(db);

  const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
  const entrada = crearEntrada();

  const crudo = await repo.obtener(entrada);
  assert.equal(crudo.tipo, "obtenida");
  assert.equal(crudo.paquete.naturaleza, "sintetica");
  assert.deepEqual(crudo.paquete.espacial, {
    estado: "desconocida",
    causa: "no-inicializada",
  });
  assert.equal(crudo.paquete.ocupaciones.estado, "conocida");

  const evaluado = await consultarDisponibilidadCancha(entrada, repo);
  assert.notEqual(evaluado.tipo, "compatible-segun-evidencia");
  assert.deepEqual(evaluado, {
    tipo: "no-determinable",
    motivos: ["evidencia-espacial-insuficiente"],
  });

  // Preservación de Etapa 4 (modalidad fuera de alcance)
  const fueraAlcance = await consultarDisponibilidadCancha(
    crearEntrada({ recursoId: "karaoke-1" }),
    repo,
  );
  assert.deepEqual(fueraAlcance, {
    tipo: "fuera-de-alcance",
    motivo: "modalidad-no-incluida",
  });
});

test("2.1 Escenario 4: variantes separadas (a) 0 contenedores, (b) cobertura no exterior ausente vs (b.2) cobertura exterior ausente, (c) parcial desconocida sin efectos y (d) parcial desconocida con efecto coincidente", async (t) => {
  // (a) 0 filas en contenedor -> Etapa 10 cobertura-de-ocupaciones-insuficiente
  await t.test("(a) 0 contenedores emite ocupaciones no-inicializada y termina en Etapa 10", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const obt = await repo.obtener(crearEntrada());
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.ocupaciones, {
      estado: "desconocida",
      causa: "no-inicializada",
    });

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });

  // (b) 4 clases acreditadas + 5ta clase no exterior sin fila, sin efectos -> Etapa 12 evidencia-espacial-insuficiente
  await t.test("(b) clase ajena al respaldo exterior sin fila alcanza Etapa 12 evidencia-espacial-insuficiente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarConcesionOcupacion(db);
    for (const clase of CINCO_CLASES_EFECTO) {
      if (clase === "tiempo-operativo") continue;
      sembrarCoberturaClase(db, clase, { estadoCobertura: "completa" });
    }
    sembrarContenedorConocido(db, { claseRespaldoExterior: "compromiso-confirmado" });
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const obt = await repo.obtener(crearEntrada());
    assert.equal(obt.tipo, "obtenida");
    assert.equal(obt.paquete.ocupaciones.estado, "conocida");
    if (obt.paquete.ocupaciones.estado === "conocida") {
      assert.deepEqual(obt.paquete.ocupaciones.contenido.cobertura["tiempo-operativo"], {
        estado: "no-inicializada",
      });
    }

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  // (b.2) la clase ausente es la referenciada por el respaldo exterior del contenedor -> Etapa 10 cobertura-de-ocupaciones-insuficiente
  await t.test("(b.2) clase exterior ausente degrada contenedor a sin-acreditacion y termina en Etapa 10", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarConcesionOcupacion(db);
    for (const clase of CINCO_CLASES_EFECTO) {
      if (clase === "compromiso-confirmado") continue;
      sembrarCoberturaClase(db, clase, { estadoCobertura: "completa" });
    }
    sembrarContenedorConocido(db, {
      claseRespaldoExterior: "compromiso-confirmado",
      inventarioRespaldoId: "inv-ocu-compromiso-confirmado",
    });
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const obt = await repo.obtener(crearEntrada());
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.ocupaciones, {
      estado: "desconocida",
      causa: "sin-acreditacion",
    });

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });

  // (c) 4 clases acreditadas + 1 clase parcial desconocida sin efectos -> Etapa 12 evidencia-espacial-insuficiente
  await t.test("(c) cobertura parcial con delimitación desconocida sin efectos alcanza Etapa 12 evidencia-espacial-insuficiente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarConcesionOcupacion(db);
    for (const clase of CINCO_CLASES_EFECTO) {
      sembrarCoberturaClase(
        db,
        clase,
        clase === "tiempo-operativo"
          ? { estadoCobertura: "parcial", faltanteId: "faltante-to-1" }
          : { estadoCobertura: "completa" },
      );
    }
    sembrarContenedorConocido(db, { claseRespaldoExterior: "compromiso-confirmado" });
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  // (d) cobertura parcial desconocida coexistiendo con efecto acreditado coincidente en la misma cancha -> Etapa 12 cobertura-de-ocupaciones-insuficiente
  await t.test("(d) cobertura parcial desconocida con efecto coincidente bloquea Etapa 11 y devuelve cobertura-de-ocupaciones-insuficiente en Etapa 12", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarConcesionOcupacion(db);
    const hEf = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-cruce-1",
      claseEfecto: "compromiso-confirmado",
    });
    for (const clase of CINCO_CLASES_EFECTO) {
      if (clase === "tiempo-operativo") {
        sembrarCoberturaClase(db, clase, {
          estadoCobertura: "parcial",
          faltanteId: "faltante-to-cruce",
        });
      } else {
        const miembros = clase === "compromiso-confirmado" ? [hEf] : [];
        sembrarCoberturaClase(db, clase, {
          estadoCobertura: "completa",
          miembrosUniversoJson: JSON.stringify(miembros),
          miembrosInventarioJson: JSON.stringify(miembros),
        });
      }
    }
    sembrarContenedorConocido(db, { claseRespaldoExterior: "compromiso-confirmado" });
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });
});

test("2.2 (a) Escenario 5: Etapa 8 emite bloque-no-configurado cuando contenedor y 5 coberturas están acreditados y lo bloquea con configuracion-desconocida en las 5 subvariantes insuficientes", async (t) => {
  const entradaAusente = crearEntrada({
    bloqueId: "b-ausente",
    inicio: { fecha: FECHA, hora: { hora: 11, minuto: 0 } },
    fin: { fecha: FECHA, hora: { hora: 12, minuto: 0 } },
  });

  await t.test("(a) bloque ausente con contenedor y 5 coberturas acreditados devuelve impedido bloque-no-configurado", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(entradaAusente, repo);
    assert.deepEqual(res, {
      tipo: "impedido",
      motivo: "bloque-no-configurado",
    });
  });

  const subvariantes: readonly {
    nombre: string;
    preparar: (db: DatabaseSync) => void;
  }[] = [
    {
      nombre: "falta cobertura de una clase",
      preparar: (db) => {
        sembrarConcesionOcupacion(db);
        for (const clase of CINCO_CLASES_EFECTO) {
          if (clase === "tiempo-operativo") continue;
          sembrarCoberturaClase(db, clase);
        }
        sembrarContenedorConocido(db);
      },
    },
    {
      nombre: "una cobertura es parcial con delimitación desconocida",
      preparar: (db) => {
        sembrarConcesionOcupacion(db);
        for (const clase of CINCO_CLASES_EFECTO) {
          sembrarCoberturaClase(
            db,
            clase,
            clase === "tiempo-operativo"
              ? { estadoCobertura: "parcial", faltanteId: "falt-et8" }
              : {},
          );
        }
        sembrarContenedorConocido(db);
      },
    },
    {
      nombre: "una cobertura carece de permiso de inventario de ocupaciones",
      preparar: (db) => {
        sembrarConcesionOcupacion(db);
        const concSinInv = sembrarConcesionOcupacion(db, {
          concesionId: "conc-solo-efecto",
          habilitaEfecto: 1,
          habilitaInventario: 0,
        });
        for (const clase of CINCO_CLASES_EFECTO) {
          sembrarCoberturaClase(
            db,
            clase,
            clase === "tiempo-operativo" ? { concesionId: concSinInv } : {},
          );
        }
        sembrarContenedorConocido(db);
      },
    },
    {
      nombre: "una cobertura tiene vigencia insuficiente para el periodo consultado",
      preparar: (db) => {
        sembrarConcesionOcupacion(db);
        for (const clase of CINCO_CLASES_EFECTO) {
          sembrarCoberturaClase(
            db,
            clase,
            clase === "tiempo-operativo"
              ? { vigenciaFechaFinIso: FECHA_ISO, vigenciaFinMinuto: 690 }
              : {},
          );
        }
        sembrarContenedorConocido(db);
      },
    },
    {
      nombre: "existe un efecto desconocida en ocupaciones",
      preparar: (db) => {
        sembrarCincoCoberturasVaciasAcreditadas(db);
        sembrarContenedorConocido(db);
        db.prepare(
          `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
            'reg-desc-et8', 'cancha-1', ?, 'desconocida',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            'sin-acreditacion', NULL
          )`,
        ).run(FECHA_ISO);
      },
    },
  ];

  for (const sv of subvariantes) {
    await t.test(`(b) bloquea impedido falso en Etapa 8 cuando ${sv.nombre}`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sv.preparar(db);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

      const res = await consultarDisponibilidadCancha(entradaAusente, repo);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      });
    });
  }
});

test("2.2 (b) Escenarios 6, 7 y 8: uso-incompatible legítimo en Etapa 11 frente a bloqueo por concesión/vigencia insuficiente en cobertura, contenedor o efecto y efecto desconocida en ambos órdenes", async (t) => {
  // Escenario 7: uso-incompatible en compromiso-confirmado y restriccion-operativa
  for (const claseImp of ["compromiso-confirmado", "restriccion-operativa"] as const) {
    await t.test(`Escenario 7: uso-incompatible acreditado en ${claseImp}`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, {
        registroEfectoId: `reg-${claseImp}`,
        claseEfecto: claseImp,
      });
      sembrarCincoCoberturasVaciasAcreditadas(db, { [claseImp]: [hEf] });
      sembrarContenedorConocido(db);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

      const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });
  }

  // Escenario 6: degradación de cobertura o respaldo exterior del contenedor bloquea Etapa 11
  const casosBloqueoEtapa11: readonly {
    nombre: string;
    mutar: (db: DatabaseSync) => void;
  }[] = [
    {
      nombre: "cobertura con concesión retirada",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, { concesionId: "c-ret", estado: "retirada" });
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = ? WHERE clase_efecto = 'tiempo-operativo'",
        ).run(cId);
      },
    },
    {
      nombre: "cobertura sin habilita_inventario_ocupaciones",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-sin-inv",
          habilitaEfecto: 1,
          habilitaInventario: 0,
        });
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = ? WHERE clase_efecto = 'tiempo-operativo'",
        ).run(cId);
      },
    },
    {
      nombre: "cobertura con concesión de otro recurso_id",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-otro-rec",
          recursoId: "cancha-2",
        });
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = ? WHERE clase_efecto = 'tiempo-operativo'",
        ).run(cId);
      },
    },
    {
      nombre: "cobertura con concesión de otro emisor_id",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-otro-emisor",
          emisorId: "emisor-distinto",
        });
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = ? WHERE clase_efecto = 'tiempo-operativo'",
        ).run(cId);
      },
    },
    {
      nombre: "cobertura con vigencia corta",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET vigencia_fecha_fin = ?, vigencia_fin_minuto = 570
           WHERE clase_efecto = 'tiempo-operativo'`,
        ).run(FECHA_ISO);
      },
    },
    {
      nombre: "contenedor exterior con concesión retirada",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-ext-ret",
          estado: "retirada",
        });
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET concesion_id = ?",
        ).run(cId);
      },
    },
    {
      nombre: "contenedor exterior sin autoridad de inventario",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-ext-sin-inv",
          habilitaEfecto: 1,
          habilitaInventario: 0,
        });
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET concesion_id = ?",
        ).run(cId);
      },
    },
    {
      nombre: "contenedor exterior con concesión de otro recurso (mismo emisor)",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-ext-otro-recurso",
          recursoId: "cancha-2",
          emisorId: "emisor-ocu",
        });
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET concesion_id = ?",
        ).run(cId);
      },
    },
    {
      nombre: "contenedor exterior con concesión de otro emisor (mismo recurso)",
      mutar: (db) => {
        const cId = sembrarConcesionOcupacion(db, {
          concesionId: "c-ext-otro-emisor",
          recursoId: "cancha-1",
          emisorId: "emisor-ajeno",
        });
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET concesion_id = ?",
        ).run(cId);
      },
    },
    {
      nombre: "contenedor exterior con ámbito insuficiente",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_contenedor_ocupaciones_sinteticas_cancha
           SET ambito_fecha_fin = ?, ambito_fin_minuto = 570`,
        ).run(FECHA_ISO);
      },
    },
  ];

  for (const caso of casosBloqueoEtapa11) {
    await t.test(`Escenario 6: impide uso-incompatible cuando ${caso.nombre}`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, { registroEfectoId: "reg-c6" });
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      caso.mutar(db);

      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });
  }

  // Escenario 8 (a): efecto conocida sin acreditación suficiente preserva el hecho y devuelve cobertura-de-ocupaciones-insuficiente
  const subvariantesEfectoSinAutoridad: readonly {
    nombre: string;
    opcionesConc: Parameters<typeof sembrarConcesionOcupacion>[1];
  }[] = [
    { nombre: "concesión retirada", opcionesConc: { concesionId: "ce-ret", estado: "retirada" } },
    {
      nombre: "concesión sin habilita_efecto",
      opcionesConc: { concesionId: "ce-noef", habilitaEfecto: 0, habilitaInventario: 1 },
    },
    {
      nombre: "concesión de otro recurso",
      opcionesConc: { concesionId: "ce-rec2", recursoId: "cancha-2" },
    },
    {
      nombre: "concesión de otro emisor",
      opcionesConc: { concesionId: "ce-em2", emisorId: "emisor-ajeno" },
    },
  ];

  for (const sv of subvariantesEfectoSinAutoridad) {
    await t.test(`Escenario 8 (a): efecto conocida con ${sv.nombre} conserva el efecto y devuelve cobertura-de-ocupaciones-insuficiente`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const concEf = sembrarConcesionOcupacion(db, sv.opcionesConc);
      const hEf = sembrarEfectoConocido(db, {
        registroEfectoId: "reg-8a",
        concesionId: concEf,
      });
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

      const obt = await repo.obtener(crearEntrada());
      assert.equal(obt.tipo, "obtenida");
      assert.equal(obt.paquete.ocupaciones.estado, "conocida");
      if (obt.paquete.ocupaciones.estado === "conocida") {
        assert.equal(obt.paquete.ocupaciones.contenido.efectos.length, 1);
        assert.equal(obt.paquete.ocupaciones.contenido.efectos[0].estado, "conocida");
      }

      const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });
  }

  // Escenario 8 (b): efecto conocida válido + efecto desconocida en ambos órdenes de lista
  for (const [idConocido, idDesconocido] of [
    ["a-conocido", "b-desconocido"],
    ["b-conocido", "a-desconocido"],
  ] as const) {
    await t.test(`Escenario 8 (b): efecto conocida + efecto desconocida (${idConocido}, ${idDesconocido}) devuelve cobertura-de-ocupaciones-insuficiente`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, { registroEfectoId: idConocido });
      db.prepare(
        `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
          ?, 'cancha-1', ?, 'desconocida',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL,
          NULL, NULL, NULL, NULL, NULL,
          NULL, NULL, NULL, NULL,
          NULL, NULL, NULL, NULL, NULL,
          'ausente', NULL
        )`,
      ).run(idDesconocido, FECHA_ISO);
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

      const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });
  }
});

test("2.2 (c) Escenario 9: efectos sobre otra cancha cancha-2 con cruce (aislado y en ambos órdenes junto a cancha-1) frente a sin cruce", async (t) => {
  await t.test("(a.1) efecto válido en cancha-2 con cruce aislado devuelve evidencia-espacial-insuficiente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hC2 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-c2-solo",
      claseEfecto: "efecto-de-recurso-relacionado",
      recursoAfectadoId: "cancha-2",
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "efecto-de-recurso-relacionado": [hC2],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  for (const [idC1, idC2] of [
    ["a-cancha-1", "b-cancha-2"],
    ["b-cancha-1", "a-cancha-2"],
  ] as const) {
    await t.test(`(a.2) cruce en cancha-2 coexistiendo con cruce en cancha-1 (${idC1}, ${idC2}) bloquea impedido y devuelve evidencia-espacial-insuficiente`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hC1 = sembrarEfectoConocido(db, {
        registroEfectoId: idC1,
        claseEfecto: "compromiso-confirmado",
        recursoAfectadoId: "cancha-1",
      });
      const hC2 = sembrarEfectoConocido(db, {
        registroEfectoId: idC2,
        claseEfecto: "efecto-de-recurso-relacionado",
        recursoAfectadoId: "cancha-2",
      });
      sembrarCincoCoberturasVaciasAcreditadas(db, {
        "compromiso-confirmado": [hC1],
        "efecto-de-recurso-relacionado": [hC2],
      });
      sembrarContenedorConocido(db);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

      const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });
  }

  await t.test("(b) efecto en cancha-2 sin cruce temporal junto a efecto con cruce en cancha-1 devuelve impedido uso-incompatible", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hC1 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-c1-cruce",
      claseEfecto: "compromiso-confirmado",
      recursoAfectadoId: "cancha-1",
      inicioMinuto: 540,
      finMinuto: 600,
    });
    const hC2 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-c2-disjunto",
      claseEfecto: "efecto-de-recurso-relacionado",
      recursoAfectadoId: "cancha-2",
      inicioMinuto: 600,
      finMinuto: 660,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hC1],
      "efecto-de-recurso-relacionado": [hC2],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });
});

test("2.3 (d) Escenarios 10, 11 y 12: intervalos semiabiertos adyacentes, cruces de medianoche D-1 / D->D+1 / D+1 y truncamiento nocturno en D 23:59", async (t) => {
  await t.test("Escenario 10 (a): adyacencia diurna 08:00-09:00 y 10:00-11:00 frente a 09:00-10:00 sin falso impedido", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hPrev = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-ady-prev",
      inicioMinuto: 480,
      finMinuto: 540,
    });
    const hPost = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-ady-post",
      inicioMinuto: 600,
      finMinuto: 660,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hPrev, hPost],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  const entradaNocturna = crearEntrada({
    bloqueId: "b-noche",
    inicio: { fecha: FECHA, hora: { hora: 23, minuto: 0 } },
    fin: { fecha: FECHA_SIG, hora: { hora: 1, minuto: 0 } },
  });

  await t.test("Escenario 10 (b): adyacencia nocturna 01:00-02:00 de D+1 frente a 23:00 D -> 01:00 D+1 sin falso impedido", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hNext = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-ady-d1",
      inicioFechaIso: FECHA_SIG_ISO,
      inicioMinuto: 60,
      finFechaIso: FECHA_SIG_ISO,
      finMinuto: 120,
      ambitoFechaInicioIso: FECHA_SIG_ISO,
      ambitoInicioMinuto: 0,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 240,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hNext],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(entradaNocturna, repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  await t.test("Escenario 11 (a): cruce iniciado en D-1 (23:30 D-1 a 00:30 D) sobre 00:00-01:00 de D devuelve impedido uso-incompatible", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hDmenos1 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-d-menos-1",
      inicioFechaIso: FECHA_PREVIA_ISO,
      inicioMinuto: 1410,
      finFechaIso: FECHA_ISO,
      finMinuto: 30,
      ambitoFechaInicioIso: FECHA_PREVIA_ISO,
      ambitoInicioMinuto: 1380,
      ambitoFechaFinIso: FECHA_ISO,
      ambitoFinMinuto: 120,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hDmenos1],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(
      crearEntrada({
        bloqueId: "b-madrugada",
        inicio: { fecha: FECHA, hora: { hora: 0, minuto: 0 } },
        fin: { fecha: FECHA, hora: { hora: 1, minuto: 0 } },
      }),
      repo,
    );
    assert.deepEqual(res, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });

  await t.test("Escenario 11 (b): cruce D -> D+1 (23:30 D a 00:30 D+1) sobre selección nocturna devuelve impedido uso-incompatible", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hCruceMedianoche = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-d-a-d1",
      inicioFechaIso: FECHA_ISO,
      inicioMinuto: 1410,
      finFechaIso: FECHA_SIG_ISO,
      finMinuto: 30,
      ambitoFechaInicioIso: FECHA_ISO,
      ambitoInicioMinuto: 1380,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 120,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hCruceMedianoche],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(entradaNocturna, repo);
    assert.deepEqual(res, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });

  await t.test("Escenario 11 (c): efecto iniciado en D+1 (00:30 a 01:30 de D+1) sobre selección nocturna devuelve impedido uso-incompatible", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hDmas1 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-en-d1",
      inicioFechaIso: FECHA_SIG_ISO,
      inicioMinuto: 30,
      finFechaIso: FECHA_SIG_ISO,
      finMinuto: 90,
      ambitoFechaInicioIso: FECHA_SIG_ISO,
      ambitoInicioMinuto: 0,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 180,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hDmas1],
    });
    sembrarContenedorConocido(db);
    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    const res = await consultarDisponibilidadCancha(entradaNocturna, repo);
    assert.deepEqual(res, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });

  await t.test("Escenario 12 (a): vigencia truncada en D 23:59 con ámbito válido hasta D+1 devuelve cobertura-de-ocupaciones-insuficiente en Etapa 12", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hNoc = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-noc-12a",
      inicioFechaIso: FECHA_ISO,
      inicioMinuto: 1410,
      finFechaIso: FECHA_SIG_ISO,
      finMinuto: 30,
      ambitoFechaInicioIso: FECHA_ISO,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 180,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hNoc],
    });
    sembrarContenedorConocido(db);
    db.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET vigencia_fecha_fin = ?, vigencia_fin_minuto = 1439
       WHERE clase_efecto = 'tiempo-operativo'`,
    ).run(FECHA_ISO);

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    const res = await consultarDisponibilidadCancha(entradaNocturna, repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });

  await t.test("Escenario 12 (b): ámbito de inventario truncado en D 23:59 con vigencia hasta D+1 devuelve evidencia-contradictoria en Etapa 10", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hNoc = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-noc-12b",
      inicioFechaIso: FECHA_ISO,
      inicioMinuto: 1410,
      finFechaIso: FECHA_SIG_ISO,
      finMinuto: 30,
      ambitoFechaInicioIso: FECHA_ISO,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 180,
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "compromiso-confirmado": [hNoc],
    });
    sembrarContenedorConocido(db);
    db.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET ambito_fecha_fin = ?, ambito_fin_minuto = 1439
       WHERE clase_efecto = 'tiempo-operativo'`,
    ).run(FECHA_ISO);

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    const res = await consultarDisponibilidadCancha(entradaNocturna, repo);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    });
  });
});

test("2.3 (b) y (c) Escenarios 13 y 14: contradicciones semánticas, duplicados en Etapas 8 y 10, FKs huérfanas con foreign_keys=OFF, colisiones de IDs, JSON corrupto y 2025-02-29", async (t) => {
  const entradaExistente = crearEntrada();
  const entradaAusente = crearEntrada({
    bloqueId: "b-ausente",
    inicio: { fecha: FECHA, hora: { hora: 11, minuto: 0 } },
    fin: { fecha: FECHA, hora: { hora: 12, minuto: 0 } },
  });

  const variantesContradictorias: readonly {
    nombre: string;
    mutar: (db: DatabaseSync, hechoEfectoId: string) => void;
  }[] = [
    {
      nombre: "omisión de miembro en miembros_universo e inventario frente al hecho de efecto SQLite",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = '[]', miembros_inventario_json = '[]'
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run();
      },
    },
    {
      nombre: "exceso de miembro fantasma en miembros_universo e inventario",
      mutar: (db, hEf) => {
        const exceso = JSON.stringify([hEf, "hecho-fantasma"]);
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = ?, miembros_inventario_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(exceso, exceso);
      },
    },
    {
      nombre: "desacuerdo entre miembros_universo y miembros_inventario",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = '[]'
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run();
      },
    },
    {
      nombre: "duplicado interno en miembros_universo_json",
      mutar: (db, hEf) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(JSON.stringify([hEf, hEf]));
      },
    },
    {
      nombre: "duplicado interno en miembros_inventario_json",
      mutar: (db, hEf) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_inventario_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(JSON.stringify([hEf, hEf]));
      },
    },
    {
      nombre: "discordancia estado_cobertura completa con aplicabilidad no-aplica",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET aplicabilidad_universo = 'no-aplica'
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run();
      },
    },
    {
      nombre: "miembros no vacíos bajo cobertura no-aplicable",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = '["h-x"]', miembros_inventario_json = '["h-x"]'
           WHERE clase_efecto = 'tiempo-operativo'`,
        ).run();
      },
    },
    {
      nombre: "cobertura con vigencia_estado = retirado",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET vigencia_estado = 'retirado'
           WHERE clase_efecto = 'tiempo-operativo'`,
        ).run();
      },
    },
    {
      nombre: "efecto con vigencia_estado = retirado",
      mutar: (db) => {
        db.prepare(
          "UPDATE demo_efectos_ocupacion_sinteticas_cancha SET vigencia_estado = 'retirado'",
        ).run();
      },
    },
    {
      nombre: "efecto con estado_evidencia = contradictoria",
      mutar: (db) => {
        db.prepare(
          `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
            'reg-ef-contra', 'cancha-1', ?, 'contradictoria',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, '["conflicto-ef-1"]'
          )`,
        ).run(FECHA_ISO);
      },
    },
    {
      nombre: "contenedor con estado_contenedor = contradictoria",
      mutar: (db) => {
        db.exec("DELETE FROM demo_contenedor_ocupaciones_sinteticas_cancha");
        db.prepare(
          `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
            'cont-contra', 'cancha-1', ?, 'contradictoria',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["conflicto-cont-1"]'
          )`,
        ).run(FECHA_ISO);
      },
    },
    {
      nombre: "respaldo exterior del contenedor dirigido a inventario de otra clase",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_contenedor_ocupaciones_sinteticas_cancha
           SET clase_respaldo_exterior = 'compromiso-confirmado',
               inventario_respaldo_id = 'inv-ocu-tiempo-operativo'`,
        ).run();
      },
    },
    {
      nombre: "respaldo exterior del contenedor dirigido a otra fuente/revisión en corte",
      mutar: (db) => {
        db.prepare(
          "INSERT INTO demo_versiones_corte_sintetico_cancha VALUES ('corte-1', 'fuente-ocu-alt', 'ro-alt')",
        ).run();
        const concAlt = sembrarConcesionOcupacion(db, {
          concesionId: "conc-alt-corte",
          fuenteId: "fuente-ocu-alt",
          revision: "ro-alt",
        });
        db.prepare(
          `UPDATE demo_contenedor_ocupaciones_sinteticas_cancha
           SET fuente_id = 'fuente-ocu-alt', revision = 'ro-alt', concesion_id = ?`,
        ).run(concAlt);
      },
    },
    {
      nombre: "dos efectos conocida con el mismo efecto_id (Escenario 14a)",
      mutar: (db, hEf) => {
        const hEf2 = sembrarEfectoConocido(db, {
          registroEfectoId: "reg-ef-dup-2",
          efectoId: "ef-reg-s13",
          hechoId: "hecho-ef-dup-2",
        });
        const ambos = JSON.stringify([hEf, hEf2]);
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = ?, miembros_inventario_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(ambos, ambos);
      },
    },
    {
      nombre: "dos contenedores para (recurso_id, fecha_consulta) (Escenario 14a)",
      mutar: (db) => {
        sembrarContenedorConocido(db, { contenedorId: "cont-2-dup" });
      },
    },
    {
      nombre: "dos coberturas para la misma (recurso_id, fecha_consulta, clase_efecto) (Escenario 14a)",
      mutar: (db) => {
        sembrarCoberturaClase(db, "tiempo-operativo", {
          coberturaId: "cob-to-dup-2",
          estadoCobertura: "no-aplicable",
          inventarioId: "inv-to-dup-2",
          universoId: "univ-to-dup-2",
        });
      },
    },
  ];

  for (const variante of variantesContradictorias) {
    await t.test(`Escenarios 13/14a: ${variante.nombre} devuelve evidencia-contradictoria en Etapa 10 y Etapa 8`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, { registroEfectoId: "reg-s13" });
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      variante.mutar(db, hEf);

      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      const resEt10 = await consultarDisponibilidadCancha(entradaExistente, repo);
      assert.deepEqual(resEt10, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });

      const resEt8 = await consultarDisponibilidadCancha(entradaAusente, repo);
      assert.deepEqual(resEt8, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });
  }

  // Escenario 14 (b): corrupción estructural SQL y colisiones globales -> contrato-de-evidencia-invalido
  const variantesCorruptas: readonly {
    nombre: string;
    mutar: (db: DatabaseSync) => void;
    entrada?: EntradaEvaluacionCancha;
  }[] = [
    {
      nombre: "concesion_id huérfana en efecto con PRAGMA foreign_keys = OFF",
      mutar: (db) => {
        db.exec("PRAGMA foreign_keys = OFF");
        db.prepare(
          "UPDATE demo_efectos_ocupacion_sinteticas_cancha SET concesion_id = 'conc-inexistente'",
        ).run();
      },
    },
    {
      nombre: "recurso_afectado_id huérfano en efecto con PRAGMA foreign_keys = OFF",
      mutar: (db) => {
        db.exec("PRAGMA foreign_keys = OFF");
        db.prepare(
          "UPDATE demo_efectos_ocupacion_sinteticas_cancha SET recurso_afectado_id = 'cancha-fantasma'",
        ).run();
      },
    },
    {
      nombre: "concesion_id huérfana en cobertura con PRAGMA foreign_keys = OFF",
      mutar: (db) => {
        db.exec("PRAGMA foreign_keys = OFF");
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = 'conc-fantasma' WHERE clase_efecto = 'tiempo-operativo'",
        ).run();
      },
    },
    {
      nombre: "colisión de concesion_id entre tabla base G7-F12 y tabla ocupaciones G7-F13",
      mutar: (db) => {
        sembrarConcesionOcupacion(db, { concesionId: "conc-id-cancha-1" });
      },
    },
    {
      nombre: "colisión cruzada de hecho_id de efecto con testigo de identidad",
      mutar: (db) => {
        db.prepare(
          "UPDATE demo_efectos_ocupacion_sinteticas_cancha SET hecho_id = 'hecho-id-cancha-1'",
        ).run();
      },
    },
    {
      nombre: "colisión cruzada de inventario_id de cobertura con hecho_id de efecto",
      mutar: (db) => {
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET inventario_id = 'hecho-ef-reg-s14b' WHERE clase_efecto = 'tiempo-operativo'",
        ).run();
      },
    },
    {
      nombre: "colisión cruzada de universo_id de cobertura con universo_id de configuración",
      mutar: (db) => {
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET universo_id = 'univ-cfg-cancha-1-r1' WHERE clase_efecto = 'tiempo-operativo'",
        ).run();
      },
    },
    {
      nombre: "colisión cruzada de faltante_id entre configuración parcial y cobertura parcial",
      mutar: (db) => {
        db.exec("DELETE FROM demo_testigos_configuracion_sinteticos");
        db.prepare(
          `INSERT INTO demo_testigos_configuracion_sinteticos VALUES (
            'cancha-1', ?, 'r1', 'h-cfg-parcial', 'fuente-config', 'emisor-cfg',
            'conc-cfg-cancha-1-r1', 'parcial', NULL, NULL, ?, 180,
            'vigente', ?, 0, '2028-03-05', 1439
          )`,
        ).run(FECHA_ISO, FECHA_SIG_ISO, FECHA_ISO);
        db.exec("DELETE FROM demo_coberturas_ocupacion_sinteticas_cancha WHERE clase_efecto = 'tiempo-operativo'");
        sembrarCoberturaClase(db, "tiempo-operativo", {
          estadoCobertura: "parcial",
          faltanteId: "faltante:configuracion:h-cfg-parcial",
        });
      },
    },
    {
      nombre: "colisión de referencias_conflicto_json con ref generada del paquete",
      mutar: (db) => {
        db.prepare(
          `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
            'reg-col-ref', 'cancha-1', ?, 'contradictoria',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, '["ref:corte:mecanismo:corte-1"]'
          )`,
        ).run(FECHA_ISO);
      },
    },
    {
      nombre: "arreglo vacío [] en referencias_conflicto_json",
      mutar: (db) => {
        db.prepare(
          `INSERT INTO demo_efectos_ocupacion_sinteticas_cancha VALUES (
            'reg-vacio-conf', 'cancha-1', ?, 'contradictoria',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL,
            NULL, NULL, NULL, NULL, NULL,
            NULL, '[]'
          )`,
        ).run(FECHA_ISO);
      },
    },
    {
      nombre: "elemento no string o vacío en miembros_inventario_json",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_inventario_json = '[123]'
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run();
      },
    },
    {
      nombre: "JSON mal formado en tabla corrupta sin CHECK json_valid",
      mutar: (db) => {
        db.exec("PRAGMA foreign_keys = OFF");
        db.exec("DROP TABLE demo_contenedor_ocupaciones_sinteticas_cancha");
        db.exec(`
          CREATE TABLE demo_contenedor_ocupaciones_sinteticas_cancha (
            contenedor_id TEXT, recurso_id TEXT, fecha_consulta TEXT, estado_contenedor TEXT,
            clase_respaldo_exterior TEXT, inventario_respaldo_id TEXT, fuente_id TEXT, revision TEXT,
            concesion_id TEXT, ambito_inicio_minuto INTEGER, ambito_fecha_fin TEXT, ambito_fin_minuto INTEGER,
            causa_desconocida TEXT, referencias_conflicto_json TEXT
          );
          INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
            'cont-maljson', 'cancha-1', '2028-02-29', 'contradictoria',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{mal-json'
          );
        `);
      },
    },
    {
      nombre: "fecha no gregoriana imposible 2025-02-29 en inicio_fecha de efecto",
      mutar: (db) => {
        db.prepare(
          `UPDATE demo_efectos_ocupacion_sinteticas_cancha
           SET inicio_fecha = '2025-02-29', ambito_fecha_inicio = '2025-02-29'`,
        ).run();
      },
    },
  ];

  for (const vc of variantesCorruptas) {
    await t.test(`Escenario 14b: ${vc.nombre} devuelve fallo-tecnico contrato-de-evidencia-invalido`, async (st) => {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, { registroEfectoId: "reg-s14b" });
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      vc.mutar(db);

      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      const res = await consultarDisponibilidadCancha(vc.entrada ?? entradaExistente, repo);
      assert.deepEqual(res, {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    });
  }
});

test("2.3 (a) Escenario 15: desfases de corte en efectos/concesiones, los 10 casos mixtos de design.md §4.2 y las 4 combinaciones de Etapa 8 bajo D5 opción A (BLQ-2 R3)", async (t) => {
  const entradaExistente = crearEntrada();
  const entradaAusente = crearEntrada({
    bloqueId: "b-ausente",
    inicio: { fecha: FECHA, hora: { hora: 11, minuto: 0 } },
    fin: { fecha: FECHA, hora: { hora: 12, minuto: 0 } },
  });

  // Escenario 15 (a): desfase en efecto o en su concesión (aislado y coexistiendo con cruce en cancha-1 o cancha-2)
  await t.test("Escenario 15 (a): desfase de corte en efecto conocida o su concesión devuelve vision-no-coherente en Etapa 10", async (st) => {
    const db1 = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db1);
    const hFuera = sembrarEfectoConocido(db1, {
      registroEfectoId: "reg-ef-r2",
      revision: "r2-fuera",
    });
    const hEnCorte = sembrarEfectoConocido(db1, {
      registroEfectoId: "reg-ef-r1",
      claseEfecto: "restriccion-operativa",
    });
    sembrarCincoCoberturasVaciasAcreditadas(db1, {
      "compromiso-confirmado": [hFuera],
      "restriccion-operativa": [hEnCorte],
    });
    sembrarContenedorConocido(db1);
    const repo1 = new RepositorioOcupacionesSinteticasCanchaSql(db1);
    assert.deepEqual(await consultarDisponibilidadCancha(entradaExistente, repo1), {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    });

    // Concesión del efecto fuera de corte coexistiendo con efecto en cancha-2
    const db2 = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db2);
    const concFuera = sembrarConcesionOcupacion(db2, {
      concesionId: "conc-ef-r2",
      revision: "r2-fuera",
    });
    const hConcFuera = sembrarEfectoConocido(db2, {
      registroEfectoId: "reg-conc-r2",
      concesionId: concFuera,
    });
    const hC2 = sembrarEfectoConocido(db2, {
      registroEfectoId: "reg-c2-15a",
      claseEfecto: "efecto-de-recurso-relacionado",
      recursoAfectadoId: "cancha-2",
    });
    sembrarCincoCoberturasVaciasAcreditadas(db2, {
      "compromiso-confirmado": [hConcFuera],
      "efecto-de-recurso-relacionado": [hC2],
    });
    sembrarContenedorConocido(db2);
    const repo2 = new RepositorioOcupacionesSinteticasCanchaSql(db2);
    assert.deepEqual(await consultarDisponibilidadCancha(entradaExistente, repo2), {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    });
  });

  // Matriz completa de los 10 casos mixtos de design.md §4.2
  await t.test("Caso 1 (design.md §4.2): config r1, revisionSeleccionada r0 + cobertura fuera de corte r2 -> Etapa 6 seleccion-desactualizada", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "r0" }), repo),
      { tipo: "no-determinable", motivos: ["seleccion-desactualizada"] },
    );
  });

  await t.test("Caso 2 (design.md §4.2): b1 09:00-10:00 en r1, entrada 09:00-10:30 + cobertura fuera de corte r2 -> Etapa 9 seleccion-no-corresponde-al-bloque", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada({ fin: { fecha: FECHA, hora: { hora: 10, minuto: 30 } } }),
        repo,
      ),
      { tipo: "entrada-invalida", causas: ["seleccion-no-corresponde-al-bloque"] },
    );
  });

  await t.test("Caso 3 (design.md §4.2): 0 o >1 revisiones de config (Etapa 5) y config retirada (Etapa 7) preceden a cobertura fuera de corte r2", async (st) => {
    // 0 revisiones
    const db0 = crearBaseMemoria(st);
    sembrarCorteActivo(db0);
    sembrarIdentidadAcreditada(db0, "cancha-1");
    sembrarCincoCoberturasVaciasAcreditadas(db0);
    sembrarContenedorConocido(db0);
    db0.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db0),
      ),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );

    // >1 revisiones
    const dbMulti = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(dbMulti);
    dbMulti
      .prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-1', ?, 'r1-dup')")
      .run(FECHA_ISO);
    sembrarCincoCoberturasVaciasAcreditadas(dbMulti);
    sembrarContenedorConocido(dbMulti);
    dbMulti
      .prepare(
        "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
      )
      .run();
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(dbMulti),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );

    // Etapa 7: vigencia_estado = retirado en configuración + cobertura en r2
    const dbEt7 = crearBaseMemoria(st);
    sembrarCorteActivo(dbEt7);
    sembrarIdentidadAcreditada(dbEt7, "cancha-1");
    sembrarConfiguracionAcreditada(dbEt7, { vigenciaEstado: "retirado" });
    sembrarCincoCoberturasVaciasAcreditadas(dbEt7);
    sembrarContenedorConocido(dbEt7);
    dbEt7
      .prepare(
        "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
      )
      .run();
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(dbEt7),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );
  });

  await t.test("Caso 4 (design.md §4.2): cobertura en r2 + efecto contradictoria/retirado -> Etapa 10 evidencia-contradictoria prevalece sobre vision-no-coherente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hRet = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-c4",
      vigenciaEstado: "retirado",
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hRet] });
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    assert.deepEqual(await consultarDisponibilidadCancha(entradaExistente, repo), {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    });
  });

  await t.test("Caso 5 (design.md §4.2): config completa sin b-ausente + cobertura/contenedor/efecto en r2 -> Etapa 8 vision-no-coherente", async (st) => {
    for (const mutar of [
      (db: DatabaseSync) => {
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
        ).run();
      },
      (db: DatabaseSync) => {
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET revision = 'r2'",
        ).run();
      },
      (db: DatabaseSync) => {
        const hEf = sembrarEfectoConocido(db, {
          registroEfectoId: "reg-c5-ef",
          revision: "r2",
        });
        const m = JSON.stringify([hEf]);
        db.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = ?, miembros_inventario_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(m, m);
      },
    ]) {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      mutar(db);
      assert.deepEqual(
        await consultarDisponibilidadCancha(
          entradaAusente,
          new RepositorioOcupacionesSinteticasCanchaSql(db),
        ),
        { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
      );
    }
  });

  await t.test("Caso 6 (design.md §4.2): b1 exacto, efecto válido coincidente en cancha-1 + cobertura o contenedor en r2 -> Etapa 10 vision-no-coherente", async (st) => {
    for (const mutar of [
      (db: DatabaseSync) => {
        db.prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
        ).run();
      },
      (db: DatabaseSync) => {
        db.prepare(
          "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET revision = 'r2'",
        ).run();
      },
    ]) {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      const hEf = sembrarEfectoConocido(db, { registroEfectoId: "reg-c6-mixto" });
      sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
      sembrarContenedorConocido(db);
      mutar(db);
      assert.deepEqual(
        await consultarDisponibilidadCancha(
          entradaExistente,
          new RepositorioOcupacionesSinteticasCanchaSql(db),
        ),
        { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
      );
    }
  });

  await t.test("Caso 7 (design.md §4.2): b1 exacto, cruce válido en cancha-2 sin evidencia espacial + cobertura en r2 -> Etapa 10 vision-no-coherente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hC2 = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-c7-c2",
      claseEfecto: "efecto-de-recurso-relacionado",
      recursoAfectadoId: "cancha-2",
    });
    sembrarCincoCoberturasVaciasAcreditadas(db, {
      "efecto-de-recurso-relacionado": [hC2],
    });
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();

    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db),
      ),
      { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
    );
  });

  await t.test("Caso 8 (design.md §4.2): contenedor conocida fuera de corte r2 + cobertura en r1 con miembros_universo != miembros_inventario -> Etapa 10 evidencia-contradictoria", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hEf = sembrarEfectoConocido(db, { registroEfectoId: "reg-c8" });
    sembrarCincoCoberturasVaciasAcreditadas(db, { "compromiso-confirmado": [hEf] });
    sembrarContenedorConocido(db, { revision: "r2" });
    db.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET miembros_universo_json = '[]'
       WHERE clase_efecto = 'compromiso-confirmado'`,
    ).run();

    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );
  });

  await t.test("Caso 9 (design.md §4.2): (9a) cobertura en r2 sin autoridad y (9b) cobertura A en r2 + cobertura B en r1 sin autoridad -> Etapa 10 vision-no-coherente", async (st) => {
    // (9a)
    const db9a = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db9a);
    sembrarCincoCoberturasVaciasAcreditadas(db9a);
    sembrarContenedorConocido(db9a);
    const concRetFuera = sembrarConcesionOcupacion(db9a, {
      concesionId: "conc-9a-ret-r2",
      revision: "r2",
      estado: "retirada",
    });
    db9a
      .prepare(
        `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
         SET revision = 'r2', concesion_id = ?
         WHERE clase_efecto = 'tiempo-operativo'`,
      )
      .run(concRetFuera);
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db9a),
      ),
      { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
    );

    // (9b) incluso cuando el contenedor apunta a la cobertura B sin autoridad en corte
    for (const claseExterior of ["compromiso-confirmado", "restriccion-operativa"] as const) {
      const db9b = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db9b);
      sembrarCincoCoberturasVaciasAcreditadas(db9b);
      sembrarContenedorConocido(db9b, { claseRespaldoExterior: claseExterior });
      const concRetR1 = sembrarConcesionOcupacion(db9b, {
        concesionId: "conc-9b-ret-ro1",
        estado: "retirada",
      });
      db9b
        .prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
        )
        .run();
      db9b
        .prepare(
          "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET concesion_id = ? WHERE clase_efecto = 'restriccion-operativa'",
        )
        .run(concRetR1);
      assert.deepEqual(
        await consultarDisponibilidadCancha(
          entradaExistente,
          new RepositorioOcupacionesSinteticasCanchaSql(db9b),
        ),
        { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
      );
    }
  });

  await t.test("Caso 10 (design.md §4.2): controles positivos coherentes en corte (10a sin efectos y 10b con cruce en cancha-1)", async (st) => {
    const db10a = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db10a);
    sembrarCincoCoberturasVaciasAcreditadas(db10a);
    sembrarContenedorConocido(db10a);
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db10a),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-espacial-insuficiente"] },
    );

    const db10b = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db10b);
    const hEf = sembrarEfectoConocido(db10b, { registroEfectoId: "reg-10b" });
    sembrarCincoCoberturasVaciasAcreditadas(db10b, { "compromiso-confirmado": [hEf] });
    sembrarContenedorConocido(db10b);
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaExistente,
        new RepositorioOcupacionesSinteticasCanchaSql(db10b),
      ),
      { tipo: "impedido", motivo: "uso-incompatible" },
    );
  });

  // Las 4 combinaciones obligatorias de Etapa 8 bajo D5 opción A (BLQ-2 R3)
  await t.test("Etapa 8 D5 opción A (1/4): inventario de bloques insuficiente + ocupaciones fuera de corte -> configuracion-desconocida", async (st) => {
    // Subcaso parcial y subcaso completa con vigencia del inventario de bloques corta (Etapa 8.2/8.3)
    for (const cfgOpts of [
      { cobertura: "parcial" as const },
      { cobertura: "completa" as const, vigenciaFechaFinIso: FECHA_ISO, vigenciaFinMinuto: 630 },
    ]) {
      const db = crearBaseMemoria(st);
      sembrarCorteActivo(db);
      sembrarIdentidadAcreditada(db, "cancha-1");
      sembrarConfiguracionAcreditada(db, cfgOpts);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      db.prepare(
        "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
      ).run();

      // Para vigencia 630 (10:30), b1 (09:00-10:00) pasa Etapa 7 pero b-ausente (11:00-12:00) hace insuficiente vInvBloques en Etapa 8!
      assert.deepEqual(
        await consultarDisponibilidadCancha(
          entradaAusente,
          new RepositorioOcupacionesSinteticasCanchaSql(db),
        ),
        { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
      );
    }
  });

  await t.test("Etapa 8 D5 opción A (2/4): inventario de bloques insuficiente + ocupaciones contradictorias -> configuracion-desconocida", async (st) => {
    for (const cfgOpts of [
      { cobertura: "parcial" as const },
      { cobertura: "completa" as const, vigenciaFechaFinIso: FECHA_ISO, vigenciaFinMinuto: 630 },
    ]) {
      const db = crearBaseMemoria(st);
      sembrarCorteActivo(db);
      sembrarIdentidadAcreditada(db, "cancha-1");
      sembrarConfiguracionAcreditada(db, cfgOpts);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      db.prepare(
        `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
         SET miembros_universo_json = '["h-fantasma"]'
         WHERE clase_efecto = 'compromiso-confirmado'`,
      ).run();

      assert.deepEqual(
        await consultarDisponibilidadCancha(
          entradaAusente,
          new RepositorioOcupacionesSinteticasCanchaSql(db),
        ),
        { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
      );
    }
  });

  await t.test("Etapa 8 D5 opción A (3/4): inventario de bloques acreditado + ocupaciones fuera de corte -> vision-no-coherente", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();

    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaAusente,
        new RepositorioOcupacionesSinteticasCanchaSql(db),
      ),
      { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
    );
  });

  await t.test("Etapa 8 D5 opción A (4/4): inventario de bloques acreditado + ocupaciones contradictorias (solas y junto a fuera de corte) -> evidencia-contradictoria", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);
    db.prepare(
      "UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET revision = 'r2' WHERE clase_efecto = 'tiempo-operativo'",
    ).run();
    db.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET miembros_universo_json = '["h-fantasma"]'
       WHERE clase_efecto = 'compromiso-confirmado'`,
    ).run();

    assert.deepEqual(
      await consultarDisponibilidadCancha(
        entradaAusente,
        new RepositorioOcupacionesSinteticasCanchaSql(db),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );
  });
});

test("2.4 Escenarios 2 y 3: aislamiento entre dos conexiones reales en WAL, bloqueo SHARED en DELETE, ausencia de escrituras (query_only), vía externa opcional y errores en BEGIN / lectura / ROLLBACK", async (t) => {
  // 1. Aislamiento de instantánea en WAL frente a COMMIT concurrente de segunda conexión
  await t.test("Escenario 2 (WAL): primera conexión conserva estado previo al COMMIT concurrente y termina con ROLLBACK sin escrituras", async (st) => {
    const rutaWal = join(
      tmpdir(),
      `urbanpulse-g7f13-wal-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`,
    );
    const db1 = new DatabaseSync(rutaWal);
    const db2 = new DatabaseSync(rutaWal);
    st.after(() => {
      try { db2.close(); } catch { /* ignore */ }
      try { db1.close(); } catch { /* ignore */ }
      limpiarArchivosSqliteTemp(rutaWal);
    });

    db1.exec("PRAGMA journal_mode = WAL");
    prepararEsquemaCompleto(db1);
    sembrarBaseCanchaAcreditada(db1);
    sembrarCincoCoberturasVaciasAcreditadas(db1);
    sembrarContenedorConocido(db1);

    const cambiosAntes = (
      db1.prepare("SELECT total_changes() AS tc").get() as { tc: number }
    ).tc;

    let commitConcurrenteEjecutado = false;
    const repoLectura = new RepositorioOcupacionesSinteticasCanchaSql(db1, {
      alFijarInstantanea: () => {
        db2.exec("BEGIN IMMEDIATE");
        const hNuevo = sembrarEfectoConocido(db2, {
          registroEfectoId: "reg-wal-concurrente",
          claseEfecto: "compromiso-confirmado",
        });
        db2.prepare(
          `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
           SET miembros_universo_json = ?, miembros_inventario_json = ?
           WHERE clase_efecto = 'compromiso-confirmado'`,
        ).run(JSON.stringify([hNuevo]), JSON.stringify([hNuevo]));
        db2.exec("COMMIT");
        commitConcurrenteEjecutado = true;
      },
    });

    db1.exec("PRAGMA query_only = ON");
    const resDurante = await consultarDisponibilidadCancha(crearEntrada(), repoLectura);
    assert.equal(commitConcurrenteEjecutado, true);
    assert.deepEqual(resDurante, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });

    const cambiosDespues = (
      db1.prepare("SELECT total_changes() AS tc").get() as { tc: number }
    ).tc;
    assert.equal(cambiosDespues, cambiosAntes);

    // Nueva lectura posterior al ROLLBACK ya observa el efecto confirmado por db2
    const repoPosterior = new RepositorioOcupacionesSinteticasCanchaSql(db1);
    const resPosterior = await consultarDisponibilidadCancha(crearEntrada(), repoPosterior);
    assert.deepEqual(resPosterior, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });

  // 2. Bloqueo SHARED en modo DELETE provocando SQLITE_BUSY hasta completar ROLLBACK
  await t.test("Escenario 2 (DELETE): segunda conexión recibe bloqueo SQLITE_BUSY mientras la instantánea está abierta y logra escribir tras el ROLLBACK", async (st) => {
    const rutaDel = join(
      tmpdir(),
      `urbanpulse-g7f13-del-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`,
    );
    const db1 = new DatabaseSync(rutaDel);
    const db2 = new DatabaseSync(rutaDel);
    st.after(() => {
      try { db2.close(); } catch { /* ignore */ }
      try { db1.close(); } catch { /* ignore */ }
      limpiarArchivosSqliteTemp(rutaDel);
    });

    db1.exec("PRAGMA journal_mode = DELETE");
    db2.exec("PRAGMA busy_timeout = 0");
    prepararEsquemaCompleto(db1);
    sembrarBaseCanchaAcreditada(db1);
    sembrarCincoCoberturasVaciasAcreditadas(db1);
    sembrarContenedorConocido(db1);

    let recibioBusy = false;
    const repoDelete = new RepositorioOcupacionesSinteticasCanchaSql(db1, {
      alFijarInstantanea: () => {
        assert.throws(
          () => {
            sembrarEfectoConocido(db2, { registroEfectoId: "reg-del-busy" });
          },
          /locked|BUSY/i,
        );
        recibioBusy = true;
      },
    });

    const res = await consultarDisponibilidadCancha(crearEntrada(), repoDelete);
    assert.equal(recibioBusy, true);
    assert.deepEqual(res, {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    });

    // Tras completarse el ROLLBACK, db2 logra escribir y confirmar sin bloqueo
    const hEscrito = sembrarEfectoConocido(db2, { registroEfectoId: "reg-del-ok" });
    db2.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET miembros_universo_json = ?, miembros_inventario_json = ?
       WHERE clase_efecto = 'compromiso-confirmado'`,
    ).run(JSON.stringify([hEscrito]), JSON.stringify([hEscrito]));

    const resTrasEscritura = await consultarDisponibilidadCancha(
      crearEntrada(),
      new RepositorioOcupacionesSinteticasCanchaSql(db1),
    );
    assert.deepEqual(resTrasEscritura, {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });
  });

  // 3. Vía opcional con puertoBloquesExterno degrada siempre coherencia a no-acreditada (3 causas)
  await t.test("Vía opcional con puertoBloquesExterno conserva degradación obligatoria de coherencia", async (st) => {
    const rutaExt = join(
      tmpdir(),
      `urbanpulse-g7f13-ext-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`,
    );
    const dbLec = new DatabaseSync(rutaExt);
    const dbEsc = new DatabaseSync(rutaExt);
    st.after(() => {
      try { dbEsc.close(); } catch { /* ignore */ }
      try { dbLec.close(); } catch { /* ignore */ }
      limpiarArchivosSqliteTemp(rutaExt);
    });

    prepararEsquemaCompleto(dbLec);
    sembrarBaseCanchaAcreditada(dbLec);
    sembrarCincoCoberturasVaciasAcreditadas(dbLec);
    sembrarContenedorConocido(dbLec);

    // (a) cobertura-de-revisiones-insuficiente
    const repoCoinc = new RepositorioOcupacionesSinteticasCanchaSql(dbLec, {
      puertoBloquesExterno: new RepositorioBloquesConfiguradosCanchaSql(dbLec),
    });
    const crudoCoinc = await repoCoinc.obtener(crearEntrada());
    assert.equal(crudoCoinc.tipo, "obtenida");
    assert.deepEqual(crudoCoinc.paquete.coherencia, {
      estado: "no-acreditada",
      causa: "cobertura-de-revisiones-insuficiente",
    });
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoCoinc), {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    });

    // (b) revisiones-incompatibles
    const repoDisc = new RepositorioOcupacionesSinteticasCanchaSql(dbLec, {
      puertoBloquesExterno: {
        async leer() {
          return {
            tipo: "recurso-leido",
            recursoId: "cancha-1",
            modalidad: "cancha",
            revisiones: [{ revision: "r-externa-distinta", fecha: FECHA, bloques: [] }],
          };
        },
      },
    });
    const crudoDisc = await repoDisc.obtener(crearEntrada());
    assert.equal(crudoDisc.tipo, "obtenida");
    assert.deepEqual(crudoDisc.paquete.coherencia, {
      estado: "no-acreditada",
      causa: "revisiones-incompatibles",
    });

    // (c) cambio-detectado cuando otra conexión modifica data_version durante la lectura externa
    const repoCambio = new RepositorioOcupacionesSinteticasCanchaSql(dbLec, {
      puertoBloquesExterno: {
        async leer(c) {
          const res = await new RepositorioBloquesConfiguradosCanchaSql(dbLec).leer(c);
          dbEsc
            .prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-2', ?, 'r-ext-1')")
            .run(FECHA_ISO);
          return res;
        },
      },
    });
    const crudoCambio = await repoCambio.obtener(crearEntrada());
    assert.equal(crudoCambio.tipo, "obtenida");
    assert.deepEqual(crudoCambio.paquete.coherencia, {
      estado: "no-acreditada",
      causa: "cambio-detectado",
    });
  });

  // 4. Escenario 3 (a), (b) y (c): fallos en BEGIN DEFERRED, lectura intermedia y ROLLBACK
  await t.test("Escenario 3 (a): fallo en BEGIN DEFERRED preserva transacción ajena sin ejecutar ROLLBACK", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);

    db.exec("CREATE TABLE transaccion_ajena (id TEXT PRIMARY KEY)");
    db.exec("BEGIN");
    db.exec("INSERT INTO transaccion_ajena VALUES ('fila-ajena-1')");

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    // La transacción ajena sigue activa y puede confirmarse íntegra
    db.exec("COMMIT");
    const filas = db.prepare("SELECT id FROM transaccion_ajena").all() as { id: string }[];
    assert.equal(filas.length, 1);
    assert.equal(filas[0].id, "fila-ajena-1");
  });

  await t.test("Escenario 3 (b): error de lectura intermedia tras fijar instantánea libera bloqueo y devuelve lectura-fallida", async (st) => {
    const rutaErr = join(
      tmpdir(),
      `urbanpulse-g7f13-miderr-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`,
    );
    const db1 = new DatabaseSync(rutaErr);
    const db2 = new DatabaseSync(rutaErr);
    st.after(() => {
      try { db2.close(); } catch { /* ignore */ }
      try { db1.close(); } catch { /* ignore */ }
      limpiarArchivosSqliteTemp(rutaErr);
    });

    db1.exec("PRAGMA journal_mode = DELETE");
    db2.exec("PRAGMA busy_timeout = 0");
    prepararEsquemaCompleto(db1);
    sembrarBaseCanchaAcreditada(db1);
    db1.exec("DROP TABLE demo_efectos_ocupacion_sinteticas_cancha");

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db1);
    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    // El bloqueo SHARED fue liberado en finally mediante ROLLBACK
    db2.exec("BEGIN IMMEDIATE");
    db2.exec("ROLLBACK");
  });

  await t.test("Escenario 3 (c): fallo de ROLLBACK tras lecturas exitosas impide emitir evidencia acreditada o degradada y devuelve lectura-fallida", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    sembrarCincoCoberturasVaciasAcreditadas(db);
    sembrarContenedorConocido(db);

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db, {
      antesDeRollback: () => {
        // Cierra prematuramente la transacción para que el ROLLBACK final falle en SQLite real
        db.exec("ROLLBACK");
      },
    });

    const obt = await repo.obtener(crearEntrada());
    assert.deepEqual(obt, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    const res = await consultarDisponibilidadCancha(crearEntrada(), repo);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });
  });

  await t.test("Escenario 3 (c.2 — F-05): fallo directo de ROLLBACK inyectado mediante Proxy sin gancho antesDeRollback devuelve lectura-fallida", async (st) => {
    const dbReal = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(dbReal);
    sembrarCincoCoberturasVaciasAcreditadas(dbReal);
    sembrarContenedorConocido(dbReal);

    const dbProxy = new Proxy(dbReal, {
      get(target, prop) {
        if (prop === "exec") {
          return (sql: string) => {
            if (sql.trim().toUpperCase() === "ROLLBACK") {
              try {
                target.exec("ROLLBACK");
              } catch {
                // Limpieza de la conexión real en la prueba antes de simular el error de ROLLBACK
              }
              throw new Error("Fallo simulado directo en ROLLBACK vía Proxy");
            }
            return target.exec(sql);
          };
        }
        const valor = Reflect.get(target, prop, target);
        return typeof valor === "function" ? valor.bind(target) : valor;
      },
    });

    const repoProxy = new RepositorioOcupacionesSinteticasCanchaSql(dbProxy);
    assert.deepEqual(await repoProxy.obtener(crearEntrada()), {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoProxy), {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });
    assert.equal(dbReal.isTransaction, false);
  });
});

test("Remediación F-01, F-02 y F-03: regresiones dirigidas de auditoría independiente", async (t) => {
  await t.test("F-01: contenedor exterior con ámbito extendido a D+1 sobre inventario y vigencia diurnos válidos sustenta uso-incompatible y bloque-no-configurado, manteniendo bloqueo ante vigencia insuficiente real", async (st) => {
    const db = crearBaseMemoria(st);
    sembrarBaseCanchaAcreditada(db);
    const hEf = sembrarEfectoConocido(db, {
      registroEfectoId: "reg-f01",
      ambitoFechaInicioIso: FECHA_ISO,
      ambitoInicioMinuto: 0,
      ambitoFechaFinIso: FECHA_ISO,
      ambitoFinMinuto: 1439,
      vigenciaFechaInicioIso: FECHA_ISO,
      vigenciaInicioMinuto: 0,
      vigenciaFechaFinIso: FECHA_ISO,
      vigenciaFinMinuto: 1439,
    });
    for (const clase of CINCO_CLASES_EFECTO) {
      const miembros = clase === "compromiso-confirmado" ? [hEf] : [];
      sembrarCoberturaClase(db, clase, {
        estadoCobertura: "completa",
        miembrosUniversoJson: JSON.stringify(miembros),
        miembrosInventarioJson: JSON.stringify(miembros),
        ambitoInicioMinuto: 0,
        ambitoFechaFinIso: FECHA_ISO,
        ambitoFinMinuto: 1439,
        vigenciaFechaInicioIso: FECHA_ISO,
        vigenciaInicioMinuto: 0,
        vigenciaFechaFinIso: FECHA_ISO,
        vigenciaFinMinuto: 1439,
      });
    }
    sembrarContenedorConocido(db, {
      ambitoInicioMinuto: 0,
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 180,
    });

    const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);

    // (a) Bloque existente 09:00–10:00 con efecto incompatible -> impedido (uso-incompatible)
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
      tipo: "impedido",
      motivo: "uso-incompatible",
    });

    // (b) Bloque ausente acreditado 11:00–12:00 -> impedido (bloque-no-configurado)
    const entradaAusente = crearEntrada({
      bloqueId: "b-ausente-f01",
      inicio: { fecha: FECHA, hora: { hora: 11, minuto: 0 } },
      fin: { fecha: FECHA, hora: { hora: 12, minuto: 0 } },
    });
    assert.deepEqual(await consultarDisponibilidadCancha(entradaAusente, repo), {
      tipo: "impedido",
      motivo: "bloque-no-configurado",
    });

    // (c) Control negativo: vigencia realmente insuficiente (no cubre el inventario ni la selección) sigue bloqueando
    db.prepare(
      `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
       SET vigencia_fecha_fin = ?, vigencia_fin_minuto = 570
       WHERE clase_efecto = 'compromiso-confirmado'`,
    ).run(FECHA_ISO);

    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
    assert.deepEqual(await consultarDisponibilidadCancha(entradaAusente, repo), {
      tipo: "no-determinable",
      motivos: ["configuracion-desconocida"],
    });
  });

  await t.test("F-02: referencias conflictivas de contenedores contradictoria validan colisiones e IDs/prefijos reservados incluso con múltiples contenedores o coberturas duplicadas, preservando contradicción semántica válida", async (st) => {
    // (1) Dos contenedores y referencia conflictiva que colisiona con un ID interno
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db, { contenedorId: "cont-f02-1" });
      db.prepare(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-f02-2', 'cancha-1', ?, 'contradictoria',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["ref:corte:mecanismo:corte-1"]'
        )`,
      ).run(FECHA_ISO);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    }

    // (2) Cobertura duplicada y contenedor contradictorio con referencia reservada
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarCoberturaClase(db, "compromiso-confirmado", {
        coberturaId: "cob-dup-f02",
        inventarioId: "inv-dup-f02",
        universoId: "univ-dup-f02",
      });
      db.prepare(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-f02-res', 'cancha-1', ?, 'contradictoria',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["ev:ocupaciones:reservada:externa"]'
        )`,
      ).run(FECHA_ISO);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    }

    // (3) Contenedor contradictorio único con referencia válida sin colisión estructural
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      db.prepare(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-f02-val', 'cancha-1', ?, 'contradictoria',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["conflicto:externo:valido-1"]'
        )`,
      ).run(FECHA_ISO);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    }

    // (4) Duplicados semánticos sin corrupción estructural (2 contenedores y cobertura duplicada con referencia válida)
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db, { contenedorId: "cont-f02-dup-a" });
      db.prepare(
        `INSERT INTO demo_contenedor_ocupaciones_sinteticas_cancha VALUES (
          'cont-f02-dup-b', 'cancha-1', ?, 'contradictoria',
          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["conflicto:externo:valido-2"]'
        )`,
      ).run(FECHA_ISO);
      const repo = new RepositorioOcupacionesSinteticasCanchaSql(db);
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });

      sembrarCoberturaClase(db, "tiempo-operativo", {
        coberturaId: "cob-dup-f02-sem",
        inventarioId: "inv-dup-f02-sem",
        universoId: "univ-dup-f02-sem",
      });
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    }
  });

  await t.test("F-03: vía con puertoBloquesExterno ejecuta validarInstantaneaEstructuralmente antes de degradar y preserva degradación semántica válida", async (st) => {
    // (1) Colisión de hecho_id entre G7-F12 y G7-F13
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      sembrarEfectoConocido(db, {
        registroEfectoId: "reg-f03-col",
        hechoId: "hecho-id-cancha-1",
      });
      const repoExt = new RepositorioOcupacionesSinteticasCanchaSql(db, {
        puertoBloquesExterno: new RepositorioBloquesConfiguradosCanchaSql(db),
      });
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExt), {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    }

    // (2) Referencia foránea huérfana con PRAGMA foreign_keys = OFF
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      db.exec("PRAGMA foreign_keys = OFF");
      db.prepare(
        "UPDATE demo_contenedor_ocupaciones_sinteticas_cancha SET concesion_id = 'conc-huerfana-f03'",
      ).run();
      const repoExt = new RepositorioOcupacionesSinteticasCanchaSql(db, {
        puertoBloquesExterno: new RepositorioBloquesConfiguradosCanchaSql(db),
      });
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExt), {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    }

    // (3) Corrupción JSON detectable por el validador estructural
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      db.prepare(
        `UPDATE demo_coberturas_ocupacion_sinteticas_cancha
         SET miembros_inventario_json = '[""]'
         WHERE clase_efecto = 'compromiso-confirmado'`,
      ).run();
      const repoExt = new RepositorioOcupacionesSinteticasCanchaSql(db, {
        puertoBloquesExterno: new RepositorioBloquesConfiguradosCanchaSql(db),
      });
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExt), {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    }

    // (4) Caso válido de degradación semántica por diferencia entre lecturas
    {
      const db = crearBaseMemoria(st);
      sembrarBaseCanchaAcreditada(db);
      sembrarCincoCoberturasVaciasAcreditadas(db);
      sembrarContenedorConocido(db);
      const repoExt = new RepositorioOcupacionesSinteticasCanchaSql(db, {
        puertoBloquesExterno: {
          async leer() {
            return {
              tipo: "recurso-leido",
              recursoId: "cancha-1",
              modalidad: "cancha",
              revisiones: [{ revision: "r-externa-f03", fecha: FECHA, bloques: [] }],
            };
          },
        },
      });
      const crudo = await repoExt.obtener(crearEntrada());
      assert.equal(crudo.tipo, "obtenida");
      assert.deepEqual(crudo.paquete.espacial, {
        estado: "desconocida",
        causa: "no-inicializada",
      });
      assert.deepEqual(crudo.paquete.coherencia, {
        estado: "no-acreditada",
        causa: "revisiones-incompatibles",
      });
      assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExt), {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    }
  });
});
