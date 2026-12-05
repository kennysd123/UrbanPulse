import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import type { Evidencia } from "../src/pagos/dominio/pago.js";
import { ENTORNO_M08_R2A } from "../src/pagos/aplicacion/puertos.js";
import { arnesR2A, DobleR2A, observacion } from "./arnes-r2a.js";
import { AJENO, baseTemporal, CLIENTE, DESTINO, evidencia, fixture,
  SERVICIO, SUJETO } from "./fixture.js";

function caso(t: TestContext, preparar = true) {
  const base = baseTemporal(t);
  const { db } = base;
  const arnes = arnesR2A(db);
  const { pagos, vinculo } = arnes;
  const { operacion, obligacion } = pagos.fijar(CLIENTE, "fijar", SUJETO, "v1", "adelanto");
  const intento = pagos.abrirIntento(CLIENTE, "abrir", operacion.id);
  const prepararDespacho = () => pagos.prepararDespacho(CLIENTE, "preparar", intento.id, vinculo.version);
  if (preparar) prepararDespacho();
  return { ...base, ...arnes, intento, operacion, obligacion, prepararDespacho, doble: new DobleR2A(db) };
}

function abrirOtra(casoBase: ReturnType<typeof caso>) {
  const db = casoBase.abrirConexion();
  return { db, ...arnesR2A(db) };
}

test("R2A-01 preparación equivalente", async t => {
  const c = caso(t);
  const primero = c.prepararDespacho();
  const otro = abrirOtra(c);
  assert.deepEqual(otro.pagos.prepararDespacho(CLIENTE, "preparar", c.intento.id, c.vinculo.version), primero);
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  assert.deepEqual(c.prepararDespacho(), primero);
  assert.deepEqual(c.doble.emisiones, [primero]);
});

test("R2A-02 conflicto y competencia entre conexiones", async t => {
  const c = caso(t);
  assert.throws(() => c.pagos.prepararDespacho(CLIENTE, "preparar", c.intento.id, "otra"), /conflicto/);
  assert.throws(() => c.pagos.prepararDespacho(CLIENTE, "otra", c.intento.id, c.vinculo.version), /conflicto/);
  const otro = abrirOtra(c);
  const competidor = new DobleR2A(otro.db);
  let liberar!: () => void;
  const barrera = new Promise<"recibido">(resolver => { liberar = () => resolver("recibido"); });
  c.doble.enviar = () => barrera;
  const envio = c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  try {
    await assert.rejects(otro.pagos.emitirDespacho(CLIENTE, c.intento.id, competidor), /conflicto/);
  } finally {
    liberar();
    await envio;
  }
  assert.equal(c.doble.emisiones.length, 1);
  assert.equal(competidor.emisiones.length, 0);
  const independiente = caso(t);
  assert.deepEqual((await competir(independiente, "emitir")).sort(), ["colision", "ganador"]);
});

test("R2A-03 condiciones históricas", t => {
  const c = caso(t, false);
  c.estado.contexto = { ...c.estado.contexto!, version: "v2", totalCentimos: 99_000, receptorId: "otro" };
  const d = c.prepararDespacho();
  assert.equal(d.versionCondiciones, "v1");
  assert.equal(d.receptorId, c.obligacion.receptorId);
  assert.equal(d.importeCentimos, 2500);
  assert.equal(d.moneda, "PEN");
  assert.throws(() => c.pagos.fijar(CLIENTE, "nuevo", SUJETO, "v2", "total"), /conflicto/);
});

test("R2A-04 identidad sintética sin ambiente", t => {
  const c = caso(t, false);
  c.vinculo.ambienteAcreditado = false;
  assert.equal(c.vinculo.identidadSinteticaAcreditada, true);
  assert.throws(c.prepararDespacho, /no_verificado/);
  assert.equal(c.registro.buscar(c.intento.id), null);
});

test("R2A-05 actor, acceso y receptor insuficientes", t => {
  const c = caso(t, false);
  assert.throws(() => c.pagos.prepararDespacho(AJENO, "preparar", c.intento.id, c.vinculo.version),
    /no_encontrado/);
  for (const cambios of [{ autorizadoParaOperar: false }, { consentimientoVigente: false },
    { accesoDisponible: false }, { identidadRemotaAcreditada: false }, { receptorId: "otro" }]) {
    const anterior = { ...c.vinculo };
    Object.assign(c.vinculo, cambios);
    assert.throws(c.prepararDespacho, /no_verificado/);
    Object.assign(c.vinculo, anterior);
  }
  assert.equal(c.registro.buscar(c.intento.id), null);
});

test("R2A-06 revocación y cambio de versión previos", async t => {
  const c = caso(t);
  const previo = c.prepararDespacho();
  c.vinculo.revocado = true;
  await assert.rejects(c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble), /no_verificado/);
  c.vinculo.revocado = false;
  c.vinculo.version = "vinculo-2";
  await assert.rejects(c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble), /no_verificado/);
  assert.deepEqual(c.registro.buscar(c.intento.id), { despacho: previo, emisionComprometida: false });
});

test("R2A-07 revocación con emisión en vuelo", async t => {
  const c = caso(t);
  c.doble.enviar = async () => {
    c.vinculo.revocado = true;
    c.vinculo.version = "vinculo-2";
    return "recibido";
  };
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  const r = await c.pagos.recuperarDespacho(SERVICIO, "consulta", c.intento.id, c.doble);
  assert.equal(r.estado, "aprobado_verificado");
  assert.equal(c.doble.consultas[0].vinculo.version, "vinculo-1");
  assert.equal(c.doble.consultas[0].vinculo.receptorId, c.obligacion.receptorId);
  await assert.rejects(c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble), /conflicto/);
});

const hijo = fileURLToPath(new URL("./arnes-r2a.js", import.meta.url));
const ejecutarHijo = promisify(execFile);

async function competir(c: ReturnType<typeof caso>, operacion: "emitir" | "aplicar") {
  const barrera = c.ruta + ".barrera-" + operacion;
  const etiquetas = ["a", "b"];
  const resultados = Promise.all(etiquetas.map(etiqueta => ejecutarHijo(process.execPath,
    [hijo, "competir-r2a", c.ruta, c.intento.id, barrera, etiqueta, operacion],
    { timeout: 15_000 })));
  const listos = async () => {
    const limite = Date.now() + 10_000;
    while (!etiquetas.every(etiqueta => existsSync(barrera + etiqueta))) {
      assert.ok(Date.now() < limite, "Los procesos no alcanzaron la barrera");
      await setTimeout(10);
    }
    writeFileSync(barrera, "iniciar");
  };
  const [salidas] = await Promise.all([resultados, listos()]);
  return salidas.map(salida => salida.stdout.trim());
}

test("R2A-08 caída antes de commit y rollback al reabrir", async t => {
  const sinPreparar = caso(t, false);
  sinPreparar.db.exec(`CREATE TEMP TRIGGER fallar_preparacion BEFORE INSERT ON m08_historial
    WHEN NEW.causa = 'despacho_preparado_r2a' BEGIN SELECT RAISE(ABORT, 'fallo de prueba'); END`);
  assert.throws(sinPreparar.prepararDespacho, /fallo de prueba/);
  const trasFallo = abrirOtra(sinPreparar);
  assert.equal(trasFallo.registro.buscar(sinPreparar.intento.id), null);
  assert.equal(trasFallo.db.prepare("SELECT count(*) n FROM m08_idempotencia WHERE comando=?")
    .get("preparar_despacho_r2a")?.n, 0);

  const c = caso(t);
  const efecto = c.ruta + ".efecto";
  c.db.close();
  const salida = spawnSync(process.execPath, [hijo, "interrumpir-r2a", c.ruta, c.intento.id,
    efecto, "antes_commit"], { encoding: "utf8", timeout: 15_000 });
  assert.equal(salida.status, 41, salida.stderr);
  const otro = abrirOtra(c);
  assert.equal(otro.registro.buscar(c.intento.id)?.emisionComprometida, false);
  assert.equal(existsSync(efecto), false);
  assert.equal(otro.db.prepare("SELECT COUNT(*) n FROM m08_historial WHERE causa=?")
    .get("emision_comprometida_r2a")?.n, 0);
  assert.equal(await otro.pagos.emitirDespacho(CLIENTE, c.intento.id, new DobleR2A(otro.db)), "recibido");
});

test("R2A-09 caída después de commit antes y después del envío", async t => {
  for (const [corte, codigo, enviado] of [["despues_commit", 42, false], ["despues_envio", 43, true]] as const) {
    await t.test(corte, async sub => {
      const c = caso(sub);
      const efecto = c.ruta + ".efecto";
      c.db.close();
      const salida = spawnSync(process.execPath, [hijo, "interrumpir-r2a", c.ruta, c.intento.id,
        efecto, corte], { encoding: "utf8", timeout: 15_000 });
      assert.equal(salida.status, codigo, salida.stderr);
      const otro = abrirOtra(c);
      assert.equal(otro.registro.buscar(c.intento.id)?.emisionComprometida, true);
      assert.equal(otro.pagos.consultar(CLIENTE, c.operacion.id).intento?.estado, "incierto");
      assert.equal(existsSync(efecto), enviado);
      const doble = new DobleR2A(otro.db, despacho => existsSync(efecto) &&
        readFileSync(efecto, "utf8") === despacho.correlacion ? observacion(despacho) : { tipo: "incierto" });
      await assert.rejects(otro.pagos.emitirDespacho(CLIENTE, c.intento.id, doble), /conflicto/);
      const r = await otro.pagos.recuperarDespacho(SERVICIO, "tras-caida", c.intento.id, doble);
      assert.equal(r.estado, enviado ? "aprobado_verificado" : "incierto");
      assert.equal(doble.emisiones.length, 0);
      assert.equal(doble.consultas[0].correlacion, c.intento.correlacion);
    });
  }
});

test("R2A-10 timeout con y sin efecto, consulta vacía e indisponibilidad", async t => {
  for (const conEfecto of [false, true]) {
    await t.test(conEfecto ? "con efecto" : "sin efecto", async sub => {
      const c = caso(sub);
      let efecto = false;
      c.doble.enviar = async () => {
        efecto = conEfecto;
        return "incierto";
      };
      await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
      const otro = abrirOtra(c);
      const doble = new DobleR2A(otro.db, () => ({ tipo: "indisponible" }));
      assert.equal((await otro.pagos.recuperarDespacho(SERVICIO, "indisponible", c.intento.id, doble)).estado,
        "incierto");
      doble.resultado = d => efecto ? observacion(d) : { tipo: "incierto" };
      const r = await otro.pagos.recuperarDespacho(SERVICIO, "busqueda", c.intento.id, doble);
      assert.equal(r.estado, conEfecto ? "aprobado_verificado" : "incierto");
      assert.throws(() => otro.pagos.abrirIntento(CLIENTE, "otro", c.operacion.id), /conflicto/);
      assert.equal(doble.emisiones.length, 0);
    });
  }
});

test("R2A-11 rechazo definitivo abre paso solo bajo guardas R1", async t => {
  const c = caso(t);
  c.doble.resultado = d => observacion(d, { estado: "rechazado_verificado" });
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  const r = await c.pagos.recuperarDespacho(SERVICIO, "rechazo", c.intento.id, c.doble);
  assert.equal(r.estado, "rechazado_verificado");
  const otro = abrirOtra(c);
  assert.equal(otro.pagos.consultar(CLIENTE, c.operacion.id).intento?.estado, "rechazado_verificado");
  otro.revocados.add(CLIENTE.id);
  assert.throws(() => otro.pagos.abrirIntento(CLIENTE, "nuevo", c.operacion.id), /no_encontrado/);
  otro.revocados.clear();
  assert.notEqual(otro.pagos.abrirIntento(CLIENTE, "nuevo", c.operacion.id).id, c.intento.id);
});

test("R2A-12 señal no autenticada y evidencia incongruente", async t => {
  const c = caso(t);
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  assert.equal(await c.pagos.procesarSenal(SERVICIO, "aviso", c.intento.id, { autentica: true }, c.doble), null);
  assert.equal(c.doble.consultas.length, 0);
  const cambios: Partial<Evidencia>[] = [
    { importeCentimos: 1 }, { moneda: "USD" }, { receptorId: "otro" }, { correlacion: "otra" },
    { pagoId: "otro" }, { operacionId: "otra" }, { proveedor: "otro" }, { entorno: "operativo" },
  ];
  for (const cambio of cambios) {
    c.doble.resultado = d => observacion(d, cambio);
    await assert.rejects(c.pagos.procesarSenal(SERVICIO, "aviso", c.intento.id,
      c.doble.senal("evento"), c.doble), /no_verificado/);
  }
  assert.throws(() => c.pagos.aplicar(SERVICIO, "aplicar", c.intento.id, DESTINO), /no_verificado/);
});

test("R2A-13 duplicados, eventos diferentes y aplicación única", async t => {
  const c = caso(t);
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  const evento = c.doble.senal("evento-1");
  const confirmado = await c.pagos.procesarSenal(SERVICIO, "a", c.intento.id, evento, c.doble);
  assert.deepEqual(await c.pagos.procesarSenal(SERVICIO, "a", c.intento.id, evento, c.doble), confirmado);
  await c.pagos.procesarSenal(SERVICIO, "b", c.intento.id, evento, c.doble);
  await c.pagos.procesarSenal(SERVICIO, "c", c.intento.id, c.doble.senal("evento-2"), c.doble);
  assert.equal(c.doble.consultas.length, 3);
  assert.equal(c.db.prepare("SELECT count(*) n FROM m08_evidencias").get()?.n, 2);
  const resultados = await competir(c, "aplicar");
  assert.equal(resultados[0], resultados[1]);
  assert.equal(c.db.prepare("SELECT count(*) n FROM m08_aplicaciones").get()?.n, 1);
});

test("R2A-14 contradicciones tardías conservan el hecho acreditado", async t => {
  const c = caso(t);
  await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
  await c.pagos.procesarSenal(SERVICIO, "primera", c.intento.id, c.doble.senal("evento"), c.doble);
  c.doble.resultado = d => observacion(d, { estado: "rechazado_verificado" });
  const misma = await c.pagos.procesarSenal(SERVICIO, "contraria", c.intento.id, c.doble.senal("evento"), c.doble);
  const otra = await c.pagos.procesarSenal(SERVICIO, "otra", c.intento.id, c.doble.senal("otro"), c.doble);
  assert.deepEqual(misma, { estado: "aprobado_verificado", incidencia: true });
  assert.deepEqual(otra, misma);
  assert.equal(c.db.prepare("SELECT count(*) n FROM m08_evidencias WHERE incidencia=1").get()?.n, 2);
  assert.throws(() => c.pagos.aplicar(SERVICIO, "aplicar", c.intento.id, DESTINO), /conflicto/);
});

test("R2A-15 estados deterministas y marcados como experimentales", async t => {
  const opciones = ["aprobado_verificado", "rechazado_verificado", "pendiente",
    "incierto", "indisponible"] as const;
  for (const opcion of opciones) {
    await t.test(opcion, async sub => {
      const c = caso(sub);
      c.doble.resultado = d => opcion === "incierto" || opcion === "indisponible"
        ? { tipo: opcion } : observacion(d, { estado: opcion });
      await c.pagos.emitirDespacho(CLIENTE, c.intento.id, c.doble);
      const r = await c.pagos.recuperarDespacho(SERVICIO, "consulta", c.intento.id, c.doble);
      assert.equal(r.estado, opcion === "indisponible" ? "incierto" : opcion);
      assert.equal(c.doble.consultas[0].vinculo.entorno, ENTORNO_M08_R2A);
      if (opcion === "indisponible") {
        assert.ok(c.db.prepare("SELECT 1 FROM m08_historial WHERE causa='indisponible'").get());
      }
    });
  }
});

test("R2A-16 aprobados tardíos quedan conciliables sin confirmación", async t => {
  for (const bloqueo of ["retencion-vencida", "sin-disponibilidad", "sin-aceptacion"]) {
    await t.test(bloqueo, async sub => {
      const c = caso(sub, false);
      const evento = bloqueo === "sin-aceptacion";
      const sujeto = evento ? { autoridad: "M06" as const, procesoId: "evento" } : SUJETO;
      if (evento) {
        c.estado.contexto = { ...c.estado.contexto!, modalidad: "salon", aceptacionInterna: true };
      }
      const op = evento ? c.pagos.fijar(CLIENTE, "evento", sujeto, "v1", "adelanto").operacion : c.operacion;
      const i = evento ? c.pagos.abrirIntento(CLIENTE, "intento-evento", op.id) : c.intento;
      c.pagos.prepararDespacho(CLIENTE, "preparar-tardio", i.id, c.vinculo.version);
      const condiciones = { disponible: true, retencionVigente: true, aceptacionVigente: true };
      c.doble.enviar = async () => {
        if (bloqueo === "retencion-vencida") condiciones.retencionVigente = false;
        if (bloqueo === "sin-disponibilidad") condiciones.disponible = false;
        if (evento) condiciones.aceptacionVigente = false;
        return "recibido";
      };
      await c.pagos.emitirDespacho(CLIENTE, i.id, c.doble);
      if (Object.values(condiciones).includes(false)) c.estado.destinos.delete(DESTINO);
      assert.equal((await c.pagos.recuperarDespacho(SERVICIO, "posterior", i.id, c.doble)).estado,
        "aprobado_verificado");
      assert.throws(() => c.pagos.aplicar(SERVICIO, "aplicar", i.id, DESTINO), /no_encontrado/);
      assert.equal(c.pagos.consultar(CLIENTE, op.id).aplicacion, null);
    });
  }
});

test("R2A-17 separación de evidencia y montaje operativo", t => {
  const { db } = baseTemporal(t);
  const { pagos } = fixture(db);
  const { operacion } = pagos.fijar(CLIENTE, "fijar", SUJETO, "v1", "adelanto");
  const i = pagos.abrirIntento(CLIENTE, "abrir", operacion.id);
  assert.throws(() => pagos.prepararDespacho(CLIENTE, "r2a", i.id, "vinculo-1"), /no_encontrado/);
  assert.throws(() => pagos.acreditar(SERVICIO, "evidencia-fixture", i.id,
    { tipo: "acreditado", evidencia: evidencia(i, { entorno: ENTORNO_M08_R2A }) }), /no_verificado/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_schema WHERE name LIKE 'm08_r2a_%'").get(), undefined);
  const backend = resolve(import.meta.dirname, "../../..");
  const archivos = readdirSync(join(backend, "src"), { recursive: true, encoding: "utf8" }).filter(
    archivo => archivo.endsWith(".ts") && !archivo.startsWith("pagos"),
  );
  for (const archivo of archivos) {
    assert.doesNotMatch(readFileSync(join(backend, "src", archivo), "utf8"),
      /GestionPagos|experimental-m08-r2a|arnes-r2a|m08_r2a_despachos/u, archivo);
  }
});
