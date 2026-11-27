import assert from "node:assert/strict";
import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { consultarDisponibilidadCancha } from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.js";
import type { EntradaEvaluacionCancha } from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import type { FechaCivil, HoraCivil } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";
import {
  DDL_BLOQUES_CONFIGURADOS_CANCHA,
  RepositorioBloquesConfiguradosCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import {
  DDL_ACREDITACION_SINTETICA_CANCHA_DEMO,
  RepositorioEvidenciasSinteticasCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";

const FECHA_ISO = "2028-02-29";
const FECHA_SIG_ISO = "2028-03-01";
const FECHA: FechaCivil = { anio: 2028, mes: 2, dia: 29 };
const FECHA_SIG: FechaCivil = { anio: 2028, mes: 3, dia: 1 };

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
  t.after(() => db.close());
  prepararEsquemaCompleto(db);
  return db;
}

function sembrarCorteActivo(
  db: DatabaseSync,
  versiones: readonly [string, string][] = [
    ["fuente-control", "vc1"],
    ["fuente-identidad", "vi1"],
    ["fuente-config", "r1"],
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
  opciones: {
    concesionId?: string;
    concesionRecursoId?: string;
    emisorConcesion?: string;
    fuenteConcesion?: string;
    revisionConcesion?: string;
    estadoConcesion?: "habilitada" | "retirada";
    hechoId?: string;
    fuenteHecho?: string;
    revisionHecho?: string;
    emisorHecho?: string;
    vigenciaEstado?: "vigente" | "retirado";
    vigenciaFinIso?: string;
    vigenciaFinMinuto?: number;
  } = {},
): void {
  const concesionId = opciones.concesionId ?? `conc-id-${recursoId}`;
  db.prepare(
    `INSERT OR IGNORE INTO demo_concesiones_sinteticas_cancha VALUES (
      ?, ?, ?, ?, ?, 1, 0, 0, '2028-02-01', 0, '2028-03-31', 1439, ?
    )`,
  ).run(
    concesionId,
    opciones.emisorConcesion ?? "emisor-demo",
    opciones.fuenteConcesion ?? "fuente-identidad",
    opciones.revisionConcesion ?? "vi1",
    opciones.concesionRecursoId ?? recursoId,
    opciones.estadoConcesion ?? "habilitada",
  );

  db.prepare(
    `INSERT INTO demo_testigos_identidad_sinteticos VALUES (
      ?, ?, ?, ?, ?, ?, ?, '2028-02-01', 0, ?, ?
    )`,
  ).run(
    recursoId,
    opciones.hechoId ?? `hecho-id-${recursoId}`,
    opciones.fuenteHecho ?? "fuente-identidad",
    opciones.revisionHecho ?? "vi1",
    opciones.emisorHecho ?? "emisor-demo",
    concesionId,
    opciones.vigenciaEstado ?? "vigente",
    opciones.vigenciaFinIso ?? "2028-03-31",
    opciones.vigenciaFinMinuto ?? 1439,
  );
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
    concesionRecursoId?: string;
    fuenteTestigo?: string;
    fuenteConcesion?: string;
    revisionConcesion?: string;
    ambitoFechaFinIso?: string;
    ambitoFinMinuto?: number;
    vigenciaEstado?: "vigente" | "retirado";
    vigenciaFechaFinIso?: string;
    vigenciaFinMinuto?: number;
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

  const concesionId = `conc-cfg-${recursoId}-${revision}`;
  db.prepare(
    `INSERT INTO demo_concesiones_sinteticas_cancha VALUES (
      ?, 'emisor-cfg', ?, ?, ?, 0, 1, ?, ?, 0, '2028-03-31', 1439, ?
    )`,
  ).run(
    concesionId,
    opciones.fuenteConcesion ?? "fuente-config",
    opciones.revisionConcesion ?? revision,
    opciones.concesionRecursoId ?? recursoId,
    opciones.habilitaInventario ?? 1,
    fechaIso,
    opciones.estadoConcesion ?? "habilitada",
  );

  db.prepare(
    `INSERT INTO demo_testigos_configuracion_sinteticos VALUES (
      ?, ?, ?, ?, ?, 'emisor-cfg', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?
    )`,
  ).run(
    recursoId,
    fechaIso,
    revision,
    `hecho-cfg-${recursoId}-${revision}`,
    opciones.fuenteTestigo ?? "fuente-config",
    concesionId,
    cobertura,
    cobertura === "completa" ? `inv-cfg-${recursoId}-${revision}` : null,
    cobertura === "completa" ? `univ-cfg-${recursoId}-${revision}` : null,
    opciones.ambitoFechaFinIso ?? fechaIso,
    opciones.ambitoFinMinuto ?? 1439,
    opciones.vigenciaEstado ?? "vigente",
    fechaIso,
    opciones.vigenciaFechaFinIso ?? "2028-03-02",
    opciones.vigenciaFinMinuto ?? 1439,
  );
}

test("2.1 DDL sintético impone claves foráneas ON DELETE RESTRICT, corte activo único y CHECK de cobertura", (t) => {
  const db = crearBaseMemoria(t);
  sembrarCorteActivo(db);
  sembrarIdentidadAcreditada(db);
  sembrarConfiguracionAcreditada(db);

  // Segundo corte activo prohibido; múltiples cortes inactivos permitidos
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('corte-2', 'conj-2', 'vis-2', 'fc', 'v1', 1)",
      ),
    /UNIQUE/,
  );
  db.exec(
    "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('corte-ret-1', 'conj-2', 'vis-2', 'fc', 'v1', 0)",
  );
  db.exec(
    "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('corte-ret-2', 'conj-3', 'vis-3', 'fc', 'v1', 0)",
  );

  // FKs de creación contra PKs existentes
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_versiones_corte_sintetico_cancha VALUES ('corte-inexistente', 'f1', 'v1')",
      ),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_concesiones_sinteticas_cancha VALUES ('conc-x', 'em', 'f', 'v', 'rec-inexistente', 1, 0, 0, '2028-02-01', 0, '2028-02-02', 60, 'habilitada')",
      ),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_testigos_identidad_sinteticos VALUES ('cancha-2', 'h-x', 'f', 'v', 'em', 'conc-inexistente', 'vigente', '2028-02-01', 0, '2028-02-02', 60)",
      ),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_testigos_configuracion_sinteticos VALUES ('cancha-1', '2028-02-29', 'rev-inexistente', 'h-cfg-x', 'f', 'em', 'conc-id-cancha-1', 'parcial', NULL, NULL, '2028-02-29', 1439, 'vigente', '2028-02-29', 0, '2028-02-29', 1439)",
      ),
    /FOREIGN KEY/,
  );

  // CHECK de cobertura completa vs parcial
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-2', '2028-02-29', 'r1')").run();
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_testigos_configuracion_sinteticos VALUES ('cancha-2', '2028-02-29', 'r1', 'h-c2', 'fuente-config', 'em', 'conc-id-cancha-1', 'completa', NULL, 'u-c2', '2028-02-29', 1439, 'vigente', '2028-02-29', 0, '2028-02-29', 1439)",
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO demo_testigos_configuracion_sinteticos VALUES ('cancha-2', '2028-02-29', 'r1', 'h-c2', 'fuente-config', 'em', 'conc-id-cancha-1', 'parcial', 'inv-no-nulo', NULL, '2028-02-29', 1439, 'vigente', '2028-02-29', 0, '2028-02-29', 1439)",
      ),
    /CHECK/,
  );

  // ON DELETE RESTRICT en recursos, configuraciones, cortes y concesiones referenciados
  assert.throws(
    () => db.exec("DELETE FROM demo_cortes_sinteticos_cancha WHERE corte_id = 'corte-1'"),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "DELETE FROM demo_concesiones_sinteticas_cancha WHERE concesion_id = 'conc-id-cancha-1'",
      ),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "DELETE FROM demo_configuraciones_cancha WHERE recurso_id = 'cancha-1' AND fecha_inicio = '2028-02-29' AND revision = 'r1'",
      ),
    /FOREIGN KEY/,
  );
});

test("2.1 alcanza legítimamente Etapas 4, 6, 9 y 10 en G7-F9, incluido cruce de medianoche", async (t) => {
  const db = crearBaseMemoria(t);
  sembrarCorteActivo(db, [
    ["fuente-control", "vc1"],
    ["fuente-identidad", "vi1"],
    ["fuente-config", "r2"],
  ]);
  sembrarIdentidadAcreditada(db, "karaoke-1");
  sembrarIdentidadAcreditada(db, "salon-1");
  sembrarIdentidadAcreditada(db, "recreo-1");
  sembrarIdentidadAcreditada(db, "cancha-1");
  sembrarConfiguracionAcreditada(db, {
    recursoId: "cancha-1",
    revision: "r2",
    bloques: [
      { bloqueId: "b1", inicioMinuto: 540, finMinuto: 600 },
      { bloqueId: "b-noche", inicioMinuto: 1380, fechaFinIso: FECHA_SIG_ISO, finMinuto: 60 },
    ],
    ambitoFechaFinIso: FECHA_SIG_ISO,
    ambitoFinMinuto: 120,
    vigenciaFechaFinIso: FECHA_SIG_ISO,
    vigenciaFinMinuto: 120,
  });

  const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);

  // Etapa 4: fuera-de-alcance para karaoke, salón y recreo acreditados
  for (const id of ["karaoke-1", "salon-1", "recreo-1"]) {
    const res = await consultarDisponibilidadCancha(
      crearEntrada({ recursoId: id, revisionSeleccionada: "r2" }),
      repo,
    );
    assert.deepEqual(res, {
      tipo: "fuera-de-alcance",
      motivo: "modalidad-no-incluida",
    });
  }

  // Etapa 6: seleccion-desactualizada (solicita r1 frente a r2 acreditada)
  const desactualizada = await consultarDisponibilidadCancha(
    crearEntrada({ revisionSeleccionada: "r1" }),
    repo,
  );
  assert.deepEqual(desactualizada, {
    tipo: "no-determinable",
    motivos: ["seleccion-desactualizada"],
  });

  // Etapa 9: seleccion-no-corresponde-al-bloque (b1 existe 09:00-10:00, solicita 09:00-10:30)
  const extremosDistintos = await consultarDisponibilidadCancha(
    crearEntrada({
      revisionSeleccionada: "r2",
      fin: { fecha: FECHA, hora: { hora: 10, minuto: 30 } },
    }),
    repo,
  );
  assert.deepEqual(extremosDistintos, {
    tipo: "entrada-invalida",
    causas: ["seleccion-no-corresponde-al-bloque"],
  });

  // Etapa 10: cobertura-de-ocupaciones-insuficiente (b1 exacto)
  const coincidente = await consultarDisponibilidadCancha(
    crearEntrada({ revisionSeleccionada: "r2" }),
    repo,
  );
  assert.deepEqual(coincidente, {
    tipo: "no-determinable",
    motivos: ["cobertura-de-ocupaciones-insuficiente"],
  });

  // Cruce de medianoche (23:00 a 01:00 del día siguiente): Etapa 9 y Etapa 10
  const medianocheExtremosDistintos = await consultarDisponibilidadCancha(
    crearEntrada({
      bloqueId: "b-noche",
      revisionSeleccionada: "r2",
      inicio: { fecha: FECHA, hora: { hora: 23, minuto: 0 } },
      fin: { fecha: FECHA_SIG, hora: { hora: 0, minuto: 30 } },
    }),
    repo,
  );
  assert.deepEqual(medianocheExtremosDistintos, {
    tipo: "entrada-invalida",
    causas: ["seleccion-no-corresponde-al-bloque"],
  });

  const medianocheExacta = await consultarDisponibilidadCancha(
    crearEntrada({
      bloqueId: "b-noche",
      revisionSeleccionada: "r2",
      inicio: { fecha: FECHA, hora: { hora: 23, minuto: 0 } },
      fin: { fecha: FECHA_SIG, hora: { hora: 1, minuto: 0 } },
    }),
    repo,
  );
  assert.deepEqual(medianocheExacta, {
    tipo: "no-determinable",
    motivos: ["cobertura-de-ocupaciones-insuficiente"],
  });
});

test("2.2 distingue estrictamente ausencia, revisión vacía sin respaldo, parcial (P2), completa válida y completa sin permiso de inventario", async (t) => {
  // (a) 0 revisiones
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada({ revisionSeleccionada: "otra" }));
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.configuracion, { estado: "desconocida", causa: "ausente" });
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "otra" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }

  // (b) 1 revisión vacía sin testigo
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    db.prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-1', ?, 'r1')").run(FECHA_ISO);
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada({ revisionSeleccionada: "otra" }));
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.configuracion, {
      estado: "desconocida",
      causa: "sin-acreditacion",
    });
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "otra" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }

  // (c) 1 revisión vacía con testigo cobertura_bloques = 'parcial' (P2: Etapa 6 vs Etapa 8)
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    sembrarConfiguracionAcreditada(db, {
      bloques: [],
      cobertura: "parcial",
      habilitaInventario: 0,
    });
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada({ revisionSeleccionada: "r1" }));
    assert.equal(obt.tipo, "obtenida");
    assert.equal(obt.paquete.configuracion.estado, "conocida");
    assert.equal(obt.paquete.configuracion.contenido.cobertura.estado, "parcial");

    // Si revisionSeleccionada difiere -> Etapa 6 seleccion-desactualizada
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "otra" }), repo),
      { tipo: "no-determinable", motivos: ["seleccion-desactualizada"] },
    );
    // Si revisionSeleccionada coincide -> Etapa 8 configuracion-desconocida
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "r1" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }

  // (c2) 1 revisión vacía con cobertura_bloques = 'completa' válida -> Etapa 8 configuracion-desconocida (ocupaciones no inicializada)
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    sembrarConfiguracionAcreditada(db, {
      bloques: [],
      cobertura: "completa",
      habilitaInventario: 1,
    });
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "r1" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }

  // (d) cobertura_bloques = 'completa' con habilita_inventario_bloques = 0 (incluso con bloque b1 presente)
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    sembrarConfiguracionAcreditada(db, {
      bloques: [{ bloqueId: "b1", inicioMinuto: 540, finMinuto: 600 }],
      cobertura: "completa",
      habilitaInventario: 0,
    });
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada({ revisionSeleccionada: "r1" }));
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.configuracion, {
      estado: "desconocida",
      causa: "sin-acreditacion",
    });
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "otra" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ revisionSeleccionada: "r1" }), repo),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }
});

test("2.2 preserva contradicción ante múltiples revisiones, cortes inválidos/retirados, concesiones ajenas/retiradas, desfases de corte y vigencias inválidas", async (t) => {
  // Múltiples revisiones con testigo completo en r1 -> no selecciona r1
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db);
    sembrarConfiguracionAcreditada(db, { revision: "r1" });
    db.prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-1', ?, 'r2')").run(FECHA_ISO);
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada());
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.configuracion, {
      estado: "contradictoria",
      referencias: ["r1", "r2"],
    });
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    });
  }

  // Recurso inexistente y recurso sin testigo de identidad
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ recursoId: "no-existe" }), repo),
      { tipo: "no-determinable", motivos: ["recurso-sin-acreditar"] },
    );
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ recursoId: "cancha-1" }), repo),
      { tipo: "no-determinable", motivos: ["recurso-sin-acreditar"] },
    );
  }

  // Corte ausente, corte retirado (activo = 0), corte sin fuente_control_id y corte con revision_control distinta
  for (const variante of ["ausente", "retirado", "sin-control", "control-incompatible"] as const) {
    const db = crearBaseMemoria(t);
    sembrarIdentidadAcreditada(db);
    sembrarConfiguracionAcreditada(db);
    if (variante === "retirado") {
      db.exec(
        "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('c1', 'conj-1', 'vis-1', 'fuente-control', 'vc1', 0)",
      );
    } else if (variante === "sin-control") {
      db.exec(
        "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('c1', 'conj-1', 'vis-1', 'fuente-control', 'vc1', 1)",
      );
      db.exec(
        "INSERT INTO demo_versiones_corte_sintetico_cancha VALUES ('c1', 'fuente-identidad', 'vi1')",
      );
    } else if (variante === "control-incompatible") {
      db.exec(
        "INSERT INTO demo_cortes_sinteticos_cancha VALUES ('c1', 'conj-1', 'vis-1', 'fuente-control', 'vc1', 1)",
      );
      db.exec(
        "INSERT INTO demo_versiones_corte_sintetico_cancha VALUES ('c1', 'fuente-control', 'vc2')",
      );
    }
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    const obt = await repo.obtener(crearEntrada());
    assert.equal(obt.tipo, "obtenida");
    assert.deepEqual(obt.paquete.coherencia, {
      estado: "no-acreditada",
      causa:
        variante === "control-incompatible"
          ? "revisiones-incompatibles"
          : "cobertura-de-revisiones-insuficiente",
    });
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    });
  }

  // Testigo de identidad con concesión de otro recurso (cancha-2) y con concesión retirada
  for (const variante of ["otro-recurso", "retirada"] as const) {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db, "cancha-1", {
      concesionRecursoId: variante === "otro-recurso" ? "cancha-2" : "cancha-1",
      estadoConcesion: variante === "retirada" ? "retirada" : "habilitada",
    });
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);
    assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repo), {
      tipo: "no-determinable",
      motivos: ["recurso-sin-acreditar"],
    });
  }

  // Testigo de configuración con concesión de otro recurso y fuera del corte
  {
    const dbOtroRec = crearBaseMemoria(t);
    sembrarCorteActivo(dbOtroRec);
    sembrarIdentidadAcreditada(dbOtroRec);
    sembrarConfiguracionAcreditada(dbOtroRec, { concesionRecursoId: "cancha-2" });
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(dbOtroRec),
      ),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );

    const dbFueraCorte = crearBaseMemoria(t);
    sembrarCorteActivo(dbFueraCorte, [
      ["fuente-control", "vc1"],
      ["fuente-identidad", "vi1"],
      ["fuente-config", "r-antigua"],
    ]);
    sembrarIdentidadAcreditada(dbFueraCorte);
    sembrarConfiguracionAcreditada(dbFueraCorte, { revision: "r1" });
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(dbFueraCorte),
      ),
      { tipo: "no-determinable", motivos: ["vision-no-coherente"] },
    );
  }

  // Vigencia retirada y ámbito/vigencia insuficientes ante cruce de medianoche
  {
    const dbRet = crearBaseMemoria(t);
    sembrarCorteActivo(dbRet);
    sembrarIdentidadAcreditada(dbRet);
    sembrarConfiguracionAcreditada(dbRet, { vigenciaEstado: "retirado" });
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(dbRet),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );

    const dbAmbitoCorto = crearBaseMemoria(t);
    sembrarCorteActivo(dbAmbitoCorto);
    sembrarIdentidadAcreditada(dbAmbitoCorto);
    sembrarConfiguracionAcreditada(dbAmbitoCorto, {
      bloques: [{ bloqueId: "b-noche", inicioMinuto: 1380, fechaFinIso: FECHA_SIG_ISO, finMinuto: 60 }],
      ambitoFechaFinIso: FECHA_ISO,
      ambitoFinMinuto: 1439,
      vigenciaFechaFinIso: FECHA_SIG_ISO,
      vigenciaFinMinuto: 120,
    });
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada({
          bloqueId: "b-noche",
          inicio: { fecha: FECHA, hora: { hora: 23, minuto: 0 } },
          fin: { fecha: FECHA_SIG, hora: { hora: 1, minuto: 0 } },
        }),
        new RepositorioEvidenciasSinteticasCanchaSql(dbAmbitoCorto),
      ),
      { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] },
    );

    const dbVigenciaCorta = crearBaseMemoria(t);
    sembrarCorteActivo(dbVigenciaCorta);
    sembrarIdentidadAcreditada(dbVigenciaCorta);
    sembrarConfiguracionAcreditada(dbVigenciaCorta, {
      bloques: [{ bloqueId: "b-noche", inicioMinuto: 1380, fechaFinIso: FECHA_SIG_ISO, finMinuto: 60 }],
      ambitoFechaFinIso: FECHA_SIG_ISO,
      ambitoFinMinuto: 120,
      vigenciaFechaFinIso: FECHA_ISO,
      vigenciaFinMinuto: 1439,
    });
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada({
          bloqueId: "b-noche",
          inicio: { fecha: FECHA, hora: { hora: 23, minuto: 0 } },
          fin: { fecha: FECHA_SIG, hora: { hora: 1, minuto: 0 } },
        }),
        new RepositorioEvidenciasSinteticasCanchaSql(dbVigenciaCorta),
      ),
      { tipo: "no-determinable", motivos: ["configuracion-desconocida"] },
    );
  }
});

test("2.2 rechaza como fallo-tecnico referencias huérfanas con foreign_keys OFF, colisión de hecho_id, fechas no gregorianas y modalidad no mapeable", async (t) => {
  // Referencia huérfana de concesión inyectada con foreign_keys = OFF
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec(
      "INSERT INTO demo_testigos_identidad_sinteticos VALUES ('cancha-1', 'h-1', 'fuente-identidad', 'vi1', 'em', 'conc-fantasma', 'vigente', '2028-02-01', 0, '2028-03-31', 1439)",
    );
    db.exec("PRAGMA foreign_keys = ON;");
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(db),
      ),
      { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
    );
  }

  // Colisión cruzada de hecho_id entre testigo de identidad y testigo de configuración
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db, "cancha-1", { hechoId: "hecho-cfg-cancha-1-r1" });
    sembrarConfiguracionAcreditada(db);
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(db),
      ),
      { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
    );
  }

  // Fecha no gregoriana (2025-02-29 supera GLOB pero es calendario inválido)
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    db.exec(
      "INSERT INTO demo_concesiones_sinteticas_cancha VALUES ('conc-bad', 'em', 'fuente-identidad', 'vi1', 'cancha-1', 1, 0, 0, '2025-02-29', 0, '2028-03-31', 1439, 'habilitada')",
    );
    db.exec(
      "INSERT INTO demo_testigos_identidad_sinteticos VALUES ('cancha-1', 'h-bad', 'fuente-identidad', 'vi1', 'em', 'conc-bad', 'vigente', '2028-02-01', 0, '2028-03-31', 1439)",
    );
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada(),
        new RepositorioEvidenciasSinteticasCanchaSql(db),
      ),
      { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
    );
  }

  // Modalidad no reconocida acompañada de testigo de identidad
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    db.exec(
      "INSERT INTO demo_recursos_establecimiento (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo) VALUES ('piscina-1', 'est-1', 'Piscina', 'piscina_olimpica', 1)",
    );
    sembrarIdentidadAcreditada(db, "piscina-1");
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada({ recursoId: "piscina-1" }),
        new RepositorioEvidenciasSinteticasCanchaSql(db),
      ),
      { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
    );
  }
});

test("2.3 aísla la instantánea en WAL y bloquea escrituras en DELETE con dos conexiones reales, degrada siempre la vía externa (P1) y no escribe en SQLite", async (t) => {
  const sufijo = `${process.pid}-${Date.now()}`;
  const rutaWal = join(tmpdir(), `up-g7f12-wal-${sufijo}.db`);
  const rutaDel = join(tmpdir(), `up-g7f12-del-${sufijo}.db`);
  t.after(() => {
    for (const base of [rutaWal, rutaDel]) {
      for (const ext of ["", "-wal", "-shm", "-journal"]) {
        try {
          unlinkSync(base + ext);
        } catch {
          // archivo ya ausente
        }
      }
    }
  });

  // 1. Aislamiento de instantánea real en modo WAL ante COMMIT concurrente de segunda conexión
  const walLectora = new DatabaseSync(rutaWal);
  const walEscritora = new DatabaseSync(rutaWal);
  t.after(() => {
    walLectora.close();
    walEscritora.close();
  });
  walLectora.exec("PRAGMA journal_mode = WAL;");
  prepararEsquemaCompleto(walLectora);
  sembrarCorteActivo(walLectora);
  sembrarIdentidadAcreditada(walLectora);
  sembrarConfiguracionAcreditada(walLectora, { revision: "r1" });

  let commitConcurrenteEjecutado = false;
  const repoWal = new RepositorioEvidenciasSinteticasCanchaSql(walLectora, {
    alFijarInstantanea: () => {
      // Con la instantánea de walLectora ya fijada en el primer SELECT, walEscritora
      // confirma una segunda revisión r2 en disco.
      walEscritora
        .prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-1', ?, 'r2')")
        .run(FECHA_ISO);
      commitConcurrenteEjecutado = true;
    },
  });

  const duranteWal = await consultarDisponibilidadCancha(crearEntrada(), repoWal);
  assert.equal(commitConcurrenteEjecutado, true);
  // La lectura abierta vio íntegramente la instantánea previa (solo r1), no la mezcla con r2
  assert.deepEqual(duranteWal, {
    tipo: "no-determinable",
    motivos: ["cobertura-de-ocupaciones-insuficiente"],
  });

  // Una nueva consulta posterior ya observa r1 + r2 confirmadas -> evidencia-contradictoria
  const despuesWal = await consultarDisponibilidadCancha(
    crearEntrada(),
    new RepositorioEvidenciasSinteticasCanchaSql(walLectora),
  );
  assert.deepEqual(despuesWal, {
    tipo: "no-determinable",
    motivos: ["evidencia-contradictoria"],
  });

  // 2. Modo DELETE: el bloqueo SHARED durante la instantánea rechaza escrituras externas con SQLITE_BUSY
  const delLectora = new DatabaseSync(rutaDel);
  const delEscritora = new DatabaseSync(rutaDel);
  t.after(() => {
    delLectora.close();
    delEscritora.close();
  });
  prepararEsquemaCompleto(delLectora);
  sembrarCorteActivo(delLectora);
  sembrarIdentidadAcreditada(delLectora);
  sembrarConfiguracionAcreditada(delLectora, { revision: "r1" });

  let codigoBloqueoObservado: number | undefined;
  const repoDelete = new RepositorioEvidenciasSinteticasCanchaSql(delLectora, {
    alFijarInstantanea: () => {
      try {
        delEscritora
          .prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-1', ?, 'r2')")
          .run(FECHA_ISO);
      } catch (err) {
        codigoBloqueoObservado = (err as { errcode?: number }).errcode;
      }
    },
  });

  const resDelete = await consultarDisponibilidadCancha(crearEntrada(), repoDelete);
  assert.equal(codigoBloqueoObservado, 5); // SQLITE_BUSY
  assert.deepEqual(resDelete, {
    tipo: "no-determinable",
    motivos: ["cobertura-de-ocupaciones-insuficiente"],
  });

  // 3. Vía opcional con puerto externo (P1): degradación obligatoria en las 3 variantes
  // (3a) cambio-detectado cuando otra conexión confirma durante la lectura externa
  let seqCambio = 0;
  const repoExtCambio = new RepositorioEvidenciasSinteticasCanchaSql(delLectora, {
    puertoBloquesExterno: {
      async leer(c) {
        const res = await new RepositorioBloquesConfiguradosCanchaSql(delLectora).leer(c);
        seqCambio += 1;
        delEscritora
          .prepare("INSERT INTO demo_configuraciones_cancha VALUES ('cancha-2', ?, ?)")
          .run(FECHA_ISO, `r-ext-${seqCambio}`);
        return res;
      },
    },
  });
  const obtExtCambio = await repoExtCambio.obtener(crearEntrada());
  assert.equal(obtExtCambio.tipo, "obtenida");
  assert.deepEqual(obtExtCambio.paquete.coherencia, {
    estado: "no-acreditada",
    causa: "cambio-detectado",
  });
  assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExtCambio), {
    tipo: "no-determinable",
    motivos: ["vision-no-coherente"],
  });

  // (3b) revisiones-incompatibles cuando el puerto externo discrepa de db sin cambio de data_version
  const repoExtDiscrepante = new RepositorioEvidenciasSinteticasCanchaSql(delLectora, {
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
  const obtExtDisc = await repoExtDiscrepante.obtener(crearEntrada());
  assert.equal(obtExtDisc.tipo, "obtenida");
  assert.deepEqual(obtExtDisc.paquete.coherencia, {
    estado: "no-acreditada",
    causa: "revisiones-incompatibles",
  });
  assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExtDiscrepante), {
    tipo: "no-determinable",
    motivos: ["vision-no-coherente"],
  });

  // (3c) cobertura-de-revisiones-insuficiente cuando coinciden y data_version no cambia (no acredita instantánea común)
  const repoExtCoincidente = new RepositorioEvidenciasSinteticasCanchaSql(delLectora, {
    puertoBloquesExterno: new RepositorioBloquesConfiguradosCanchaSql(delLectora),
  });
  const obtExtCoinc = await repoExtCoincidente.obtener(crearEntrada());
  assert.equal(obtExtCoinc.tipo, "obtenida");
  assert.deepEqual(obtExtCoinc.paquete.coherencia, {
    estado: "no-acreditada",
    causa: "cobertura-de-revisiones-insuficiente",
  });
  assert.deepEqual(await consultarDisponibilidadCancha(crearEntrada(), repoExtCoincidente), {
    tipo: "no-determinable",
    motivos: ["vision-no-coherente"],
  });

  // 4. Ausencia total de escrituras (query_only = ON y total_changes() constante)
  delLectora.exec("PRAGMA query_only = ON;");
  const cambiosAntes = (
    delLectora.prepare("SELECT total_changes() AS total_changes").get() as { total_changes: number }
  ).total_changes;
  const resSoloLectura = await consultarDisponibilidadCancha(
    crearEntrada(),
    new RepositorioEvidenciasSinteticasCanchaSql(delLectora),
  );
  const cambiosDespues = (
    delLectora.prepare("SELECT total_changes() AS total_changes").get() as { total_changes: number }
  ).total_changes;
  assert.equal(cambiosDespues, cambiosAntes);
  assert.deepEqual(resSoloLectura, {
    tipo: "no-determinable",
    motivos: ["cobertura-de-ocupaciones-insuficiente"],
  });
});

test("seguridad transaccional: preserva transacciones ajenas al fallar BEGIN, libera bloqueos ante error intermedio de lectura e impide devolver evidencia si ROLLBACK falla", async (t) => {
  const rutaTmp = join(tmpdir(), `up-g7f12-tx-${process.pid}-${Date.now()}.db`);
  t.after(() => {
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      try {
        unlinkSync(rutaTmp + ext);
      } catch {
        // archivo ya ausente
      }
    }
  });

  // 1. Si existe una transacción ajena abierta, BEGIN DEFERRED falla sin revertirla ni confirmarla
  {
    const db = crearBaseMemoria(t);
    const repo = new RepositorioEvidenciasSinteticasCanchaSql(db);

    db.exec("BEGIN");
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db, "karaoke-1");

    const falloDuranteTxAjena = await consultarDisponibilidadCancha(
      crearEntrada({ recursoId: "karaoke-1" }),
      repo,
    );
    assert.deepEqual(falloDuranteTxAjena, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    // La transacción ajena sigue activa e intacta; al confirmarla el llamador, la consulta posterior funciona
    db.exec("COMMIT");
    const trasCommitAjeno = await consultarDisponibilidadCancha(
      crearEntrada({ recursoId: "karaoke-1" }),
      repo,
    );
    assert.deepEqual(trasCommitAjeno, {
      tipo: "fuera-de-alcance",
      motivo: "modalidad-no-incluida",
    });
  }

  // 2. Ante fallo en mitad de la lectura (después de fijar la instantánea en el primer SELECT),
  // ROLLBACK libera el bloqueo SHARED y permite reutilizar la conexión y escribir desde otra
  {
    const conn1 = new DatabaseSync(rutaTmp);
    const conn2 = new DatabaseSync(rutaTmp);
    t.after(() => {
      conn1.close();
      conn2.close();
    });

    prepararEsquemaCompleto(conn1);
    sembrarCorteActivo(conn1);
    // Eliminamos la tabla de testigos de identidad para provocar error SQL después del primer SELECT
    conn1.exec("DROP TABLE demo_testigos_identidad_sinteticos;");

    const repoParcial = new RepositorioEvidenciasSinteticasCanchaSql(conn1);
    const falloLectura = await consultarDisponibilidadCancha(
      crearEntrada({ recursoId: "karaoke-1" }),
      repoParcial,
    );
    assert.deepEqual(falloLectura, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    // conn2 no queda bloqueada con SQLITE_BUSY; conn1 tampoco queda con transacción colgada
    conn2.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO);
    sembrarIdentidadAcreditada(conn2, "karaoke-1");

    const recuperada = await consultarDisponibilidadCancha(
      crearEntrada({ recursoId: "karaoke-1" }),
      repoParcial,
    );
    assert.deepEqual(recuperada, {
      tipo: "fuera-de-alcance",
      motivo: "modalidad-no-incluida",
    });
  }

  // 3. Si el cierre transaccional ROLLBACK falla tras lecturas exitosas (ruptura prematura
  // de la transacción o fallo directo en ROLLBACK), jamás devuelve evidencia acreditada
  {
    const db = crearBaseMemoria(t);
    sembrarCorteActivo(db);
    sembrarIdentidadAcreditada(db, "karaoke-1");

    // 3a. Ruptura prematura de la transacción antes del cierre final -> ROLLBACK final falla en SQLite real
    const repoTxRota = new RepositorioEvidenciasSinteticasCanchaSql(db, {
      alFijarInstantanea: () => {
        db.exec("ROLLBACK");
      },
    });
    const obtTxRota = await repoTxRota.obtener(crearEntrada({ recursoId: "karaoke-1" }));
    assert.deepEqual(obtTxRota, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });
    assert.deepEqual(
      await consultarDisponibilidadCancha(crearEntrada({ recursoId: "karaoke-1" }), repoTxRota),
      { tipo: "fallo-tecnico", causa: "lectura-fallida" },
    );

    // 3b. Fallo determinista directo al invocar ROLLBACK tras completar todos los SELECT
    const execOriginal = db.exec.bind(db);
    const dbConFalloRollback = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "exec") {
          return (sql: string) => {
            if (sql === "ROLLBACK") {
              try {
                execOriginal("ROLLBACK");
              } finally {
                throw new Error("fallo determinista de cierre ROLLBACK");
              }
            }
            return execOriginal(sql);
          };
        }
        const valor = Reflect.get(target, prop, receiver);
        return typeof valor === "function" ? valor.bind(target) : valor;
      },
    });

    const repoFalloRollback = new RepositorioEvidenciasSinteticasCanchaSql(dbConFalloRollback);
    const obtFalloRollback = await repoFalloRollback.obtener(
      crearEntrada({ recursoId: "karaoke-1" }),
    );
    assert.deepEqual(obtFalloRollback, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    // La conexión original permanece limpia y reutilizable
    assert.deepEqual(
      await consultarDisponibilidadCancha(
        crearEntrada({ recursoId: "karaoke-1" }),
        new RepositorioEvidenciasSinteticasCanchaSql(db),
      ),
      { tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida" },
    );
  }
});
