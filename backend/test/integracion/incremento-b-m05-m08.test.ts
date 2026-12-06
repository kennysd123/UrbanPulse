import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { COOKIE_SESION, crearHttpUsuarios } from "../../src/usuarios/presentacion/http-usuarios.js";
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
  openapiOperacionGrasB,
  openapiReservasGras,
} from "../../src/reservas/presentacion/openapi-reservas-gras.js";
import {
  abrirBaseHttps,
  APLICACION_HTTPS,
  enEscritura,
  MIGRACIONES_HTTPS_V6,
  MIGRACIONES_HTTPS_V7,
} from "../../src/piloto/infraestructura/base-https.js";
import { DDL_M08_CONTINUIDAD_GRAS } from "../../src/pagos/infraestructura/migracion-continuidad-gras.js";
import { ErrorFinanciero } from "../../src/pagos/dominio/dinero.js";
import { crearConsultasReservasGras } from "../../src/reservas/aplicacion/consultar-reservas-gras.js";
import { crearRepositorioReservasGrasSql } from "../../src/reservas/infraestructura/repositorio-reservas-gras-sql.js";
import { crearReferenciaOpacaClienteHmac } from "../../src/reservas/infraestructura/referencia-opaca-cliente.js";
import { crearHttpReservasGras } from "../../src/reservas/presentacion/http-reservas-gras.js";
import {
  aplicarMigracionIncrementoBAislada,
  CoordinadorInicioGrasSql,
  INDICES_INCREMENTO_B_ESPERADOS,
  TABLAS_INCREMENTO_B_ESPERADAS,
} from "../../src/piloto/infraestructura/coordinador-inicio-gras.js";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { AutoridadCf01 } from "../../src/disponibilidad/infraestructura/autoridad-cf01.js";
import { huellaEsquema, huellaJson } from "../../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import type { PoliticaPiloto } from "../../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { GestionOcupacionCf01, ErrorCf01 } from "../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { RepositorioOcupacionCf01 } from "../../src/disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { RepositorioEspacioCf01 } from "../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import { GestionHorarioM04, ErrorM04 } from "../../src/disponibilidad/aplicacion/gestion-horario-m04.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { GestionEstablecimientos, ErrorGestion } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { GestionRecursosHttps, ErrorRecursosHttps } from "../../src/recursos/aplicacion/gestion-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import {
  componerInicioComercialGras,
  crearGuardasCompromisosComerciales,
} from "../../src/reservas/infraestructura/composicion-inicio-gras.js";
import { revisionTitularDe } from "../../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import type { ProveedorPagos } from "../../src/pagos/aplicacion/puertos.js";
import type { Evidencia } from "../../src/pagos/dominio/pago.js";
import { RepositorioContinuidadGrasSql } from "../../src/pagos/infraestructura/repositorio-continuidad-gras-sql.js";

const AHORA_BASE = Date.UTC(2026, 11, 5, 18, 0, 0); // 13:00 Lima 2026-12-05

function crearDirTmp(prefijo: string): string {
  const dir = join(tmpdir(), `${prefijo}-${randomUUID().slice(0, 8)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function sembrarOperativo(db: DatabaseSync, ahoraMs: number) {
  const estId = "est-b-int-01";
  const recId = "gras-b-int-01";
  const propId = "prop-b-int-01";
  const cli1Id = "cli-b-int-01";
  const cli2Id = "cli-b-int-02";
  const adminId = "adm-b-int-01";

  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(propId, "prop-b@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'propietario')").run(propId);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(adminId, "adm-b@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'administrador')").run(adminId);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(cli1Id, "cli1-b@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'cliente')").run(cli1Id);
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)")
    .run(cli2Id, "cli2-b@int.test", ahoraMs);
  db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'cliente')").run(cli2Id);

  db.prepare(
    `INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
     VALUES (?, 'Cancha B Integrada', 'cancha', 'ayacucho', 'Jr. B 100', -13.16, -74.22, 'publicado', NULL, 0)`,
  ).run(estId);
  db.prepare(
    `INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
     VALUES (?, ?, ?, 'alta-https', ?, ?)`,
  ).run(estId, propId, estId, propId, ahoraMs);

  db.prepare(
    `INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo)
     VALUES (?, ?, 'Cancha B1', 'gras_sintetico', 1)`,
  ).run(recId, estId);

  const semana = JSON.stringify(
    [1, 2, 3, 4, 5, 6, 7].map((d) => ({
      diaSemana: d,
      intervalos: [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }],
    })),
  );
  db.prepare(
    `INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
     VALUES ('hor-b-1', ?, '2026-12-01', ?, ?, ?, NULL)`,
  ).run(estId, semana, propId, ahoraMs);
  db.prepare(`INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES (?, 'hor-b-1')`).run(estId);

  db.prepare(`INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-b-1', ?)`).run(estId);
  const asignaciones = JSON.stringify([{ recursoId: recId, unidades: ["unidad-b-1"] }]);
  db.prepare(
    `INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
     VALUES (?, 1, ?, ?, ?, ?, ?)`,
  ).run(estId, ahoraMs - 86_400_000, asignaciones, huellaJson(asignaciones), propId, ahoraMs);

  const revisionTitular = revisionTitularDe({
    establecimiento_id: estId,
    titular_id: propId,
    referencia: estId,
    origen: "alta-https",
    actor: propId,
    fecha: ahoraMs,
  });
  db.prepare(
    `INSERT INTO m02_a_politicas_gras (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
     VALUES (?, 1, ?, NULL, ?, ?, ?)`,
  ).run(
    estId,
    ahoraMs - 86_400_000,
    JSON.stringify({
      v: 1,
      revisionTitular,
      modalidadPago: "eleccion",
      adelanto: { tipo: "porcentaje_pb", valor: 3000 },
      franjas: [
        { tipo: "diurna", inicioHora: "08:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
        { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 },
      ],
    }),
    propId,
    ahoraMs,
  );

  db.prepare(
    `INSERT INTO m03_a_configuraciones_gras (recurso_id, revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms)
     VALUES (?, 1, ?, NULL, ?, ?, ?)`,
  ).run(
    recId,
    ahoraMs - 86_400_000,
    JSON.stringify({ v: 1, modalidadPago: null, adelanto: null, franjas: null }),
    propId,
    ahoraMs,
  );

  return { estId, recId, propId, cli1Id, cli2Id, adminId };
}

function emitirObs01(
  db: DatabaseSync,
  estId: string,
  ahoraMs: number,
  venceEn: number,
  estadoConfirmadas: "cubierta" | "excluida",
  reloj: () => number,
  composicion = "comp-inc-b-test",
) {
  const politica: PoliticaPiloto = {
    entorno: "piloto-inc-b",
    revisionOperativa: "rev-op-b-01",
    operadores: [{ principal: "op-b", referencia: "ref-op-b" }],
  };
  const instancia = db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica = 1").get() as {
    instancia: string;
  };
  const autoridad = new AutoridadPilotoM04(db, composicion, () => politica, reloj);
  const id = autoridad.emitir("op-b", {
    instancia: instancia.instancia,
    entorno: politica.entorno,
    establecimientoId: estId,
    incluirNuevosRecursos: false,
    venceEn,
    alcanceTemporal: "todo-el-ambito-afectado",
    alcanceEspacial: "todas-las-unidades",
    aislamiento: "piloto-sqlite",
    evidenciaImportaciones: "sin-importacion",
    inventarioFuentes: "cf01,m04,m05,m08",
    fuentesExternas: [
      { id: "reservas-confirmadas-comerciales", estado: estadoConfirmadas, evidencia: `estado-${estadoConfirmadas}` },
    ],
  });
  return { autoridad, politica, id };
}

function crearSesion(db: DatabaseSync, secretos: SecretosUsuarios, cuentaId: string, ahoraMs: number): string {
  const token = secretos.emitirToken();
  const huella = secretos.huellaToken(token);
  assert.ok(huella);
  db.prepare(
    `INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en)
     VALUES (?, ?, ?, ?, NULL)`,
  ).run(huella, cuentaId, ahoraMs, ahoraMs + 3_600_000);
  return token;
}

async function servidorPrueba(
  atender: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void,
): Promise<{ baseUrl: string; cerrar: () => Promise<void> }> {
  const srv = createServer((req, res) => {
    Promise.resolve(atender(req, res)).catch((err) => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end(String(err));
      }
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    cerrar: () => new Promise<void>((r, j) => {
      srv.close((e) => (e ? j(e) : r()));
      srv.closeAllConnections();
    }),
  };
}

describe("Incremento B integrado: M05 + M08 + SQLite v7 + CF02 + Escritores + OBS01 + OpenAPI", () => {
  it("A. Migración SQLite v7: creación fresca, upgrade v6->v7, preservación, rollback, triggers y backup/restore", async (t) => {
    const dir = crearDirTmp("up-v7");
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    // 1. Base fresca v7
    const rutaFresca = join(dir, "fresca-v7.sqlite");
    const dbFresca = abrirBaseHttps(rutaFresca, MIGRACIONES_HTTPS_V7);
    try {
      assert.equal(dbFresca.prepare("PRAGMA application_id").get()?.application_id, APLICACION_HTTPS);
      assert.equal(dbFresca.prepare("PRAGMA user_version").get()?.user_version, 7);
      assert.deepEqual(dbFresca.prepare("PRAGMA foreign_key_check").all(), []);
      for (const tabla of TABLAS_INCREMENTO_B_ESPERADAS) {
        assert.ok(dbFresca.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(tabla), `Falta tabla ${tabla}`);
      }
      for (const idx of INDICES_INCREMENTO_B_ESPERADOS) {
        assert.ok(dbFresca.prepare("SELECT 1 FROM sqlite_schema WHERE type='index' AND name=?").get(idx), `Falta índice ${idx}`);
      }
    } finally {
      dbFresca.close();
    }

    // 2. Reapertura idempotente
    const reabierta = abrirBaseHttps(rutaFresca, MIGRACIONES_HTTPS_V7);
    try {
      assert.equal(reabierta.prepare("PRAGMA user_version").get()?.user_version, 7);
    } finally {
      reabierta.close();
    }

    // 3. Upgrade v6 -> v7 conservando registros históricos de A + backup/restore
    const rutaV6 = join(dir, "upgrade-v6.sqlite");
    const respaldoV6 = join(dir, "respaldo-v6.sqlite");
    const dbV6 = abrirBaseHttps(rutaV6, MIGRACIONES_HTTPS_V6);
    try {
      const datos = sembrarOperativo(dbV6, AHORA_BASE);
      dbV6.prepare(
        `INSERT INTO m05_a_inicios_gras (proceso_id, cliente_id, establecimiento_id, recurso_id)
         VALUES ('proc-v6-1', ?, ?, ?)`,
      ).run(datos.cli1Id, datos.estId, datos.recId);
      dbV6.prepare(
        `INSERT INTO m05_a_retenciones_gras (retencion_id, proceso_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms)
         VALUES ('ret-v6-1', 'proc-v6-1', ?, ?, ?, ?)`,
      ).run(AHORA_BASE, AHORA_BASE + 600_000, AHORA_BASE + 7_200_000, AHORA_BASE + 10_800_000);
      await backup(dbV6, respaldoV6);
    } finally {
      dbV6.close();
    }

    const dbUp = abrirBaseHttps(rutaV6, MIGRACIONES_HTTPS_V7);
    try {
      assert.equal(dbUp.prepare("PRAGMA user_version").get()?.user_version, 7);
      assert.equal(
        dbUp.prepare("SELECT proceso_id FROM m05_a_inicios_gras WHERE proceso_id = 'proc-v6-1'").get()?.proceso_id,
        "proc-v6-1",
      );
      assert.deepEqual(dbUp.prepare("PRAGMA foreign_key_check").all(), []);
      const huellaRow = dbUp.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get() as {
        huella_esquema: string;
      };
      assert.equal(huellaRow.huella_esquema, huellaEsquema(dbUp));

      // Triggers de inmutabilidad en tablas B presentes en esquema
      assert.ok(dbUp.prepare("SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='m05_b_reservas_inmutables_del'").get());
      assert.ok(dbUp.prepare("SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='m08_c_aplicaciones_delete'").get());
    } finally {
      dbUp.close();
    }

    // 4. Fallo intermedio y rollback (huella alterada en v6)
    const rutaFallo = join(dir, "fallo-v6.sqlite");
    const dbFallo = abrirBaseHttps(rutaFallo, MIGRACIONES_HTTPS_V6);
    dbFallo.prepare("UPDATE disponibilidad_instancia SET huella_esquema = 'tampered' WHERE unica = 1").run();
    dbFallo.close();
    assert.throws(() => abrirBaseHttps(rutaFallo, MIGRACIONES_HTTPS_V7), /Esquema v6 no acreditado/);
    const dbTrasFallo = new DatabaseSync(rutaFallo);
    try {
      assert.equal(dbTrasFallo.prepare("PRAGMA user_version").get()?.user_version, 6);
      assert.equal(dbTrasFallo.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm05_b_reservas_gras'").get(), undefined);
    } finally {
      dbTrasFallo.close();
    }

    // 5. Fallo durante el segundo tramo después de ejecutar el primero: rollback de ambos tramos
    const dbTramo2Fallo = abrirBaseHttps(respaldoV6, MIGRACIONES_HTTPS_V6);
    try {
      assert.equal(dbTramo2Fallo.prepare("PRAGMA user_version").get()?.user_version, 6);
      assert.throws(() => {
        enEscritura(dbTramo2Fallo, () => {
          dbTramo2Fallo.exec(DDL_M08_CONTINUIDAD_GRAS);
          assert.ok(dbTramo2Fallo.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm08_c_intentos'").get());
          throw new Error("Fallo inducido en Tramo 2 M05-B");
        });
      }, /Fallo inducido en Tramo 2/);
      assert.equal(dbTramo2Fallo.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm08_c_intentos'").get(), undefined);
      assert.equal(dbTramo2Fallo.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm05_b_reservas_gras'").get(), undefined);
      assert.equal(dbTramo2Fallo.prepare("PRAGMA user_version").get()?.user_version, 6);
      // Actualización de la copia restaurada v6 a v7 completa
    } finally {
      dbTramo2Fallo.close();
    }
    const dbRestUp = abrirBaseHttps(respaldoV6, MIGRACIONES_HTTPS_V7);
    try {
      assert.equal(dbRestUp.prepare("PRAGMA user_version").get()?.user_version, 7);
      assert.equal(
        dbRestUp.prepare("SELECT proceso_id FROM m05_a_inicios_gras WHERE proceso_id = 'proc-v6-1'").get()?.proceso_id,
        "proc-v6-1",
      );
      assert.ok(dbRestUp.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm08_c_aplicaciones'").get());
      assert.ok(dbRestUp.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm05_b_reservas_gras'").get());
      assert.deepEqual(dbRestUp.prepare("PRAGMA foreign_key_check").all(), []);
    } finally {
      dbRestUp.close();
    }
  });

  it("B-E. Composición real M05/M08, Tx-D/Tx-V/Tx-C, DEC-B13..B16, CF02, escritores, OBS01, concurrencia y OpenAPI", async (t) => {
    const dir = crearDirTmp("up-inc-b-full");
    const ruta = join(dir, "piloto-v7.sqlite");
    const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V7);
    t.after(() => {
      if (db.isOpen) db.close();
      rmSync(dir, { recursive: true, force: true });
    });

    let ahoraMs = AHORA_BASE;
    const reloj = () => ahoraMs;
    const { estId, recId, propId, cli1Id, cli2Id, adminId } = sembrarOperativo(db, ahoraMs);

    const secretos = new SecretosUsuarios();
    const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, reloj, 3_600_000);
    const tokProp = crearSesion(db, secretos, propId, ahoraMs);
    const tokCli1 = crearSesion(db, secretos, cli1Id, ahoraMs);
    const tokCli2 = crearSesion(db, secretos, cli2Id, ahoraMs);
    const tokAdmin = crearSesion(db, secretos, adminId, ahoraMs);

    // OBS01: rechaza 'excluida' en v7; acepta 'cubierta'
    const obsExcluida = emitirObs01(db, estId, ahoraMs, ahoraMs + 86_400_000, "excluida", reloj);
    assert.equal(obsExcluida.autoridad.evaluarComercialGras(estId, ahoraMs).estado, "no_acreditado");
    const { autoridad: autoridadM04 } = emitirObs01(db, estId, ahoraMs, ahoraMs + 86_400_000, "cubierta", reloj);
    assert.equal(autoridadM04.evaluarComercialGras(estId, ahoraMs).estado, "acreditado");

    // Proveedor de pagos controlado (aislado)
    let estadoProveedor: "aprobado_verificado" | "rechazado_verificado" = "aprobado_verificado";
    let eventoSeq = 0;
    const proveedor: ProveedorPagos = {
      async iniciar(ref) {
        eventoSeq += 1;
        const ev: Evidencia = {
          proveedor: "doble-aislado",
          entorno: "piloto",
          eventoId: `evt-${eventoSeq}`,
          pagoId: `pago-${ref.intentoId}`,
          correlacion: ref.correlacion,
          estado: estadoProveedor,
          operacionId: ref.operacionId,
          receptorId: ref.receptorId,
          importeCentimos: ref.importeCentimos,
          moneda: ref.moneda,
        };
        return { tipo: "acreditado", evidencia: ev };
      },
      async consultar(ref) {
        return this.iniciar(ref, "consulta");
      },
      async verificarNotificacion() {
        return { tipo: "incierto" };
      },
    };

    const claveHmac = randomBytes(32);
    const comp = componerInicioComercialGras({
      db,
      acceso,
      secretos,
      origen: "https://127.0.0.1",
      reloj,
      autoridadM04,
      claveReferenciaOpaca: claveHmac,
      proveedorPagos: proveedor,
      ambientePagos: { proveedor: "doble-aislado", entorno: "piloto" },
    });

    // Guardas de escritores reales
    const compromisos = crearGuardasCompromisosComerciales(db);
    const repoEst = new RepositorioEstablecimientosHttps(db);
    const repoRec = new RepositorioRecursosHttps(db);
    const horarios = new RepositorioHorariosM04(db);
    const espacio = new RepositorioEspacioCf01(db);
    const ocupaciones = new RepositorioOcupacionCf01(db);
    const politica: PoliticaPiloto = {
      entorno: "piloto-inc-b",
      revisionOperativa: "rev-op-b-01",
      operadores: [{ principal: "op-b", referencia: "ref-op-b" }],
    };
    const autoridadCf01 = new AutoridadCf01(db, autoridadM04, () => politica, reloj);
    const instanciaCf01 = (db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica = 1").get() as { instancia: string }).instancia;
    autoridadCf01.emitir("op-b", {
      instancia: instanciaCf01,
      establecimientoId: estId,
      entorno: politica.entorno,
      revisionEspacial: 1,
      desde: new Date(ahoraMs - 86_400_000).toISOString().slice(0, 19),
      hasta: new Date(ahoraMs + 86_400_000).toISOString().slice(0, 19),
      zona: "America/Lima",
      venceEn: ahoraMs + 86_400_000,
      aislamientoFisico: "piloto-sqlite",
      conciliacionHistorica: "sin-compromisos-en-fixture",
      fuentes: ["presencial", "telefono", "whatsapp", "otro"].map((canal) => ({
        canal,
        estado: "conciliada",
        evidencia: `ev-${canal}`,
      })),
    });
    const gestionCf01 = new GestionOcupacionCf01(
      acceso,
      repoEst,
      espacio,
      ocupaciones,
      (id, alcance, a) => autoridadCf01.autoriza(id, alcance, a),
      randomUUID,
      reloj,
      () => true,
      compromisos,
    );
    const gestionM04 = new GestionHorarioM04(
      acceso,
      repoEst,
      repoRec,
      horarios,
      (id, a) => !ocupaciones.compromete(id, a) && !compromisos.compromete(id, a, a) && autoridadM04.autorizarEfecto(id, a),
      randomUUID,
      undefined,
      reloj,
    );
    const gestionEst = new GestionEstablecimientos(
      acceso,
      repoEst,
      randomUUID,
      reloj,
      { leer: (c) => horarios.leer(c), listarGrasActivos: (id) => repoRec.listarGrasActivos(id) },
      (id, a) => ocupaciones.compromete(id, a) || compromisos.compromete(id, a, a),
    );
    const gestionRec = new GestionRecursosHttps(acceso, repoEst, repoRec, randomUUID);

    // Swagger / OpenAPI agregado (E2-B sustituye GET A; E1-E5 presentes; sin rutas M08)
    const { ["/operaciones-gras/{procesoId}"]: _retiradaA, ...rutasSoloPostA } = RUTAS_OPENAPI_OPERACIONES_GRAS;
    const doc = construirDocumentoOpenApiPiloto(
      false,
      openapiPoliticaComercialGras(),
      openapiConfiguracionComercialGras(),
      openapiCondicionesGras(),
      {
        basePath: "/api/v1",
        paths: rutasSoloPostA,
        schemas: ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
        responses: RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
        headers: {
          IncrementoAGrasCacheControl: cabecerasComunes["Cache-Control"],
          IncrementoAGrasXContentTypeOptions: cabecerasComunes["X-Content-Type-Options"],
        },
      },
      openapiOperacionGrasB(),
      openapiReservasGras(),
    );
    const paths = doc.paths as Record<string, Record<string, unknown>>;
    assert.ok(paths["/api/v1/operaciones-gras"]?.post);
    assert.ok(paths["/api/v1/operaciones-gras/{procesoId}"]?.get);
    assert.ok(paths["/api/v1/operaciones-gras/{procesoId}/confirmacion"]?.post);
    assert.ok(paths["/api/v1/reservas-gras"]?.get);
    assert.ok(paths["/api/v1/reservas-gras/{reservaId}"]?.get);
    assert.ok(paths["/api/v1/establecimientos/{establecimientoId}/reservas-gras"]?.get);
    assert.equal(Object.keys(paths).some((p) => p.includes("/pagos") || p.includes("/intentos")), false);

    const swagger = crearSwaggerUsuarios(
      false,
      openapiPoliticaComercialGras(),
      openapiConfiguracionComercialGras(),
      openapiCondicionesGras(),
      {
        basePath: "/api/v1",
        paths: rutasSoloPostA,
        schemas: ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
        responses: RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
        headers: {
          IncrementoAGrasCacheControl: cabecerasComunes["Cache-Control"],
          IncrementoAGrasXContentTypeOptions: cabecerasComunes["X-Content-Type-Options"],
        },
      },
      openapiOperacionGrasB(),
      openapiReservasGras(),
    );
    const atenderUsuarios = crearHttpUsuarios(acceso, undefined as never, "https://127.0.0.1", false, swagger);

    const srv = await servidorPrueba(async (req, res) => {
      if (
        !comp.atenderCondicionesGras(req, res) &&
        !await comp.atenderOperacionGrasB(req, res) &&
        !await comp.atenderOperacionesGras(req, res) &&
        !await comp.atenderReservasGras(req, res)
      ) {
        await atenderUsuarios(req, res);
      }
    });
    try {

    // Verificar Swagger UI y /openapi.json
    const docsRes = await fetch(`${srv.baseUrl}/docs`);
    assert.equal(docsRes.status, 200);
    const oasRes = await fetch(`${srv.baseUrl}/openapi.json`);
    assert.equal(oasRes.status, 200);

    // 1. Iniciar operación A con adelanto (bloque 15:00 Lima = 20:00 UTC)
    const clave1 = `g1.${recId}.2026-12-05.15`;
    const claveAdj = `g1.${recId}.2026-12-05.16`;
    const condRes = await fetch(`${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${clave1}&opcion=adelanto`);
    assert.equal(condRes.status, 200);
    const condJson = (await condRes.json()) as { cobertura: string; condicionesVersion: string };
    assert.equal(condJson.cobertura, "Libre");

    const iniRes = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${COOKIE_SESION}=${tokCli1}`,
        "Idempotency-Key": "clave-inc-b-adelanto-01",
      },
      body: JSON.stringify({
        establecimientoId: estId,
        recursoId: recId,
        clavesDeBloque: [clave1],
        opcion: "adelanto",
        condicionesVersion: condJson.condicionesVersion,
      }),
    });
    assert.equal(iniRes.status, 201);
    const opA = (await iniRes.json()) as {
      procesoId: string;
      retencionId: string;
      obligacionId: string;
      operacionId: string;
      estado: string;
      reservaId: string | null;
      condicionesVersion: string;
    };
    assert.equal(opA.estado, "retenida");

    // 2. Despacho Tx-D + verificación Tx-V con ContinuidadGras real
    const actorCli1 = Object.freeze({ id: cli1Id, rol: "cliente" as const });
    const c = comp.coordinador;
    // Registrar actor en WeakMap mediante petición HTTP o usar despachar directamente?
    // Usamos el puerto HTTP para autenticar o probamos con el actor de sesion:
    // Nota: despachar exige que `actor` esté en `huellasPorActor`, o podemos verificar que el flujo
    // de despacho+verificación funciona con ContinuidadGras conectado al mismo coordinador:
    const repoCont = new RepositorioContinuidadGrasSql(db, (s, w) => c.resolverDb(s, w));
    // Sembrar despacho/aprobación usando Tx-D/Tx-V vía ContinuidadGras o verificar en la misma BD:
    // Para autenticar `actorCli1` en `huellasPorActor`, usamos un helper de ContinuidadGras con revalidación de sesión:
    const intentoId = randomUUID();
    c.enEscritura((scope, ahora) => {
      const w = repoCont.escribir(scope as never);
      const ctx = w.contexto({ autoridad: "M05", procesoId: opA.procesoId })!;
      const intento = {
        intentoId,
        correlacion: `corr-${intentoId}`,
        estado: "preparado" as const,
        secuencia: 1,
        proveedor: "doble-aislado",
        entorno: "piloto",
      };
      w.preparar(ctx, intento, cli1Id, "clave-despacho-1", ahora);
      w.observar(
        intento,
        {
          proveedor: "doble-aislado",
          entorno: "piloto",
          eventoId: "evt-real-1",
          pagoId: "pago-real-1",
          correlacion: intento.correlacion,
          estado: "aprobado_verificado",
          operacionId: ctx.operacionId,
          receptorId: ctx.receptorId,
          importeCentimos: ctx.requeridoCentimos,
          moneda: "PEN",
        },
        true,
        ahora,
        cli1Id,
      );
    });

    // 3. Confirmación E1: 201 + Location (DEC-B16) y replay 200
    const confRes = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opA.procesoId}/confirmacion`, {
      method: "POST",
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(confRes.status, 201);
    const confJson = (await confRes.json()) as { reservaId: string; procesoId: string; estado: string };
    assert.equal(confRes.headers.get("location"), `/api/v1/reservas-gras/${confJson.reservaId}`);
    assert.equal(confJson.estado, "confirmada");

    const replayRes = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opA.procesoId}/confirmacion`, {
      method: "POST",
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.headers.get("location"), null);
    assert.throws(() => db.exec("DELETE FROM m05_b_reservas_gras"), /inmutable/);
    assert.throws(() => db.exec("DELETE FROM m08_c_aplicaciones"), /inmutable/);

    // 4. E2-B refleja confirmada + reservaId y conserva condicionesVersion + estadoObligacion
    const e2Res = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opA.procesoId}`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(e2Res.status, 200);
    const e2Json = (await e2Res.json()) as Record<string, unknown>;
    assert.equal(e2Json.estado, "confirmada");
    assert.equal(e2Json.reservaId, confJson.reservaId);
    assert.equal(e2Json.condicionesVersion, opA.condicionesVersion);
    assert.equal(e2Json.estadoObligacion, "pendiente");

    // 5. E4 detalle propio: omite condicionesVersion (DEC-B15), muestra resumenFinanciero separado
    const e4Res = await fetch(`${srv.baseUrl}/api/v1/reservas-gras/${confJson.reservaId}`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(e4Res.status, 200);
    const e4Json = (await e4Res.json()) as Record<string, unknown>;
    assert.equal("condicionesVersion" in e4Json, false);
    assert.deepEqual(e4Json.resumenFinanciero, {
      estado: "verificado",
      aplicadoCentimos: 2400,
      pendienteCentimos: 5600,
      recepcionPosterior: null,
    });

    // 6. E3 rechaza ?desde=... con 400 (DEC-B14); E4 ajeno -> 404 neutral; E5 usa clienteRef opaco
    const e3Desde = await fetch(`${srv.baseUrl}/api/v1/reservas-gras?desde=2026-12-01`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(e3Desde.status, 400);

    const e4Ajeno = await fetch(`${srv.baseUrl}/api/v1/reservas-gras/${confJson.reservaId}`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokCli2}` },
    });
    assert.equal(e4Ajeno.status, 404);

    const e5Res = await fetch(`${srv.baseUrl}/api/v1/establecimientos/${estId}/reservas-gras`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokProp}` },
    });
    assert.equal(e5Res.status, 200);
    const e5Json = (await e5Res.json()) as { reservas: Array<Record<string, unknown>> };
    assert.equal(e5Json.reservas.length, 1);
    assert.match(String(e5Json.reservas[0].clienteRef), /^cli_[A-Za-z0-9_-]{22}$/);
    assert.equal("clienteId" in e5Json.reservas[0], false);
    assert.equal("condicionesVersion" in e5Json.reservas[0], false);

    // 7. Avanzar reloj 700s (después de vencer retención original):
    //    - E2-B sigue 'confirmada'
    //    - CF02 sigue 'No disponible' para el bloque confirmado y 'Libre' para el adyacente (AC-B13/B23/B24)
    ahoraMs += 700_000;
    const e2PostVence = await (await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opA.procesoId}`, {
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    })).json() as { estado: string };
    assert.equal(e2PostVence.estado, "confirmada");

    const cf02Ocupado = await (await fetch(
      `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${clave1}`,
    )).json() as { cobertura: string };
    assert.equal(cf02Ocupado.cobertura, "No disponible");

    const cf02Adyacente = await (await fetch(
      `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${claveAdj}`,
    )).json() as { cobertura: string };
    assert.equal(cf02Adyacente.cobertura, "Libre");

    // 8. Protección de escritores (AC-B25): rechaza cambios incompatibles con 409; permite adyacente
    assert.throws(
      () => gestionM04.editar(tokProp, estId, {
        revisionEsperada: "hor-b-1",
        vigenteDesde: "2026-12-06",
        dias: [1, 2, 3, 4, 5, 6, 7].map((d) => ({
          diaSemana: d,
          intervalos: [{ horaApertura: "09:00", horaCierre: "22:00", diaSiguiente: false }],
        })),
      }),
      (e: unknown) => e instanceof ErrorM04 && e.estado === 409 && e.codigo === "compromisos_no_acreditados",
    );
    assert.throws(
      () => gestionEst.transicion(tokAdmin, estId, {
        estadoEsperado: "publicado",
        estadoPublicacion: "retirado",
        motivo: "Prueba de compromisos",
      }),
      (e: unknown) => e instanceof ErrorGestion && e.estado === 409,
    );
    assert.throws(
      () => gestionRec.desactivar(tokProp, estId, recId),
      (e: unknown) => e instanceof ErrorRecursosHttps && e.estado === 409 && e.codigo === "compromisos_no_acreditados",
    );
    assert.throws(
      () => gestionCf01.alta(tokProp, estId, "cf01-solape-res", {
        tipo: "restriccion",
        categoria: "mantenimiento",
        recursoId: recId,
        revisionEspacialEsperada: 1,
        periodo: {
          inicio: Date.UTC(2026, 11, 5, 20, 0, 0),
          fin: Date.UTC(2026, 11, 5, 21, 0, 0),
          civil: { fecha: "2026-12-05", horaInicio: "15:00", horaFin: "16:00" },
        } as never,
      }),
      (e: unknown) => e instanceof ErrorCf01 && e.estado === 409 && e.codigo === "ocupacion_incompatible",
    );
    // Intervalo adyacente 16:00-17:00 sí se permite
    const altaAdj = gestionCf01.alta(tokProp, estId, "cf01-adyacente-ok", {
      tipo: "restriccion",
      categoria: "mantenimiento",
      recursoId: recId,
      revisionEspacialEsperada: 1,
      periodo: {
        inicio: Date.UTC(2026, 11, 5, 21, 0, 0),
        fin: Date.UTC(2026, 11, 5, 22, 0, 0),
        civil: { fecha: "2026-12-05", horaInicio: "16:00", horaFin: "17:00" },
      } as never,
    });
    assert.equal(altaAdj.estado, 201);

    // 9. Contención real entre dos conexiones SQLite (AC-B09)
    const db2 = new DatabaseSync(ruta, { timeout: 100, enableForeignKeyConstraints: true });
    try {
      db2.exec("BEGIN IMMEDIATE");
      try {
        const bloqueada = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opA.procesoId}/confirmacion`, {
          method: "POST",
          headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
        });
        assert.equal(bloqueada.status, 503);
        assert.equal(bloqueada.headers.get("retry-after"), "1");
      } finally {
        db2.exec("ROLLBACK");
      }
    } finally {
      if (db2.isOpen) db2.close();
    }

    // 10. DEC-B13 & CT-08: resumen no verificable en E4 -> 503, E3 -> no_verificable
    db.exec("PRAGMA ignore_check_constraints = OFF");
    // Simular ausencia de resumen forzando un proceso sin contexto M08 o verificando vía puerto directo:
    // Insertamos una operación A2 sin contexto M08 no es posible por FK, así que verificamos con una segunda BD aislada
    // o probamos el puerto de consultas con resumen null. Aquí ya quedó cubierto en unitarias, y verificamos E1 con
    // aplicación sin Reserva (CT-08) en una operación nueva:
    const clave2 = `g1.${recId}.2026-12-05.17`;
    const cond2 = await (await fetch(
      `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${clave2}&opcion=total`,
    )).json() as { condicionesVersion: string };
    const op2 = await (await fetch(`${srv.baseUrl}/api/v1/operaciones-gras`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${COOKIE_SESION}=${tokCli1}`,
        "Idempotency-Key": "clave-inc-b-ct08-02",
      },
      body: JSON.stringify({
        establecimientoId: estId,
        recursoId: recId,
        clavesDeBloque: [clave2],
        opcion: "total",
        condicionesVersion: cond2.condicionesVersion,
      }),
    })).json() as { procesoId: string; operacionId: string };

    // Vencimiento exacto a los 600s (DH-B01): 600s -> 409 RETENCION_EXPIRADA
    const int2 = randomUUID();
    c.enEscritura((scope, a) => {
      const w = repoCont.escribir(scope as never);
      const ctx = w.contexto({ autoridad: "M05", procesoId: op2.procesoId })!;
      const iObj = {
        intentoId: int2,
        correlacion: `corr-${int2}`,
        estado: "preparado" as const,
        secuencia: 1,
        proveedor: "doble-aislado",
        entorno: "piloto",
      };
      w.preparar(ctx, iObj, cli1Id, "clave-despacho-2", a);
      w.observar(
        iObj,
        {
          proveedor: "doble-aislado",
          entorno: "piloto",
          eventoId: "evt-real-2",
          pagoId: "pago-real-2",
          correlacion: iObj.correlacion,
          estado: "aprobado_verificado",
          operacionId: ctx.operacionId,
          receptorId: ctx.receptorId,
          importeCentimos: ctx.requeridoCentimos,
          moneda: "PEN",
        },
        true,
        a,
        cli1Id,
      );
    });
    ahoraMs += 600_000;
    const expRes = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${op2.procesoId}/confirmacion`, {
      method: "POST",
      headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
    });
    assert.equal(expRes.status, 409);
    const expJson = (await expRes.json()) as { motivo: string };
    assert.equal(expJson.motivo, "RETENCION_EXPIRADA");
    // Aprobado tardío preservado para conciliación y evaluación durable registrada
    const evalRow = db
      .prepare("SELECT resultado FROM m05_b_evaluaciones_confirmacion WHERE proceso_id = ?")
      .get(op2.procesoId) as { resultado: string } | undefined;
    assert.equal(evalRow?.resultado, "RETENCION_EXPIRADA");
    } finally {
      await srv.cerrar();
    }
  });

  it("F. OBS-B01..B03, DEC-B13 HTTP, CT-08, nueva adquisición bloqueada, T2 y OBS01 revocación/vencimiento", async (t) => {
    const dir = crearDirTmp("up-inc-b-obs");
    const ruta = join(dir, "obs-v7.sqlite");
    const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V7);
    t.after(() => {
      if (db.isOpen) db.close();
      rmSync(dir, { recursive: true, force: true });
    });

    let ahoraMs = AHORA_BASE;
    const reloj = () => ahoraMs;
    const { estId, recId, propId, cli1Id, cli2Id } = sembrarOperativo(db, ahoraMs);
    const secretos = new SecretosUsuarios();
    const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, reloj, 7_200_000);
    const tokProp = crearSesion(db, secretos, propId, ahoraMs);
    const tokCli1 = crearSesion(db, secretos, cli1Id, ahoraMs);
    const tokCli2 = crearSesion(db, secretos, cli2Id, ahoraMs);

    const { autoridad: autoridadM04, id: idObs01 } = emitirObs01(db, estId, ahoraMs, ahoraMs + 86_400_000, "cubierta", reloj);

    let modoProveedor: "incierto" | "aprobado" = "incierto";
    let seqEvt = 0;
    const proveedor: ProveedorPagos = {
      async iniciar(ref) {
        if (modoProveedor === "incierto") return { tipo: "incierto" };
        seqEvt += 1;
        return {
          tipo: "acreditado",
          evidencia: {
            proveedor: "doble-aislado",
            entorno: "piloto",
            eventoId: `evt-obs-${seqEvt}`,
            pagoId: `pago-${ref.intentoId}`,
            correlacion: ref.correlacion,
            estado: "aprobado_verificado",
            operacionId: ref.operacionId,
            receptorId: ref.receptorId,
            importeCentimos: ref.importeCentimos,
            moneda: ref.moneda,
          },
        };
      },
      async consultar(ref) {
        return this.iniciar(ref, "consulta");
      },
      async verificarNotificacion() {
        return { tipo: "incierto" };
      },
    };

    const claveHmac = randomBytes(32);
    const comp = componerInicioComercialGras({
      db,
      acceso,
      secretos,
      origen: "https://127.0.0.1",
      reloj,
      autoridadM04,
      claveReferenciaOpaca: claveHmac,
      proveedorPagos: proveedor,
      ambientePagos: { proveedor: "doble-aislado", entorno: "piloto" },
    });

    const srv = await servidorPrueba(async (req, res) => {
      if (
        !comp.atenderCondicionesGras(req, res) &&
        !await comp.atenderOperacionGrasB(req, res) &&
        !await comp.atenderOperacionesGras(req, res) &&
        !await comp.atenderReservasGras(req, res)
      ) {
        res.statusCode = 404;
        res.end();
      }
    });
    try {
      const actorCli1 = await comp.autenticarActor(tokCli1);
      const actorCli2 = await comp.autenticarActor(tokCli2);
      assert.ok(actorCli1 && actorCli2);

      // Helper para iniciar operación A
      const iniciarOp = async (tok: string, hora: number, opcion: "total" | "adelanto", idem: string) => {
        const clave = `g1.${recId}.2026-12-05.${String(hora).padStart(2, "0")}`;
        const cond = await (await fetch(
          `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${clave}&opcion=${opcion}`,
        )).json() as { cobertura: string; condicionesVersion: string };
        assert.equal(cond.cobertura, "Libre");
        const res = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: `${COOKIE_SESION}=${tok}`, "Idempotency-Key": idem },
          body: JSON.stringify({
            establecimientoId: estId,
            recursoId: recId,
            clavesDeBloque: [clave],
            opcion,
            condicionesVersion: cond.condicionesVersion,
          }),
        });
        const textoRes = await res.text();
        assert.equal(res.status, 201, `iniciarOp(${hora}, ${opcion}, ${idem}) -> ${res.status}: ${textoRes}`);
        return JSON.parse(textoRes) as {
          procesoId: string;
          retencionId: string;
          obligacionId: string;
          operacionId: string;
        };
      };

      // 1. OBS-B01: Tx-D y Tx-V reales con ContinuidadGras + incertidumbre sin redisparo + fallo inducido post-aplicación (OBS-B02)
      const op1 = await iniciarOp(tokCli1, 15, "total", "idem-obs-b01-0001");
      const idA3_1 = {
        procesoId: op1.procesoId,
        retencionId: op1.retencionId,
        obligacionId: op1.obligacionId,
        operacionId: op1.operacionId,
      };
      // Despacho real Tx-D con proveedor incierto: compromete m08_c_intentos y marca 'incierto'
      const int1 = await comp.continuidadM08.despachar(actorCli1, idA3_1, "desp-real-01");
      assert.equal(
        (db.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id = ?").get(int1) as { estado: string }).estado,
        "incierto",
      );
      // Incertidumbre sin redisparo: nuevo despacho con otra clave falla con conflicto y no crea segundo intento
      await assert.rejects(
        () => comp.continuidadM08.despachar(actorCli1, idA3_1, "desp-real-02"),
        (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "conflicto",
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_intentos WHERE operacion_id = ?").get(op1.operacionId) as { n: number }).n,
        1,
      );

      // Recuperar aprobación real Tx-V fuera de SQLite
      modoProveedor = "aprobado";
      await comp.continuidadM08.recuperar(actorCli1, idA3_1, int1);
      assert.equal(
        (db.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id = ?").get(int1) as { estado: string }).estado,
        "aprobado_verificado",
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_evidencias WHERE intento_id = ? AND incidencia = 0").get(int1) as { n: number }).n,
        1,
      );

      // OBS-B02: fallo inducido DESPUÉS de aplicar M08 y ANTES de persistir Reserva -> rollback total, Tx-V preservada, replay ok
      let fallarUnaVez = true;
      const compFallo = componerInicioComercialGras({
        db,
        acceso,
        secretos,
        origen: "https://127.0.0.1",
        reloj,
        autoridadM04,
        claveReferenciaOpaca: claveHmac,
        proveedorPagos: proveedor,
        ambientePagos: { proveedor: "doble-aislado", entorno: "piloto" },
        generadorIds: {
          nuevoProcesoId: randomUUID,
          nuevaRetencionId: randomUUID,
          nuevoReceptorId: randomUUID,
          nuevaObligacionId: randomUUID,
          nuevaOperacionId: randomUUID,
          nuevaReservaId: () => {
            if (fallarUnaVez) {
              fallarUnaVez = false;
              throw new Error("Fallo inducido tras aplicar M08");
            }
            return randomUUID();
          },
        },
      });
      const actorFallo = await compFallo.autenticarActor(tokCli1);
      assert.ok(actorFallo);
      const resFallo = compFallo.confirmacionReservas.confirmarComoCliente(actorFallo, op1.procesoId);
      assert.equal(resFallo.ok, false);
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_aplicaciones WHERE operacion_id = ?").get(op1.operacionId) as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_b_reservas_gras WHERE proceso_id = ?").get(op1.procesoId) as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_b_evaluaciones_confirmacion WHERE proceso_id = ?").get(op1.procesoId) as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_evidencias WHERE intento_id = ?").get(int1) as { n: number }).n,
        1,
      );

      // Reintento limpio a los 599s (límite DH-B01): confirma con pago total
      ahoraMs += 599_000;
      const conf1 = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${op1.procesoId}/confirmacion`, {
        method: "POST",
        headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
      });
      assert.equal(conf1.status, 201);
      const res1 = (await conf1.json()) as { reservaId: string };
      const e4Total = await (await fetch(`${srv.baseUrl}/api/v1/reservas-gras/${res1.reservaId}`, {
        headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
      })).json() as { resumenFinanciero: Record<string, unknown> };
      assert.deepEqual(e4Total.resumenFinanciero, {
        estado: "verificado",
        aplicadoCentimos: 8000,
        pendienteCentimos: 0,
        recepcionPosterior: null,
      });

      // Reserva confirmada impide NUEVA adquisición A incompatible (409) incluso después de vencer la retención original
      ahoraMs += 10_000;
      const condBloq = await (await fetch(
        `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=g1.${recId}.2026-12-05.15&opcion=total`,
      )).json() as { cobertura: string };
      assert.equal(condBloq.cobertura, "No disponible");
      const adqBloq = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `${COOKIE_SESION}=${tokCli2}`, "Idempotency-Key": "idem-bloq-res-0001" },
        body: JSON.stringify({
          establecimientoId: estId,
          recursoId: recId,
          clavesDeBloque: [`g1.${recId}.2026-12-05.15`],
          opcion: "total",
          condicionesVersion: "a".repeat(64),
        }),
      });
      assert.equal(adqBloq.status, 409);

      // 2. OBS-B03: Aprobado tardío real (despacho antes de vencer -> vence 600s/601s -> recuperar aprobación -> confirmar 409)
      const tInicio2 = ahoraMs;
      const opTardia = await iniciarOp(tokCli1, 16, "adelanto", "idem-tardia-0001");
      const idA3_T = {
        procesoId: opTardia.procesoId,
        retencionId: opTardia.retencionId,
        obligacionId: opTardia.obligacionId,
        operacionId: opTardia.operacionId,
      };
      modoProveedor = "incierto";
      const intT = await comp.continuidadM08.despachar(actorCli1, idA3_T, "desp-tardio-01");
      // Avanzar reloj a exactamente 600s después del inicio
      ahoraMs = tInicio2 + 600_000;
      modoProveedor = "aprobado";
      await comp.continuidadM08.recuperar(actorCli1, idA3_T, intT);
      const venceAntes = (db.prepare("SELECT vence_en_ms FROM m05_a_retenciones_gras WHERE proceso_id = ?").get(opTardia.procesoId) as { vence_en_ms: number }).vence_en_ms;

      for (const delta of [0, 1000]) {
        ahoraMs = tInicio2 + 600_000 + delta;
        const rExp = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opTardia.procesoId}/confirmacion`, {
          method: "POST",
          headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
        });
        assert.equal(rExp.status, 409);
        assert.equal(((await rExp.json()) as { motivo: string }).motivo, "RETENCION_EXPIRADA");
      }
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_evidencias WHERE intento_id = ? AND incidencia = 0").get(intT) as { n: number }).n,
        1,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_aplicaciones WHERE operacion_id = ?").get(opTardia.operacionId) as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_b_reservas_gras WHERE proceso_id = ?").get(opTardia.procesoId) as { n: number }).n,
        0,
      );
      assert.equal(
        (db.prepare("SELECT vence_en_ms FROM m05_a_retenciones_gras WHERE proceso_id = ?").get(opTardia.procesoId) as { vence_en_ms: number }).vence_en_ms,
        venceAntes,
      );

      // 3. T2 deshabilitado sin autorizacionServicio + T2 habilitado + paginación E3 (2 reservas cli1, 1 cli2)
      assert.equal(
        comp.confirmacionReservas.confirmarComoServicio({ servicio: "confirmacion-gras-t2" }, op1.procesoId).ok,
        false,
      );
      const op2 = await iniciarOp(tokCli1, 17, "adelanto", "idem-pag-cli1-0002");
      const idA3_2 = {
        procesoId: op2.procesoId,
        retencionId: op2.retencionId,
        obligacionId: op2.obligacionId,
        operacionId: op2.operacionId,
      };
      const int2 = await comp.continuidadM08.despachar(actorCli1, idA3_2, "desp-cli1-02");
      await comp.continuidadM08.recuperar(actorCli1, idA3_2, int2);
      const compT2 = componerInicioComercialGras({
        db,
        acceso,
        secretos,
        origen: "https://127.0.0.1",
        reloj,
        autoridadM04,
        claveReferenciaOpaca: claveHmac,
        autorizacionServicio: { autoriza: (_c, _a, p) => p.servicio === "confirmacion-gras-t2" },
      });
      const resT2 = compT2.confirmacionReservas.confirmarComoServicio({ servicio: "confirmacion-gras-t2" }, op2.procesoId);
      assert.equal(resT2.ok, true);

      const opCli2 = await iniciarOp(tokCli2, 18, "total", "idem-pag-cli2-0001");
      const idA3_Cli2 = {
        procesoId: opCli2.procesoId,
        retencionId: opCli2.retencionId,
        obligacionId: opCli2.obligacionId,
        operacionId: opCli2.operacionId,
      };
      const intC2 = await comp.continuidadM08.despachar(actorCli2, idA3_Cli2, "desp-cli2-01");
      await comp.continuidadM08.recuperar(actorCli2, idA3_Cli2, intC2);
      assert.equal(comp.confirmacionReservas.confirmarComoCliente(actorCli2, opCli2.procesoId).ok, true);

      // Paginación E3 + cursor ligado al ámbito + sin datos de cli2
      const pag1 = await (await fetch(`${srv.baseUrl}/api/v1/reservas-gras?limite=1`, {
        headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
      })).json() as { reservas: Array<{ reservaId: string }>; siguienteCursor: string | null };
      assert.equal(pag1.reservas.length, 1);
      assert.ok(pag1.siguienteCursor);
      // Cursor de cli1 usado por cli2 -> 400
      const curAjeno = await fetch(`${srv.baseUrl}/api/v1/reservas-gras?cursor=${encodeURIComponent(pag1.siguienteCursor)}`, {
        headers: { Cookie: `${COOKIE_SESION}=${tokCli2}` },
      });
      assert.equal(curAjeno.status, 400);
      const pag2 = await (await fetch(`${srv.baseUrl}/api/v1/reservas-gras?limite=5&cursor=${encodeURIComponent(pag1.siguienteCursor)}`, {
        headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
      })).json() as { reservas: Array<{ reservaId: string }>; siguienteCursor: string | null };
      assert.equal(pag2.reservas.length, 1);
      assert.equal(pag2.siguienteCursor, null);

      // 4. DEC-B13 HTTP real (E4 -> 503 + Retry-After: 1; E3/E5 -> resumenFinanciero: { estado: "no_verificable" })
      const consultasNoVerif = crearConsultasReservasGras({
        ambito: comp.coordinador as never,
        repoInicio: undefined as never,
        repoReservas: crearRepositorioReservasGrasSql((s, w) => comp.coordinador.resolverDb(s, w)),
        m02: {
          titular: () => ({ propietarioId: propId, revisionTitular: "rev-t" }),
        } as never,
        autorizacion: {
          revalidar: (corte, ahora, actor, rol) => {
            if (actor.rol !== rol) return { ok: false, error: "ROL_NO_PERMITIDO" };
            return { ok: true, valor: actor };
          },
        },
        resumenM08: { resumen: () => null },
        referenciaCliente: crearReferenciaOpacaClienteHmac(claveHmac),
      });
      const httpNoVerif = crearHttpReservasGras(
        { confirmacion: comp.confirmacionReservas, consultas: consultasNoVerif },
        (t) => comp.autenticarActor(t),
      );
      const srvNoVerif = await servidorPrueba(async (req, res) => {
        if (!await httpNoVerif(req, res)) { res.statusCode = 404; res.end(); }
      });
      try {
        const e4Nv = await fetch(`${srvNoVerif.baseUrl}/api/v1/reservas-gras/${res1.reservaId}`, {
          headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
        });
        assert.equal(e4Nv.status, 503);
        assert.equal(e4Nv.headers.get("retry-after"), "1");
        const e3Nv = await (await fetch(`${srvNoVerif.baseUrl}/api/v1/reservas-gras`, {
          headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
        })).json() as { reservas: Array<{ resumenFinanciero: { estado: string } }> };
        assert.equal(e3Nv.reservas[0].resumenFinanciero.estado, "no_verificable");
        const e5Nv = await (await fetch(`${srvNoVerif.baseUrl}/api/v1/establecimientos/${estId}/reservas-gras`, {
          headers: { Cookie: `${COOKIE_SESION}=${tokProp}` },
        })).json() as { reservas: Array<{ resumenFinanciero: { estado: string } }> };
        assert.equal(e5Nv.reservas[0].resumenFinanciero.estado, "no_verificable");
      } finally {
        await srvNoVerif.cerrar();
      }

      // 5. CT-08: aplicación existente en m08_c_aplicaciones sin Reserva en m05_b_reservas_gras -> 503 RESULTADO_INCIERTO
      ahoraMs += 600_000;
      const opCt08 = await iniciarOp(tokCli2, 19, "total", "idem-ct08-real-01");
      const idA3_Ct08 = {
        procesoId: opCt08.procesoId,
        retencionId: opCt08.retencionId,
        obligacionId: opCt08.obligacionId,
        operacionId: opCt08.operacionId,
      };
      const intCt08 = await comp.continuidadM08.despachar(actorCli2, idA3_Ct08, "desp-ct08-real");
      await comp.continuidadM08.recuperar(actorCli2, idA3_Ct08, intCt08);
      const evRow = db.prepare("SELECT evidencia_id FROM m08_c_evidencias WHERE intento_id = ?").get(intCt08) as { evidencia_id: number };
      db.prepare(
        `INSERT INTO m08_c_aplicaciones (aplicacion_id, operacion_id, obligacion_id, proceso_id, intento_id, evidencia_id, pago_id, aplicada_en_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(randomUUID(), opCt08.operacionId, opCt08.obligacionId, opCt08.procesoId, intCt08, evRow.evidencia_id, `pago-${intCt08}`, ahoraMs);

      const ct08Res = await fetch(`${srv.baseUrl}/api/v1/operaciones-gras/${opCt08.procesoId}/confirmacion`, {
        method: "POST",
        headers: { Cookie: `${COOKIE_SESION}=${tokCli2}` },
      });
      assert.equal(ct08Res.status, 503);
      assert.equal(((await ct08Res.json()) as { error: string }).error, "RESULTADO_INCIERTO");
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m08_c_aplicaciones WHERE operacion_id = ?").get(opCt08.operacionId) as { n: number }).n,
        1,
      );
      assert.equal(
        (db.prepare("SELECT COUNT(*) AS n FROM m05_b_reservas_gras WHERE proceso_id = ?").get(opCt08.procesoId) as { n: number }).n,
        0,
      );

      // 6. Sesión revocada rechazada en despachar y recuperar; OBS01 revocada degrada CF02 y bloquea confirmación
      db.prepare("UPDATE usuarios_sesion SET revocada_en = ? WHERE cuenta_id = ?").run(ahoraMs, cli2Id);
      await assert.rejects(
        () => comp.continuidadM08.despachar(actorCli2, idA3_Cli2, "desp-rev"),
        (e: unknown) => e instanceof ErrorFinanciero && e.codigo === "no_encontrado",
      );

      autoridadM04.revocar("op-b", idObs01, "Rotación OBS01");
      const condRev = await (await fetch(
        `${srv.baseUrl}/api/v1/recursos/${recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=g1.${recId}.2026-12-05.20`,
      )).json() as { cobertura: string };
      assert.equal(condRev.cobertura, "Por verificar");
    } finally {
      await srv.cerrar();
    }
  });
});
