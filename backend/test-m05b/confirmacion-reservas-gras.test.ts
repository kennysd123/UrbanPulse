/**
 * Verify modular M05-B (Incremento B). Base SQLite v6 real + tramo DDL M08 contractual (fixture) +
 * tramo M05-B no registrado. Los puertos M08, M01, CF01/OBS01 y T2 son DOBLES DE PRUEBA: estas
 * pruebas no acreditan integración real M05/M08 ni composición operativa.
 */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { MIGRACIONES_HTTPS_V6 } from "../src/piloto/infraestructura/base-https.js";
import { construirDocumentoOpenApiPiloto } from "../src/usuarios/presentacion/swagger-usuarios.js";
import { COOKIE_SESION } from "../src/usuarios/presentacion/http-usuarios.js";
import {
  ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
  RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
  RUTAS_OPENAPI_OPERACIONES_GRAS,
} from "../src/reservas/presentacion/openapi-operaciones-gras.js";
import {
  ESQUEMAS_OPENAPI_RESERVAS_GRAS,
  openapiOperacionGrasB,
  openapiReservasGras,
} from "../src/reservas/presentacion/openapi-reservas-gras.js";
import { crearLecturaReservasConfirmadasM05 } from "../src/reservas/aplicacion/lectura-reservas-confirmadas-gras.js";
import { crearHttpOperacionGrasB, crearHttpReservasGras } from "../src/reservas/presentacion/http-reservas-gras.js";
import { aplicarTramoM05B, MIGRACION_RESERVAS_GRAS } from "../src/reservas/infraestructura/migracion-reservas-gras.js";
import { abrirBaseHttps } from "../src/piloto/infraestructura/base-https.js";
import { MOTIVOS_NO_CONFIRMACION, periodosSeSolapan, proyectarEstadoOperacion, retencionVigente } from "../src/reservas/dominio/confirmacion-gras.js";
import type { Actor, Corte, Escritura } from "../src/reservas/aplicacion/puertos-inicio-gras.js";
import type { SituacionFinancieraM08, SujetoM05 } from "../src/reservas/aplicacion/puertos-confirmacion-gras.js";
import {
  abrirBase,
  aprobado,
  cliente,
  CLI,
  CLI2,
  contar,
  crearEntorno,
  EST,
  HORA,
  propietario,
  PROP,
  PROP2,
  REC2,
  rutaTemporal,
  sembrarBase,
  sembrarHechosM08,
  sembrarOperacion,
  T0,
  U1,
  U2,
  type Entorno,
  type OpcionesOperacion,
} from "./entorno.js";

type Ent = Entorno;

function nuevo(nombre: string, opciones: Parameters<typeof crearEntorno>[1] = {}) {
  const ruta = rutaTemporal(nombre);
  const db = abrirBase(ruta);
  sembrarBase(db);
  return { ruta, env: crearEntorno(db, opciones) };
}

function op(env: Ent, procesoId: string, extra: Partial<OpcionesOperacion> = {}, situacion: "aprobado" | SituacionFinancieraM08 | null = "aprobado") {
  const o = sembrarOperacion(env.db, { procesoId, revisionTitular: env.revisionTitular, ...extra });
  sembrarHechosM08(env.db, o);
  if (situacion === "aprobado") env.situacion.mapa.set(procesoId, aprobado(o));
  else if (situacion) env.situacion.mapa.set(procesoId, situacion);
  return o;
}

const sujeto = (procesoId: string): SujetoM05 => ({ autoridad: "M05", procesoId });
const efectos = (env: Ent, pid: string) => ({
  reservas: contar(env.db, "m05_b_reservas_gras", "proceso_id = ?", pid),
  aplicaciones: contar(env.db, "m08_c_aplicaciones", "proceso_id = ?", pid),
  evaluaciones: contar(env.db, "m05_b_evaluaciones_confirmacion", "proceso_id = ?", pid),
});

describe("M05-B — tramo DDL modular y compatibilidad con el tramo M08 contractual", () => {
  it("el fixture DDL M08 es copia exacta de la entrega (SHA-256 1158316a…) y no se importa desde src", () => {
    const bytes = readFileSync("test-m05b/contractual-m08/migracion-continuidad-gras.ts");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), "1158316a7096ef4233c26b5b35622f75713ed25c6cc231cf1e911be93a49fdf5");
    const contrato = readFileSync("../openspec/changes/confirmar-reservas-gras-ciclo-vida/anexos/contrato-comun-m05-m08-r1.md");
    assert.equal(createHash("sha256").update(contrato).digest("hex"), "f1dc0d8cd9369f26493f0bdf1111d61a9eebef54adcc626cea0b8a71426b8d25");
  });

  it("aplica M08 → M05 sobre v6 aislada sin alterar user_version ni el registro global", () => {
    const { env } = nuevo("ddl");
    const db = env.db;
    assert.equal(Number(db.prepare("PRAGMA user_version").get()!.user_version), 6);
    assert.equal(MIGRACIONES_HTTPS_V6.length, 6);
    assert.ok(!(MIGRACIONES_HTTPS_V6 as readonly string[]).some((m) => m.includes("m05_b_") || m.includes("m08_c_")));
    const fks = db.prepare("PRAGMA foreign_key_list(m05_b_reservas_gras)").all() as Array<{ id: number; table: string; from: string; to: string }>;
    const haciaAplicacion = fks.filter((f) => f.table === "m08_c_aplicaciones").map((f) => `${f.from}->${f.to}`);
    assert.deepEqual(haciaAplicacion.sort(), ["aplicacion_id->aplicacion_id", "operacion_id->operacion_id"]);
    const haciaOperacion = fks.filter((f) => f.table === "m08_a_operaciones").map((f) => f.from).sort();
    assert.deepEqual(haciaOperacion, ["obligacion_id", "operacion_id", "proceso_id"]);
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
    for (const t of ["m05_b_reservas_gras", "m05_b_evaluaciones_confirmacion"]) {
      assert.match(String((db.prepare("SELECT sql FROM sqlite_schema WHERE name = ?").get(t) as { sql: string }).sql), /STRICT$/);
    }
    assert.ok(!/m08_c_aplicaciones[\s\S]*REFERENCES m05_b/.test(MIGRACION_RESERVAS_GRAS));
  });

  it("exige transacción activa y el tramo M08 previo con clave (aplicacion_id, operacion_id)", () => {
    const db = abrirBaseHttps(rutaTemporal("sin-m08"), MIGRACIONES_HTTPS_V6);
    assert.throws(() => aplicarTramoM05B(db), /transacción activa/);
    db.exec("BEGIN IMMEDIATE");
    assert.throws(() => aplicarTramoM05B(db), /Tramo M08 ausente/);
    db.exec("ROLLBACK");
    db.close();
  });
});

describe("M05-B — guardas puras", () => {
  it("vigencia semiabierta, precedencia de estados y adyacencia", () => {
    assert.equal(retencionVigente(1000, 999), true);
    assert.equal(retencionVigente(1000, 1000), false);
    assert.equal(proyectarEstadoOperacion(1000, 5000, "res-1"), "confirmada");
    assert.equal(proyectarEstadoOperacion(1000, 999, null), "retenida");
    assert.equal(proyectarEstadoOperacion(1000, 1000, null), "expirada");
    assert.equal(periodosSeSolapan({ inicioMs: 0, finMs: 10 }, { inicioMs: 10, finMs: 20 }), false);
    assert.equal(periodosSeSolapan({ inicioMs: 0, finMs: 11 }, { inicioMs: 10, finMs: 20 }), true);
  });
});

describe("M05-B — confirmación consistente (Tx-C)", () => {
  for (const opcion of ["adelanto", "total"] as const) {
    it(`confirma con pago ${opcion} aplicado en la misma transacción`, () => {
      const { env } = nuevo(`conf-${opcion}`);
      const o = op(env, `p-${opcion}`, { opcion });
      const r = env.m05.confirmacion.confirmarComoCliente(cliente(), `p-${opcion}`);
      assert.ok(r.ok && !r.replay);
      assert.deepEqual(Object.keys(r.reserva).sort(), ["confirmadaEn", "estado", "procesoId", "reservaId"]);
      assert.deepEqual(efectos(env, `p-${opcion}`), { reservas: 1, aplicaciones: 1, evaluaciones: 1 });
      const fila = env.db.prepare("SELECT aplicacion_id, operacion_id, origen FROM m05_b_reservas_gras WHERE proceso_id = ?").get(`p-${opcion}`) as Record<string, string>;
      assert.equal(fila.operacion_id, o.identidad.operacionId);
      assert.equal(fila.origen, "cliente");
      const apl = env.db.prepare("SELECT intento_id FROM m08_c_aplicaciones WHERE aplicacion_id = ?").get(fila.aplicacion_id) as { intento_id: string };
      assert.equal(apl.intento_id, `int-p-${opcion}`);
      assert.equal(env.aplicacion.llamadas, 1);
      const evalua = env.db.prepare("SELECT resultado FROM m05_b_evaluaciones_confirmacion WHERE proceso_id = ?").get(`p-${opcion}`) as { resultado: string };
      assert.equal(evalua.resultado, "CONFIRMADA");
      const vig = env.ambito.enLectura((c, ahora) => env.m05.lectorVigencia.vigencia(c, sujeto(`p-${opcion}`), ahora));
      assert.deepEqual(vig, { venceEnMs: T0 + 600_000, retenida: false, reservaId: r.reserva.reservaId });
      const consulta = env.consultas.consultarOperacion(cliente(), `p-${opcion}`);
      assert.ok(consulta.ok);
      assert.equal(consulta.valor.estado, "confirmada");
      assert.equal(consulta.valor.reservaId, r.reserva.reservaId);
      assert.equal(consulta.valor.opcion, opcion);
    });
  }

  it("sin evidencia, en proceso, incierto, rechazado o con incidencia: 409 con motivo y cero efectos", () => {
    const { env } = nuevo("financiero");
    const casos: Array<[SituacionFinancieraM08["tipo"], string]> = [
      ["sin_intento", "PAGO_NO_INICIADO"],
      ["en_proceso", "PAGO_EN_PROCESO"],
      ["incierto", "PAGO_INCIERTO"],
      ["rechazado_verificado", "PAGO_RECHAZADO"],
      ["incidencia", "PAGO_CON_INCIDENCIA"],
    ];
    casos.forEach(([tipo, motivo], i) => {
      const pid = `p-fin-${i}`;
      op(env, pid, { unidades: [i % 2 ? U2 : U1], inicioUsoMs: T0 + (2 + i) * HORA }, { tipo } as SituacionFinancieraM08);
      const r = env.m05.confirmacion.confirmarComoCliente(cliente(), pid);
      assert.deepEqual(r, { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo });
      assert.deepEqual(efectos(env, pid), { reservas: 0, aplicaciones: 0, evaluaciones: 0 });
    });
    assert.equal(env.aplicacion.llamadas, 0);
    op(env, "p-sin-m08", { inicioUsoMs: T0 + 9 * HORA }, null);
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-sin-m08"), { ok: false, error: "RESULTADO_INCIERTO" });
  });

  it("correlación discordante (importe, huella, identidad) registra evaluación sin aplicar; rechazo M08 revierte todo", () => {
    const { env } = nuevo("discordante");
    const variantes: Array<(o: ReturnType<typeof op>) => Record<string, unknown>> = [
      (o) => ({ importeCentimos: o.requerido + 1 }),
      () => ({ huellaInstantanea: "f".repeat(64) }),
      (o) => ({ identidad: { ...o.identidad, operacionId: "op-otra" } }),
    ];
    variantes.forEach((cambio, i) => {
      const pid = `p-dis-${i}`;
      const o = op(env, pid, { inicioUsoMs: T0 + (2 + i) * HORA });
      env.situacion.mapa.set(pid, aprobado(o, cambio(o)));
      assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), pid), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "PAGO_DISCORDANTE" });
      assert.deepEqual(efectos(env, pid), { reservas: 0, aplicaciones: 0, evaluaciones: 1 });
    });
    assert.equal(env.aplicacion.llamadas, 0);
    op(env, "p-dis-m08", { inicioUsoMs: T0 + 8 * HORA });
    env.aplicacion.forzado = { ok: false, motivo: "discordante" };
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-dis-m08"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "PAGO_DISCORDANTE" });
    assert.deepEqual(efectos(env, "p-dis-m08"), { reservas: 0, aplicaciones: 0, evaluaciones: 0 });
    env.aplicacion.forzado = { ok: false, motivo: "destino_no_acreditado" };
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-dis-m08"), { ok: false, error: "RESULTADO_INCIERTO" });
  });

  it("cambio de titularidad (propietario o revisión) impide confirmar y conserva evidencia N08", () => {
    const { env } = nuevo("titularidad");
    op(env, "p-tit");
    env.db.prepare("UPDATE establecimientos_titularidad SET referencia = 'ref-nueva' WHERE establecimiento_id = ?").run(EST);
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-tit"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "TITULARIDAD_CAMBIADA" });
    env.db.prepare("UPDATE establecimientos_titularidad SET titular_id = ? WHERE establecimiento_id = ?").run(PROP2, EST);
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-tit"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "TITULARIDAD_CAMBIADA" });
    assert.deepEqual(efectos(env, "p-tit"), { reservas: 0, aplicaciones: 0, evaluaciones: 1 });
    assert.equal(env.aplicacion.llamadas, 0);
  });

  it("vencimiento exacto: 599 s confirma; 600 s y 601 s no confirman", () => {
    const { env } = nuevo("vencimiento");
    op(env, "p-599", { inicioUsoMs: T0 + 2 * HORA });
    op(env, "p-600", { inicioUsoMs: T0 + 4 * HORA });
    op(env, "p-601", { inicioUsoMs: T0 + 6 * HORA });
    env.reloj.ahora = T0 + 599_000;
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-599").ok);
    env.reloj.ahora = T0 + 600_000;
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-600"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "RETENCION_EXPIRADA" });
    env.reloj.ahora = T0 + 601_000;
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-601"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "RETENCION_EXPIRADA" });
    assert.equal(efectos(env, "p-600").reservas + efectos(env, "p-601").reservas, 0);
    const vig = env.ambito.enLectura((c, ahora) => env.m05.lectorVigencia.vigencia(c, sujeto("p-600"), ahora));
    assert.deepEqual(vig, { venceEnMs: T0 + 600_000, retenida: false, reservaId: null });
  });

  it("aprobación tardía: conserva evidencia, evaluación única RETENCION_EXPIRADA, sin aplicar, renovar ni cobrar", () => {
    const { env } = nuevo("tardia");
    op(env, "p-tarde");
    env.reloj.ahora = T0 + 700_000;
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-tarde"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "RETENCION_EXPIRADA" });
    }
    assert.deepEqual(efectos(env, "p-tarde"), { reservas: 0, aplicaciones: 0, evaluaciones: 1 });
    assert.equal(contar(env.db, "m08_c_evidencias"), 1);
    assert.equal(contar(env.db, "m08_c_intentos"), 1);
    const ret = env.db.prepare("SELECT vence_en_ms FROM m05_a_retenciones_gras WHERE proceso_id = 'p-tarde'").get() as { vence_en_ms: number };
    assert.equal(ret.vence_en_ms, T0 + 600_000);
    assert.equal(env.aplicacion.llamadas, 0);
    const evs = env.ambito.enLectura((c) => env.m05.lectorEvaluaciones.evaluaciones(c, sujeto("p-tarde")));
    assert.deepEqual(evs, [{ motivo: "RETENCION_EXPIRADA", origen: "cliente", evaluadaEnMs: T0 + 700_000 }]);
  });

  it("replay tras reapertura del archivo SQLite: misma Reserva, sin nuevos efectos", () => {
    const { ruta, env } = nuevo("reapertura");
    op(env, "p-replay");
    const r1 = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-replay");
    assert.ok(r1.ok);
    env.db.close();
    const db2 = abrirBase(ruta);
    const env2 = crearEntorno(db2, { reloj: { ahora: T0 + 5 * HORA } });
    const r2 = env2.m05.confirmacion.confirmarComoCliente(cliente(), "p-replay");
    assert.ok(r2.ok && r2.replay);
    assert.equal(r2.reserva.reservaId, r1.reserva.reservaId);
    assert.equal(env2.aplicacion.llamadas, 0);
    assert.equal(env2.situacion.llamadas, 0);
    assert.deepEqual(efectos(env2, "p-replay"), { reservas: 1, aplicaciones: 1, evaluaciones: 1 });
    db2.close();
  });

  it("dos disparadores en competencia (T1 cliente y T2 servicio): contención y luego replay", () => {
    const { ruta, env } = nuevo("competencia");
    op(env, "p-comp");
    const db2 = new DatabaseSync(ruta, { timeout: 25, enableForeignKeyConstraints: true });
    const env2 = crearEntorno(db2, { servicio: true, reloj: env.reloj });
    const principal = env2.servicio.emitir();
    let durante: unknown = null;
    env.aplicacion.antesDeAplicar = () => {
      env.aplicacion.antesDeAplicar = null;
      durante = env2.m05.confirmacion.confirmarComoServicio(principal, "p-comp");
    };
    const r1 = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-comp");
    assert.ok(r1.ok && !r1.replay);
    assert.deepEqual(durante, { ok: false, error: "CONTENCION_TEMPORAL" });
    const r2 = env2.m05.confirmacion.confirmarComoServicio(principal, "p-comp");
    assert.ok(r2.ok && r2.replay);
    assert.equal(r2.reserva.reservaId, r1.reserva.reservaId);
    assert.deepEqual(efectos(env, "p-comp"), { reservas: 1, aplicaciones: 1, evaluaciones: 1 });
    db2.close();
  });

  it("fallo tras aplicar y antes de persistir la Reserva: rollback total y reintento correcto", () => {
    let fallar = true;
    const { env } = nuevo("rollback", {
      repoReservas: (r) => ({
        ...r,
        insertarReserva(scope, reserva) {
          if (fallar) {
            fallar = false;
            throw new Error("fallo inyectado tras aplicación M08");
          }
          r.insertarReserva(scope, reserva);
        },
      }),
    });
    op(env, "p-rb");
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-rb"), { ok: false, error: "RESULTADO_INCIERTO" });
    assert.equal(env.aplicacion.llamadas, 1);
    assert.deepEqual(efectos(env, "p-rb"), { reservas: 0, aplicaciones: 0, evaluaciones: 0 });
    assert.equal(contar(env.db, "m08_c_evidencias"), 1);
    const r = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-rb");
    assert.ok(r.ok && !r.replay);
    assert.deepEqual(efectos(env, "p-rb"), { reservas: 1, aplicaciones: 1, evaluaciones: 1 });
  });

  it("scope fabricado, revocado, de lectura, sin pase o de otra instancia/conexión no acredita destino", () => {
    const { ruta, env } = nuevo("scopes");
    const o = op(env, "p-scope");
    const fabricado = Object.freeze({}) as Escritura;
    assert.equal(env.m05.autoridadDestino.acreditaDestino(fabricado, o.identidad, sujeto("p-scope")), false);
    assert.throws(() => env.repoReservas.reservaPorProceso(fabricado as Corte, "p-scope"), /inválido o revocado/);
    assert.throws(() => env.aplicacion.aplicarParaConfirmar(fabricado, {} as never), /inválido o revocado/);
    let revocado: Escritura | null = null;
    env.ambito.enEscritura((s) => {
      revocado = s;
      assert.equal(env.m05.autoridadDestino.acreditaDestino(s, o.identidad, sujeto("p-scope")), false, "sin pase de guardas");
    });
    assert.equal(env.m05.autoridadDestino.acreditaDestino(revocado!, o.identidad, sujeto("p-scope")), false);
    env.ambito.enLectura((c) => {
      assert.throws(() => env.repoReservas.registrarEvaluacion(c as Escritura, { procesoId: "p-scope", resultado: "CONFIRMADA", origen: "cliente", intentoId: "x", evaluadaEnMs: 1 }));
    });
    const db2 = new DatabaseSync(ruta, { timeout: 1000, enableForeignKeyConstraints: true });
    const env2 = crearEntorno(db2);
    let otra: boolean | null = null;
    env.aplicacion.antesDeAplicar = (s) => {
      env.aplicacion.antesDeAplicar = null;
      otra = env2.m05.autoridadDestino.acreditaDestino(s, o.identidad, sujeto("p-scope"));
      assert.equal(env.m05.autoridadDestino.acreditaDestino(s, o.identidad, sujeto("p-otro")), false);
      assert.equal(env.m05.autoridadDestino.acreditaDestino(s, { ...o.identidad, obligacionId: "obl-x" }, sujeto("p-scope")), false);
    };
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-scope").ok);
    assert.equal(otra, false);
    db2.close();
  });
});

describe("M05-B — disponibilidad física al confirmar", () => {
  it("unidades compartidas, retenciones activas ajenas y periodos adyacentes", () => {
    const { env } = nuevo("unidades");
    const P1 = { inicioUsoMs: T0 + 10 * HORA, finUsoMs: T0 + 11 * HORA };
    op(env, "p-u1", { unidades: [U1], ...P1 });
    env.reloj.ahora = T0 + 120_000;
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-u1").ok);
    op(env, "p-u2", { recursoId: REC2, unidades: [U1, U2], inicioUsoMs: T0 + 10.5 * HORA, finUsoMs: T0 + 11.5 * HORA, adquiridaEnMs: T0 - 300_000 });
    op(env, "p-u3", { recursoId: REC2, unidades: [U1], inicioUsoMs: T0 + 11 * HORA, finUsoMs: T0 + 12 * HORA, adquiridaEnMs: T0 + 200_000 });
    env.reloj.ahora = T0 + 250_000;
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-u2"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "DISPONIBILIDAD_INCOMPATIBLE" });
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-u3"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "DISPONIBILIDAD_INCOMPATIBLE" }, "retención activa ajena (DH-B06)");
    env.reloj.ahora = T0 + 350_000;
    const r3 = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-u3");
    assert.ok(r3.ok, "adyacente a la Reserva p-u1 y con la retención p-u2 ya vencida");
    assert.equal(efectos(env, "p-u2").reservas, 0);
  });

  it("la Reserva es impedimento durable después de vencer su retención", () => {
    const { env } = nuevo("durable");
    op(env, "p-d1");
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-d1").ok);
    env.reloj.ahora = T0 + 3 * HORA;
    const ocupaciones = env.ambito.enLectura((c) => env.repoReservas.reservasConfirmadasPorUnidades(c, EST, [U1], T0 + 2 * HORA, T0 + 3 * HORA));
    assert.equal(ocupaciones.length, 1);
    op(env, "p-d2", { clienteId: CLI2, adquiridaEnMs: T0 + 3 * HORA - 60_000 });
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(CLI2), "p-d2"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "DISPONIBILIDAD_INCOMPATIBLE" });
    const c = env.consultas.consultarOperacion(cliente(), "p-d1");
    assert.ok(c.ok && c.valor.estado === "confirmada");
  });

  it("puerto de lectura de Reservas para CF02/OBS01: ocupación durable con evidencia aportada por la acreditación", () => {
    const { env } = nuevo("lectura-cf02");
    op(env, "p-l1");
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-l1").ok);
    let evidenciaEntregada: unknown[] = [];
    const lector = crearLecturaReservasConfirmadasM05(env.repoReservas, {
      evaluarCobertura: (_c, _q, reservas) => {
        evidenciaEntregada = [...reservas];
        return [];
      },
    });
    env.reloj.ahora = T0 + 24 * HORA;
    const r = env.ambito.enLectura((c, ahora) =>
      lector.leer(c, { establecimientoId: EST, unidades: [U1, U2], inicioMs: T0 + 2.5 * HORA, finMs: T0 + 4 * HORA, ahoraMs: ahora }),
    );
    assert.equal(r.reservas.length, 1);
    assert.deepEqual(r.reservas[0].unidades, [U1]);
    assert.deepEqual(r.evidencia, [], "sin evidencia: el consumidor no puede acreditar ausencia");
    assert.equal(evidenciaEntregada.length, 1);
    const adyacente = env.ambito.enLectura((c, ahora) =>
      lector.leer(c, { establecimientoId: EST, unidades: [U1], inicioMs: T0 + 3 * HORA, finMs: T0 + 4 * HORA, ahoraMs: ahora }),
    );
    assert.equal(adyacente.reservas.length, 0);
    assert.throws(() => lector.leer(Object.freeze({}) as Corte, { establecimientoId: EST, unidades: [U1], inicioMs: 0, finMs: 1, ahoraMs: 0 }));
  });

  it("UX03 impide confirmar si el horario deja de cubrir los bloques aunque la autoridad esté acreditada", () => {
    const { env } = nuevo("horario-ux03");
    op(env, "p-horario");
    env.disponibilidad.horarioVigente = false;
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-horario"),
      { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "COBERTURA_INSUFICIENTE" });
    assert.equal(env.db.prepare("SELECT COUNT(*) AS n FROM m05_b_reservas_gras").get()?.n, 0);
  });

  it("cobertura insuficiente e impedimento externo; una evaluación por proceso y motivo, inmutable", () => {
    const { env } = nuevo("cobertura");
    op(env, "p-cob");
    env.disponibilidad.valor = "no_acreditada";
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-cob"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "COBERTURA_INSUFICIENTE" });
    }
    env.disponibilidad.valor = "impedimento";
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-cob"), { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo: "DISPONIBILIDAD_INCOMPATIBLE" });
    assert.deepEqual(efectos(env, "p-cob"), { reservas: 0, aplicaciones: 0, evaluaciones: 2 });
    assert.throws(() => env.db.prepare("UPDATE m05_b_evaluaciones_confirmacion SET origen = 'servicio'").run(), /inmutable/);
    assert.throws(() => env.db.prepare("DELETE FROM m05_b_evaluaciones_confirmacion").run(), /inmutable/);
    assert.throws(() =>
      env.db.prepare("INSERT INTO m05_b_evaluaciones_confirmacion VALUES ('p-cob','COBERTURA_INSUFICIENTE','cliente','x',1)").run(),
    );
    env.disponibilidad.valor = "acreditada";
    assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-cob").ok);
    assert.throws(() => env.db.prepare("UPDATE m05_b_reservas_gras SET origen = 'servicio'").run(), /inmutable/);
    assert.throws(() => env.db.prepare("DELETE FROM m05_b_reservas_gras").run(), /inmutable/);
  });
});

describe("M05-B — autorización y disparadores", () => {
  it("cliente ajeno, sesión revocada, rol y entrada inválida", () => {
    const { env } = nuevo("autorizacion");
    op(env, "p-aut");
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(CLI2), "p-aut"), { ok: false, error: "NO_ENCONTRADO" });
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-inexistente"), { ok: false, error: "NO_ENCONTRADO" });
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p/inv"), { ok: false, error: "ENTRADA_INVALIDA" });
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(propietario(), "p-aut"), { ok: false, error: "ROL_NO_PERMITIDO" });
    env.autorizacion.revocados.add(CLI);
    assert.deepEqual(env.m05.confirmacion.confirmarComoCliente(cliente(), "p-aut"), { ok: false, error: "SESION_REQUERIDA" });
    assert.deepEqual(env.consultas.listarPropias(cliente()), { ok: false, error: "SESION_REQUERIDA" });
    assert.deepEqual(efectos(env, "p-aut"), { reservas: 0, aplicaciones: 0, evaluaciones: 0 });
    assert.equal(env.situacion.llamadas, 0);
    env.autorizacion.revocados.delete(CLI);
    const r = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-aut");
    assert.ok(r.ok);
    assert.deepEqual(env.consultas.detallePropia(cliente(CLI2), r.reserva.reservaId), { ok: false, error: "NO_ENCONTRADO" });
    assert.deepEqual(env.consultas.consultarOperacion(cliente(CLI2), "p-aut"), { ok: false, error: "NO_ENCONTRADO" });
  });

  it("T2: deshabilitado sin autorización de servicio; principal fabricado rechazado; auténtico confirma", () => {
    const { env } = nuevo("t2-off");
    op(env, "p-t2");
    assert.deepEqual(env.m05.confirmacion.confirmarComoServicio({ servicio: "confirmacion-gras-t2" }, "p-t2"), { ok: false, error: "ROL_NO_PERMITIDO" });
    const { env: e2 } = nuevo("t2-on", { servicio: true });
    op(e2, "p-t2");
    assert.deepEqual(e2.m05.confirmacion.confirmarComoServicio({ servicio: "confirmacion-gras-t2" }, "p-t2"), { ok: false, error: "ROL_NO_PERMITIDO" });
    const r = e2.m05.confirmacion.confirmarComoServicio(e2.servicio.emitir(), "p-t2");
    assert.ok(r.ok);
    const f = e2.db.prepare("SELECT origen FROM m05_b_reservas_gras").get() as { origen: string };
    assert.equal(f.origen, "servicio");
    assert.deepEqual(Object.keys(e2.m05.confirmacion).sort(), ["confirmarComoCliente", "confirmarComoServicio"]);
  });
});

describe("M05-B — consultas E3–E5", () => {
  function conReservas() {
    const { env } = nuevo("consultas");
    op(env, "p-c1", { unidades: [U1], inicioUsoMs: T0 + 3 * HORA });
    op(env, "p-c2", { unidades: [U2], recursoId: REC2, inicioUsoMs: T0 + 2 * HORA });
    op(env, "p-c3", { unidades: [U1], inicioUsoMs: T0 + 2 * HORA });
    const ids = ["p-c1", "p-c2", "p-c3"].map((p) => {
      const r = env.m05.confirmacion.confirmarComoCliente(cliente(), p);
      assert.ok(r.ok);
      env.resumen.mapa.set(p, { moneda: "PEN", totalCentimos: 8000, requeridoCentimos: 8000, aplicadoCentimos: 8000, pendienteCentimos: 0, recepcionPosterior: null });
      return r.reserva.reservaId;
    });
    return { env, ids };
  }

  it("paginación determinista con desempate y cursor ligado al ámbito", () => {
    const { env, ids } = conReservas();
    const p1 = env.consultas.listarPropias(cliente(), 2);
    assert.ok(p1.ok);
    const [id1, id2, id3] = ids;
    const esperadoMismoInicio = [id2, id3].sort();
    assert.deepEqual(p1.valor.reservas.map((e) => e.reservaId), esperadoMismoInicio);
    assert.ok(p1.valor.siguienteCursor);
    const p2 = env.consultas.listarPropias(cliente(), 2, p1.valor.siguienteCursor!);
    assert.ok(p2.ok);
    assert.deepEqual(p2.valor.reservas.map((e) => e.reservaId), [id1]);
    assert.equal(p2.valor.siguienteCursor, null);
    assert.deepEqual(env.consultas.listarPropias(cliente(CLI2), 2, p1.valor.siguienteCursor!), { ok: false, error: "ENTRADA_INVALIDA" });
    assert.deepEqual(env.consultas.listarPropias(cliente(), 0), { ok: false, error: "ENTRADA_INVALIDA" });
    assert.deepEqual(env.consultas.listarPropias(cliente(), 51), { ok: false, error: "ENTRADA_INVALIDA" });
    assert.deepEqual(env.consultas.listarPropias(cliente(), 2, "no-es-cursor"), { ok: false, error: "ENTRADA_INVALIDA" });
    const ajena = env.consultas.listarPropias(cliente(CLI2));
    assert.ok(ajena.ok && ajena.valor.reservas.length === 0);
    const e5 = env.consultas.listarDeEstablecimiento(propietario(), EST, 2);
    assert.ok(e5.ok);
    assert.deepEqual(env.consultas.listarDeEstablecimiento(propietario(), EST, 2, p1.valor.siguienteCursor!), { ok: false, error: "ENTRADA_INVALIDA" });
    const e5b = env.consultas.listarDeEstablecimiento(propietario(), EST, 2, e5.valor.siguienteCursor!);
    assert.ok(e5b.ok && e5b.valor.reservas.length === 1);
  });

  it("propietario titular con referencia opaca; no titular 404 neutral; transferencia revalidada", () => {
    const { env } = conReservas();
    const r = env.consultas.listarDeEstablecimiento(propietario(), EST);
    assert.ok(r.ok);
    const refs = new Set(r.valor.reservas.map((e) => e.clienteRef));
    assert.equal(refs.size, 1);
    assert.match([...refs][0], /^cli_[A-Za-z0-9_-]{22}$/);
    assert.ok(!JSON.stringify(r.valor).includes(CLI));
    for (const e of r.valor.reservas) assert.ok(!("procesoId" in e) && !("clienteId" in e));
    assert.deepEqual(env.consultas.listarDeEstablecimiento(propietario(PROP2), EST), { ok: false, error: "NO_ENCONTRADO" });
    assert.deepEqual(env.consultas.listarDeEstablecimiento(propietario(), "est-inexistente"), { ok: false, error: "NO_ENCONTRADO" });
    assert.deepEqual(env.consultas.listarDeEstablecimiento(cliente(), EST), { ok: false, error: "ROL_NO_PERMITIDO" });
    env.autorizacion.revocados.add(PROP);
    assert.deepEqual(env.consultas.listarDeEstablecimiento(propietario(), EST), { ok: false, error: "SESION_REQUERIDA" });
    env.autorizacion.revocados.delete(PROP);
    env.db.prepare("UPDATE establecimientos_titularidad SET titular_id = ? WHERE establecimiento_id = ?").run(PROP2, EST);
    assert.deepEqual(env.consultas.listarDeEstablecimiento(propietario(), EST), { ok: false, error: "NO_ENCONTRADO" });
    const nuevo2 = env.consultas.listarDeEstablecimiento(propietario(PROP2), EST);
    assert.ok(nuevo2.ok && nuevo2.valor.reservas.length === 3);
  });

  it("resumen financiero M08: detalle 503 si no es verificable; listados lo marcan sin presentarlo como definitivo", () => {
    const { env, ids } = conReservas();
    const det = () => env.consultas.detallePropia(cliente(), ids[0]);
    const enLista = () => {
      const l = env.consultas.listarPropias(cliente());
      assert.ok(l.ok);
      return l.valor.reservas.find((e) => e.reservaId === ids[0])!.resumenFinanciero;
    };
    const verificado = det();
    assert.ok(verificado.ok);
    assert.deepEqual(verificado.valor.resumenFinanciero, { estado: "verificado", aplicadoCentimos: 8000, pendienteCentimos: 0, recepcionPosterior: null });
    const base = { moneda: "PEN" as const, totalCentimos: 8000, requeridoCentimos: 8000, recepcionPosterior: null };
    const invalidos: Array<Parameters<typeof env.resumen.mapa.set>[1] | undefined> = [
      undefined,
      { ...base, totalCentimos: 9000, aplicadoCentimos: 8000, pendienteCentimos: 1000 },
      { ...base, aplicadoCentimos: 8000, pendienteCentimos: 5 },
      { ...base, aplicadoCentimos: 1.5, pendienteCentimos: null },
      "lanzar",
    ];
    for (const v of invalidos) {
      if (v === undefined) env.resumen.mapa.delete("p-c1");
      else env.resumen.mapa.set("p-c1", v);
      assert.deepEqual(det(), { ok: false, error: "RESULTADO_INCIERTO" });
      assert.deepEqual(enLista(), { estado: "no_verificable" });
    }
  });

  it("DTO sin huellas ni identificadores financieros internos y en paridad con OpenAPI", () => {
    const { env, ids } = conReservas();
    const det = env.consultas.detallePropia(cliente(), ids[0]);
    assert.ok(det.ok);
    const texto = JSON.stringify(det.valor);
    assert.ok(!/[0-9a-f]{64}/.test(texto));
    for (const prohibido of ["aplicacion", "operacionId", "obligacionId", "intento", "huella", "clienteId", "condicionesVersion", "retencionId"]) {
      assert.ok(!texto.includes(prohibido), prohibido);
    }
    const props = (n: keyof typeof ESQUEMAS_OPENAPI_RESERVAS_GRAS) =>
      Object.keys((ESQUEMAS_OPENAPI_RESERVAS_GRAS[n] as { properties: object }).properties).sort();
    assert.deepEqual(Object.keys(det.valor).sort(), props("IncrementoBGrasReservaCliente"));
    const e5 = env.consultas.listarDeEstablecimiento(propietario(), EST);
    assert.ok(e5.ok);
    assert.deepEqual(Object.keys(e5.valor.reservas[0]).sort(), props("IncrementoBGrasReservaPropietario"));
    const op2 = env.consultas.consultarOperacion(cliente(), "p-c1");
    assert.ok(op2.ok);
    assert.deepEqual(Object.keys(op2.valor).sort(), props("IncrementoBGrasOperacionGrasResponse"));
    const conf = env.m05.confirmacion.confirmarComoCliente(cliente(), "p-c1");
    assert.ok(conf.ok);
    assert.deepEqual(Object.keys(conf.reserva).sort(), props("IncrementoBGrasReservaConfirmada"));
  });
});

describe("M05-B — OpenAPI semántico y ausencia de cancelación/devolución", () => {
  const extensionA = {
    basePath: "/api/v1",
    paths: RUTAS_OPENAPI_OPERACIONES_GRAS,
    schemas: ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
    responses: RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
    headers: {
      IncrementoAGrasCacheControl: { schema: { type: "string" } },
      IncrementoAGrasXContentTypeOptions: { schema: { type: "string" } },
    },
  };

  function verificarEsquemas(doc: { components: { schemas: Record<string, unknown> } }) {
    const visitar = (n: unknown): void => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(visitar);
      const o = n as Record<string, unknown>;
      if (Array.isArray(o.required) && o.properties) {
        for (const r of o.required as string[]) assert.ok(r in (o.properties as object), `required ${r} sin propiedad`);
      }
      Object.values(o).forEach(visitar);
    };
    visitar(doc.components.schemas);
  }

  it("se agrega sin colisiones junto a A y resuelve todas las referencias", () => {
    const doc = construirDocumentoOpenApiPiloto(false, extensionA, openapiReservasGras()) as unknown as {
      paths: Record<string, Record<string, { operationId?: string; responses: Record<string, unknown> }>>;
      components: { schemas: Record<string, unknown> };
    };
    const e1 = doc.paths["/api/v1/operaciones-gras/{procesoId}/confirmacion"].post;
    assert.equal(e1.operationId, "confirmarReservaGras");
    for (const c of ["200", "201", "400", "401", "403", "404", "405", "409", "503"]) assert.ok(c in e1.responses, c);
    assert.ok(doc.paths["/api/v1/reservas-gras"].get);
    assert.ok(doc.paths["/api/v1/reservas-gras/{reservaId}"].get);
    assert.ok(doc.paths["/api/v1/establecimientos/{establecimientoId}/reservas-gras"].get);
    verificarEsquemas(doc);
    const motivo = (ESQUEMAS_OPENAPI_RESERVAS_GRAS.IncrementoBGrasErrorConfirmacionBody.properties.motivo.enum as readonly string[]);
    assert.deepEqual([...motivo], [...MOTIVOS_NO_CONFIRMACION]);
  });

  it("E2-B sustituye al GET A: válido aislado y en conflicto explícito si se combinan ambos", () => {
    const doc = construirDocumentoOpenApiPiloto(false, openapiOperacionGrasB()) as unknown as {
      paths: Record<string, Record<string, { operationId: string }>>;
    };
    assert.equal(doc.paths["/api/v1/operaciones-gras/{procesoId}"].get.operationId, "consultarOperacionGras");
    assert.throws(() => construirDocumentoOpenApiPiloto(false, extensionA, openapiOperacionGrasB()), /duplicad/);
  });

  it("sin rutas ni métodos de cancelación, devolución o reembolso", () => {
    const rutas = [...Object.keys(openapiReservasGras().paths!), ...Object.keys(openapiOperacionGrasB().paths!)];
    for (const r of rutas) assert.ok(!/cancel|devol|reembols|anul|refund/i.test(r), r);
    for (const item of [...Object.values(openapiReservasGras().paths!), ...Object.values(openapiOperacionGrasB().paths!)]) {
      for (const m of Object.keys(item as object)) assert.ok(["get", "post"].includes(m), m);
    }
  });
});

describe("M05-B — adaptadores HTTP E1–E5 (módulo, sin agregador compartido)", () => {
  async function servidor(env: Ent) {
    const actores: Record<string, Actor> = {
      "t-cli": cliente(),
      "t-cli2": cliente(CLI2),
      "t-prop": propietario(),
      "t-prop2": propietario(PROP2),
    };
    const autenticar = (t: string) => actores[t] ?? null;
    const b = crearHttpReservasGras({ confirmacion: env.m05.confirmacion, consultas: env.consultas }, autenticar);
    const e2 = crearHttpOperacionGrasB(env.consultas, autenticar);
    const srv: Server = createServer(async (req, res) => {
      if (await b(req, res)) return;
      if (await e2(req, res)) return;
      res.statusCode = 418;
      res.end();
    });
    await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const pedir = async (ruta: string, init: RequestInit & { token?: string } = {}) => {
      const headers = new Headers(init.headers);
      if (init.token) headers.set("cookie", `${COOKIE_SESION}=${init.token}`);
      const r = await fetch(base + ruta, { ...init, headers });
      const texto = await r.text();
      return { status: r.status, h: r.headers, body: texto ? JSON.parse(texto) : null };
    };
    return { srv, pedir };
  }

  it("E1: 201, 200 replay, 409 con motivo, 503 con Retry-After, 404 neutral, 401/403/400/405", async () => {
    const { env } = nuevo("http-e1");
    op(env, "p-h1");
    op(env, "p-h2", { inicioUsoMs: T0 + 5 * HORA, adquiridaEnMs: T0 - HORA });
    op(env, "p-h3", { inicioUsoMs: T0 + 7 * HORA }, null);
    const { srv, pedir } = await servidor(env);
    try {
      const c1 = await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST", token: "t-cli" });
      assert.equal(c1.status, 201);
      assert.equal(c1.h.get("location"), `/api/v1/reservas-gras/${c1.body.reservaId}`);
      assert.equal(c1.h.get("cache-control"), "no-store");
      assert.equal(c1.h.get("x-content-type-options"), "nosniff");
      const c2 = await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST", token: "t-cli" });
      assert.equal(c2.status, 200);
      assert.equal(c2.body.reservaId, c1.body.reservaId);
      assert.equal(c2.h.get("location"), null);
      const c3 = await pedir("/api/v1/operaciones-gras/p-h2/confirmacion", { method: "POST", token: "t-cli" });
      assert.equal(c3.status, 409);
      assert.equal(c3.body.error, "CONFIRMACION_NO_PROCEDENTE");
      assert.equal(c3.body.motivo, "RETENCION_EXPIRADA");
      const c4 = await pedir("/api/v1/operaciones-gras/p-h3/confirmacion", { method: "POST", token: "t-cli" });
      assert.equal(c4.status, 503);
      assert.equal(c4.h.get("retry-after"), "1");
      const c5 = await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST", token: "t-cli2" });
      assert.equal(c5.status, 404);
      const c6 = await pedir("/api/v1/operaciones-gras/p-x/confirmacion", { method: "POST", token: "t-cli2" });
      assert.deepEqual(c6.body, c5.body, "404 neutral indistinguible");
      const c7 = await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST" });
      assert.equal(c7.status, 401);
      assert.ok(c7.h.get("www-authenticate"));
      assert.equal((await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST", token: "t-prop" })).status, 403);
      assert.equal((await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "POST", token: "t-cli", body: "{}" })).status, 400);
      assert.equal((await pedir("/api/v1/operaciones-gras/p-h1/confirmacion?x=1", { method: "POST", token: "t-cli" })).status, 400);
      const c8 = await pedir("/api/v1/operaciones-gras/p-h1/confirmacion", { method: "DELETE", token: "t-cli" });
      assert.equal(c8.status, 405);
      assert.equal(c8.h.get("allow"), "POST");
      assert.equal((await pedir("/api/v1/reservas-gras/x/cancelacion", { method: "POST", token: "t-cli" })).status, 418, "ruta no atendida");
      const e2 = await pedir("/api/v1/operaciones-gras/p-h1", { token: "t-cli" });
      assert.equal(e2.status, 200);
      assert.equal(e2.body.estado, "confirmada");
      assert.equal(e2.body.reservaId, c1.body.reservaId);
      assert.equal(e2.body.operacionId, "op-p-h1", "campo histórico A conservado");
      const e2b = await pedir("/api/v1/operaciones-gras/p-h2", { token: "t-cli" });
      assert.equal(e2b.body.estado, "expirada");
      assert.equal(e2b.body.reservaId, null);
    } finally {
      srv.close();
    }
  });

  it("E3–E5: paginación por query, cursor, detalle propio y listado de titular", async () => {
    const { env } = nuevo("http-e3");
    op(env, "p-q1", { inicioUsoMs: T0 + 2 * HORA });
    op(env, "p-q2", { inicioUsoMs: T0 + 4 * HORA });
    for (const p of ["p-q1", "p-q2"]) {
      assert.ok(env.m05.confirmacion.confirmarComoCliente(cliente(), p).ok);
      env.resumen.mapa.set(p, { moneda: "PEN", totalCentimos: 8000, requeridoCentimos: 8000, aplicadoCentimos: 8000, pendienteCentimos: 0, recepcionPosterior: null });
    }
    const { srv, pedir } = await servidor(env);
    try {
      const l1 = await pedir("/api/v1/reservas-gras?limite=1", { token: "t-cli" });
      assert.equal(l1.status, 200);
      assert.equal(l1.body.reservas.length, 1);
      const l2 = await pedir(`/api/v1/reservas-gras?limite=1&cursor=${l1.body.siguienteCursor}`, { token: "t-cli" });
      assert.equal(l2.body.reservas[0].procesoId, "p-q2");
      assert.equal(l2.body.siguienteCursor, null);
      for (const q of ["limite=0", "limite=abc", "limite=1&limite=2", "otro=1", "cursor="]) {
        assert.equal((await pedir(`/api/v1/reservas-gras?${q}`, { token: "t-cli" })).status, 400, q);
      }
      assert.equal((await pedir("/api/v1/reservas-gras", { method: "POST", token: "t-cli" })).status, 405);
      const d = await pedir(`/api/v1/reservas-gras/${l1.body.reservas[0].reservaId}`, { token: "t-cli" });
      assert.equal(d.status, 200);
      assert.equal((await pedir(`/api/v1/reservas-gras/${l1.body.reservas[0].reservaId}`, { token: "t-cli2" })).status, 404);
      env.resumen.mapa.delete("p-q1");
      const d503 = await pedir(`/api/v1/reservas-gras/${l1.body.reservas[0].reservaId}`, { token: "t-cli" });
      assert.equal(d503.status, 503);
      assert.equal(d503.h.get("retry-after"), "1");
      const e5 = await pedir(`/api/v1/establecimientos/${EST}/reservas-gras`, { token: "t-prop" });
      assert.equal(e5.status, 200);
      assert.equal(e5.body.reservas.length, 2);
      assert.equal((await pedir(`/api/v1/establecimientos/${EST}/reservas-gras`, { token: "t-prop2" })).status, 404);
      assert.equal((await pedir(`/api/v1/establecimientos/${EST}/reservas-gras`, { token: "t-cli" })).status, 403);
      assert.equal(
        (await pedir(`/api/v1/establecimientos/${EST}/reservas-gras?cursor=${l1.body.siguienteCursor}`, { token: "t-prop" })).status,
        400,
      );
    } finally {
      srv.close();
    }
  });
});
