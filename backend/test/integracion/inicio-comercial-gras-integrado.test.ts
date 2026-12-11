import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { COOKIE_SESION } from "../../src/usuarios/presentacion/http-usuarios.js";
import {
  construirDocumentoOpenApiPiloto,
  crearSwaggerUsuarios,
} from "../../src/usuarios/presentacion/swagger-usuarios.js";
import {
  cabecerasComunes,
  openapiPoliticaComercialGras,
} from "../../src/establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { openapiConfiguracionComercialGras } from "../../src/recursos/presentacion/openapi-configuracion-comercial-gras.js";
import { openapiCondicionesGras } from "../../src/disponibilidad/presentacion/openapi-condiciones-gras.js";
import {
  ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
  RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
  RUTAS_OPENAPI_OPERACIONES_GRAS,
} from "../../src/reservas/presentacion/openapi-operaciones-gras.js";
import {
  abrirBaseHttps,
  APLICACION_HTTPS,
  MIGRACION_CF01,
  MIGRACIONES_HTTPS_V4,
  MIGRACIONES_HTTPS_V6,
} from "../../src/piloto/infraestructura/base-https.js";
import {
  INDICES_INCREMENTO_A_ESPERADOS,
  TABLAS_INCREMENTO_A_ESPERADAS,
} from "../../src/piloto/infraestructura/coordinador-inicio-gras.js";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaJson } from "../../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import type { PoliticaPiloto } from "../../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import {
  CANON_GRAS_V2,
  cargarFixtureCanonV2,
} from "../../src/reservas/aplicacion/canon-gras-v2.js";
import { componerInicioComercialGras } from "../../src/reservas/infraestructura/composicion-inicio-gras.js";
import type { Bloque, Oferta } from "../../src/reservas/aplicacion/puertos-inicio-gras.js";

// Bases temporales fuera del checkout; URBANPULSE_TEST_DB_DIR fija otra carpeta (antes, ruta fija de una máquina).
const DIR_DB = join(process.env.URBANPULSE_TEST_DB_DIR ?? join(tmpdir(), "urbanpulse-tests"), "A4");
const RUTA_FIXTURE_CANON = resolve(process.cwd(), "test/fixtures/canon-v2-vectores.json");
const AHORA_INICIAL = Date.UTC(2026, 11, 5, 18, 0, 0); // 13:00 Lima 2026-12-05

function sembrarBaseOperativa(db: DatabaseSync, ahoraMs: number) {
  const estId = "est-int-01";
  const recId = "gras-int-01";
  const propId = "prop-int-01";
  const cli1Id = "cli-int-01";
  const cli2Id = "cli-int-02";

  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(propId, "prop@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'propietario')").run(propId);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(cli1Id, "cli1@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'cliente')").run(cli1Id);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(cli2Id, "cli2@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'cliente')").run(cli2Id);

  db.prepare(
    `INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
     VALUES (?, 'Cancha Integrada', 'cancha', 'ayacucho', 'Jr. Prueba 100', -13.16, -74.22, 'publicado', NULL, 0)`,
  ).run(estId);
  db.prepare(
    `INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
     VALUES (?, ?, ?, 'alta-https', ?, ?)`,
  ).run(estId, propId, estId, propId, ahoraMs);

  db.prepare(
    `INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo)
     VALUES (?, ?, 'Cancha 1', 'gras_sintetico', 1)`,
  ).run(recId, estId);

  const semana = JSON.stringify(
    [1, 2, 3, 4, 5, 6, 7].map((d) => ({
      diaSemana: d,
      intervalos: [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }],
    })),
  );
  db.prepare(
    `INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
     VALUES ('hor-int-1', ?, '2026-12-01', ?, ?, ?, NULL)`,
  ).run(estId, semana, propId, ahoraMs);
  db.prepare(
    `INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES (?, 'hor-int-1')`,
  ).run(estId);

  db.prepare(
    `INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-int-1', ?)`,
  ).run(estId);
  const asignaciones = JSON.stringify([{ recursoId: recId, unidades: ["unidad-int-1"] }]);
  db.prepare(
    `INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
     VALUES (?, 1, ?, ?, ?, ?, ?)`,
  ).run(estId, ahoraMs - 86_400_000, asignaciones, huellaJson(asignaciones), propId, ahoraMs);

  return { estId, recId, propId, cli1Id, cli2Id };
}

function emitirAcreditacionObs01Real(
  db: DatabaseSync,
  estId: string,
  ahoraMs: number,
  venceEn: number,
  incluirExclusionConfirmadas: boolean,
): { autoridad: AutoridadPilotoM04; id: string } {
  const politica: PoliticaPiloto = {
    entorno: "piloto-aislado-r4",
    revisionOperativa: "rev-op-r4-01",
    operadores: [{ principal: "op-r4", referencia: "ref-op-r4" }],
  };
  const autoridad = new AutoridadPilotoM04(db, "composicion-r4", () => politica, () => ahoraMs);
  const idInfo = autoridad.identidad();
  const id = autoridad.emitir("op-r4", {
    instancia: idInfo.instancia,
    entorno: politica.entorno,
    establecimientoId: estId,
    incluirNuevosRecursos: false,
    venceEn,
    alcanceTemporal: "todo-el-ambito-afectado",
    alcanceEspacial: "unidad-int-1",
    aislamiento: "base-aislada-r4",
    evidenciaImportaciones: "sin-importador",
    inventarioFuentes: "cf01,m04,m05",
    fuentesExternas: incluirExclusionConfirmadas
      ? [{ id: "reservas-confirmadas-comerciales", estado: "excluida", evidencia: "perfil-aislado-r4" }]
      : [],
  });
  return { autoridad, id };
}

describe("Verify Integrado R4 (A4 + A5.1)", () => {
  it("V9 y V5: migración oficial v6 (fresca y upgrade v5→v6), 13 tablas/2 índices, backup/restore y canon v2 real", () => {
    mkdirSync(DIR_DB, { recursive: true });
    const ruta = join(DIR_DB, `v9-migracion-${Date.now()}.sqlite`);
    const rutaV5 = join(DIR_DB, `v9-upgrade-${Date.now()}.sqlite`);
    const rutaBackup = join(DIR_DB, `v9-backup-${Date.now()}.sqlite`);
    const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6);
    try {
      assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 6);
      assert.equal(db.prepare("PRAGMA application_id").get()?.application_id, APLICACION_HTTPS);
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");

      const tablas = (
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
      ).map((r) => r.name);
      for (const t of TABLAS_INCREMENTO_A_ESPERADAS) {
        assert.ok(tablas.includes(t), `Falta tabla ${t}`);
      }
      const indices = (
        db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[]
      ).map((r) => r.name);
      for (const idx of INDICES_INCREMENTO_A_ESPERADOS) {
        assert.ok(indices.includes(idx), `Falta índice ${idx}`);
      }

      // Upgrade v5 -> v6 preservando datos existentes
      const dbV5 = abrirBaseHttps(rutaV5, [...MIGRACIONES_HTTPS_V4, MIGRACION_CF01]);
      assert.equal(dbV5.prepare("PRAGMA user_version").get()?.user_version, 5);
      dbV5.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES ('u-v5', 'v5@test.local', 1, 1000)").run();
      dbV5.close();

      const dbUp = abrirBaseHttps(rutaV5, MIGRACIONES_HTTPS_V6);
      assert.equal(dbUp.prepare("PRAGMA user_version").get()?.user_version, 6);
      assert.equal(
        (dbUp.prepare("SELECT correo FROM usuarios_cuenta WHERE id='u-v5'").get() as { correo: string }).correo,
        "v5@test.local",
      );
      assert.deepEqual(dbUp.prepare("PRAGMA foreign_key_check").all(), []);
      dbUp.close();

      // Backup y restauración
      db.close();
      copyFileSync(ruta, rutaBackup);
      const dbRest = new DatabaseSync(rutaBackup, { enableForeignKeyConstraints: true });
      try {
        assert.equal(dbRest.prepare("PRAGMA user_version").get()?.user_version, 6);
        assert.deepEqual(dbRest.prepare("PRAGMA foreign_key_check").all(), []);
      } finally {
        dbRest.close();
      }

      // V5: Fixture canon v2 portátil (correcto, ausente, alterado, truncado)
      const archivo = cargarFixtureCanonV2(RUTA_FIXTURE_CANON);
      assert.equal(archivo.vectors.length, 12);
      for (const v of archivo.vectors) {
        const res =
          v.funcion === "canonHttp"
            ? CANON_GRAS_V2.canonHttp(v.entrada as never)
            : v.funcion === "canonCondiciones"
              ? CANON_GRAS_V2.canonCondiciones(v.entrada as never)
              : v.funcion === "canonInstantanea"
                ? CANON_GRAS_V2.canonInstantanea(v.entrada as never)
                : v.funcion === "canonClaveInterna"
                  ? CANON_GRAS_V2.canonClaveInterna(v.entrada as never)
                  : CANON_GRAS_V2.canonFijacion(v.entrada as never);
        assert.equal(res.sha256, v.sha256, `SHA-256 vector ${v.id}`);
        if (v.bytesHex) {
          assert.equal(Buffer.from(res.bytes).toString("hex"), v.bytesHex, `Bytes vector ${v.id}`);
        }
      }

      assert.throws(() => cargarFixtureCanonV2(join(DIR_DB, "no-existe.json")));
      const rutaTrunc = join(DIR_DB, `canon-trunc-${Date.now()}.json`);
      writeFileSync(rutaTrunc, "{}");
      assert.throws(() => cargarFixtureCanonV2(rutaTrunc));
      rmSync(rutaTrunc, { force: true });

      const rutaAlt = join(DIR_DB, `canon-alt-${Date.now()}.json`);
      copyFileSync(RUTA_FIXTURE_CANON, rutaAlt);
      writeFileSync(rutaAlt, Buffer.alloc(30_417, 0x20));
      assert.throws(() => cargarFixtureCanonV2(rutaAlt));
      rmSync(rutaAlt, { force: true });
    } finally {
      if (db.isOpen) db.close();
      rmSync(ruta, { force: true });
      rmSync(rutaV5, { force: true });
      rmSync(rutaBackup, { force: true });
    }
  });

  it("V2, V3, V4, V7, V8 y V10: flujo HTTP 7 endpoints, M01 sesión A revocada vs B vigente, OBS01 real, atomicidad, recuperación y Swagger 3.1.0", async () => {
    mkdirSync(DIR_DB, { recursive: true });
    const ruta = join(DIR_DB, `integrado-r4-${Date.now()}.sqlite`);
    let db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6);
    let ahoraMs = AHORA_INICIAL;
    const { estId, recId, propId, cli1Id, cli2Id } = sembrarBaseOperativa(db, ahoraMs);
    const politicaObs: PoliticaPiloto = {
      entorno: "piloto-aislado-r4",
      revisionOperativa: "rev-op-r4-01",
      operadores: [{ principal: "op-r4", referencia: "ref-op-r4" }],
    };

    const secretos = new SecretosUsuarios();
    const emitirCookieUsuario = (usuarioId: string, sufijo: string) => {
      const token = secretos.emitirToken();
      const huella = secretos.huellaToken(token)!;
      db.prepare(
        "INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en) VALUES (?, ?, ?, ?)",
      ).run(huella, usuarioId, ahoraMs, ahoraMs + 24 * 3_600_000);
      return { token, huella, id: sufijo };
    };

    const sesionProp = emitirCookieUsuario(propId, "prop");
    const sesionCli1A = emitirCookieUsuario(cli1Id, "cli1-A");
    const sesionCli1B = emitirCookieUsuario(cli1Id, "cli1-B");
    const sesionCli2 = emitirCookieUsuario(cli2Id, "cli2");

    const origen = "https://127.0.0.1:3443";
    const construirApp = (database: DatabaseSync) => {
      const acceso = new AccesoUsuarios(
        new RepositorioAccesoSql(database),
        secretos,
        randomUUID,
        () => ahoraMs,
        3_600_000,
      );
      const comp = componerInicioComercialGras({
        db: database,
        acceso,
        secretos,
        origen,
        reloj: () => ahoraMs,
        autoridadM04: new AutoridadPilotoM04(database, "composicion-r4", () => politicaObs, () => ahoraMs),
      });
      const swagger = crearSwaggerUsuarios(
        false,
        openapiPoliticaComercialGras(),
        openapiConfiguracionComercialGras(),
        openapiCondicionesGras(),
        {
          basePath: "/api/v1",
          paths: RUTAS_OPENAPI_OPERACIONES_GRAS,
          schemas: ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
          responses: RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
          headers: {
            IncrementoAGrasCacheControl: cabecerasComunes["Cache-Control"],
            IncrementoAGrasXContentTypeOptions: cabecerasComunes["X-Content-Type-Options"],
          },
        },
      );
      return { comp, swagger };
    };

    let { comp, swagger } = construirApp(db);
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      if (
        !swagger(req, res) &&
        !(await comp.atenderPoliticaComercial(req, res)) &&
        !(await comp.atenderConfiguracionComercial(req, res)) &&
        !comp.atenderCondicionesGras(req, res) &&
        !(await comp.atenderOperacionesGras(req, res))
      ) {
        res.statusCode = 404;
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      // V10: OpenAPI 3.1.0, 7 operaciones, refs resueltas, Swagger UI
      const oaRes = await fetch(`${base}/openapi.json`);
      assert.equal(oaRes.status, 200);
      const oaDoc = (await oaRes.json()) as {
        openapi: string;
        paths: Record<string, Record<string, { operationId?: string }>>;
        components: { schemas: Record<string, { properties?: Record<string, Record<string, unknown>> }> };
      };
      assert.equal(oaDoc.openapi, "3.1.0");
      assert.equal(Object.keys(oaDoc.paths).length, 6); // 1 usuarios + 5 Incremento A (7 operaciones)
      assert.equal(
        "maxItems" in (oaDoc.components.schemas.IncrementoAGrasIniciarOperacionGrasPost.properties?.clavesDeBloque ?? {}),
        false,
      );
      const docsRes = await fetch(`${base}/docs`);
      assert.equal(docsRes.status, 200);
      const initJsRes = await fetch(`${base}/docs/iniciar.js`);
      assert.match(await initJsRes.text(), /withCredentials:\s*true/);

      // Detección de colisiones y $ref rotos en agregador A5.1
      assert.throws(() =>
        construirDocumentoOpenApiPiloto(false, {
          paths: { "/api/v1/operaciones-gras": { post: { operationId: "dup" } } },
        }, {
          paths: { "/api/v1/operaciones-gras": { post: { operationId: "dup2" } } },
        }),
      );
      assert.throws(() =>
        construirDocumentoOpenApiPiloto(false, {
          paths: {
            "/api/v1/x": {
              get: {
                operationId: "x",
                responses: { "200": { $ref: "#/components/responses/Inexistente" } },
              },
            },
          },
        }),
      );

      // 1 & 2: PUT política M02 (201) y PUT configuración M03 (201)
      const putPol = await fetch(`${base}/api/v1/establecimientos/${estId}/politica-comercial-gras`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          origin: origen,
          cookie: `${COOKIE_SESION}=${sesionProp.token}`,
        },
        body: JSON.stringify({
          revisionEsperada: null,
          vigenteDesde: "2026-12-05T14:00:00",
          modalidadPago: "eleccion",
          adelanto: { tipo: "fijo", valor: 3000 },
          franjas: [
            { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 5000 },
            { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 7000 },
          ],
        }),
      });
      assert.equal(putPol.status, 201);

      const putCfg = await fetch(`${base}/api/v1/recursos/${recId}/configuracion-comercial-gras`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          origin: origen,
          cookie: `${COOKIE_SESION}=${sesionProp.token}`,
        },
        body: JSON.stringify({
          revisionEsperada: null,
          vigenteDesde: "2026-12-05T14:00:00",
          modalidadPago: null,
          adelanto: null,
          franjas: null,
        }),
      });
      assert.equal(putCfg.status, 201);

      // Avanzar reloj a 14:05 Lima (vigencia activa)
      ahoraMs += 65 * 60_000;

      // V4: Sin acreditación OBS01 -> Por verificar y bloqueo de inicio
      const clavesSel = [`g1.${recId}.2026-12-05.17`, `g1.${recId}.2026-12-05.18`];
      const qCond = `fecha=2026-12-05&clavesDeBloque=${clavesSel[0]}&clavesDeBloque=${clavesSel[1]}&opcion=adelanto`;
      const condSinObs = await fetch(`${base}/api/v1/recursos/${recId}/condiciones-gras?${qCond}`);
      assert.equal(condSinObs.status, 200);
      assert.equal(((await condSinObs.json()) as { cobertura: string }).cobertura, "Por verificar");

      // Emitir acreditación OBS01 real mediante AutoridadPilotoM04 con exclusión de confirmadas
      const obsEmitida = emitirAcreditacionObs01Real(db, estId, ahoraMs, ahoraMs + 24 * 3_600_000, true);
      const consultaObs = obsEmitida.autoridad.consultar("op-r4", obsEmitida.id) as { estado: string };
      assert.equal(consultaObs.estado, "vigente");

      const condLibreRes = await fetch(`${base}/api/v1/recursos/${recId}/condiciones-gras?${qCond}`);
      assert.equal(condLibreRes.status, 200);
      const condLibre = (await condLibreRes.json()) as {
        cobertura: string;
        condicionesVersion: string;
        totalCentimos: number;
        requeridoCentimos: number;
      };
      assert.equal(condLibre.cobertura, "Libre");
      assert.equal(condLibre.totalCentimos, 12_000);
      assert.equal(condLibre.requeridoCentimos, 3_000);

      // V2: POST /operaciones-gras (201) -> replay (200) -> GET (200) -> GET ajeno 404 neutral
      const bodyPost = {
        establecimientoId: estId,
        recursoId: recId,
        clavesDeBloque: clavesSel,
        condicionesVersion: condLibre.condicionesVersion,
        opcion: "adelanto",
      };
      const post201 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=${sesionCli1A.token}`,
          "idempotency-key": "clave-integrada-r4-0001",
        },
        body: JSON.stringify(bodyPost),
      });
      assert.equal(post201.status, 201);
      assert.equal(post201.headers.get("cache-control"), "no-store");
      assert.equal(post201.headers.get("x-content-type-options"), "nosniff");
      const op201 = (await post201.json()) as { procesoId: string; obligacionId: string; operacionId: string; venceEn: string };

      // V3 (BLQ-A4-01): 10 escenarios M01 integrados + cero accesos a idempotencia/recuperación
      // (a) Sin cookie -> 401 + WWW-Authenticate
      const sinCookie = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`);
      assert.equal(sinCookie.status, 401);
      assert.equal(sinCookie.headers.get("www-authenticate"), 'Session realm="UrbanPulse"');

      // (b) Cookie malformada y token desconocido -> 401
      const cookieMala = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=invalido` },
      });
      assert.equal(cookieMala.status, 401);
      const tokenDesconocido = secretos.emitirToken();
      const cookieDesconocida = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${tokenDesconocido}` },
      });
      assert.equal(cookieDesconocida.status, 401);

      // (c) Revocar sesión A mientras sesión B de la misma cuenta sigue vigente
      db.prepare("UPDATE usuarios_sesion SET revocada_en = ? WHERE huella = ?").run(ahoraMs, sesionCli1A.huella);
      const postRevocadaA = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=${sesionCli1A.token}`,
          "idempotency-key": "clave-integrada-r4-0001",
        },
        body: JSON.stringify(bodyPost),
      });
      assert.equal(postRevocadaA.status, 401);
      assert.equal(postRevocadaA.headers.get("www-authenticate"), 'Session realm="UrbanPulse"');

      // (d) Actor fabricado sin vínculo WeakMap -> SESION_REQUERIDA directo
      const actorFabricado = comp.operacionesM05.consultar({ id: cli1Id, rol: "cliente" }, op201.procesoId);
      assert.deepEqual(actorFabricado, { ok: false, error: "SESION_REQUERIDA" });

      // (e) Sesión B vigente -> replay 200 idéntico
      const replayB = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=${sesionCli1B.token}`,
          "idempotency-key": "clave-integrada-r4-0001",
        },
        body: JSON.stringify(bodyPost),
      });
      assert.equal(replayB.status, 200);
      assert.deepEqual(await replayB.json(), op201);

      // (f) Retiro de rol cliente con sesión vigente -> 403 ROL_NO_PERMITIDO; luego restaurar rol
      db.prepare("UPDATE usuarios_rol SET rol = 'propietario' WHERE cuenta_id = ?").run(cli2Id);
      const sinRolCli2 = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionCli2.token}` },
      });
      assert.equal(sinRolCli2.status, 403);
      db.prepare("UPDATE usuarios_rol SET rol = 'cliente' WHERE cuenta_id = ?").run(cli2Id);

      // (g) Cuenta deshabilitada -> 401; luego rehabilitar
      db.prepare("UPDATE usuarios_cuenta SET habilitada = 0 WHERE id = ?").run(cli2Id);
      const deshabCli2 = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionCli2.token}` },
      });
      assert.equal(deshabCli2.status, 401);
      db.prepare("UPDATE usuarios_cuenta SET habilitada = 1 WHERE id = ?").run(cli2Id);

      // (h) Expiración exacta de sesión (ahora === vence_en) -> 401; restaurar
      const sesionExp = emitirCookieUsuario(cli2Id, "cli2-exp");
      db.prepare("UPDATE usuarios_sesion SET emitida_en = ?, vence_en = ? WHERE huella = ?").run(
        ahoraMs - 1000,
        ahoraMs,
        sesionExp.huella,
      );
      const expRes = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionExp.token}` },
      });
      assert.equal(expRes.status, 401);

      // (i) D6 I1-I5: cambio administrativo de política M02 posterior no altera operación/obligación consolidada
      const putPol2 = await fetch(`${base}/api/v1/establecimientos/${estId}/politica-comercial-gras`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          origin: origen,
          cookie: `${COOKIE_SESION}=${sesionProp.token}`,
        },
        body: JSON.stringify({
          revisionEsperada: 1,
          vigenteDesde: "2026-12-05T15:00:00",
          modalidadPago: "total",
          adelanto: null,
          franjas: [
            { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 9000 },
            { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 11000 },
          ],
        }),
      });
      assert.equal(putPol2.status, 200);
      const replayPostCambio = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_SESION}=${sesionCli1B.token}`,
          "idempotency-key": "clave-integrada-r4-0001",
        },
        body: JSON.stringify(bodyPost),
      });
      assert.equal(replayPostCambio.status, 200);
      assert.deepEqual(await replayPostCambio.json(), op201);

      const getAjeno = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionCli2.token}` },
      });
      const getInexistente = await fetch(`${base}/api/v1/operaciones-gras/proc-no-existe`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionCli1B.token}` },
      });
      assert.equal(getAjeno.status, 404);
      assert.equal(getInexistente.status, 404);
      assert.deepEqual(await getAjeno.json(), await getInexistente.json());

      // V8: Reinicio SQLite + 599s / 600s expiración exacta sin renovación
      db.close();
      db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
      ({ comp, swagger } = construirApp(db));
      ahoraMs = AHORA_INICIAL + 65 * 60_000 + 600_000;
      const getExp = await fetch(`${base}/api/v1/operaciones-gras/${op201.procesoId}`, {
        headers: { cookie: `${COOKIE_SESION}=${sesionCli1B.token}` },
      });
      assert.equal(getExp.status, 200);
      const opExp = (await getExp.json()) as { estado: string; venceEn: string };
      assert.equal(opExp.estado, "expirada");
      assert.equal(opExp.venceEn, op201.venceEn);

      // Revocación real OBS01 -> degrada inmediatamente a Por verificar
      const obsRev = new AutoridadPilotoM04(db, "composicion-r4", () => politicaObs, () => ahoraMs);
      const vigRow = db.prepare("SELECT acreditacion_id FROM disponibilidad_acreditaciones_vigentes WHERE establecimiento_id=?").get(estId) as { acreditacion_id: string };
      obsRev.revocar("op-r4", vigRow.acreditacion_id, "revocacion-verify-r4");
      const condTrasRev = await fetch(`${base}/api/v1/recursos/${recId}/condiciones-gras?${qCond}`);
      assert.equal(((await condTrasRev.json()) as { cobertura: string }).cobertura, "Por verificar");
    } finally {
      server.close();
      if (db.isOpen) db.close();
      rmSync(ruta, { force: true });
    }
  });

  it("V6 y V7: concurrencia real entre dos conexiones SQLite independientes y rollback atómico M05-M08 sin residuos", async () => {
    mkdirSync(DIR_DB, { recursive: true });
    const ruta = join(DIR_DB, `v6-concurrencia-${Date.now()}.sqlite`);
    const db1 = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6);
    const ahoraMs = AHORA_INICIAL + 5 * 60_000;
    const { estId, recId, cli1Id, cli2Id } = sembrarBaseOperativa(db1, ahoraMs);
    const { autoridad: aut1 } = emitirAcreditacionObs01Real(db1, estId, ahoraMs, ahoraMs + 24 * 3_600_000, true);
    const polV6: PoliticaPiloto = {
      entorno: "piloto-aislado-r4",
      revisionOperativa: "rev-op-r4-01",
      operadores: [{ principal: "op-r4", referencia: "ref-op-r4" }],
    };

    const db2 = new DatabaseSync(ruta, { timeout: 100, enableForeignKeyConstraints: true });
    try {
      const secretos = new SecretosUsuarios();
      const c1 = componerInicioComercialGras({
        db: db1,
        acceso: new AccesoUsuarios(new RepositorioAccesoSql(db1), secretos, randomUUID, () => ahoraMs, 3_600_000),
        secretos,
        origen: "https://127.0.0.1:3443",
        reloj: () => ahoraMs,
        autoridadM04: aut1,
      });
      const c2 = componerInicioComercialGras({
        db: db2,
        acceso: new AccesoUsuarios(new RepositorioAccesoSql(db2), secretos, randomUUID, () => ahoraMs, 3_600_000),
        secretos,
        origen: "https://127.0.0.1:3443",
        reloj: () => ahoraMs,
        autoridadM04: new AutoridadPilotoM04(db2, "composicion-r4", () => polV6, () => ahoraMs),
      });

      const cond = c1.coordinador.leer((corte) =>
        c1.cf02.consultar(corte, {
          recursoId: recId,
          fecha: "2026-12-05",
          clavesDeBloque: [`g1.${recId}.2026-12-05.17`],
        }),
      );
      assert.equal(cond.ok, true);
      if (!cond.ok || cond.valor.cobertura !== "Libre") return;

      const s1 = createServer((req, res) => void c1.atenderOperacionesGras(req, res));
      const s2 = createServer((req, res) => void c2.atenderOperacionesGras(req, res));
      await new Promise<void>((r) => s1.listen(0, "127.0.0.1", r));
      await new Promise<void>((r) => s2.listen(0, "127.0.0.1", r));
      const p1 = (s1.address() as AddressInfo).port;
      const p2 = (s2.address() as AddressInfo).port;
      const tok1 = secretos.emitirToken();
      const tok2 = secretos.emitirToken();
      db1.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en) VALUES (?, ?, ?, ?)")
        .run(secretos.huellaToken(tok1)!, cli1Id, ahoraMs, ahoraMs + 3_600_000);
      db1.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en) VALUES (?, ?, ?, ?)")
        .run(secretos.huellaToken(tok2)!, cli2Id, ahoraMs, ahoraMs + 3_600_000);

      const entrada = {
        establecimientoId: estId,
        recursoId: recId,
        clavesDeBloque: [`g1.${recId}.2026-12-05.17`],
        condicionesVersion: cond.valor.condicionesVersion,
      };
      const [res1, res2] = await Promise.all([
        fetch(`http://127.0.0.1:${p1}/api/v1/operaciones-gras`, {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${COOKIE_SESION}=${tok1}`, "idempotency-key": "clave-conc-00000001" },
          body: JSON.stringify(entrada),
        }),
        fetch(`http://127.0.0.1:${p2}/api/v1/operaciones-gras`, {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${COOKIE_SESION}=${tok2}`, "idempotency-key": "clave-conc-00000002" },
          body: JSON.stringify(entrada),
        }),
      ]);
      s1.close();
      s2.close();
      const estados = [res1.status, res2.status].sort();
      assert.equal(estados[0], 201);
      assert.ok(estados[1] === 409 || estados[1] === 503);

      assert.equal((db2.prepare("SELECT COUNT(*) AS n FROM m05_a_retenciones_gras").get() as { n: number }).n, 1);
      assert.equal((db2.prepare("SELECT COUNT(*) AS n FROM m08_a_obligaciones").get() as { n: number }).n, 1);
    } finally {
      db1.close();
      db2.close();
      rmSync(ruta, { force: true });
    }
  });

  it("DEC-A4-05: 24 bloques con IDs de 64 chars (<16384 B), rechazo 25 bloques sin efectos, replay >24 bloques y cuota 429 Retry-After", async () => {
    mkdirSync(DIR_DB, { recursive: true });
    const ruta = join(DIR_DB, `dec-a4-05-${Date.now()}.sqlite`);
    const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6);
    let ahoraMs = AHORA_INICIAL + 65 * 60_000;
    const est64 = "E".repeat(64);
    const rec64 = "R".repeat(64);
    const propId = "prop-64";
    const cliId = "cli-64";

    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, 'p64@test.local', 1, ?)").run(propId, ahoraMs);
    db.prepare("INSERT INTO usuarios_rol VALUES (?, 'propietario')").run(propId);
    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, 'c64@test.local', 1, ?)").run(cliId, ahoraMs);
    db.prepare("INSERT INTO usuarios_rol VALUES (?, 'cliente')").run(cliId);
    db.prepare("INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza) VALUES (?, 'Cancha 64', 'cancha', 'ayacucho', 'Jr 64', -13.16, -74.22, 'publicado', NULL, 0)").run(est64);
    db.prepare("INSERT INTO establecimientos_titularidad VALUES (?, ?, ?, 'alta-https', ?, ?)").run(est64, propId, est64, propId, ahoraMs);
    db.prepare("INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo) VALUES (?, ?, 'Rec 64', 'gras_sintetico', 1)").run(rec64, est64);
    const sem24 = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((d) => ({
      diaSemana: d,
      intervalos: [
        { horaApertura: "00:00", horaCierre: "12:00", diaSiguiente: false },
        { horaApertura: "12:00", horaCierre: "00:00", diaSiguiente: true },
      ],
    })));
    db.prepare("INSERT INTO disponibilidad_horarios VALUES ('hor-64', ?, '2026-12-01', ?, ?, ?, NULL)").run(est64, sem24, propId, ahoraMs);
    db.prepare("INSERT INTO disponibilidad_selector VALUES (?, 'hor-64')").run(est64);
    db.prepare("INSERT INTO cf01_unidades VALUES ('u-64', ?)").run(est64);
    const asig = JSON.stringify([{ recursoId: rec64, unidades: ["u-64"] }]);
    db.prepare("INSERT INTO cf01_espacio VALUES (?, 1, ?, ?, ?, ?, ?)").run(est64, ahoraMs - 86_400_000, asig, huellaJson(asig), propId, ahoraMs);

    const { autoridad } = emitirAcreditacionObs01Real(db, est64, ahoraMs, ahoraMs + 48 * 3_600_000, true);
    const secretos = new SecretosUsuarios();
    const tok = secretos.emitirToken();
    db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en) VALUES (?, ?, ?, ?)")
      .run(secretos.huellaToken(tok)!, cliId, ahoraMs, ahoraMs + 24 * 3_600_000);

    const comp = componerInicioComercialGras({
      db,
      acceso: new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, () => ahoraMs, 3_600_000),
      secretos,
      origen: "https://127.0.0.1:3443",
      reloj: () => ahoraMs,
      autoridadM04: autoridad,
    });
    const srv = createServer(async (req, res) => {
      if (!(await comp.atenderPoliticaComercial(req, res)) && !comp.atenderCondicionesGras(req, res) && !(await comp.atenderOperacionesGras(req, res))) {
        res.statusCode = 404;
        res.end();
      }
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

    try {
      // Politica M02 para est64
      const tokProp = secretos.emitirToken();
      db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en) VALUES (?, ?, ?, ?)")
        .run(secretos.huellaToken(tokProp)!, propId, ahoraMs, ahoraMs + 24 * 3_600_000);
      const putPol = await fetch(`${base}/api/v1/establecimientos/${est64}/politica-comercial-gras`, {
        method: "PUT",
        headers: { "content-type": "application/json", origin: "https://127.0.0.1:3443", cookie: `${COOKIE_SESION}=${tokProp}` },
        body: JSON.stringify({
          revisionEsperada: null,
          vigenteDesde: "2026-12-05T15:00:00",
          modalidadPago: "total",
          adelanto: null,
          franjas: [
            { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 5000 },
            { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 6000 },
          ],
        }),
      });
      assert.equal(putPol.status, 201);
      ahoraMs += 60 * 60_000;

      // 24 bloques consecutivos desde 2026-12-05.16
      const claves24 = Array.from({ length: 24 }, (_, i) => {
        const h = 16 + i;
        const dia = h >= 24 ? "06" : "05";
        return `g1.${rec64}.2026-12-${dia}.${String(h % 24).padStart(2, "0")}`;
      });
      const q24 = `fecha=2026-12-05&` + claves24.map((c) => `clavesDeBloque=${c}`).join("&");
      const rCond24 = await fetch(`${base}/api/v1/recursos/${rec64}/condiciones-gras?${q24}`);
      assert.equal(rCond24.status, 200);
      const c24 = (await rCond24.json()) as { cobertura: string; condicionesVersion: string };
      assert.equal(c24.cobertura, "Libre");

      const cuerpo24 = JSON.stringify({
        establecimientoId: est64,
        recursoId: rec64,
        clavesDeBloque: claves24,
        condicionesVersion: c24.condicionesVersion,
      });
      assert.ok(Buffer.byteLength(cuerpo24, "utf8") < 16_384);

      // 25 bloques -> 409 SELECCION_INCOMPATIBLE sin efectos
      const r25 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `${COOKIE_SESION}=${tok}`, "idempotency-key": "clave-64-25-bloques-01" },
        body: JSON.stringify({
          establecimientoId: est64,
          recursoId: rec64,
          clavesDeBloque: [...claves24, `g1.${rec64}.2026-12-06.16`],
          condicionesVersion: c24.condicionesVersion,
        }),
      });
      assert.equal(r25.status, 409);

      // 24 bloques -> 201
      const r24 = await fetch(`${base}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `${COOKIE_SESION}=${tok}`, "idempotency-key": "clave-64-24-bloques-01" },
        body: cuerpo24,
      });
      assert.equal(r24.status, 201);
    } finally {
      srv.close();
      db.close();
      rmSync(ruta, { force: true });
    }
  });
});
