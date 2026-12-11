import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  crearConsultarOperacionGras,
  crearLectorProvisionalM05,
  crearLecturaRetencionesM05,
} from "../../src/reservas/aplicacion/consultar-operacion-gras.js";
import { crearIniciarOperacionGras } from "../../src/reservas/aplicacion/iniciar-operacion-gras.js";
import type {
  Actor,
  Bloque,
  CanonGrasV2,
  Condiciones,
  Escritura,
  FuenteCondicionesCF02,
  Instantanea,
  LecturaTitularM02,
  ObligacionInicioM08,
  Oferta,
  OperacionesM05,
  Referencia,
  RepositorioInicioGras,
  Titularidad,
} from "../../src/reservas/aplicacion/puertos-inicio-gras.js";
import { MIGRACION_PADRES_INICIO_GRAS } from "../../src/reservas/infraestructura/migracion-padres-inicio-gras.js";
import { MIGRACION_RESULTADO_INICIO_GRAS } from "../../src/reservas/infraestructura/migracion-resultado-inicio-gras.js";
import {
  crearAmbitoSqliteInicioGras,
  crearRepositorioInicioGrasSql,
  resolverDbDesdeScope,
} from "../../src/reservas/infraestructura/repositorio-inicio-gras-sql.js";
import {
  RUTAS_OPENAPI_OPERACIONES_GRAS,
  ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
  RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
} from "../../src/reservas/presentacion/openapi-operaciones-gras.js";
import { crearHttpOperacionesGras } from "../../src/reservas/presentacion/http-operaciones-gras.js";
import { COOKIE_SESION } from "../../src/usuarios/presentacion/http-usuarios.js";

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

function crearBaseAislada(nombre: string): { db: DatabaseSync; ruta: string } {
  mkdirSync(RUNTIME_DB_DIR, { recursive: true });
  const ruta = join(RUNTIME_DB_DIR, `${nombre}-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`);
  const db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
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
  return { db, ruta };
}

function construirOferta(
  canon: CanonGrasV2,
  bloques: readonly Bloque[],
  overrides: Partial<Oferta> = {},
): { oferta: Oferta; version: string } {
  const inicioMin = Math.min(...bloques.map((b) => b.inicioMs));
  const finMax = Math.max(...bloques.map((b) => b.finMs));
  const total = bloques.reduce((acc, b) => acc + b.tarifaCentimos, 0);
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
        desdeMs: inicioMin,
        hastaMs: finMax,
      },
      {
        productor: "m05",
        revision: "vacia",
        huella: "3".repeat(64),
        estado: "cubierto",
        desdeMs: inicioMin,
        hastaMs: finMax,
      },
    ],
    bloques,
    unidades: ["unidad-a", "unidad-b"],
    moneda: "PEN",
    modalidad: "eleccion",
    adelanto: { tipo: "porcentaje_pb", valor: 3000 },
    totalCentimos: total,
    adelantoCentimos: Math.round(total * 0.3),
    ...overrides,
  };
  return { oferta, version: canon.canonCondiciones(oferta).sha256 };
}

function crearDobleM08(
  dbResolver: (scope: Escritura) => DatabaseSync,
  fallarAlFijar = false,
): ObligacionInicioM08 {
  let seq = 0;
  return {
    fijarEnInicio(scope, entrada): Referencia {
      if (fallarAlFijar) {
        throw new Error("Fallo simulado en M08 antes del commit");
      }
      seq += 1;
      const obligacionId = `obl-${seq}`;
      const operacionId = `op-${seq}`;
      const db = dbResolver(scope);
      db.prepare(
        `INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms)
         VALUES (?, ?, ?, ?)`,
      ).run(operacionId, obligacionId, entrada.sujeto.procesoId, 1796494500000);
      return {
        obligacionId,
        operacionId,
        receptor: { receptorId: "rec-prop-01", propietarioId: "prop-01" },
        estado: "pendiente_de_aplicacion",
      };
    },
    recuperarPorSujeto(corte, sujeto): Referencia | null {
      const db = resolverDbDesdeScope(corte, false);
      const fila = db
        .prepare(
          `SELECT operacion_id, obligacion_id FROM m08_a_operaciones WHERE proceso_id = ?`,
        )
        .get(sujeto.procesoId) as { operacion_id: string; obligacion_id: string } | undefined;
      if (!fila) return null;
      return {
        obligacionId: fila.obligacion_id,
        operacionId: fila.operacion_id,
        receptor: { receptorId: "rec-prop-01", propietarioId: "prop-01" },
        estado: "pendiente_de_aplicacion",
      };
    },
  };
}

describe("M05 inicio-operacion-gras (tarea 2.1)", () => {
  const AHORA_BASE = Date.UTC(2026, 11, 5, 15, 0, 0); // 2026-12-05 10:00 America/Lima

  const bloquesDosHoras: readonly Bloque[] = [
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

  it("valida sesion, rol ajeno, entrada invalida y cuerpo cerrado por HTTP", async () => {
    const { db, ruta } = crearBaseAislada("http-auth");
    const canon = crearCanonReferencia();
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => AHORA_BASE);
    const { oferta, version } = construirOferta(canon, bloquesDosHoras);

    const cf02: FuenteCondicionesCF02 = {
      consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
      reevaluar: (_scope, _sel, opcion): { ok: true; valor: Condiciones } => ({
        ok: true,
        valor: {
          cobertura: "Libre",
          oferta,
          condicionesVersion: version,
          opcionEfectiva: opcion ?? null,
          requeridoCentimos: opcion === "total" ? 20000 : opcion === "adelanto" ? 6000 : null,
        },
      }),
    };
    const m02: LecturaTitularM02 = {
      titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }),
    };
    const m08 = crearDobleM08((s) => resolverDbDesdeScope(s, true));
    let seq = 0;
    const ops: OperacionesM05 = {
      ...crearIniciarOperacionGras({
        ambito,
        repo,
        cf02,
        m02,
        m08,
        canon,
        generadorIds: {
          nuevoProcesoId: () => `proc-${++seq}`,
          nuevaRetencionId: () => `ret-${seq}`,
        },
      }),
      ...crearConsultarOperacionGras({ ambito, repo }),
    };

    const sesiones = new Map<string, Actor>([
      ["tok-cli", { id: "cliente-01", rol: "cliente" }],
      ["tok-prop", { id: "prop-01", rol: "propietario" }],
    ]);
    const handler = crearHttpOperacionesGras(ops, (t) => sesiones.get(t) ?? null);
    const server = createServer((req, res) => {
      void handler(req, res).then((atendida) => {
        if (!atendida) {
          res.statusCode = 404;
          res.end();
        }
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/operaciones-gras`;

    try {
      // 401 sin sesion
      const r401 = await fetch(baseUrl, { method: "POST" });
      assert.equal(r401.status, 401);
      assert.ok(r401.headers.get("www-authenticate")?.includes("UrbanPulse"));

      // 403 rol propietario
      const r403 = await fetch(baseUrl, {
        method: "POST",
        headers: {
          Cookie: `${COOKIE_SESION}=tok-prop`,
          "Idempotency-Key": "clave-idempotente-0001",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(r403.status, 403);

      // 400 clave idempotente invalida
      const r400Key = await fetch(baseUrl, {
        method: "POST",
        headers: {
          Cookie: `${COOKIE_SESION}=tok-cli`,
          "Idempotency-Key": "corta",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(r400Key.status, 400);

      // 400 fecha inexistente en clave de bloque y campo extra
      const r400Body = await fetch(baseUrl, {
        method: "POST",
        headers: {
          Cookie: `${COOKIE_SESION}=tok-cli`,
          "Idempotency-Key": "clave-idempotente-0002",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: ["g1.gras-01.2026-02-29.10"],
          condicionesVersion: version,
          opcion: "adelanto",
        }),
      });
      assert.equal(r400Body.status, 400);

      // 201 inicio exitoso
      const r201 = await fetch(baseUrl, {
        method: "POST",
        headers: {
          Cookie: `${COOKIE_SESION}=tok-cli`,
          "Idempotency-Key": "clave-idempotente-0003",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: [
            "g1.gras-01.2026-12-06.00",
            "g1.gras-01.2026-12-05.23",
          ],
          condicionesVersion: version,
          opcion: "adelanto",
        }),
      });
      assert.equal(r201.status, 201);
      const body201 = (await r201.json()) as Record<string, unknown>;
      assert.equal(body201.estado, "retenida");
      assert.equal(body201.estadoObligacion, "pendiente");
      assert.equal(body201.requeridoCentimos, 6000);
      assert.deepEqual(body201.clavesDeBloque, [
        "g1.gras-01.2026-12-05.23",
        "g1.gras-01.2026-12-06.00",
      ]);
    } finally {
      server.close();
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("admite seleccion consecutiva >5 bloques y rechaza huecos, pasado y horizonte >30 dias", () => {
    const { db, ruta } = crearBaseAislada("seleccion-bloques");
    const canon = crearCanonReferencia();
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => AHORA_BASE);
    const m02: LecturaTitularM02 = {
      titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }),
    };
    const m08 = crearDobleM08((s) => resolverDbDesdeScope(s, true));

    // 6 bloques consecutivos (18:00 a 24:00 Lima = 23:00 UTC a 05:00 UTC)
    const seisBloques: Bloque[] = [];
    for (let i = 0; i < 6; i++) {
      const inicioMs = Date.UTC(2026, 11, 5, 23 + i, 0, 0);
      const horaLima = (18 + i) % 24;
      const diaLima = 18 + i >= 24 ? "06" : "05";
      seisBloques.push({
        clave: `g1.gras-01.2026-12-${diaLima}.${String(horaLima).padStart(2, "0")}`,
        inicioMs,
        finMs: inicioMs + 3_600_000,
        revisionMalla: 6,
        franja: "nocturna",
        tarifaCentimos: 5000,
      });
    }
    const { oferta: oferta6, version: version6 } = construirOferta(canon, seisBloques, {
      modalidad: "total",
      adelanto: null,
      adelantoCentimos: null,
    });

    let bloquesActuales: readonly Bloque[] = seisBloques;
    let ofertaActual = oferta6;
    let versionActual = version6;
    const cf02: FuenteCondicionesCF02 = {
      consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
      reevaluar: () => ({
        ok: true,
        valor: {
          cobertura: "Libre",
          oferta: ofertaActual,
          condicionesVersion: versionActual,
          opcionEfectiva: "total",
          requeridoCentimos: ofertaActual.totalCentimos,
        },
      }),
    };

    let seq = 0;
    const iniciar = crearIniciarOperacionGras({
      ambito,
      repo,
      cf02,
      m02,
      m08,
      canon,
      generadorIds: {
        nuevoProcesoId: () => `proc-6b-${++seq}`,
        nuevaRetencionId: () => `ret-6b-${seq}`,
      },
    });

    try {
      // >5 bloques consecutivos debe funcionar
      const ok6 = iniciar.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-seis-bloques-01",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: seisBloques.map((b) => b.clave),
          condicionesVersion: version6,
        },
      );
      assert.equal(ok6.ok, true);
      if (ok6.ok) {
        assert.equal(ok6.valor.operacion.clavesDeBloque.length, 6);
        assert.equal(ok6.valor.operacion.totalCentimos, 30000);
      }

      // Hueco entre bloques -> SELECCION_INCOMPATIBLE
      bloquesActuales = [seisBloques[0], seisBloques[2]];
      ({ oferta: ofertaActual, version: versionActual } = construirOferta(
        canon,
        bloquesActuales,
        { modalidad: "total", adelanto: null, adelantoCentimos: null },
      ));
      const hueco = iniciar.iniciar(
        { id: "cliente-02", rol: "cliente" },
        "clave-hueco-bloques-01",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesActuales.map((b) => b.clave),
          condicionesVersion: versionActual,
        },
      );
      assert.deepEqual(hueco, { ok: false, error: "SELECCION_INCOMPATIBLE" });

      // Bloque en el pasado -> SELECCION_INCOMPATIBLE
      const bloquePasado: Bloque = {
        clave: "g1.gras-01.2026-12-05.09",
        inicioMs: AHORA_BASE - 3_600_000,
        finMs: AHORA_BASE,
        revisionMalla: 6,
        franja: "diurna",
        tarifaCentimos: 5000,
      };
      ({ oferta: ofertaActual, version: versionActual } = construirOferta(
        canon,
        [bloquePasado],
        { modalidad: "total", adelanto: null, adelantoCentimos: null },
      ));
      const pasado = iniciar.iniciar(
        { id: "cliente-02", rol: "cliente" },
        "clave-pasado-bloques-01",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: [bloquePasado.clave],
          condicionesVersion: versionActual,
        },
      );
      assert.deepEqual(pasado, { ok: false, error: "SELECCION_INCOMPATIBLE" });

      // Horizonte > 30 fechas civiles (dia 31 = 2027-01-04) -> SELECCION_INCOMPATIBLE
      const bloqueFueraHorizonte: Bloque = {
        clave: "g1.gras-01.2027-01-04.10",
        inicioMs: Date.UTC(2027, 0, 4, 15, 0, 0),
        finMs: Date.UTC(2027, 0, 4, 16, 0, 0),
        revisionMalla: 6,
        franja: "diurna",
        tarifaCentimos: 5000,
      };
      ({ oferta: ofertaActual, version: versionActual } = construirOferta(
        canon,
        [bloqueFueraHorizonte],
        { modalidad: "total", adelanto: null, adelantoCentimos: null },
      ));
      const fuera = iniciar.iniciar(
        { id: "cliente-02", rol: "cliente" },
        "clave-horizonte-bloques-01",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: [bloqueFueraHorizonte.clave],
          condicionesVersion: versionActual,
        },
      );
      assert.deepEqual(fuera, { ok: false, error: "SELECCION_INCOMPATIBLE" });
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("revalida cambio de titular M02, version CF02 obsoleta, colision y rollback ante fallo M08", () => {
    const { db, ruta } = crearBaseAislada("revalidacion-rollback");
    const canon = crearCanonReferencia();
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => AHORA_BASE);
    const { oferta, version } = construirOferta(canon, bloquesDosHoras);

    let titularActual: Titularidad = { propietarioId: "prop-01", revisionTitular: "t-7" };
    let coberturaActual: Condiciones = {
      cobertura: "Libre",
      oferta,
      condicionesVersion: version,
      opcionEfectiva: "adelanto",
      requeridoCentimos: 6000,
    };

    const cf02: FuenteCondicionesCF02 = {
      consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
      reevaluar: () => ({ ok: true, valor: coberturaActual }),
    };
    const m02: LecturaTitularM02 = { titular: () => titularActual };

    try {
      // 1. Fallo en M08 hace rollback total de padres e instantanea
      const m08Falla = crearDobleM08((s) => resolverDbDesdeScope(s, true), true);
      const iniciarConFallo = crearIniciarOperacionGras({
        ambito,
        repo,
        cf02,
        m02,
        m08: m08Falla,
        canon,
        generadorIds: { nuevoProcesoId: () => "proc-rb", nuevaRetencionId: () => "ret-rb" },
      });
      const resFallo = iniciarConFallo.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-rollback-0001",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: version,
          opcion: "adelanto",
        },
      );
      assert.deepEqual(resFallo, { ok: false, error: "RESULTADO_INCIERTO" });
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_a_inicios_gras").get() as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_a_instantaneas_gras").get() as { n: number }).n,
        0,
      );

      // 2. Cambio de titular M02 -> REVISION_COMERCIAL_DESACTUALIZADA
      const m08Ok = crearDobleM08((s) => resolverDbDesdeScope(s, true));
      const iniciarOk = crearIniciarOperacionGras({
        ambito,
        repo,
        cf02,
        m02,
        m08: m08Ok,
        canon,
        generadorIds: { nuevoProcesoId: () => "proc-ok-1", nuevaRetencionId: () => "ret-ok-1" },
      });
      titularActual = { propietarioId: "prop-02", revisionTitular: "t-8" };
      const resTitular = iniciarOk.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-titular-0001",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: version,
          opcion: "adelanto",
        },
      );
      assert.deepEqual(resTitular, {
        ok: false,
        error: "REVISION_COMERCIAL_DESACTUALIZADA",
      });

      // 3. Version comercial obsoleta -> REVISION_COMERCIAL_DESACTUALIZADA
      titularActual = { propietarioId: "prop-01", revisionTitular: "t-7" };
      const resObsoleta = iniciarOk.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-obsoleta-0001",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: "0".repeat(64),
          opcion: "adelanto",
        },
      );
      assert.deepEqual(resObsoleta, {
        ok: false,
        error: "REVISION_COMERCIAL_DESACTUALIZADA",
      });

      // 4. Exito de cliente-01, luego cliente-02 colisiona sobre unidades, y cliente-01 tiene RETENCION_ACTIVA_EXISTENTE
      const exito1 = iniciarOk.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-exito-000001",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: version,
          opcion: "adelanto",
        },
      );
      assert.equal(exito1.ok, true);

      const dobleActivo = iniciarOk.iniciar(
        { id: "cliente-01", rol: "cliente" },
        "clave-otra-retencion-01",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: version,
          opcion: "adelanto",
        },
      );
      assert.deepEqual(dobleActivo, { ok: false, error: "RETENCION_ACTIVA_EXISTENTE" });

      const colisionOtro = iniciarOk.iniciar(
        { id: "cliente-02", rol: "cliente" },
        "clave-colision-0001",
        {
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
          condicionesVersion: version,
          opcion: "adelanto",
        },
      );
      assert.deepEqual(colisionOtro, { ok: false, error: "COBERTURA_INSUFICIENTE" });

      // LecturaRetencionesM05 para CF02 reporta evidencia acreditada y retencion activa, sin colision en adyacente
      const lecturaM05 = crearLecturaRetencionesM05(repo, {
        evaluarCobertura: (_corte, consulta, retenciones) => [
          {
            productor: "m05",
            revision: retenciones.length === 0 ? "vacia-acreditada" : retenciones[0].retencionId,
            huella: "3".repeat(64),
            estado: "cubierto",
            desdeMs: consulta.inicioMs,
            hastaMs: consulta.finMs,
          },
        ],
      });
      const leidoSolapado = ambito.enLectura((corte, ahora) =>
        lecturaM05.leer(corte, {
          establecimientoId: "est-01",
          unidades: ["unidad-a"],
          inicioMs: bloquesDosHoras[0].inicioMs,
          finMs: bloquesDosHoras[0].finMs,
          ahoraMs: ahora,
        }),
      );
      assert.equal(leidoSolapado.retenciones.length, 1);
      assert.equal(leidoSolapado.evidencia[0].productor, "m05");

      const leidoAdyacente = ambito.enLectura((corte, ahora) =>
        lecturaM05.leer(corte, {
          establecimientoId: "est-01",
          unidades: ["unidad-a"],
          inicioMs: bloquesDosHoras[1].finMs,
          finMs: bloquesDosHoras[1].finMs + 3_600_000,
          ahoraMs: ahora,
        }),
      );
      assert.equal(leidoAdyacente.retenciones.length, 0);
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("aplica cuota de 5 inicios en 60 s con vencimiento exacto en ahora - 60000 ms", () => {
    const canon = crearCanonReferencia();
    const { oferta, version } = construirOferta(canon, bloquesDosHoras);
    let ahora = 1_796_500_000_000;
    const adquisiciones = [
      ahora - 59_000,
      ahora - 40_000,
      ahora - 30_000,
      ahora - 20_000,
      ahora - 10_000,
    ];

    const repoDoble: RepositorioInicioGras = {
      buscarIdempotencia: () => null,
      procesosConRetencionActivaCliente: () => [],
      adquisicionesRecientesCliente: (_corte, _cli, desdeExclusivoMs) =>
        adquisiciones.filter((t) => t > desdeExclusivoMs),
      retencionesActivasPorUnidades: () => [],
      guardarPadresEInstantanea: () => {},
      guardarResultadoEIdempotencia: () => {},
      leerInstantaneaPorProceso: () => null,
      leerOperacionPorProceso: () => null,
    };

    const iniciar = crearIniciarOperacionGras({
      ambito: {
        enLectura: (fn) => fn({} as never, ahora),
        enEscritura: (fn) => fn({} as never, ahora),
      },
      repo: repoDoble,
      cf02: {
        consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
        reevaluar: () => ({
          ok: true,
          valor: {
            cobertura: "Libre",
            oferta,
            condicionesVersion: version,
            opcionEfectiva: "adelanto",
            requeridoCentimos: 6000,
          },
        }),
      },
      m02: { titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }) },
      m08: {
        fijarEnInicio: () => ({
          obligacionId: "obl-q",
          operacionId: "op-q",
          receptor: { receptorId: "rec-1", propietarioId: "prop-01" },
          estado: "pendiente_de_aplicacion",
        }),
        recuperarPorSujeto: () => null,
      },
      canon,
      generadorIds: { nuevoProcesoId: () => "proc-q", nuevaRetencionId: () => "ret-q" },
    });

    // Con 5 adquisiciones dentro de <60s -> LIMITE_INICIOS_EXCEDIDO con Retry-After = 1 s
    const bloqueado = iniciar.iniciar(
      { id: "cliente-01", rol: "cliente" },
      "clave-cuota-bloqueo-01",
      {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
        condicionesVersion: version,
        opcion: "adelanto",
      },
    );
    assert.deepEqual(bloqueado, {
      ok: false,
      error: "LIMITE_INICIOS_EXCEDIDO",
      retryAfterSegundos: 1,
    });

    // Avanzar 1000 ms: la primera queda exactamente en ahora - 60000 ms (vencida a igualdad)
    ahora += 1000;
    const permitido = iniciar.iniciar(
      { id: "cliente-01", rol: "cliente" },
      "clave-cuota-permitido-01",
      {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
        condicionesVersion: version,
        opcion: "adelanto",
      },
    );
    assert.equal(permitido.ok, true);
  });

  it("distingue evidencia M05 suficiente, ausente, insuficiente, vencida/revocada, exclusiones y colision (OBS-A2-05)", () => {
    const { db, ruta } = crearBaseAislada("obs-a2-05");
    const canon = crearCanonReferencia();
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => AHORA_BASE);
    const { oferta, version } = construirOferta(canon, bloquesDosHoras);
    const m02: LecturaTitularM02 = {
      titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }),
    };
    const m08 = crearDobleM08((s) => resolverDbDesdeScope(s, true));
    const cf02: FuenteCondicionesCF02 = {
      consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
      reevaluar: () => ({
        ok: true,
        valor: {
          cobertura: "Libre",
          oferta,
          condicionesVersion: version,
          opcionEfectiva: "adelanto",
          requeridoCentimos: 6000,
        },
      }),
    };

    type EstadoAcreditacion = {
      obs01Estado: "vigente" | "vencido" | "revocado" | "ausente";
      reservasConfirmadasCubiertas: boolean;
      exclusionAcreditada: boolean;
      ventanaHastaMs: number;
    };
    let estado: EstadoAcreditacion = {
      obs01Estado: "vigente",
      reservasConfirmadasCubiertas: true,
      exclusionAcreditada: false,
      ventanaHastaMs: bloquesDosHoras[1].finMs,
    };

    const lecturaM05 = crearLecturaRetencionesM05(repo, {
      evaluarCobertura: (_corte, consulta, retenciones) => {
        if (estado.obs01Estado !== "vigente") return [];
        if (!estado.reservasConfirmadasCubiertas && !estado.exclusionAcreditada) return [];
        const revision = retenciones.length === 0 ? "m05-acr-1" : retenciones[0].retencionId;
        return [
          {
            productor: "m05",
            revision,
            huella: "5".repeat(64),
            estado: estado.exclusionAcreditada ? "excluido" : "cubierto",
            desdeMs: consulta.inicioMs,
            hastaMs: estado.ventanaHastaMs,
          },
        ];
      },
    });

    const consulta = {
      establecimientoId: "est-01",
      unidades: ["unidad-a", "unidad-b"],
      inicioMs: bloquesDosHoras[0].inicioMs,
      finMs: bloquesDosHoras[1].finMs,
      ahoraMs: AHORA_BASE,
    };

    try {
      // 1. Lista vacia con cobertura vigente
      const c1 = ambito.enLectura((corte) => lecturaM05.leer(corte, consulta));
      assert.equal(c1.retenciones.length, 0);
      assert.equal(c1.evidencia.length, 1);
      assert.equal(c1.evidencia[0].estado, "cubierto");

      // 2. Lista vacia sin acreditacion (OBS01 ausente)
      estado.obs01Estado = "ausente";
      const c2 = ambito.enLectura((corte) => lecturaM05.leer(corte, consulta));
      assert.equal(c2.retenciones.length, 0);
      assert.equal(c2.evidencia.length, 0);

      // 3. Cobertura insuficiente (ventana parcial)
      estado.obs01Estado = "vigente";
      estado.ventanaHastaMs = bloquesDosHoras[0].finMs;
      const c3 = ambito.enLectura((corte) => lecturaM05.leer(corte, consulta));
      assert.equal(c3.evidencia.length, 1);
      assert.ok(c3.evidencia[0].hastaMs < consulta.finMs);

      // 4. Evidencia vencida o revocada
      estado.ventanaHastaMs = bloquesDosHoras[1].finMs;
      estado.obs01Estado = "vencido";
      assert.equal(ambito.enLectura((corte) => lecturaM05.leer(corte, consulta)).evidencia.length, 0);
      estado.obs01Estado = "revocado";
      assert.equal(ambito.enLectura((corte) => lecturaM05.leer(corte, consulta)).evidencia.length, 0);

      // 5. Reservas confirmadas no cubiertas
      estado.obs01Estado = "vigente";
      estado.reservasConfirmadasCubiertas = false;
      estado.exclusionAcreditada = false;
      assert.equal(ambito.enLectura((corte) => lecturaM05.leer(corte, consulta)).evidencia.length, 0);

      // 6. Exclusion debidamente acreditada
      estado.exclusionAcreditada = true;
      const c6 = ambito.enLectura((corte) => lecturaM05.leer(corte, consulta));
      assert.equal(c6.evidencia.length, 1);
      assert.equal(c6.evidencia[0].estado, "excluido");

      // 7. Retencion activa incompatible
      estado.reservasConfirmadasCubiertas = true;
      estado.exclusionAcreditada = false;
      const iniciar = crearIniciarOperacionGras({
        ambito,
        repo,
        cf02,
        m02,
        m08,
        canon,
        generadorIds: { nuevoProcesoId: () => "proc-obs5", nuevaRetencionId: () => "ret-obs5" },
      });
      const ok = iniciar.iniciar({ id: "cliente-01", rol: "cliente" }, "clave-obs-a2-05-0001", {
        establecimientoId: "est-01",
        recursoId: "gras-01",
        clavesDeBloque: bloquesDosHoras.map((b) => b.clave),
        condicionesVersion: version,
        opcion: "adelanto",
      });
      assert.equal(ok.ok, true);
      const c7 = ambito.enLectura((corte) => lecturaM05.leer(corte, consulta));
      assert.equal(c7.retenciones.length, 1);
      assert.equal(c7.evidencia[0].estado, "cubierto");
    } finally {
      db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("R4 D2: admite 24 bloques consecutivos (cruce medianoche) -> 201, rechaza 25 -> 409 sin efectos, valida 413/415/GET 400 y paridad OpenAPI", async () => {
    const { db, ruta } = crearBaseAislada("r4-d2-cota-24");
    const canon = crearCanonReferencia();
    const repo = crearRepositorioInicioGrasSql();
    const ambito = crearAmbitoSqliteInicioGras(db, () => AHORA_BASE);
    const m02: LecturaTitularM02 = {
      titular: () => ({ propietarioId: "prop-01", revisionTitular: "t-7" }),
    };
    const m08 = crearDobleM08((s) => resolverDbDesdeScope(s, true));

    const crearBloques = (cantidad: number): Bloque[] => {
      const lista: Bloque[] = [];
      for (let i = 0; i < cantidad; i++) {
        // Inicia 18:00 Lima (23:00 UTC) del 2026-12-05, cruza medianoche
        const inicioMs = Date.UTC(2026, 11, 5, 23 + i, 0, 0);
        const totalHorasLima = 18 + i;
        const diaOffset = Math.floor(totalHorasLima / 24);
        const horaLima = totalHorasLima % 24;
        const diaLima = String(5 + diaOffset).padStart(2, "0");
        lista.push({
          clave: `g1.gras-01.2026-12-${diaLima}.${String(horaLima).padStart(2, "0")}`,
          inicioMs,
          finMs: inicioMs + 3_600_000,
          revisionMalla: 6,
          franja: horaLima >= 6 && horaLima < 18 ? "diurna" : "nocturna",
          tarifaCentimos: 5000,
        });
      }
      return lista;
    };

    const bloques24 = crearBloques(24);
    const bloques25 = crearBloques(25);
    const { oferta: oferta24, version: version24 } = construirOferta(canon, bloques24, {
      modalidad: "total",
      adelanto: null,
      adelantoCentimos: null,
    });
    const { oferta: oferta25, version: version25 } = construirOferta(canon, bloques25, {
      modalidad: "total",
      adelanto: null,
      adelantoCentimos: null,
    });

    let llamadasReevaluar = 0;
    const cf02: FuenteCondicionesCF02 = {
      consultar: () => ({ ok: false, error: "NO_ENCONTRADO" }),
      reevaluar: (_scope, sel) => {
        llamadasReevaluar++;
        const es25 = sel.clavesDeBloque.length === 25;
        const of = es25 ? oferta25 : oferta24;
        const ver = es25 ? version25 : version24;
        return {
          ok: true,
          valor: {
            cobertura: "Libre",
            oferta: of,
            condicionesVersion: ver,
            opcionEfectiva: "total",
            requeridoCentimos: of.totalCentimos,
          },
        };
      },
    };

    let seq = 0;
    const operaciones: OperacionesM05 = {
      ...crearIniciarOperacionGras({
        ambito,
        repo,
        cf02,
        m02,
        m08,
        canon,
        generadorIds: {
          nuevoProcesoId: () => `proc-r4-${++seq}`,
          nuevaRetencionId: () => `ret-r4-${seq}`,
        },
      }),
      ...crearConsultarOperacionGras({ ambito, repo }),
    };

    const handler = crearHttpOperacionesGras(operaciones, async (token) =>
      token === "tok-cliente-r4" ? { id: "cliente-01", rol: "cliente" } : null,
    );
    const server = createServer((req, res) => {
      void handler(req, res).then((atendido) => {
        if (!atendido) {
          res.statusCode = 404;
          res.end();
        }
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Caso 1: Nueva adquisicion de 24 bloques (cruce medianoche) -> 201
      const r24 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json; charset=utf-8",
          cookie: `${COOKIE_SESION}=tok-cliente-r4`,
          "idempotency-key": "clave-r4-24-bloques-01",
        },
        body: JSON.stringify({
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloques24.map((b) => b.clave),
          condicionesVersion: version24,
        }),
      });
      assert.equal(r24.status, 201);
      const b24 = (await r24.json()) as { clavesDeBloque: string[]; totalCentimos: number };
      assert.equal(b24.clavesDeBloque.length, 24);
      assert.equal(b24.totalCentimos, 24 * 5000);
      assert.equal(llamadasReevaluar, 1);

      // Caso 2: Nueva adquisicion de 25 bloques -> 409 SELECCION_INCOMPATIBLE sin efectos ni llamar CF02
      const r25 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=tok-cliente-r4`,
          "idempotency-key": "clave-r4-25-bloques-01",
        },
        body: JSON.stringify({
          establecimientoId: "est-01",
          recursoId: "gras-01",
          clavesDeBloque: bloques25.map((b) => b.clave),
          condicionesVersion: version25,
        }),
      });
      assert.equal(r25.status, 409);
      const b25 = (await r25.json()) as { error: string };
      assert.equal(b25.error, "SELECCION_INCOMPATIBLE");
      assert.equal(llamadasReevaluar, 1);
      const totalInicios = db.prepare("SELECT COUNT(*) AS n FROM m05_a_inicios_gras").get() as { n: number };
      assert.equal(totalInicios.n, 1);

      // 415 tipo_contenido_no_admitido, 413 solicitud_demasiado_grande, GET 400 query no admitida
      const r415 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "text/plain",
          cookie: `${COOKIE_SESION}=tok-cliente-r4`,
          "idempotency-key": "clave-r4-415-00000001",
        },
        body: "{}",
      });
      assert.equal(r415.status, 415);

      const r413 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=tok-cliente-r4`,
          "idempotency-key": "clave-r4-413-00000001",
        },
        body: JSON.stringify({ relleno: "x".repeat(16_400) }),
      });
      assert.equal(r413.status, 413);

      const rGet400 = await fetch(`${base}/api/v1/operaciones-gras/proc-r4-1?extra=1`, {
        headers: { cookie: `${COOKIE_SESION}=tok-cliente-r4` },
      });
      assert.equal(rGet400.status, 400);

      // Paridad OpenAPI R4 en fragmento A2
      const schemaPost = ESQUEMAS_OPENAPI_OPERACIONES_GRAS.IncrementoAGrasIniciarOperacionGrasPost;
      assert.equal("maxItems" in schemaPost.properties.clavesDeBloque, false);
      assert.ok("413" in RUTAS_OPENAPI_OPERACIONES_GRAS["/operaciones-gras"].post.responses);
      assert.ok("415" in RUTAS_OPENAPI_OPERACIONES_GRAS["/operaciones-gras"].post.responses);
      assert.ok("400" in RUTAS_OPENAPI_OPERACIONES_GRAS["/operaciones-gras/{procesoId}"].get.responses);
      assert.ok("WWW-Authenticate" in RESPUESTAS_OPENAPI_OPERACIONES_GRAS.IncrementoAGrasError401.headers);
      assert.equal(RESPUESTAS_OPENAPI_OPERACIONES_GRAS.IncrementoAGrasError429.headers["Retry-After"].schema.minimum, 1);
    } finally {
      server.close();
      db.close();
      rmSync(ruta, { force: true });
    }
  });
});
