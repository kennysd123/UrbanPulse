import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  crearConsultarOperacionGras,
  crearLectorProvisionalM05,
} from "../../src/reservas/aplicacion/consultar-operacion-gras.js";
import { crearIniciarOperacionGras } from "../../src/reservas/aplicacion/iniciar-operacion-gras.js";
import type {
  Bloque,
  CanonGrasV2,
  FuenteCondicionesCF02,
  InicioHttp,
  Instantanea,
  LecturaTitularM02,
  ObligacionInicioM08,
  Oferta,
  OperacionesM05,
} from "../../src/reservas/aplicacion/puertos-inicio-gras.js";
import { MIGRACION_PADRES_INICIO_GRAS } from "../../src/reservas/infraestructura/migracion-padres-inicio-gras.js";
import { MIGRACION_RESULTADO_INICIO_GRAS } from "../../src/reservas/infraestructura/migracion-resultado-inicio-gras.js";
import {
  crearAmbitoSqliteInicioGras,
  crearRepositorioInicioGrasSql,
  resolverDbDesdeScope,
} from "../../src/reservas/infraestructura/repositorio-inicio-gras-sql.js";

import { resolve } from "node:path";
import { cargarFixtureCanonV2 } from "../../src/reservas/aplicacion/canon-gras-v2.js";

const VECTORES_RUTA = resolve(process.cwd(), "test/fixtures/canon-v2-vectores.json");
// Bases temporales fuera del checkout; URBANPULSE_TEST_DB_DIR fija otra carpeta (antes, ruta fija de una máquina).
const RUNTIME_DB_DIR = join(process.env.URBANPULSE_TEST_DB_DIR ?? join(tmpdir(), "urbanpulse-tests"), "A2");

function crearCanonReferencia(): CanonGrasV2 {
  const version = 2;
  const prefix = "urbanpulse.gras.";
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const encode = (purpose: string, ...fields: unknown[]) => {
    const canonical = JSON.stringify([purpose, version, ...fields]);
    return {
      bytes: Buffer.from(canonical, "utf8"),
      sha256: createHash("sha256").update(canonical, "utf8").digest("hex"),
    };
  };
  const blocks = (items: readonly Bloque[]) =>
    [...items].sort((a, b) =>
      a.inicioMs < b.inicioMs
        ? -1
        : a.inicioMs > b.inicioMs
          ? 1
          : cmp(a.clave, b.clave),
    );
  const scope = (items: Oferta["evidencias"]) =>
    [...items]
      .sort((a, b) => cmp(a.productor, b.productor))
      .map((e) => [e.productor, e.revision, e.huella, e.estado, e.desdeMs, e.hastaMs]);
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

  return {
    canonHttp: ({ establecimientoId, recursoId, clavesDeBloque, condicionesVersion, opcion }) =>
      encode(
        prefix + "inicio.http",
        establecimientoId,
        recursoId,
        [...clavesDeBloque].sort(cmp),
        condicionesVersion,
        opcion ?? null,
      ),
    canonCondiciones: (c) =>
      encode(
        prefix + "cf02.condiciones",
        c.establecimientoId,
        c.recursoId,
        c.propietarioId,
        revisions(c.revisiones),
        c.huellaComposicion,
        scope(c.evidencias),
        [...c.unidades].sort(cmp),
        selection(c),
        "PEN",
        c.modalidad,
        c.adelanto === null ? null : [c.adelanto.tipo, c.adelanto.valor],
        c.totalCentimos,
        c.adelantoCentimos,
      ),
    canonInstantanea: (s: Instantanea) =>
      encode(
        prefix + "inicio.instantanea",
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
        scope(s.evidencias),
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
      encode(prefix + "m08.clave-interna", perfil, "M05", procesoId, "fijar_obligacion_inicio"),
    canonFijacion: ({ perfil, actorId, procesoId, claveInterna, huellaInstantanea }) =>
      encode(
        prefix + "m08.fijacion",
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
}

function inicializarEsquema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE usuarios_cuenta (id TEXT PRIMARY KEY NOT NULL) STRICT;
    CREATE TABLE establecimientos (id TEXT PRIMARY KEY NOT NULL) STRICT;
    CREATE TABLE recursos (id TEXT PRIMARY KEY NOT NULL) STRICT;
    CREATE TABLE cf01_unidades (
      establecimiento_id TEXT NOT NULL,
      id TEXT NOT NULL,
      PRIMARY KEY (establecimiento_id, id)
    ) STRICT;
    ${MIGRACION_PADRES_INICIO_GRAS}
    CREATE TABLE m08_a_operaciones (
      operacion_id TEXT PRIMARY KEY NOT NULL,
      obligacion_id TEXT NOT NULL UNIQUE,
      proceso_id TEXT NOT NULL,
      fijada_en_ms INTEGER NOT NULL,
      UNIQUE (operacion_id, obligacion_id, proceso_id)
    ) STRICT;
    ${MIGRACION_RESULTADO_INICIO_GRAS}
    INSERT INTO usuarios_cuenta (id) VALUES ('cliente-01'), ('cliente-02'), ('prop-01');
    INSERT INTO establecimientos (id) VALUES ('est-01');
    INSERT INTO recursos (id) VALUES ('gras-01');
    INSERT INTO cf01_unidades (establecimiento_id, id) VALUES
      ('est-01', 'unidad-a'),
      ('est-01', 'unidad-b');
  `);
}

describe("M05 recuperacion-operacion-gras y canon v2 (tarea 2.2)", () => {
  it("verifica los 12 vectores compartidos de canon v2", () => {
    const canon = crearCanonReferencia();
    const doc = JSON.parse(readFileSync(VECTORES_RUTA, "utf8")) as {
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
    assert.equal(doc.version, 2);
    assert.equal(doc.vectors.length, 12);

    for (const v of doc.vectors) {
      const fn = canon[v.funcion] as (arg: unknown) => { bytes: Uint8Array; sha256: string };
      const res = fn(v.entrada);
      assert.equal(
        Buffer.from(res.bytes).toString("utf8"),
        v.textoCanonico,
        `textoCanonico en ${v.id}`,
      );
      assert.equal(
        Buffer.from(res.bytes).toString("hex"),
        v.bytesHex,
        `bytesHex en ${v.id}`,
      );
      assert.equal(res.sha256, v.sha256, `sha256 en ${v.id}`);
    }
  });

  it("conserva IDs, fechas e importes en replay, rechaza divergencia, expira a 600 s y sobrevive reinicio", () => {
    mkdirSync(RUNTIME_DB_DIR, { recursive: true });
    const ruta = join(RUNTIME_DB_DIR, `recuperacion-${Date.now()}.sqlite`);
    let db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
    inicializarEsquema(db);

    const canon = crearCanonReferencia();
    const ADQUIRIDA_MS = Date.UTC(2026, 11, 5, 18, 0, 0);
    let ahoraMs = ADQUIRIDA_MS;

    const bloques: readonly Bloque[] = [
      {
        clave: "g1.gras-01.2026-12-05.23",
        inicioMs: Date.UTC(2026, 11, 6, 4, 0, 0),
        finMs: Date.UTC(2026, 11, 6, 5, 0, 0),
        revisionMalla: 6,
        franja: "nocturna",
        tarifaCentimos: 9000,
      },
      {
        clave: "g1.gras-01.2026-12-06.00",
        inicioMs: Date.UTC(2026, 11, 6, 5, 0, 0),
        finMs: Date.UTC(2026, 11, 6, 6, 0, 0),
        revisionMalla: 7,
        franja: "nocturna",
        tarifaCentimos: 11000,
      },
    ];
    const oferta: Oferta = {
      establecimientoId: "est-01",
      recursoId: "gras-01",
      propietarioId: "prop-01",
      revisiones: {
        titular: "t-7",
        politica: 4,
        configuracion: null,
        espacio: 3,
        malla: "1".repeat(64),
      },
      huellaComposicion: "2".repeat(64),
      evidencias: [
        {
          productor: "cf01",
          revision: "oc-2",
          huella: "4".repeat(64),
          estado: "cubierto",
          desdeMs: bloques[0].inicioMs,
          hastaMs: bloques[1].finMs,
        },
        {
          productor: "m05",
          revision: "vacia",
          huella: "3".repeat(64),
          estado: "cubierto",
          desdeMs: bloques[0].inicioMs,
          hastaMs: bloques[1].finMs,
        },
      ],
      bloques,
      unidades: ["unidad-a", "unidad-b"],
      moneda: "PEN",
      modalidad: "eleccion",
      adelanto: { tipo: "porcentaje_pb", valor: 3000 },
      totalCentimos: 20000,
      adelantoCentimos: 6000,
    };
    const version = canon.canonCondiciones(oferta).sha256;

    let condicionCf02Activa = true;
    const construirServicio = (base: DatabaseSync): OperacionesM05 => {
      const repo = crearRepositorioInicioGrasSql();
      const ambito = crearAmbitoSqliteInicioGras(base, () => ahoraMs);
      const lectorProvisional = crearLectorProvisionalM05(repo);
      const cf02: FuenteCondicionesCF02 = {
        consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
        reevaluar: () => {
          if (!condicionCf02Activa) {
            return { ok: false, error: "COBERTURA_INSUFICIENTE" };
          }
          return {
            ok: true,
            valor: {
              cobertura: "Libre",
              oferta,
              condicionesVersion: version,
              opcionEfectiva: "adelanto",
              requeridoCentimos: 6000,
            },
          };
        },
      };
      const m02: LecturaTitularM02 = {
        titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }),
      };
      const m08: ObligacionInicioM08 = {
        fijarEnInicio(scope, entrada) {
          const sellada = lectorProvisional.leerProvisional(scope, entrada.sujeto);
          assert.ok(sellada !== null);
          assert.equal(sellada.huella, entrada.canon.huellaInstantanea);
          const dbTx = resolverDbDesdeScope(scope, true);
          dbTx
            .prepare(
              `INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms)
               VALUES ('op-rec-1', 'obl-rec-1', ?, ?)`,
            )
            .run(entrada.sujeto.procesoId, ahoraMs);
          return {
            obligacionId: "obl-rec-1",
            operacionId: "op-rec-1",
            receptor: { receptorId: "rec-prop-01", propietarioId: "prop-01" },
            estado: "pendiente_de_aplicacion",
          };
        },
        recuperarPorSujeto: () => null,
      };
      return {
        ...crearIniciarOperacionGras({
          ambito,
          repo,
          cf02,
          m02,
          m08,
          canon,
          generadorIds: {
            nuevoProcesoId: () => "proc-rec-1",
            nuevaRetencionId: () => "ret-rec-1",
          },
        }),
        ...crearConsultarOperacionGras({ ambito, repo }),
      };
    };

    try {
      let servicio = construirServicio(db);
      const actor1 = { id: "cliente-01", rol: "cliente" } as const;
      const actor2 = { id: "cliente-02", rol: "cliente" } as const;

      const inicio = servicio.iniciar(actor1, "clave-replay-estable-01", {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: [
          "g1.gras-01.2026-12-06.00",
          "g1.gras-01.2026-12-05.23",
        ],
        condicionesVersion: version,
        opcion: "adelanto",
      });
      assert.equal(inicio.ok, true);
      if (!inicio.ok) return;
      assert.equal(inicio.valor.replay, false);
      const original = inicio.valor.operacion;

      // Proyeccion sin identificadores privados
      const clavesPublicas = Object.keys(original);
      assert.equal(clavesPublicas.includes("clienteId"), false);
      assert.equal(clavesPublicas.includes("propietarioId"), false);
      assert.equal(clavesPublicas.includes("receptorId"), false);
      assert.equal(clavesPublicas.includes("unidades"), false);

      // Replay con clave divergente -> CLAVE_IDEMPOTENTE_INCONGRUENTE
      const divergente = servicio.iniciar(actor1, "clave-replay-estable-01", {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: [
          "g1.gras-01.2026-12-05.23",
          "g1.gras-01.2026-12-06.00",
        ],
        condicionesVersion: version,
        opcion: "total",
      });
      assert.deepEqual(divergente, { ok: false, error: "CLAVE_IDEMPOTENTE_INCONGRUENTE" });

      // Simular cambio posterior de malla/tarifas y reinicio del proceso/conexion
      condicionCf02Activa = false;
      db.close();
      db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
      servicio = construirServicio(db);

      // A 599 s sigue retenida y replay conserva IDs, fechas e importes sin renovar venceEn
      ahoraMs = ADQUIRIDA_MS + 599_000;
      const replay599 = servicio.iniciar(actor1, "clave-replay-estable-01", {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: [
          "g1.gras-01.2026-12-05.23",
          "g1.gras-01.2026-12-06.00",
        ],
        condicionesVersion: version,
        opcion: "adelanto",
      });
      assert.equal(replay599.ok, true);
      if (replay599.ok) {
        assert.equal(replay599.valor.replay, true);
        assert.deepEqual(replay599.valor.operacion, original);
      }

      const consulta599 = servicio.consultar(actor1, "proc-rec-1");
      assert.equal(consulta599.ok, true);
      if (consulta599.ok) {
        assert.equal(consulta599.valor.estado, "retenida");
        assert.equal(consulta599.valor.venceEn, original.venceEn);
      }

      // Consulta ajena e inexistente -> 404 neutral (NO_ENCONTRADO)
      assert.deepEqual(servicio.consultar(actor2, "proc-rec-1"), {
        ok: false,
        error: "NO_ENCONTRADO",
      });
      assert.deepEqual(servicio.consultar(actor1, "proc-inexistente"), {
        ok: false,
        error: "NO_ENCONTRADO",
      });

      // A 600 s exactos expira sin renovacion
      ahoraMs = ADQUIRIDA_MS + 600_000;
      const consulta600 = servicio.consultar(actor1, "proc-rec-1");
      assert.equal(consulta600.ok, true);
      if (consulta600.ok) {
        assert.equal(consulta600.valor.estado, "expirada");
        assert.equal(consulta600.valor.venceEn, original.venceEn);
      }
      const replay600 = servicio.iniciar(actor1, "clave-replay-estable-01", {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: [
          "g1.gras-01.2026-12-05.23",
          "g1.gras-01.2026-12-06.00",
        ],
        condicionesVersion: version,
        opcion: "adelanto",
      });
      assert.equal(replay600.ok, true);
      if (replay600.ok) {
        assert.equal(replay600.valor.replay, true);
        assert.equal(replay600.valor.operacion.estado, "expirada");
        assert.equal(replay600.valor.operacion.venceEn, original.venceEn);
      }
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("revalida sesion y permisos dentro de la frontera transaccional y antes del replay (OBS-A2-06)", () => {
    mkdirSync(RUNTIME_DB_DIR, { recursive: true });
    const ruta = join(RUNTIME_DB_DIR, `obs-a2-06-${Date.now()}.sqlite`);
    const db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
    inicializarEsquema(db);

    const canon = crearCanonReferencia();
    const ahoraMs = Date.UTC(2026, 11, 5, 18, 0, 0);
    const bloques: readonly Bloque[] = [
      {
        clave: "g1.gras-01.2026-12-05.23",
        inicioMs: Date.UTC(2026, 11, 6, 4, 0, 0),
        finMs: Date.UTC(2026, 11, 6, 5, 0, 0),
        revisionMalla: 6,
        franja: "nocturna",
        tarifaCentimos: 9000,
      },
    ];
    const oferta: Oferta = {
      establecimientoId: "est-01",
      recursoId: "gras-01",
      propietarioId: "prop-01",
      revisiones: {
        titular: "t-7",
        politica: 4,
        configuracion: null,
        espacio: 3,
        malla: "1".repeat(64),
      },
      huellaComposicion: "2".repeat(64),
      evidencias: [
        {
          productor: "cf01",
          revision: "oc-2",
          huella: "4".repeat(64),
          estado: "cubierto",
          desdeMs: bloques[0].inicioMs,
          hastaMs: bloques[0].finMs,
        },
        {
          productor: "m05",
          revision: "vacia",
          huella: "3".repeat(64),
          estado: "cubierto",
          desdeMs: bloques[0].inicioMs,
          hastaMs: bloques[0].finMs,
        },
      ],
      bloques,
      unidades: ["unidad-a"],
      moneda: "PEN",
      modalidad: "total",
      adelanto: null,
      totalCentimos: 9000,
      adelantoCentimos: null,
    };
    const version = canon.canonCondiciones(oferta).sha256;

    let estadoSesion: "vigente" | "revocada" | "expirada" | "cambio_rol" = "vigente";
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => ahoraMs);
    const autorizacion = {
      revalidar: (_corte: unknown, _ahora: number, actor: { id: string; rol: "cliente" | "propietario" | "administrador" }) => {
        if (estadoSesion === "revocada" || estadoSesion === "expirada") {
          return { ok: false as const, error: "SESION_REQUERIDA" as const };
        }
        if (estadoSesion === "cambio_rol") {
          return { ok: true as const, valor: { id: actor.id, rol: "propietario" as const } };
        }
        return { ok: true as const, valor: actor };
      },
    };

    const servicio: OperacionesM05 = {
      ...crearIniciarOperacionGras({
        ambito,
        repo,
        autorizacion: autorizacion as never,
        cf02: {
          consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
          reevaluar: () => ({
            ok: true,
            valor: {
              cobertura: "Libre",
              oferta,
              condicionesVersion: version,
              opcionEfectiva: "total",
              requeridoCentimos: 9000,
            },
          }),
        },
        m02: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
        m08: {
          fijarEnInicio(scope, entrada) {
            const dbTx = resolverDbDesdeScope(scope, true);
            dbTx
              .prepare(
                `INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms)
                 VALUES ('op-auth-1', 'obl-auth-1', ?, ?)`,
              )
              .run(entrada.sujeto.procesoId, ahoraMs);
            return {
              obligacionId: "obl-auth-1",
              operacionId: "op-auth-1",
              receptor: { receptorId: "rec-prop-01", propietarioId: "prop-01" },
              estado: "pendiente_de_aplicacion",
            };
          },
          recuperarPorSujeto: () => null,
        },
        canon,
        generadorIds: {
          nuevoProcesoId: () => "proc-auth-1",
          nuevaRetencionId: () => "ret-auth-1",
        },
      }),
      ...crearConsultarOperacionGras({ ambito, repo, autorizacion: autorizacion as never }),
    };

    const actor = { id: "cliente-01", rol: "cliente" } as const;
    const payload = {
      establecimientoId: "est-01",
      recursoId: "gras-01",
      clavesDeBloque: ["g1.gras-01.2026-12-05.23"],
      condicionesVersion: version,
    };

    try {
      // 1. Sesion revocada tras autenticacion inicial
      estadoSesion = "revocada";
      assert.deepEqual(servicio.iniciar(actor, "clave-auth-obs6-0001", payload), {
        ok: false,
        error: "SESION_REQUERIDA",
      });

      // 2. Sesion expirada antes de adquirir la escritura
      estadoSesion = "expirada";
      assert.deepEqual(servicio.iniciar(actor, "clave-auth-obs6-0002", payload), {
        ok: false,
        error: "SESION_REQUERIDA",
      });

      // 3. Cambio de permisos en frontera transaccional
      estadoSesion = "cambio_rol";
      assert.deepEqual(servicio.iniciar(actor, "clave-auth-obs6-0003", payload), {
        ok: false,
        error: "ROL_NO_PERMITIDO",
      });

      // 4. Alta vigente y luego replay con autorizacion invalida (bloqueado antes del replay)
      estadoSesion = "vigente";
      const alta = servicio.iniciar(actor, "clave-auth-obs6-0004", payload);
      assert.equal(alta.ok, true);

      estadoSesion = "revocada";
      assert.deepEqual(servicio.iniciar(actor, "clave-auth-obs6-0004", payload), {
        ok: false,
        error: "SESION_REQUERIDA",
      });

      // 5. Consulta historica propia con autorizacion vigente vs invalida
      assert.deepEqual(servicio.consultar(actor, "proc-auth-1"), {
        ok: false,
        error: "SESION_REQUERIDA",
      });
      estadoSesion = "vigente";
      const consulta = servicio.consultar(actor, "proc-auth-1");
      assert.equal(consulta.ok, true);
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("R4 precedencia idempotente: replay >24 bloques en fixture historico aislado -> 200, divergente -> 409, revocada -> 401 previo, GET -> 200 y cero efectos nuevos", () => {
    mkdirSync(RUNTIME_DB_DIR, { recursive: true });
    const ruta = join(RUNTIME_DB_DIR, `r4-replay-historico-${Date.now()}.sqlite`);
    const db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
    inicializarEsquema(db);

    const canon = crearCanonReferencia();
    const ahoraMs = Date.UTC(2026, 11, 5, 18, 0, 0);
    const bloques25: Bloque[] = [];
    for (let i = 0; i < 25; i++) {
      const inicioMs = Date.UTC(2026, 11, 5, 23 + i, 0, 0);
      const totalHorasLima = 18 + i;
      const diaOffset = Math.floor(totalHorasLima / 24);
      const horaLima = totalHorasLima % 24;
      const diaLima = String(5 + diaOffset).padStart(2, "0");
      bloques25.push({
        clave: `g1.gras-01.2026-12-${diaLima}.${String(horaLima).padStart(2, "0")}`,
        inicioMs,
        finMs: inicioMs + 3_600_000,
        revisionMalla: 6,
        franja: horaLima >= 6 && horaLima < 18 ? "diurna" : "nocturna",
        tarifaCentimos: 4000,
      });
    }

    const ofertaHist: Oferta = {
      establecimientoId: "est-01",
      recursoId: "gras-01",
      propietarioId: "prop-01",
      revisiones: {
        titular: "t-7",
        politica: 4,
        configuracion: null,
        espacio: 3,
        malla: "1".repeat(64),
      },
      huellaComposicion: "2".repeat(64),
      evidencias: [
        {
          productor: "cf01",
          revision: "oc-2",
          huella: "4".repeat(64),
          estado: "cubierto",
          desdeMs: bloques25[0].inicioMs,
          hastaMs: bloques25[24].finMs,
        },
      ],
      bloques: bloques25,
      unidades: ["unidad-a"],
      moneda: "PEN",
      modalidad: "total",
      adelanto: null,
      totalCentimos: 25 * 4000,
      adelantoCentimos: null,
    };
    const versionHist = canon.canonCondiciones(ofertaHist).sha256;
    const instantaneaHist: Instantanea = {
      procesoId: "proc-hist-25",
      clienteId: "cliente-01",
      retencionId: "ret-hist-25",
      establecimientoId: "est-01",
      recursoId: "gras-01",
      propietarioId: "prop-01",
      revisiones: ofertaHist.revisiones,
      huellaComposicion: ofertaHist.huellaComposicion,
      evidencias: ofertaHist.evidencias,
      bloques: bloques25,
      unidades: ["unidad-a"],
      condicionesVersion: versionHist,
      inicioUsoMs: bloques25[0].inicioMs,
      finUsoMs: bloques25[24].finMs,
      adquiridaEnMs: ahoraMs,
      venceEnMs: ahoraMs + 600_000,
      moneda: "PEN",
      modoPago: "total",
      opcionEfectiva: "total",
      totalCentimos: 25 * 4000,
      adelantoCentimos: null,
      requeridoCentimos: 25 * 4000,
    };
    const huellaInst = canon.canonInstantanea(instantaneaHist).sha256;
    const entradaHttpHist: InicioHttp = {
      establecimientoId: "est-01",
      recursoId: "gras-01",
      clavesDeBloque: bloques25.map((b) => b.clave),
      condicionesVersion: versionHist,
    };
    const canonHttpHist = canon.canonHttp(entradaHttpHist);
    const canonHttpJson = new TextDecoder("utf-8", { fatal: true }).decode(canonHttpHist.bytes);

    // Sembrar fixture historico aislado (sin representar reserva publica real)
    db.prepare(
      `INSERT INTO m05_a_inicios_gras (proceso_id, cliente_id, establecimiento_id, recurso_id)
       VALUES ('proc-hist-25', 'cliente-01', 'est-01', 'gras-01')`,
    ).run();
    db.prepare(
      `INSERT INTO m05_a_retenciones_gras (retencion_id, proceso_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms)
       VALUES ('ret-hist-25', 'proc-hist-25', ?, ?, ?, ?)`,
    ).run(ahoraMs, ahoraMs + 600_000, bloques25[0].inicioMs, bloques25[24].finMs);
    db.prepare(
      `INSERT INTO m05_a_retencion_unidades (proceso_id, retencion_id, establecimiento_id, unidad_id)
       VALUES ('proc-hist-25', 'ret-hist-25', 'est-01', 'unidad-a')`,
    ).run();
    db.prepare(
      `INSERT INTO m05_a_instantaneas_gras (proceso_id, retencion_id, condiciones_version, huella, instantanea_json)
       VALUES ('proc-hist-25', 'ret-hist-25', ?, ?, ?)`,
    ).run(versionHist, huellaInst, JSON.stringify({ ...instantaneaHist, huella: huellaInst }));
    db.prepare(
      `INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms)
       VALUES ('op-hist-25', 'obl-hist-25', 'proc-hist-25', ?)`,
    ).run(ahoraMs);
    db.prepare(
      `INSERT INTO m05_a_resultados_inicio (proceso_id, retencion_id, operacion_id, obligacion_id)
       VALUES ('proc-hist-25', 'ret-hist-25', 'op-hist-25', 'obl-hist-25')`,
    ).run();
    db.prepare(
      `INSERT INTO m05_a_idempotencia_inicio (perfil, actor_id, rol, comando, clave, version_canon, canon_json, huella, proceso_id)
       VALUES ('https', 'cliente-01', 'cliente', 'iniciar_gras', 'clave-hist-25-bloques', 2, ?, ?, 'proc-hist-25')`,
    ).run(canonHttpJson, canonHttpHist.sha256);

    const repoBase = crearRepositorioInicioGrasSql();
    let consultasIdem = 0;
    const repoObservado: typeof repoBase = {
      ...repoBase,
      buscarIdempotencia(scope, actorId, clave) {
        consultasIdem++;
        return repoBase.buscarIdempotencia(scope, actorId, clave);
      },
    };
    let sesionValida = true;
    let llamadasCf02 = 0;
    let llamadasM08 = 0;
    const ambito = crearAmbitoSqliteInicioGras(db, () => ahoraMs + 10_000);
    const autorizacion = {
      revalidar: (_corte: unknown, _ahora: number, actor: { id: string; rol: "cliente" | "propietario" | "administrador" }) =>
        sesionValida
          ? { ok: true as const, valor: actor }
          : { ok: false as const, error: "SESION_REQUERIDA" as const },
    };

    const servicio: OperacionesM05 = {
      ...crearIniciarOperacionGras({
        ambito,
        repo: repoObservado,
        autorizacion: autorizacion as never,
        cf02: {
          consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
          reevaluar: () => {
            llamadasCf02++;
            return { ok: false, error: "SELECCION_INCOMPATIBLE" };
          },
        },
        m02: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
        m08: {
          fijarEnInicio: () => {
            llamadasM08++;
            throw new Error("No debe fijar en replay");
          },
          recuperarPorSujeto: () => null,
        },
        canon,
        generadorIds: {
          nuevoProcesoId: () => "no-usado",
          nuevaRetencionId: () => "no-usado",
        },
      }),
      ...crearConsultarOperacionGras({ ambito, repo: repoObservado, autorizacion: autorizacion as never }),
    };

    const actor = { id: "cliente-01", rol: "cliente" } as const;
    try {
      // Caso 3 y 7: Replay equivalente >24 bloques -> 200 sin nuevas retenciones/obligaciones ni CF02
      const replay200 = servicio.iniciar(actor, "clave-hist-25-bloques", entradaHttpHist);
      assert.equal(replay200.ok, true);
      if (replay200.ok) {
        assert.equal(replay200.valor.replay, true);
        assert.equal(replay200.valor.operacion.clavesDeBloque.length, 25);
        assert.equal(replay200.valor.operacion.venceEn, new Date(ahoraMs + 600_000).toISOString());
      }
      assert.equal(llamadasCf02, 0);
      assert.equal(llamadasM08, 0);
      assert.equal((db.prepare("SELECT COUNT(*) AS n FROM m05_a_retenciones_gras").get() as { n: number }).n, 1);
      assert.equal((db.prepare("SELECT COUNT(*) AS n FROM m08_a_operaciones").get() as { n: number }).n, 1);

      // Caso 4: Replay divergente -> 409 CLAVE_IDEMPOTENTE_INCONGRUENTE
      const divergente = servicio.iniciar(actor, "clave-hist-25-bloques", {
        ...entradaHttpHist,
        clavesDeBloque: bloques25.slice(0, 24).map((b) => b.clave),
      });
      assert.deepEqual(divergente, { ok: false, error: "CLAVE_IDEMPOTENTE_INCONGRUENTE" });

      // Caso 5: Replay con sesion revocada -> 401 antes de consultar idempotencia
      const antesIdem = consultasIdem;
      sesionValida = false;
      const revocada = servicio.iniciar(actor, "clave-hist-25-bloques", entradaHttpHist);
      assert.deepEqual(revocada, { ok: false, error: "SESION_REQUERIDA" });
      assert.equal(consultasIdem, antesIdem);

      // Caso 6: GET historico autorizado (>24 bloques) sin cota comercial -> 200
      sesionValida = true;
      const getHist = servicio.consultar(actor, "proc-hist-25");
      assert.equal(getHist.ok, true);
      if (getHist.ok) {
        assert.equal(getHist.valor.clavesDeBloque.length, 25);
      }
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });
});
