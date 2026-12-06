import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { ContinuidadGras, type AmbitoContinuidad, type SolicitudAplicacionConfirmacion } from "../src/pagos/aplicacion/continuidad-gras.js";
import type { Corte, Escritura } from "../src/pagos/aplicacion/obligacion-inicio-gras.js";
import type { ConsultaProveedor, ProveedorPagos, ReferenciaProveedor } from "../src/pagos/aplicacion/puertos.js";
import { DDL_M08_CONTINUIDAD_GRAS } from "../src/pagos/infraestructura/migracion-continuidad-gras.js";
import { RepositorioContinuidadGrasSql } from "../src/pagos/infraestructura/repositorio-continuidad-gras-sql.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V6 } from "../src/piloto/infraestructura/base-https.js";
import { CoordinadorInicioGrasSql } from "../src/piloto/infraestructura/coordinador-inicio-gras.js";
import { baseTemporal } from "./fixture.js";

const AMBIENTE = { proveedor: "doble", entorno: "experimental-m08-r2a" };
const VENCE = 601_000;
const HUELLA = "c".repeat(64);
const identidad = (n = 1) => ({ procesoId: `proceso-${n}`, retencionId: `ret-${n}`,
  obligacionId: `ob-${n}`, operacionId: `op-${n}` });
const sujeto = (n = 1) => ({ autoridad: "M05" as const, procesoId: identidad(n).procesoId });

function fixture(t: TestContext) {
  const { ruta, abrirConexion } = baseTemporal(t, false);
  abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6).close();
  const db = abrirConexion();
  try {
    db.exec("BEGIN IMMEDIATE");
    db.exec(DDL_M08_CONTINUIDAD_GRAS);
    db.exec(`
      CREATE TABLE reserva_ensayo (
        proceso_id TEXT PRIMARY KEY, aplicacion_id TEXT NOT NULL UNIQUE, operacion_id TEXT NOT NULL,
        FOREIGN KEY (aplicacion_id, operacion_id) REFERENCES m08_c_aplicaciones(aplicacion_id, operacion_id)
      ) STRICT;
      INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES
        ('cliente','cliente@example.test',1000),('hist','hist@example.test',1000),('nuevo','nuevo@example.test',1000);
      INSERT INTO establecimientos (id,nombre,categoria,distrito,direccion,estado,autoriza)
        VALUES ('est','Complejo','cancha','ayacucho','Jr. Prueba','publicado',0);
      INSERT INTO establecimientos_titularidad (establecimiento_id,titular_id,referencia,origen,actor,fecha)
        VALUES ('est','nuevo','doc-1','registro','nuevo',1000);
      INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo)
        VALUES ('recurso','est','Cancha','gras_sintetico',1);
      INSERT INTO m08_a_receptores VALUES ('receptor-hist','hist',1000);
    `);
    for (const n of [1, 2]) {
      const { procesoId, retencionId, obligacionId, operacionId } = identidad(n);
      db.prepare("INSERT INTO m05_a_inicios_gras VALUES (?,'cliente','est','recurso')").run(procesoId);
      db.prepare("INSERT INTO m05_a_retenciones_gras VALUES (?,?,1000,?,900000,960000)").run(retencionId, procesoId, VENCE);
      db.prepare("INSERT INTO m05_a_instantaneas_gras VALUES (?,?,?,?,'{}')").run(procesoId, retencionId, "v1", HUELLA);
      db.prepare(`INSERT INTO m08_a_obligaciones VALUES
        (?,'M05',?,?,'v1',?,'cliente','hist','receptor-hist','gras','PEN','eleccion','adelanto',10501,2501,2501)`)
        .run(obligacionId, procesoId, retencionId, HUELLA);
      db.prepare("INSERT INTO m08_a_operaciones VALUES (?,?,?,1000)").run(operacionId, obligacionId, procesoId);
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
  const estado = { ahora: VENCE - 1, autorizado: true, destino: true, emisiones: 0, consultas: 0,
    refs: new Map<string, ReferenciaProveedor>(),
    emitir: async (_ref: ReferenciaProveedor): Promise<ConsultaProveedor> => ({ tipo: "incierto" }),
    consultar: async (ref: ReferenciaProveedor): Promise<ConsultaProveedor> => aprobacion(ref),
    notificar: async (_aviso: unknown): Promise<ConsultaProveedor> => ({ tipo: "indisponible" }),
  };
  function acoplar(conexion: DatabaseSync, simularCaidaTrasCommit = false) {
    const coordinador = new CoordinadorInicioGrasSql(conexion, () => estado.ahora);
    const horas = new WeakMap<object, number>();
    const conHora = <C extends Corte, T>(fn: (scope: C, hora: number) => T) =>
      (scope: C, ahora: number) => {
        horas.set(scope, ahora);
        try { return fn(scope, ahora); } finally { horas.delete(scope); }
      };
    const ambito: AmbitoContinuidad = {
      enLectura: fn => coordinador.enLectura(conHora(fn)),
      enEscritura: fn => {
        const resultado = coordinador.enEscritura(conHora(fn));
        if (simularCaidaTrasCommit) throw new Error("caída después de guarda durable");
        return resultado;
      },
      ahoraEn: corte => {
        const ahora = horas.get(corte);
        if (ahora === undefined) throw new Error("Reloj fuera del corte");
        return ahora;
      },
    };
    const suplente: ProveedorPagos = {
      iniciar: async ref => {
        assert.equal(conexion.isTransaction, false);
        assert.ok(conexion.prepare("SELECT 1 FROM m08_c_intentos WHERE intento_id = ?").get(ref.intentoId));
        estado.emisiones++;
        estado.refs.set(ref.intentoId, ref);
        return estado.emitir(ref);
      },
      consultar: async ref => {
        assert.equal(conexion.isTransaction, false);
        estado.consultas++;
        return estado.consultar(ref);
      },
      verificarNotificacion: aviso => estado.notificar(aviso),
    };
    const repo = new RepositorioContinuidadGrasSql(conexion, coordinador.resolverDb.bind(coordinador));
    const app = new ContinuidadGras(ambito, repo, {
      vigencia: (corte, s, ahora) => {
        assert.equal(ahora, ambito.ahoraEn(corte));
        const actual = coordinador.resolverDb(corte, false);
        const ret = actual.prepare("SELECT vence_en_ms FROM m05_a_retenciones_gras WHERE proceso_id = ?").get(s.procesoId);
        const reserva = actual.prepare("SELECT proceso_id FROM reserva_ensayo WHERE proceso_id = ?").get(s.procesoId);
        return ret ? { venceEnMs: Number(ret.vence_en_ms), retenida: true,
          reservaId: reserva ? s.procesoId : null } : null;
      },
      acreditaDestino: (scope, i, s) => estado.destino && coordinador.resolverDb(scope, true) === conexion &&
        i.procesoId === s.procesoId,
    }, (_corte, credencial: string, _contexto, _accion, clienteId) =>
      estado.autorizado && credencial === clienteId ? "cliente:" + clienteId : null, suplente, AMBIENTE, randomUUID);
    return { app, ambito, repo };
  }
  return { db, abrirConexion, estado, acoplar, ...acoplar(db) };
}

function aprobacion(ref: ReferenciaProveedor, cambio: Partial<Extract<ConsultaProveedor,
    { tipo: "acreditado" }>["evidencia"]> = {}): ConsultaProveedor {
  return { tipo: "acreditado", evidencia: { ...AMBIENTE, eventoId: "evento-" + ref.intentoId,
    pagoId: "pago-" + ref.intentoId, correlacion: ref.correlacion, estado: "aprobado_verificado",
    operacionId: ref.operacionId, receptorId: ref.receptorId, importeCentimos: ref.importeCentimos,
    moneda: ref.moneda, ...cambio } };
}

function solicitud(intentoId: string): SolicitudAplicacionConfirmacion {
  return { identidad: identidad(), intentoId, destino: sujeto(), huellaInstantanea: HUELLA,
    requeridoCentimos: 2501, receptorId: "receptor-hist", moneda: "PEN" };
}

test("continuidad: v6, identidad A3, pertenencia neutral, sesión revocada e instantánea exacta", async t => {
  const { app, ambito, estado, db } = fixture(t);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 6);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  await assert.rejects(app.despachar("ajeno", identidad(), "k"), { message: "no_encontrado" });
  await assert.rejects(app.despachar("cliente", { ...identidad(), retencionId: "ajena" }, "k"), { message: "no_encontrado" });
  const intento = await app.despachar("cliente", identidad(), "k");
  const ref = estado.refs.get(intento);
  assert.ok(ref);
  assert.equal(ref.receptorId, "receptor-hist");
  assert.equal(ref.importeCentimos, 2501);
  assert.equal(ref.moneda, "PEN");
  estado.autorizado = false;
  await assert.rejects(app.despachar("cliente", identidad(), "k"), { message: "no_encontrado" });
  await assert.rejects(app.recuperar("cliente", identidad(), intento), { message: "no_encontrado" });
  assert.equal(estado.consultas, 0);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_a_obligaciones").get()?.n, 2);
  assert.deepEqual(ambito.enLectura(c => app.resumen(c, sujeto())), {
    moneda: "PEN", totalCentimos: 10501, requeridoCentimos: 2501,
    aplicadoCentimos: null, pendienteCentimos: null, recepcionPosterior: null });
});

test("continuidad: caída antes de emitir, reapertura, incertidumbre y vencimiento exacto", async t => {
  const { db, estado, abrirConexion, acoplar } = fixture(t);
  await assert.rejects(acoplar(db, true).app.despachar("cliente", identidad(), "k"), /caída/);
  db.close();
  const { app, ambito } = acoplar(abrirConexion());
  estado.ahora = VENCE;
  const mismo = await app.despachar("cliente", identidad(), "k");
  assert.equal(estado.emisiones, 0);
  estado.consultar = async () => { throw new Error("timeout"); };
  await app.recuperar("cliente", identidad(), mismo);
  assert.deepEqual(ambito.enLectura(c => app.situacion(c, sujeto())), { tipo: "incierto" });
  await assert.rejects(app.despachar("cliente", identidad(), "otra"), { message: "conflicto" });
  await assert.rejects(app.despachar("cliente", identidad(2), "nueva"), { message: "conflicto" });
});

test("continuidad: caída después de emitir, consulta tras reapertura y aprobado tardío", async t => {
  const { db, estado, acoplar, abrirConexion } = fixture(t);
  estado.emitir = async () => new Promise<ConsultaProveedor>(() => {});
  void acoplar(db).app.despachar("cliente", identidad(), "k");
  const [intento] = estado.refs.keys();
  assert.ok(intento);
  db.close();
  const { app, ambito } = acoplar(abrirConexion());
  estado.ahora = VENCE;
  await app.recuperar("cliente", identidad(), intento);
  assert.equal(ambito.enLectura(c => app.situacion(c, sujeto()))?.tipo, "aprobado_verificado");
  assert.deepEqual(ambito.enEscritura(s => app.aplicarParaConfirmar(s, solicitud(intento))),
    { ok: false, motivo: "destino_no_acreditado" });
  assert.equal(estado.emisiones, 1);
});

test("continuidad: guardas competidoras, reentrega, referencia cruzada y contradicción preservada", async t => {
  const { db, app, ambito, estado, acoplar, abrirConexion } = fixture(t);
  const otro = acoplar(abrirConexion());
  const carrera = await Promise.allSettled([
    app.despachar("cliente", identidad(), "k"),
    otro.app.despachar("cliente", identidad(), "k2"),
  ]);
  assert.equal(estado.emisiones, 1);
  assert.equal(carrera[1]?.status, "rejected");
  const intento = await app.despachar("cliente", identidad(), "k");
  await app.recuperar("cliente", identidad(), intento, {});
  assert.equal(estado.consultas, 0);
  await app.recuperar("cliente", identidad(), intento);
  await otro.app.recuperar("cliente", identidad(), intento);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_c_evidencias").get()?.n, 1);
  const ajeno = await otro.app.despachar("cliente", identidad(2), "k");
  estado.consultar = async ref => aprobacion(ref, { pagoId: "pago-" + intento });
  await otro.app.recuperar("cliente", identidad(2), ajeno);
  assert.equal(otro.ambito.enLectura(c => otro.app.situacion(c, sujeto(2)))?.tipo, "incidencia");
  estado.consultar = async ref => aprobacion(ref, { estado: "rechazado_verificado", eventoId: "contradicción" });
  await app.recuperar("cliente", identidad(), intento);
  assert.equal(ambito.enLectura(c => app.situacion(c, sujeto()))?.tipo, "incidencia");
  assert.equal(db.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id = ?").get(intento)?.estado,
    "aprobado_verificado");
  assert.throws(() => db.exec("DELETE FROM m08_c_evidencias"), /inmutable/);
});

test("continuidad: nuevo intento solo tras rechazo verificado y autorización revalidada tras consulta", async t => {
  const { app, estado, ambito } = fixture(t);
  const anterior = await app.despachar("cliente", identidad(), "primero");
  await assert.rejects(app.despachar("cliente", identidad(), "segundo"), /conflicto/);
  estado.consultar = async ref => aprobacion(ref, { estado: "rechazado_verificado" });
  await app.recuperar("cliente", identidad(), anterior);
  assert.equal(ambito.enLectura(c => app.situacion(c, sujeto()))?.tipo, "rechazado_verificado");
  const nuevo = await app.despachar("cliente", identidad(), "segundo");
  assert.notEqual(nuevo, anterior);
  estado.consultar = async ref => { estado.autorizado = false; return aprobacion(ref); };
  await assert.rejects(app.recuperar("cliente", identidad(), nuevo), /no_encontrado/);
  assert.equal(ambito.enLectura(c => app.situacion(c, sujeto()))?.tipo, "incierto");
});

test("continuidad: scope auténtico, rollback M05, evidencia Tx-V, aplicación única y replay", async t => {
  const { db, app, estado, ambito, acoplar, abrirConexion } = fixture(t);
  const rival = abrirConexion();
  rival.exec("PRAGMA busy_timeout = 0");
  const otro = acoplar(rival);
  const intento = await app.despachar("cliente", identidad(), "k");
  await app.recuperar("cliente", identidad(), intento);
  const sol = solicitud(intento);
  const aplicar = (s: Escritura) => app.aplicarParaConfirmar(s, sol);
  assert.throws(() => aplicar({} as Escritura), /Ámbito|Capacidad/);
  let viejo!: Escritura;
  ambito.enEscritura(s => { viejo = s; });
  ambito.enEscritura(() => assert.throws(() => aplicar(viejo), /Capacidad/));
  ambito.enLectura(s => assert.throws(() => aplicar(s as Escritura), /Capacidad/));
  ambito.enEscritura(() => otro.ambito.enLectura(s =>
    assert.throws(() => aplicar(s as Escritura), /Capacidad/)));
  estado.destino = false;
  assert.deepEqual(ambito.enEscritura(aplicar), { ok: false, motivo: "destino_no_acreditado" });
  estado.destino = true;
  function confirmar(s: Escritura, fallar: boolean) {
    const a = aplicar(s);
    assert.ok(a.ok && !a.replay);
    db.prepare("INSERT INTO reserva_ensayo VALUES (?,?,?)")
      .run(sol.destino.procesoId, a.constancia.aplicacionId, a.constancia.operacionId);
    if (fallar) throw new Error("fallo de M05");
    return a;
  }
  assert.throws(() => ambito.enEscritura(s => confirmar(s, true)), /fallo de M05/);
  assert.equal(db.prepare("SELECT count(*) n FROM reserva_ensayo").get()?.n, 0);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_c_aplicaciones").get()?.n, 0);
  assert.equal(ambito.enLectura(c => app.situacion(c, sujeto()))?.tipo, "aprobado_verificado");
  const primero = ambito.enEscritura(s => {
    const a = confirmar(s, false);
    assert.throws(() => otro.ambito.enEscritura(scope => otro.app.aplicarParaConfirmar(scope, sol)), /locked/);
    return a;
  });
  estado.ahora = VENCE;
  const repetido = otro.ambito.enEscritura(s => otro.app.aplicarParaConfirmar(s, sol));
  assert.deepEqual(repetido, { ...primero, replay: true });
  assert.equal(db.prepare("SELECT count(*) n FROM m08_c_aplicaciones").get()?.n, 1);
  assert.deepEqual(otro.ambito.enEscritura(s => otro.app.aplicarParaConfirmar(s, { ...sol, requeridoCentimos: 2500 })),
    { ok: false, motivo: "discordante" });
  assert.deepEqual(ambito.enLectura(c => app.resumen(c, sujeto())), {
    moneda: "PEN", totalCentimos: 10501, requeridoCentimos: 2501,
    aplicadoCentimos: 2501, pendienteCentimos: 8000, recepcionPosterior: null });
});


test("continuidad: señal autenticada solo dispara consulta; moneda, importe y receptor discordantes abren incidencia", async t => {
  const { app, estado, ambito, db } = fixture(t);
  const intento = await app.despachar("cliente", identidad(), "k");
  const ref = estado.refs.get(intento);
  assert.ok(ref);
  estado.notificar = async () => aprobacion(ref);
  estado.consultar = async r => aprobacion(r, { moneda: "USD", eventoId: "moneda" });
  await app.recuperar("cliente", identidad(), intento, { evento: "autenticado" });
  assert.equal(estado.consultas, 1);
  estado.consultar = async r => aprobacion(r, { importeCentimos: 2500, eventoId: "importe" });
  await app.recuperar("cliente", identidad(), intento);
  estado.consultar = async r => aprobacion(r, { receptorId: "nuevo-receptor", eventoId: "receptor" });
  await app.recuperar("cliente", identidad(), intento);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_c_evidencias WHERE incidencia = 1").get()?.n, 3);
  assert.deepEqual(ambito.enLectura(c => app.situacion(c, sujeto())), { tipo: "incidencia" });
  assert.deepEqual(ambito.enEscritura(s => app.aplicarParaConfirmar(s, solicitud(intento))),
    { ok: false, motivo: "incidencia" });
});
