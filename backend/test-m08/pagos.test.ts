import assert from "node:assert/strict";
import { once } from "node:events";
import { Worker } from "node:worker_threads";
import { test } from "node:test";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V4 } from "../src/piloto/infraestructura/base-https.js";
import { prepararEsquemaPagos } from "../src/pagos/infraestructura/esquema-pagos.js";
import { AJENO, baseTemporal, CLIENTE, conectar, DESTINO, evidencia, fixture,
  PROPIETARIO, SERVICIO, SUJETO } from "./fixture.js";

const error = (message: string) => ({ message });
const crear = (pagos: ReturnType<typeof fixture>["pagos"]) =>
  pagos.fijar(CLIENTE, "fijar", SUJETO, "v1", "adelanto").operacion.id;

test("R1-03 contexto acreditado, modalidades diferenciadas y aceptación interna", t => {
  const { db } = baseTemporal(t);
  const { pagos, estado } = fixture(db);
  const contexto = estado.contexto!;
  estado.contexto = null;
  assert.throws(() => crear(pagos), error("no_encontrado"));
  estado.contexto = { ...contexto, politica: null };
  assert.throws(() => crear(pagos), error("no_encontrado"));
  estado.contexto = { ...contexto, modalidad: "salon" };
  assert.throws(() => crear(pagos), error("invalido"));
  const sujeto = { autoridad: "M06", procesoId: "solicitud-1" } as const;
  assert.throws(() => pagos.fijar(CLIENTE, "evento", sujeto, "v1", "adelanto"), error("invalido"));
  estado.contexto = { ...contexto, modalidad: "recreo", aceptacionInterna: true };
  assert.equal(pagos.fijar(CLIENTE, "evento", sujeto, "v1", "adelanto").obligacion.modalidad, "recreo");
  estado.contexto = { ...contexto, modalidad: "karaoke", politica: { modo: "total" } };
  assert.equal(pagos.fijar(CLIENTE, "otra", SUJETO, "v1", "total").obligacion.totalCentimos, 10_000);
});

test("R1-04 versión fijada sobreviviendo un cambio de tarifa", t => {
  const { db } = baseTemporal(t);
  const { pagos, estado } = fixture(db);
  assert.throws(() => pagos.fijar(CLIENTE, "inicio", SUJETO, "v0", "adelanto"), error("conflicto"));
  const operacionId = crear(pagos);
  estado.contexto = { ...estado.contexto!, version: "v2", totalCentimos: 20_000 };
  assert.equal(crear(pagos), operacionId);
  assert.equal(pagos.consultar(CLIENTE, operacionId).obligacion.totalCentimos, 10_000);
  assert.throws(() => pagos.fijar(CLIENTE, "nueva", SUJETO, "v2", "total"), error("conflicto"));
});

test("R1-06 y R1-07 restricción persistida y saldo cero sin recepción", t => {
  const { db, ruta } = baseTemporal(t);
  const { pagos, estado } = fixture(db);
  estado.contexto = { ...estado.contexto!, totalCentimos: 0 };
  assert.throws(() => crear(pagos), error("invalido"));
  const observador = conectar(ruta);
  try {
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_obligaciones").get()?.n, 0);
    estado.contexto = { ...estado.contexto, totalCentimos: 2500 };
    const operacionId = crear(pagos);
    const intento = pagos.abrirIntento(CLIENTE, "abrir", operacionId);
    pagos.acreditar(SERVICIO, "aprobar", intento.id, { tipo: "acreditado", evidencia: evidencia(intento) });
    pagos.aplicar(SERVICIO, "aplicar", intento.id, DESTINO);
    const resumen = pagos.consultar(CLIENTE, operacionId);
    assert.equal(resumen.saldoPendienteCentimos, 0);
    assert.equal(resumen.obligacion.opcion, "adelanto");
    assert.equal(resumen.estadoObligacion, "satisfecha_para_confirmar");
    assert.equal(observador.prepare("SELECT count(*) n FROM sqlite_schema WHERE name LIKE 'm08_%recepcion%'")
      .get()?.n, 0);
  } finally {
    observador.close();
  }
});

test("R1-08 recuperación tras perder respuesta y reabrir SQLite, con revocación de permiso", t => {
  const { db, ruta } = baseTemporal(t);
  const inicial = fixture(db).pagos;
  const operacionId = crear(inicial);
  const intento = inicial.abrirIntento(CLIENTE, "original", operacionId);
  db.close();
  const reiniciada = conectar(ruta);
  try {
    const { pagos, estado, revocados } = fixture(reiniciada);
    assert.deepEqual(pagos.abrirIntento(CLIENTE, "original", operacionId), intento);
    assert.equal(crear(pagos), operacionId);
    estado.denegados.add("intentar");
    assert.throws(() => pagos.abrirIntento(CLIENTE, "original", operacionId), error("no_encontrado"));
    revocados.add(CLIENTE.id);
    assert.throws(() => pagos.abrirIntento(CLIENTE, "original", operacionId), error("no_encontrado"));
    assert.throws(() => crear(pagos), error("no_encontrado"));
  } finally {
    reiniciada.close();
  }
});

test("R1-09 una clave reutilizada con otra entrada conserva el efecto original", t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const operacionId = crear(pagos);
  assert.throws(() => pagos.fijar(CLIENTE, "fijar", SUJETO, "v1", "total"), error("conflicto"));
  assert.equal(pagos.consultar(CLIENTE, operacionId).obligacion.opcion, "adelanto");
});

test("R1-10 claves iguales de titulares distintos no comparten resultados; misma obligación no se duplica", t => {
  const { db } = baseTemporal(t);
  const { pagos, estado } = fixture(db);
  const primera = crear(pagos);
  const otro = { ...SUJETO, procesoId: "otro-proceso" };
  estado.contexto = { ...estado.contexto!, clienteId: AJENO.id };
  const segunda = pagos.fijar(AJENO, "fijar", otro, "v1", "adelanto").operacion.id;
  assert.notEqual(primera, segunda);
  assert.throws(() => pagos.fijar(AJENO, "fijar", SUJETO, "v1", "adelanto"), error("no_encontrado"));
  assert.equal(db.prepare("SELECT count(*) n FROM m08_obligaciones").get()?.n, 2);
});

test("R1-11 caída antes de commit revierte obligación, operación, historial e idempotencia", t => {
  const { db, ruta } = baseTemporal(t);
  const { pagos } = fixture(db);
  db.exec(`CREATE TEMP TRIGGER fallo BEFORE INSERT ON m08_idempotencia
    BEGIN SELECT RAISE(ABORT, 'fallo inducido'); END;`);
  assert.throws(() => crear(pagos), /fallo inducido/);
  const observador = conectar(ruta);
  try {
    for (const tabla of ["obligaciones", "operaciones", "historial", "idempotencia"]) {
      assert.equal(observador.prepare(`SELECT count(*) n FROM m08_${tabla}`).get()?.n, 0, tabla);
    }
    db.exec("DROP TRIGGER fallo");
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_operaciones").get()?.n, 0);
    assert.ok(crear(pagos));
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_operaciones").get()?.n, 1);
  } finally {
    observador.close();
  }
});

test("R1-12 autenticidad, importe, moneda, receptor, operación y correlación", t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", crear(pagos));
  assert.throws(() => pagos.acreditar(CLIENTE, "navegador", intento.id,
    { tipo: "acreditado", evidencia: evidencia(intento) }), error("no_encontrado"));
  for (const cambio of [{ importeCentimos: 1 }, { moneda: "USD" }, { receptorId: "otro" },
    { correlacion: "otra" }, { operacionId: "otra" }]) {
    assert.throws(() => pagos.acreditar(SERVICIO, "inválido", intento.id,
      { tipo: "acreditado", evidencia: evidencia(intento, cambio) }), error("no_verificado"));
  }
  assert.throws(() => pagos.aplicar(SERVICIO, "aplicar", intento.id, DESTINO), error("no_verificado"));
  assert.equal(db.prepare("SELECT count(*) n FROM m08_evidencias").get()?.n, 0);
  assert.equal(pagos.consultar(CLIENTE, intento.operacionId).intento?.estado, "preparado");
});

test("R1-11 rollback de evidencia, correlación y aplicación tras fallo al publicar el resultado idempotente", t => {
  const { db, ruta } = baseTemporal(t);
  const { pagos } = fixture(db);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", crear(pagos));
  const observador = conectar(ruta);
  const fallo = () => db.exec(`CREATE TEMP TRIGGER fallo BEFORE INSERT ON m08_idempotencia
    BEGIN SELECT RAISE(ABORT, 'fallo inducido'); END;`);
  const resultado = { tipo: "acreditado", evidencia: evidencia(intento) } as const;
  try {
    fallo();
    assert.throws(() => pagos.acreditar(SERVICIO, "aprobar", intento.id, resultado), /fallo inducido/);
    assert.equal(observador.prepare("SELECT estado FROM m08_intentos").get()?.estado, "preparado");
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_evidencias").get()?.n, 0);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_pagos_externos").get()?.n, 0);
    db.exec("DROP TRIGGER fallo");
    pagos.acreditar(SERVICIO, "aprobar", intento.id, resultado);
    fallo();
    assert.throws(() => pagos.aplicar(SERVICIO, "aplicar", intento.id, DESTINO), /fallo inducido/);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_aplicaciones").get()?.n, 0);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_historial WHERE causa='pago_aplicado'").get()?.n, 0);
    db.exec("DROP TRIGGER fallo");
    assert.equal(pagos.aplicar(SERVICIO, "aplicar", intento.id, DESTINO).importeCentimos, 2500);
  } finally {
    observador.close();
  }
});

test("R1-13 observación tardía incompatible conserva estado, registra incidencia y bloquea el efecto", t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", crear(pagos));
  pagos.acreditar(SERVICIO, "aprobar", intento.id, { tipo: "acreditado", evidencia: evidencia(intento) });
  const resultado = pagos.acreditar(SERVICIO, "contradiccion", intento.id, {
    tipo: "acreditado", evidencia: evidencia(intento, { eventoId: "tardio", estado: "rechazado_verificado" }),
  });
  assert.deepEqual(resultado, { estado: "aprobado_verificado", incidencia: true });
  assert.throws(() => pagos.aplicar(SERVICIO, "aplicar", intento.id, DESTINO), error("conflicto"));
  assert.equal(db.prepare("SELECT count(*) n FROM m08_evidencias WHERE incidencia=1").get()?.n, 1);
  assert.equal(db.prepare("SELECT causa FROM m08_historial ORDER BY secuencia DESC").get()?.causa,
    "observacion_tardia_incompatible");
});

test("R1-14 eventos distintos y misma referencia externa no duplican pago ni aplicación", t => {
  const { db } = baseTemporal(t);
  const { pagos, estado } = fixture(db);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", crear(pagos));
  const resultado = { tipo: "acreditado", evidencia: evidencia(intento) } as const;
  pagos.acreditar(SERVICIO, "fuente-1", intento.id, resultado);
  pagos.acreditar(SERVICIO, "misma-notificacion", intento.id, resultado);
  pagos.acreditar(SERVICIO, "fuente-2", intento.id, { ...resultado, evidencia: { ...resultado.evidencia, eventoId: "otro" } });
  const aplicacion = pagos.aplicar(SERVICIO, "aplicar-1", intento.id, DESTINO);
  assert.deepEqual(pagos.aplicar(SERVICIO, "aplicar-2", intento.id, DESTINO), aplicacion);
  estado.destinos.add("otro-destino");
  assert.throws(() => pagos.aplicar(SERVICIO, "aplicar-3", intento.id, "otro-destino"), error("conflicto"));
  const segunda = pagos.fijar(CLIENTE, "otro", { ...SUJETO, procesoId: "otro" }, "v1", "adelanto");
  const competidor = pagos.abrirIntento(CLIENTE, "otro", segunda.operacion.id);
  assert.deepEqual(pagos.acreditar(SERVICIO, "reuso-externo", competidor.id,
    { tipo: "acreditado", evidencia: evidencia(competidor, { eventoId: "reuso" }) }),
  { estado: "preparado", incidencia: true });
  assert.equal(db.prepare("SELECT count(*) n FROM m08_aplicaciones").get()?.n, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_pagos_externos").get()?.n, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM m08_evidencias").get()?.n, 3);
});

test("R1-15 aprobación sin aplicación ni confirmación", t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", crear(pagos));
  pagos.acreditar(SERVICIO, "aprobar", intento.id, { tipo: "acreditado", evidencia: evidencia(intento) });
  const resumen = pagos.consultar(PROPIETARIO, intento.operacionId);
  assert.equal(resumen.intento?.estado, "aprobado_verificado");
  assert.equal(resumen.aplicacion, null);
  assert.equal(resumen.saldoPendienteCentimos, null);
  assert.equal(resumen.estadoObligacion, "pendiente_de_aplicacion");
  assert.equal("reserva" in resumen, false);
});

test("R1-16 consulta externa fuera de transacción, incertidumbre y rechazo definitivo", async t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const operacionId = crear(pagos);
  const intento = pagos.abrirIntento(CLIENTE, "inicio", operacionId);
  const indisponible = { consultar: async () => {
    assert.equal(db.isTransaction, false);
    return { tipo: "indisponible" as const };
  } };
  assert.equal((await pagos.recuperar(SERVICIO, "consulta", intento.id, indisponible)).estado, "incierto");
  assert.equal((await pagos.recuperar(SERVICIO, "consulta", intento.id,
    { consultar: async () => assert.fail("La repetición no hace I/O") })).estado, "incierto");
  assert.throws(() => pagos.abrirIntento(CLIENTE, "segunda", operacionId), error("conflicto"));
  const rechazo = { tipo: "acreditado", evidencia: evidencia(intento, { estado: "rechazado_verificado" }) } as const;
  assert.equal(pagos.acreditar(SERVICIO, "rechazo", intento.id, rechazo).estado, "rechazado_verificado");
  assert.equal(pagos.abrirIntento(CLIENTE, "inicio", operacionId).id, intento.id);
  const siguiente = pagos.abrirIntento(CLIENTE, "segunda", operacionId);
  assert.notEqual(siguiente.id, intento.id);
  assert.throws(() => pagos.abrirIntento(CLIENTE, "tercera", operacionId), error("conflicto"));
});

test("R1-17 consulta ajena y permisos por operación", t => {
  const { db } = baseTemporal(t);
  const { pagos, revocados } = fixture(db);
  const operacionId = crear(pagos);
  assert.throws(() => pagos.consultar(AJENO, operacionId), error("no_encontrado"));
  assert.throws(() => pagos.consultar(CLIENTE, "inexistente"), error("no_encontrado"));
  assert.throws(() => pagos.consultar({ id: "admin", rol: "administrador" }, operacionId), error("no_encontrado"));
  assert.throws(() => pagos.abrirIntento(PROPIETARIO, "abrir", operacionId), error("no_encontrado"));
  assert.equal(pagos.consultar(PROPIETARIO, operacionId).obligacion.clienteId, CLIENTE.id);
  revocados.add(PROPIETARIO.id);
  assert.throws(() => pagos.consultar(PROPIETARIO, operacionId), error("no_encontrado"));
});

test("V4 sintética preserva datos, identidad y marcas M04; repetición del DDL y rechazo ajeno", t => {
  const { ruta } = baseTemporal(t, false);
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V4);
  try {
    db.prepare("INSERT INTO usuarios_cuenta (id,correo,creada_en) VALUES (?,?,?)").run("cuenta", "sintetico@example.test", 1);
    const legado = db.prepare("SELECT name,sql FROM sqlite_schema WHERE tbl_name NOT GLOB 'm08_*' ORDER BY name");
    const anterior = legado.all();
    const marca = db.prepare("SELECT * FROM disponibilidad_instancia").all();
    prepararEsquemaPagos(db);
    prepararEsquemaPagos(db);
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 4);
    assert.equal(db.prepare("PRAGMA application_id").get()?.application_id, 0x55504d31);
    assert.equal(db.prepare("SELECT id FROM usuarios_cuenta").get()?.id, "cuenta");
    assert.deepEqual(legado.all(), anterior);
    assert.deepEqual(db.prepare("SELECT * FROM disponibilidad_instancia").all(), marca);
    const otra = baseTemporal(t, false);
    const v3 = abrirBaseHttps(otra.ruta, MIGRACIONES_HTTPS_V4.slice(0, 3));
    try {
      assert.throws(() => prepararEsquemaPagos(v3), error("invalido"));
      assert.equal(v3.prepare("PRAGMA user_version").get()?.user_version, 3);
    } finally { v3.close(); }
  } finally {
    db.close();
  }
});

async function carrera(ruta: string, comando: "intento" | "aplicacion", id: string,
  claves: readonly [string, string]) {
  const barrera = new SharedArrayBuffer(4);
  const vista = new Int32Array(barrera);
  const workers = claves.map(clave => new Worker(new URL("./competidor.js", import.meta.url),
    { workerData: { ruta, comando, id, clave, barrera } }));
  try {
    const salidas = workers.map(worker => once(worker, "exit"));
    await Promise.all(workers.map(worker => once(worker, "message")));
    const respuestas = workers.map(worker => once(worker, "message"));
    Atomics.store(vista, 0, 1);
    Atomics.notify(vista, 0);
    const resultado = await Promise.all(respuestas);
    assert.deepEqual(await Promise.all(salidas), [[0], [0]]);
    return resultado.map(([respuesta]) => respuesta as { resultado?: { id: string }; error?: string });
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}

test("R1-10 y R1-14 carrera real entre conexiones independientes", { timeout: 20_000 }, async t => {
  const { db, ruta } = baseTemporal(t);
  const { pagos } = fixture(db);
  const operacionId = crear(pagos);
  const intentos = await carrera(ruta, "intento", operacionId, ["i1", "i2"]);
  assert.equal(intentos.filter(i => i.error === "conflicto").length, 1);
  assert.equal(intentos.filter(i => !!i.resultado).length, 1);
  const observador = conectar(ruta);
  try {
    const intento = pagos.consultar(CLIENTE, operacionId).intento!;
    const correlacion = String(observador.prepare("SELECT correlacion FROM m08_intentos WHERE id=?").get(intento.id)?.correlacion);
    pagos.acreditar(SERVICIO, "aprobar", intento.id,
      { tipo: "acreditado", evidencia: evidencia({ ...intento, operacionId, correlacion }) });
    const aplicaciones = await carrera(ruta, "aplicacion", intento.id, ["a1", "a2"]);
    assert.ok(aplicaciones[0].resultado);
    assert.deepEqual(aplicaciones[0], aplicaciones[1]);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_intentos").get()?.n, 1);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_aplicaciones").get()?.n, 1);
    assert.equal(observador.prepare("SELECT count(*) n FROM m08_historial WHERE causa='pago_aplicado'").get()?.n, 1);
  } finally {
    observador.close();
  }
});

test("Contención se distingue de rechazo y la misma clave permite reintentar", t => {
  const { db, ruta } = baseTemporal(t);
  const segunda = conectar(ruta, 1);
  try {
    db.exec("BEGIN IMMEDIATE");
    const { pagos } = fixture(segunda);
    assert.throws(() => crear(pagos), error("indisponible"));
    db.exec("ROLLBACK");
    assert.ok(crear(pagos));
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
    segunda.close();
  }
});
