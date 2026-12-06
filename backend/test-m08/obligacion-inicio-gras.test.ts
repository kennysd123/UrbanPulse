import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  abrirBaseHttps,
  APLICACION_HTTPS,
  MIGRACION_CF01,
  MIGRACIONES_HTTPS_V4,
} from "../src/piloto/infraestructura/base-https.js";
import { ErrorFinanciero } from "../src/pagos/dominio/dinero.js";
import {
  crearObligacionInicioM08,
  type Bloque,
  type Canon,
  type CanonGrasV2,
  type Corte,
  type Escritura,
  type Evidencia,
  type InicioHttp,
  type Instantanea,
  type InstantaneaSellada,
  type LectorProvisionalM05,
  type LecturaTitularM02,
  type Oferta,
  type Titularidad,
} from "../src/pagos/aplicacion/obligacion-inicio-gras.js";
import {
  aplicarMigracionObligacionInicioM08,
  aplicarTramo3M08,
  aplicarTramo4M08,
} from "../src/pagos/infraestructura/migracion-obligacion-inicio.js";
import { RepositorioObligacionInicioSql } from "../src/pagos/infraestructura/repositorio-obligacion-inicio-sql.js";
import { baseTemporal } from "./fixture.js";

// Implementación modular de prueba alineada con canon-v2-referencia.md.
// En composición operativa, A4 inyecta una única implementación compartida de CanonGrasV2.
const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = <T>(items: readonly T[], by: (x: T) => string | number) =>
  [...items].sort((a, b) => cmp(by(a), by(b)));
const blocks = (items: readonly Bloque[]) =>
  [...items].sort((a, b) => cmp(a.inicioMs, b.inicioMs) || cmp(a.clave, b.clave));
const scopeEv = (items: readonly Evidencia[]) =>
  sorted(items, (e) => e.productor).map((e) => [
    e.productor,
    e.revision,
    e.huella,
    e.estado,
    e.desdeMs,
    e.hastaMs,
  ]);
const pricing = (a: Oferta["adelanto"]) => (a === null ? null : [a.tipo, a.valor]);
const revisions = (r: Oferta["revisiones"]) => [
  r.titular,
  r.politica,
  r.configuracion,
  r.espacio,
  r.malla,
];
const selection = (s: { bloques: readonly Bloque[] }) =>
  blocks(s.bloques).map((b) => [
    b.clave,
    b.inicioMs,
    b.finMs,
    b.revisionMalla,
    b.franja,
    b.tarifaCentimos,
  ]);

function encodeCanonV2(purpose: string, ...fields: unknown[]): Canon {
  const canonical = JSON.stringify([purpose, 2, ...fields]);
  return {
    bytes: Buffer.from(canonical, "utf8"),
    sha256: createHash("sha256").update(canonical, "utf8").digest("hex"),
  };
}

const canonV2Modular: CanonGrasV2 = {
  canonHttp: (e: InicioHttp) =>
    encodeCanonV2(
      "urbanpulse.gras.inicio.http",
      e.establecimientoId,
      e.recursoId,
      [...e.clavesDeBloque].sort(cmp),
      e.condicionesVersion,
      e.opcion ?? null,
    ),
  canonCondiciones: (c: Oferta) =>
    encodeCanonV2(
      "urbanpulse.gras.cf02.condiciones",
      c.establecimientoId,
      c.recursoId,
      c.propietarioId,
      revisions(c.revisiones),
      c.huellaComposicion,
      scopeEv(c.evidencias),
      [...c.unidades].sort(cmp),
      selection(c),
      "PEN",
      c.modalidad,
      pricing(c.adelanto),
      c.totalCentimos,
      c.adelantoCentimos,
    ),
  canonInstantanea: (s: Instantanea) =>
    encodeCanonV2(
      "urbanpulse.gras.inicio.instantanea",
      "M05",
      s.procesoId,
      s.clienteId,
      s.establecimientoId,
      s.recursoId,
      s.retencionId,
      s.propietarioId,
      revisions(s.revisiones),
      s.condicionesVersion,
      s.huellaComposicion,
      scopeEv(s.evidencias),
      selection(s),
      [...s.unidades].sort(cmp),
      s.inicioUsoMs,
      s.finUsoMs,
      s.adquiridaEnMs,
      s.venceEnMs,
      "PEN",
      s.modoPago,
      s.opcionEfectiva,
      s.totalCentimos,
      s.adelantoCentimos,
      s.requeridoCentimos,
    ),
  canonClaveInterna: ({ perfil, procesoId }) =>
    encodeCanonV2("urbanpulse.gras.m08.clave-interna", perfil, "M05", procesoId, "fijar_obligacion_inicio"),
  canonFijacion: ({ perfil, actorId, procesoId, claveInterna, huellaInstantanea }) =>
    encodeCanonV2(
      "urbanpulse.gras.m08.fijacion",
      perfil,
      actorId,
      "cliente",
      "fijar_obligacion_inicio",
      "M05",
      procesoId,
      claveInterna,
      huellaInstantanea,
    ),
};

// DDL mínimo de padres M05 y resultado M05 para aislar pruebas modulares de A3 (coordinador de ensayo).
const DDL_PADRES_M05_ENSAYO = `
CREATE TABLE IF NOT EXISTS m05_a_inicios_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  recurso_id TEXT NOT NULL REFERENCES recursos(id) ON DELETE RESTRICT,
  UNIQUE (proceso_id, cliente_id),
  UNIQUE (proceso_id, establecimiento_id)
) STRICT;

CREATE TABLE IF NOT EXISTS m05_a_retenciones_gras (
  retencion_id TEXT PRIMARY KEY NOT NULL,
  proceso_id TEXT NOT NULL UNIQUE REFERENCES m05_a_inicios_gras(proceso_id) ON DELETE RESTRICT,
  adquirida_en_ms INTEGER NOT NULL,
  vence_en_ms INTEGER NOT NULL CHECK (vence_en_ms = adquirida_en_ms + 600000),
  inicio_uso_ms INTEGER NOT NULL,
  fin_uso_ms INTEGER NOT NULL CHECK (fin_uso_ms > inicio_uso_ms),
  UNIQUE (proceso_id, retencion_id)
) STRICT;

CREATE TABLE IF NOT EXISTS m05_a_instantaneas_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  instantanea_json TEXT NOT NULL CHECK (json_valid(instantanea_json)),
  UNIQUE (proceso_id, retencion_id, condiciones_version, huella),
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT
) STRICT;
`;

const DDL_RESULTADO_M05_ENSAYO = `
CREATE TABLE IF NOT EXISTS m05_a_resultados_inicio (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;
`;

class CoordinadorEnsayoA4 {
  private readonly scopes = new WeakMap<object, { db: DatabaseSync; activa: boolean; escritura: boolean }>();

  constructor(readonly db: DatabaseSync) {}

  readonly resolver = (scope: Corte, requiereEscritura: boolean): DatabaseSync => {
    const meta = this.scopes.get(scope);
    if (!meta || !meta.activa || meta.db !== this.db) {
      throw new ErrorFinanciero("invalido");
    }
    if (requiereEscritura && (!meta.escritura || !this.db.isTransaction)) {
      throw new ErrorFinanciero("invalido");
    }
    return this.db;
  };

  enLectura<T>(fn: (corte: Corte) => T): T {
    const token = {} as Corte;
    this.scopes.set(token, { db: this.db, activa: true, escritura: false });
    try {
      return fn(token);
    } finally {
      const meta = this.scopes.get(token);
      if (meta) meta.activa = false;
    }
  }

  enEscritura<T>(fn: (scope: Escritura) => T): T {
    const token = {} as Escritura;
    this.scopes.set(token, { db: this.db, activa: true, escritura: true });
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const res = fn(token);
      this.db.exec("COMMIT");
      return res;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    } finally {
      const meta = this.scopes.get(token);
      if (meta) meta.activa = false;
    }
  }
}

function prepararBaseEnsayo(ruta: string): DatabaseSync {
  const db = abrirBaseHttps(ruta, [...MIGRACIONES_HTTPS_V4, MIGRACION_CF01]);
  db.exec(DDL_PADRES_M05_ENSAYO);
  aplicarTramo3M08(db);
  aplicarTramo4M08(db);
  db.exec(DDL_RESULTADO_M05_ENSAYO);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES (?, ?, ?)").run(
    "cliente-01",
    "cliente01@example.test",
    1000,
  );
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES (?, ?, ?)").run(
    "cliente-02",
    "cliente02@example.test",
    1000,
  );
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES (?, ?, ?)").run(
    "prop-01",
    "prop01@example.test",
    1000,
  );
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES (?, ?, ?)").run(
    "prop-02",
    "prop02@example.test",
    1000,
  );
  db.prepare(
    `INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, estado, autoriza)
     VALUES (?, ?, 'cancha', 'ayacucho', 'Jr. Prueba 100', 'publicado', 0)`,
  ).run("est-01", "Complejo Norte");
  db.prepare(
    `INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
     VALUES (?, ?, 'doc-1', 'registro', ?, 1000)`,
  ).run("est-01", "prop-01", "prop-01");
  db.prepare(
    `INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo)
     VALUES (?, ?, ?, 'gras_sintetico', 1)`,
  ).run("gras-01", "est-01", "Cancha 1");
  return db;
}

function crearInstantaneaBase(overrides: Partial<Instantanea> = {}): InstantaneaSellada {
  const base: Instantanea = {
    procesoId: "proceso-01",
    clienteId: "cliente-01",
    retencionId: "retencion-01",
    establecimientoId: "est-01",
    recursoId: "gras-01",
    propietarioId: "prop-01",
    revisiones: {
      titular: "t-7",
      politica: 4,
      configuracion: null,
      espacio: 3,
      malla: "1111111111111111111111111111111111111111111111111111111111111111",
    },
    huellaComposicion: "2222222222222222222222222222222222222222222222222222222222222222",
    evidencias: [
      {
        productor: "m05",
        revision: "ret-9",
        huella: "3333333333333333333333333333333333333333333333333333333333333333",
        estado: "cubierto",
        desdeMs: 1796529600000,
        hastaMs: 1796536800000,
      },
    ],
    bloques: [
      {
        clave: "g1.gras-01.2026-12-05.23",
        inicioMs: 1796529600000,
        finMs: 1796533200000,
        revisionMalla: 6,
        franja: "nocturna",
        tarifaCentimos: 9000,
      },
      {
        clave: "g1.gras-01.2026-12-06.00",
        inicioMs: 1796533200000,
        finMs: 1796536800000,
        revisionMalla: 7,
        franja: "nocturna",
        tarifaCentimos: 11000,
      },
    ],
    unidades: ["unidad-a", "unidad-b"],
    condicionesVersion: "a159a5fc931a2082a677811c9ab44a9161e3fb9f461081fb0ea91d90be35e69c",
    inicioUsoMs: 1796529600000,
    finUsoMs: 1796536800000,
    adquiridaEnMs: 1796494500000,
    venceEnMs: 1796495100000,
    moneda: "PEN",
    modoPago: "eleccion",
    opcionEfectiva: "adelanto",
    totalCentimos: 20000,
    adelantoCentimos: 6000,
    requeridoCentimos: 6000,
    ...overrides,
  };
  return {
    ...base,
    huella: canonV2Modular.canonInstantanea(base).sha256,
  };
}

function insertarPadresM05(db: DatabaseSync, inst: InstantaneaSellada): void {
  db.prepare(
    `INSERT INTO m05_a_inicios_gras (proceso_id, cliente_id, establecimiento_id, recurso_id)
     VALUES (?, ?, ?, ?)`,
  ).run(inst.procesoId, inst.clienteId, inst.establecimientoId, inst.recursoId);
  db.prepare(
    `INSERT INTO m05_a_retenciones_gras (retencion_id, proceso_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    inst.retencionId,
    inst.procesoId,
    inst.adquiridaEnMs,
    inst.venceEnMs,
    inst.inicioUsoMs,
    inst.finUsoMs,
  );
  db.prepare(
    `INSERT INTO m05_a_instantaneas_gras (proceso_id, retencion_id, condiciones_version, huella, instantanea_json)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    inst.procesoId,
    inst.retencionId,
    inst.condicionesVersion,
    inst.huella,
    JSON.stringify(inst),
  );
}

test("Canon v2: los 12 vectores compartidos coinciden byte a byte y SHA-256", () => {
  const rutasCandidatas = [
    resolve("test/fixtures/canon-v2-vectores.json"),
    resolve("backend/test/fixtures/canon-v2-vectores.json"),
  ];
  const rutaVectores = rutasCandidatas.find((r) => {
    try {
      readFileSync(r, "utf8");
      return true;
    } catch {
      return false;
    }
  });
  assert.ok(rutaVectores, "Debe existir canon-v2-vectores.json");
  const datos = JSON.parse(readFileSync(rutaVectores, "utf8")) as {
    version: number;
    vectors: Array<{
      id: string;
      funcion: keyof CanonGrasV2;
      entrada: unknown;
      textoCanonico: string;
      bytesHex: string;
      sha256: string;
    }>;
  };
  assert.equal(datos.version, 2);
  assert.equal(datos.vectors.length, 12);
  for (const vector of datos.vectors) {
    const fn = canonV2Modular[vector.funcion] as (entrada: unknown) => Canon;
    const resultado = fn(vector.entrada);
    assert.equal(Buffer.from(resultado.bytes).toString("utf8"), vector.textoCanonico, vector.id);
    assert.equal(Buffer.from(resultado.bytes).toString("hex"), vector.bytesHex, vector.id);
    assert.equal(resultado.sha256, vector.sha256, vector.id);
  }
});

test("3.1 y 3.2: fijación participante, identidad opaca, preservación tras cambio de titular y recuperación tras reinicio", (t) => {
  const { ruta } = baseTemporal(t, false);
  const db = prepararBaseEnsayo(ruta);
  let seq = 0;
  let instante = 1796494500100;
  const titularidades = new Map<string, Titularidad>([
    ["est-01", { propietarioId: "prop-01", revisionTitular: "t-7" }],
  ]);
  const instantaneas = new Map<string, InstantaneaSellada>();

  const coord = new CoordinadorEnsayoA4(db);
  const repo = new RepositorioObligacionInicioSql(coord.resolver);
  const lectorProvisional: LectorProvisionalM05 = {
    leerProvisional: (_scope, sujeto) => instantaneas.get(sujeto.procesoId) ?? null,
  };
  const lecturaTitular: LecturaTitularM02 = {
    titular: (_corte, estId) => titularidades.get(estId) ?? null,
  };
  const m08 = crearObligacionInicioM08({
    repo,
    lectorProvisional,
    lecturaTitular,
    canon: canonV2Modular,
    generadorIds: {
      nuevoReceptorId: () => `rec-${++seq}`,
      nuevaObligacionId: () => `obl-${++seq}`,
      nuevaOperacionId: () => `op-${++seq}`,
    },
    ahora: () => instante,
  });

  const inst1 = crearInstantaneaBase();
  instantaneas.set(inst1.procesoId, inst1);
  const claveInterna1 = canonV2Modular.canonClaveInterna({
    perfil: "https",
    procesoId: inst1.procesoId,
  }).sha256;

  const ref1 = coord.enEscritura((scope) => {
    insertarPadresM05(db, inst1);
    return m08.fijarEnInicio(scope, {
      sujeto: { autoridad: "M05", procesoId: inst1.procesoId },
      canon: { version: 2, perfil: "https", claveInterna: claveInterna1, huellaInstantanea: inst1.huella },
    });
  });

  assert.equal(ref1.estado, "pendiente_de_aplicacion");
  assert.equal(ref1.receptor.propietarioId, "prop-01");
  assert.equal(ref1.receptor.receptorId, "rec-1");

  // Segundo proceso del mismo propietario reutiliza receptorId estable sin emitir otro
  const inst2 = crearInstantaneaBase({
    procesoId: "proceso-02",
    retencionId: "retencion-02",
    modoPago: "total",
    opcionEfectiva: "total",
    adelantoCentimos: null,
    requeridoCentimos: 20000,
  });
  instantaneas.set(inst2.procesoId, inst2);
  const claveInterna2 = canonV2Modular.canonClaveInterna({
    perfil: "https",
    procesoId: inst2.procesoId,
  }).sha256;

  const ref2 = coord.enEscritura((scope) => {
    insertarPadresM05(db, inst2);
    return m08.fijarEnInicio(scope, {
      sujeto: { autoridad: "M05", procesoId: inst2.procesoId },
      canon: { version: 2, perfil: "https", claveInterna: claveInterna2, huellaInstantanea: inst2.huella },
    });
  });
  assert.equal(ref2.receptor.receptorId, "rec-1");
  assert.notEqual(ref2.obligacionId, ref1.obligacionId);

  // Cambio de titularidad posterior: el histórico conserva prop-01/rec-1; nuevo inicio usa prop-02
  titularidades.set("est-01", { propietarioId: "prop-02", revisionTitular: "t-8" });
  const inst3 = crearInstantaneaBase({
    procesoId: "proceso-03",
    retencionId: "retencion-03",
    propietarioId: "prop-02",
    revisiones: {
      titular: "t-8",
      politica: 4,
      configuracion: null,
      espacio: 3,
      malla: "1111111111111111111111111111111111111111111111111111111111111111",
    },
    modoPago: "adelanto",
    opcionEfectiva: "adelanto",
    adelantoCentimos: 6000,
    requeridoCentimos: 6000,
  });
  instantaneas.set(inst3.procesoId, inst3);
  const claveInterna3 = canonV2Modular.canonClaveInterna({
    perfil: "https",
    procesoId: inst3.procesoId,
  }).sha256;

  const ref3 = coord.enEscritura((scope) => {
    insertarPadresM05(db, inst3);
    return m08.fijarEnInicio(scope, {
      sujeto: { autoridad: "M05", procesoId: inst3.procesoId },
      canon: { version: 2, perfil: "https", claveInterna: claveInterna3, huellaInstantanea: inst3.huella },
    });
  });
  assert.equal(ref3.receptor.propietarioId, "prop-02");
  assert.notEqual(ref3.receptor.receptorId, "rec-1");

  // Reinicio de persistencia y recuperación por sujeto
  db.close();
  const dbReabierta = abrirBaseHttps(ruta, [...MIGRACIONES_HTTPS_V4, MIGRACION_CF01]);
  try {
    const coord2 = new CoordinadorEnsayoA4(dbReabierta);
    const repo2 = new RepositorioObligacionInicioSql(coord2.resolver);
    const m08Reabierta = crearObligacionInicioM08({
      repo: repo2,
      lectorProvisional,
      lecturaTitular,
      canon: canonV2Modular,
      generadorIds: {
        nuevoReceptorId: () => `rec-${++seq}`,
        nuevaObligacionId: () => `obl-${++seq}`,
        nuevaOperacionId: () => `op-${++seq}`,
      },
      ahora: () => instante,
    });
    const rec1 = coord2.enLectura((corte) =>
      m08Reabierta.recuperarPorSujeto(corte, { autoridad: "M05", procesoId: "proceso-01" }),
    );
    assert.deepEqual(rec1, ref1);
    const recInexistente = coord2.enLectura((corte) =>
      m08Reabierta.recuperarPorSujeto(corte, { autoridad: "M05", procesoId: "proceso-999" }),
    );
    assert.equal(recInexistente, null);
    assert.equal(dbReabierta.prepare("PRAGMA user_version").get()?.user_version, 5);
    assert.equal(dbReabierta.prepare("PRAGMA application_id").get()?.application_id, APLICACION_HTTPS);
    assert.deepEqual(dbReabierta.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(dbReabierta.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
  } finally {
    dbReabierta.close();
  }
});

test("3.2: idempotencia equivalente, rechazo de repetición divergente y preservación de importes", (t) => {
  const { ruta } = baseTemporal(t, false);
  const db = prepararBaseEnsayo(ruta);
  try {
    let seq = 0;
    const coord = new CoordinadorEnsayoA4(db);
    const repo = new RepositorioObligacionInicioSql(coord.resolver);
    const inst = crearInstantaneaBase();
    const instantaneas = new Map<string, InstantaneaSellada>([[inst.procesoId, inst]]);
    const m08 = crearObligacionInicioM08({
      repo,
      lectorProvisional: { leerProvisional: (_s, suj) => instantaneas.get(suj.procesoId) ?? null },
      lecturaTitular: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
      canon: canonV2Modular,
      generadorIds: {
        nuevoReceptorId: () => `rec-${++seq}`,
        nuevaObligacionId: () => `obl-${++seq}`,
        nuevaOperacionId: () => `op-${++seq}`,
      },
      ahora: () => 1796494500200,
    });

    const claveInterna = canonV2Modular.canonClaveInterna({
      perfil: "https",
      procesoId: inst.procesoId,
    }).sha256;

    const primera = coord.enEscritura((scope) => {
      insertarPadresM05(db, inst);
      return m08.fijarEnInicio(scope, {
        sujeto: { autoridad: "M05", procesoId: inst.procesoId },
        canon: { version: 2, perfil: "https", claveInterna, huellaInstantanea: inst.huella },
      });
    });

    // Repetición equivalente
    const segunda = coord.enEscritura((scope) =>
      m08.fijarEnInicio(scope, {
        sujeto: { autoridad: "M05", procesoId: inst.procesoId },
        canon: { version: 2, perfil: "https", claveInterna, huellaInstantanea: inst.huella },
      }),
    );
    assert.deepEqual(segunda, primera);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_obligaciones").get()?.n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_operaciones").get()?.n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_idempotencia_inicio").get()?.n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_historial_inicio").get()?.n, 1);

    // Repetición divergente (huella distinta con misma claveInterna)
    assert.throws(
      () =>
        coord.enEscritura((scope) =>
          m08.fijarEnInicio(scope, {
            sujeto: { autoridad: "M05", procesoId: inst.procesoId },
            canon: {
              version: 2,
              perfil: "https",
              claveInterna,
              huellaInstantanea: "f".repeat(64),
            },
          }),
        ),
      (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "conflicto",
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_obligaciones").get()?.n, 1);
  } finally {
    db.close();
  }
});

test("Frontera transaccional SQLite: scope inválido/revocado, fallo y rollback coordinado sin escrituras parciales", (t) => {
  const { ruta } = baseTemporal(t, false);
  const db = prepararBaseEnsayo(ruta);
  try {
    let seq = 0;
    const coord = new CoordinadorEnsayoA4(db);
    const repo = new RepositorioObligacionInicioSql(coord.resolver);
    const inst = crearInstantaneaBase();
    const m08 = crearObligacionInicioM08({
      repo,
      lectorProvisional: { leerProvisional: () => inst },
      lecturaTitular: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
      canon: canonV2Modular,
      generadorIds: {
        nuevoReceptorId: () => `rec-${++seq}`,
        nuevaObligacionId: () => `obl-${++seq}`,
        nuevaOperacionId: () => `op-${++seq}`,
      },
      ahora: () => 1796494500300,
    });
    const claveInterna = canonV2Modular.canonClaveInterna({
      perfil: "https",
      procesoId: inst.procesoId,
    }).sha256;

    // 1. Scope fabricado por llamador o sin transacción activa es rechazado antes de escribir
    assert.throws(
      () =>
        m08.fijarEnInicio({} as Escritura, {
          sujeto: { autoridad: "M05", procesoId: inst.procesoId },
          canon: { version: 2, perfil: "https", claveInterna, huellaInstantanea: inst.huella },
        }),
      (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "invalido",
    );

    // 2. Scope de solo lectura rechazado en fijarEnInicio
    assert.throws(
      () =>
        coord.enLectura((corte) =>
          m08.fijarEnInicio(corte as unknown as Escritura, {
            sujeto: { autoridad: "M05", procesoId: inst.procesoId },
            canon: { version: 2, perfil: "https", claveInterna, huellaInstantanea: inst.huella },
          }),
        ),
      (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "invalido",
    );

    // 3. Fallo posterior dentro de la misma transacción revierte receptor, obligación, operación, idempotencia e historial
    assert.throws(() =>
      coord.enEscritura((scope) => {
        insertarPadresM05(db, inst);
        m08.fijarEnInicio(scope, {
          sujeto: { autoridad: "M05", procesoId: inst.procesoId },
          canon: { version: 2, perfil: "https", claveInterna, huellaInstantanea: inst.huella },
        });
        throw new Error("fallo-simulado-antes-de-commit");
      }),
    );

    assert.equal(db.isTransaction, false);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_receptores").get()?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_obligaciones").get()?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_operaciones").get()?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_idempotencia_inicio").get()?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m08_a_historial_inicio").get()?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM m05_a_inicios_gras").get()?.n, 0);
  } finally {
    db.close();
  }
});

test("Validaciones DF-M08, titularidad M02 y DDL idempotente", (t) => {
  const { ruta } = baseTemporal(t, false);
  const db = prepararBaseEnsayo(ruta);
  try {
    // Repetir migración es idempotente y no altera user_version
    aplicarMigracionObligacionInicioM08(db);
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 5);

    let seq = 0;
    const coord = new CoordinadorEnsayoA4(db);
    const repo = new RepositorioObligacionInicioSql(coord.resolver);
    const instInvalida = crearInstantaneaBase({ requeridoCentimos: 9999 });
    const claveInterna = canonV2Modular.canonClaveInterna({
      perfil: "https",
      procesoId: instInvalida.procesoId,
    }).sha256;

    const m08 = crearObligacionInicioM08({
      repo,
      lectorProvisional: { leerProvisional: () => instInvalida },
      lecturaTitular: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
      canon: canonV2Modular,
      generadorIds: {
        nuevoReceptorId: () => `rec-${++seq}`,
        nuevaObligacionId: () => `obl-${++seq}`,
        nuevaOperacionId: () => `op-${++seq}`,
      },
      ahora: () => 1796494500400,
    });

    assert.throws(
      () =>
        coord.enEscritura((scope) =>
          m08.fijarEnInicio(scope, {
            sujeto: { autoridad: "M05", procesoId: instInvalida.procesoId },
            canon: {
              version: 2,
              perfil: "https",
              claveInterna,
              huellaInstantanea: instInvalida.huella,
            },
          }),
        ),
      (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "invalido",
    );

    // Titularidad desactualizada rechaza fijación
    const instOk = crearInstantaneaBase();
    const m08TitularViejo = crearObligacionInicioM08({
      repo,
      lectorProvisional: { leerProvisional: () => instOk },
      lecturaTitular: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-99" }) },
      canon: canonV2Modular,
      generadorIds: {
        nuevoReceptorId: () => `rec-${++seq}`,
        nuevaObligacionId: () => `obl-${++seq}`,
        nuevaOperacionId: () => `op-${++seq}`,
      },
      ahora: () => 1796494500400,
    });

    assert.throws(
      () =>
        coord.enEscritura((scope) =>
          m08TitularViejo.fijarEnInicio(scope, {
            sujeto: { autoridad: "M05", procesoId: instOk.procesoId },
            canon: {
              version: 2,
              perfil: "https",
              claveInterna,
              huellaInstantanea: instOk.huella,
            },
          }),
        ),
      (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "conflicto",
    );
  } finally {
    db.close();
  }
});
