import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import type { AmbitoContinuidad, SolicitudAplicacionConfirmacion } from "../src/pagos/aplicacion/continuidad-gras.js";
import { CheckoutPreferencias } from "../src/pagos/aplicacion/preferencias.js";
import { ADQUIRIDA, adaptadorPreferencias, entorno, HUELLA, identidad, notificacion, sujeto,
  VENCE } from "./arnes-preferencias.js";

type Ent = ReturnType<typeof entorno>;
const posts = (e: Ent) => e.mp.llamadas.filter(l => l.metodo === "POST" && l.ruta === "/checkout/preferences").length;
const n = (e: Ent, sql: string, ...p: string[]) => Number(e.db.prepare(sql).get(...p)?.n);
const situacion = (e: Ent, k = 1) => e.ambito.enLectura(c => e.continuidad.situacion(c, sujeto(k)));
function solicitud(intentoId: string): SolicitudAplicacionConfirmacion {
  return { identidad: identidad(), intentoId, destino: sujeto(), huellaInstantanea: HUELLA,
    requeridoCentimos: 2501, receptorId: "receptor-hist", moneda: "PEN" };
}
async function emitido(t: TestContext) {
  const e = entorno(t);
  e.vincular(e);
  const intento = await e.checkout.iniciar("cliente", identidad(), "k");
  const pref = e.mp.prefs[0]!;
  const ref = String(pref.cuerpo.external_reference);
  return { e, intento, pref, ref, recuperar: () => e.checkout.recuperar("cliente", identidad(), intento) };
}

test("R2B-CHK-01 emisión única: guarda durable, competencia entre conexiones, replay y entrega verificada", async t => {
  const e = entorno(t);
  e.vincular(e);
  const otro = e.montar(e.abrirConexion());
  const rival = e.abrirConexion();
  rival.exec("PRAGMA busy_timeout = 0");
  const bloqueado = e.montar(rival);
  let enEspera!: Promise<string>;
  e.ambito.enEscritura(() => { enEspera = bloqueado.checkout.iniciar("cliente", identidad(2), "k"); });
  await assert.rejects(enEspera, /locked/);
  const carrera = await Promise.allSettled([
    e.checkout.iniciar("cliente", identidad(), "k"),
    otro.checkout.iniciar("cliente", identidad(), "k"),
    otro.checkout.iniciar("cliente", identidad(), "k2"),
  ]);
  assert.equal(posts(e), 1);
  assert.equal(carrera[0].status, "fulfilled");
  assert.deepEqual(carrera[1], carrera[0]);
  assert.equal(carrera[2].status, "rejected");
  const intento = (carrera[0] as PromiseFulfilledResult<string>).value;
  assert.equal(await e.checkout.iniciar("cliente", identidad(), "k"), intento);
  assert.equal(posts(e), 1);
  const fila = e.db.prepare("SELECT consumido, preferencia, vence, comision, politica FROM m08_mp_checkout").get()!;
  assert.deepEqual({ ...fila }, { consumido: 1, preferencia: e.mp.prefs[0]!.id, vence: VENCE, comision: 250, politica: "comision-v1" });
  assert.equal(e.db.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id=?").get(intento)?.estado, "incierto");
  assert.deepEqual(situacion(e), { tipo: "incierto" }, "crear la sesión no acredita pago");
  const r = await e.checkout.recuperar("cliente", identidad(), intento);
  assert.equal(r.estado, "disponible");
  assert.equal(r.url, `https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=${e.mp.prefs[0]!.id}`);
  assert.ok(e.mp.llamadas.some(l => l.ruta === `/checkout/preferences/${e.mp.prefs[0]!.id}`), "lectura antes de entregar");
  await assert.rejects(e.checkout.recuperar("ajeno", identidad(), intento), { message: "no_encontrado" });
  assert.throws(() => e.db.exec("UPDATE m08_mp_checkout SET consumido=0"), /inmutable/);
  assert.throws(() => e.db.exec("UPDATE m08_mp_checkout SET preferencia='otra'"), /inmutable/);
});

test("R2B-CHK-02 guardas cerradas antes del despacho y fronteras con el puerto histórico", async t => {
  const e = entorno(t);
  const intentar = (k = 1, clave = "k", actor = "cliente") => e.checkout.iniciar(actor, identidad(k), clave);
  await assert.rejects(intentar(), { message: "conflicto" }, "sin vínculo");
  const v = e.vincular(e);
  await assert.rejects(intentar(1, "k", "ajeno"), { message: "no_encontrado" });
  await assert.rejects(intentar(1, " "), { message: "invalido" });
  for (const politica of [null, { version: "v", centimos: 1, acreditada: false }, { version: " ", centimos: 1, acreditada: true },
    { version: "v", centimos: 2502, acreditada: true }, { version: "v", centimos: -1, acreditada: true }]) {
    e.estado.politica = politica;
    await assert.rejects(intentar(), { message: "conflicto" }, JSON.stringify(politica));
  }
  e.estado.politica = { version: "v", centimos: null, acreditada: true };
  e.estado.reservas.add("proceso-1");
  await assert.rejects(intentar(), { message: "conflicto" }, "reserva ya confirmada");
  e.estado.reservas.clear();
  const legado = await e.continuidad.despachar("cliente", identidad(2), "k");
  await assert.rejects(intentar(2), { message: "conflicto" }, "intento histórico en curso");
  e.ambito.enEscritura(s => e.registro.cambiar(s, v, "revocado"));
  await assert.rejects(intentar(), { message: "conflicto" }, "vínculo revocado");
  assert.equal(posts(e), 0);
  assert.equal(n(e, "SELECT count(*) n FROM m08_mp_checkout"), 0);
  e.vincular(e, "receptor-hist", "1001", "tok-b");
  const mp = await intentar();
  await assert.rejects(e.continuidad.recuperar("cliente", identidad(), mp), { message: "conflicto" });
  await assert.rejects(e.checkout.recuperar("cliente", identidad(2), legado), { message: "conflicto" });
  assert.equal(e.estado.legado.emisiones, 1);
});

test("R2B-CHK-03 timeout, caída y recuperación por lectura sin redisparo; cero y varias sesiones", async t => {
  const e = entorno(t);
  e.vincular(e);
  e.mp.modoCrear = "perder";
  const intento = await e.checkout.iniciar("cliente", identidad(), "k");
  assert.equal(posts(e), 1);
  assert.equal(e.db.prepare("SELECT preferencia FROM m08_mp_checkout").get()?.preferencia, null);
  assert.equal(await e.checkout.iniciar("cliente", identidad(), "k"), intento);
  await assert.rejects(e.checkout.iniciar("cliente", identidad(), "otra"), { message: "conflicto" });
  e.mp.colgarConsultas = true;
  assert.deepEqual(await e.checkout.recuperar("cliente", identidad(), intento), { estado: "incierto" });
  e.mp.colgarConsultas = false;
  const r = await e.checkout.recuperar("cliente", identidad(), intento);
  assert.equal(r.estado, "disponible");
  assert.equal(e.db.prepare("SELECT preferencia FROM m08_mp_checkout").get()?.preferencia, e.mp.prefs[0]!.id);
  assert.equal(posts(e), 1, "recuperación sin POST adicional");
  e.mp.prefs.push({ ...e.mp.prefs[0]!, id: "1001-pref-duplicada" });
  assert.deepEqual(await e.checkout.recuperar("cliente", identidad(), intento),
    { estado: "incidencia", motivo: "multiplicidad_preferencias" });
  e.mp.prefs.pop();
  assert.equal((await e.checkout.recuperar("cliente", identidad(), intento)).estado, "incidencia",
    "la desaparición posterior no borra la multiplicidad observada");
  assert.equal(n(e, "SELECT count(*) n FROM m08_mp_recursos WHERE tipo='preferencia'"), 2);

  // Caída entre la guarda y el consumo del permiso: el reanudador carece de permiso de emisión.
  const c = entorno(t);
  c.vincular(c, "receptor-b", "2002", "tok-b2");
  let caer = true;
  const ambito: AmbitoContinuidad = { ...c.ambito, enEscritura: fn => {
    const r = c.ambito.enEscritura(fn);
    if (caer) { caer = false; throw new Error("caída tras guarda durable"); }
    return r;
  } };
  const caido = new CheckoutPreferencias(ambito, c.repo, c.registro, c.m05, c.autorizar, adaptadorPreferencias(c.mp, c.boveda),
    () => c.estado.politica, randomUUID);
  await assert.rejects(caido.iniciar("cliente", identidad(3), "k"), /caída/);
  c.db.close();
  const reabierto = c.montar(c.abrirConexion());
  const mismo = await reabierto.checkout.iniciar("cliente", identidad(3), "k");
  assert.deepEqual(await reabierto.checkout.recuperar("cliente", identidad(3), mismo), { estado: "incierto" });
  assert.equal(posts(c), 0);
  const cx = c.abrirConexion();
  assert.deepEqual({ ...cx.prepare("SELECT consumido, preferencia FROM m08_mp_checkout").get() }, { consumido: 0, preferencia: null });
  assert.equal(cx.prepare("SELECT estado FROM m08_c_intentos").get()?.estado, "preparado");

  // Error remoto sin efecto observado: sigue incierto y sin POST adicional.
  const z = entorno(t);
  z.vincular(z);
  z.mp.modoCrear = "error";
  const sinEfecto = await z.checkout.iniciar("cliente", identidad(), "k");
  assert.deepEqual(await z.checkout.recuperar("cliente", identidad(), sinEfecto), { estado: "incierto" });
  z.mp.crearPago({ referencia: String(JSON.parse(z.mp.llamadas[0]!.cuerpo!).external_reference), preferencia: null });
  assert.deepEqual(await z.checkout.recuperar("cliente", identidad(), sinEfecto), { estado: "incidencia", motivo: "origen_ausente" });
  assert.equal(posts(z), 1);
});

test("R2B-CHK-04 multiplicidad de pagos: selección canónica, efectos adicionales y aplicación preservada", async t => {
  const casos: [string, (x: Awaited<ReturnType<typeof emitido>>) => void, string, string | undefined][] = [
    ["rechazo y aprobado", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, estado: "rejected" });
      x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id }); }, "verificado", undefined],
    ["solo rechazado", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, estado: "rejected" }); }, "sin_salida", undefined],
    ["pendiente", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, estado: "in_process" }); }, "sin_salida", undefined],
    ["dos aprobados", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
      x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id }); }, "incidencia", "multiplicidad_pagos"],
    ["aprobado y pendiente", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
      x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, estado: "pending" }); }, "incidencia", "efecto_adicional_posible"],
    ["live_mode ausente", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, live: "omitido" }); }, "incidencia", "pago_discordante"],
    ["live_mode true", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, live: "true" }); }, "incidencia", "pago_discordante"],
    ["importe parcial", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, importe: "25.00" }); }, "incidencia", "pago_discordante"],
    ["moneda", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, moneda: "USD" }); }, "incidencia", "pago_discordante"],
    ["sin relación con preferencia", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: null }); }, "incidencia", "pago_discordante"],
    ["otra preferencia", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: "1001-pref-ajena" }); }, "incidencia", "pago_discordante"],
    ["reembolsado", x => { x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id, estado: "refunded" }); }, "incidencia", "estado_incompatible"],
  ];
  for (const [nombre, preparar, estado, motivo] of casos) {
    const x = await emitido(t);
    preparar(x);
    assert.deepEqual(await x.recuperar(), motivo ? { estado, motivo } : { estado }, nombre);
    const canonico = x.e.db.prepare("SELECT pago_id FROM m08_c_referencias").get()?.pago_id;
    const aprobado = x.e.mp.pagos.find(p => p.estado === "approved");
    assert.equal(canonico, estado === "verificado" ? aprobado!.id : undefined, nombre + ": ancla canónica");
    assert.equal(n(x.e, "SELECT count(*) n FROM m08_mp_recursos WHERE tipo='pago'"), x.e.mp.pagos.length, nombre);
    assert.equal(x.e.db.prepare("SELECT estado FROM m08_c_intentos").get()?.estado,
      estado === "verificado" ? "aprobado_verificado" : "incierto", nombre + ": un rechazo aislado no libera la guarda");
    await assert.rejects(x.e.checkout.iniciar("cliente", identidad(), "otra"), { message: "conflicto" });
    assert.equal(posts(x.e), 1);
  }

  const x = await emitido(t);
  const primero = x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
  assert.equal((await x.recuperar()).estado, "verificado");
  const constancia = x.e.ambito.enEscritura(s => x.e.continuidad.aplicarParaConfirmar(s, solicitud(x.intento)));
  assert.ok(constancia.ok && !constancia.replay);
  x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
  assert.deepEqual(await x.recuperar(), { estado: "incidencia", motivo: "multiplicidad_pagos" });
  const s = situacion(x.e);
  assert.ok(s?.tipo === "aplicado" && s.incidencia && s.constancia.aplicacionId === constancia.constancia.aplicacionId);
  assert.deepEqual(x.e.ambito.enEscritura(sc => x.e.continuidad.aplicarParaConfirmar(sc, solicitud(x.intento))),
    { ...constancia, replay: true });
  assert.equal(x.e.db.prepare("SELECT pago_id FROM m08_c_aplicaciones").get()?.pago_id, primero);

  // Lectura rezagada, desaparición y contradicción del mismo pago.
  const y = await emitido(t);
  const pago = y.e.mp.crearPago({ referencia: y.ref, preferencia: y.pref.id });
  assert.equal((await y.recuperar()).estado, "verificado");
  y.e.mp.pagos[0]!.estado = "in_process";
  assert.deepEqual(await y.recuperar(), { estado: "verificado" }, "evento viejo pendiente no degrada el aprobado");
  y.e.mp.ocultarPagos.add(pago);
  assert.deepEqual(await y.recuperar(), { estado: "incierto" }, "un pago conocido ausente vuelve incompleta la búsqueda");
  y.e.mp.ocultarPagos.clear();
  y.e.mp.pagos[0]!.estado = "rejected";
  assert.deepEqual(await y.recuperar(), { estado: "incidencia", motivo: "referencia_cruzada_o_contradiccion" });
  assert.equal(y.e.db.prepare("SELECT estado FROM m08_c_intentos").get()?.estado, "aprobado_verificado");
  assert.equal(situacion(y.e)?.tipo, "incidencia");
});

test("R2B-CHK-05 vencimiento absoluto: límites 599/600/601 s, creación tardía, entrega y aprobado tardío", async t => {
  for (const [s, ok] of [[599, true], [600, false], [601, false]] as const) {
    const e = entorno(t);
    e.vincular(e);
    e.estado.ahora = ADQUIRIDA + s * 1000;
    if (ok) {
      await e.checkout.iniciar("cliente", identidad(), "k");
      const cuerpo = JSON.parse(e.mp.llamadas[0]!.cuerpo!);
      assert.equal(cuerpo.expiration_date_from, new Date(ADQUIRIDA + 599_000).toISOString());
      assert.equal(cuerpo.expiration_date_to, new Date(VENCE).toISOString());
    } else await assert.rejects(e.checkout.iniciar("cliente", identidad(), "k"), { message: "conflicto" }, `${s} s`);
    assert.equal(posts(e), ok ? 1 : 0, `${s} s`);
  }

  const e = entorno(t);
  e.vincular(e);
  e.estado.ahora = ADQUIRIDA + 480_000;
  const intento = await e.checkout.iniciar("cliente", identidad(), "k");
  assert.equal(JSON.parse(e.mp.llamadas[0]!.cuerpo!).expiration_date_to, new Date(VENCE).toISOString());
  e.estado.ahora = VENCE - 1;
  const r1 = await e.checkout.recuperar("cliente", identidad(), intento);
  assert.equal(await e.checkout.iniciar("cliente", identidad(), "k"), intento);
  assert.equal((await e.checkout.recuperar("cliente", identidad(), intento)).url, r1.url, "replay dentro del plazo: misma sesión");
  e.estado.ahora = VENCE;
  assert.deepEqual(await e.checkout.recuperar("cliente", identidad(), intento), { estado: "sin_salida" });
  e.mp.crearPago({ referencia: String(e.mp.prefs[0]!.cuerpo.external_reference), preferencia: e.mp.prefs[0]!.id });
  e.estado.ahora = VENCE + 60_000;
  assert.deepEqual(await e.checkout.recuperar("cliente", identidad(), intento), { estado: "verificado" });
  assert.equal(situacion(e)?.tipo, "aprobado_verificado", "evidencia tardía conservada");
  assert.deepEqual(e.ambito.enEscritura(s => e.continuidad.aplicarParaConfirmar(s, solicitud(intento))),
    { ok: false, motivo: "destino_no_acreditado" }, "sin confirmación vencida");
  assert.equal(e.db.prepare("SELECT vence FROM m08_mp_checkout").get()?.vence, VENCE, "sin renovación automática");
  assert.throws(() => e.db.exec(`UPDATE m08_mp_checkout SET vence=${VENCE + 600_000}`), /inmutable/);
  assert.equal(posts(e), 1);

  const m = entorno(t);
  m.vincular(m);
  const conMargen = new CheckoutPreferencias(m.ambito, m.repo, m.registro, m.m05, m.autorizar,
    adaptadorPreferencias(m.mp, m.boveda), () => m.estado.politica, randomUUID, { margenMinimoMs: 30_000, leaseAvisoMs: 1000 });
  m.estado.ahora = VENCE - 30_000;
  await assert.rejects(conMargen.iniciar("cliente", identidad(), "k"), { message: "conflicto" });
  m.estado.ahora = VENCE - 30_001;
  await conMargen.iniciar("cliente", identidad(), "k");
  assert.equal(posts(m), 1);
});

test("R2B-CHK-06 avisos: recibo durable, deduplicación, atribución por reconsulta, lease y contradicción", async t => {
  const x = await emitido(t);
  const { e } = x;
  const pago = e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
  const aviso = notificacion(pago, "req-1", e.estado.ahora);
  assert.equal(e.checkout.recibirAviso(aviso), "nuevo");
  assert.equal(e.checkout.recibirAviso(aviso), "duplicado");
  assert.throws(() => e.checkout.recibirAviso({ ...aviso, firma: aviso.firma.replace(/.$/, c => c === "a" ? "b" : "a") }),
    { motivo: "firma_invalida" });
  assert.deepEqual({ ...e.db.prepare("SELECT intento_id, estado, vendedor FROM m08_mp_avisos").get() },
    { intento_id: null, estado: "pendiente", vendedor: "1001" });
  assert.equal(n(e, "SELECT count(*) n FROM m08_mp_avisos"), 1);
  assert.equal(situacion(e)?.tipo, "incierto", "la señal sola no acredita aprobación");

  // Caída del procesador después de tomar el lease: el aviso queda recuperable al vencer.
  e.ambito.enEscritura((s, ahora) => e.registro.tomarAvisos(s, ahora, 60_000, 10));
  assert.deepEqual(await e.checkout.procesarAvisos("servicio"), { procesados: 0, aislados: 0 });
  e.estado.ahora += 60_000;
  assert.deepEqual(await e.checkout.procesarAvisos("servicio"), { procesados: 1, aislados: 0 });
  assert.deepEqual({ ...e.db.prepare("SELECT intento_id, estado FROM m08_mp_avisos").get() },
    { intento_id: x.intento, estado: "procesado" });
  assert.equal(situacion(e)?.tipo, "aprobado_verificado");

  const sinAtribucion = notificacion("71234567890", "req-2", e.estado.ahora, null);
  const vendedorAjeno = notificacion("71234567891", "req-3", e.estado.ahora, "5555");
  e.checkout.recibirAviso(sinAtribucion);
  e.checkout.recibirAviso(vendedorAjeno);
  assert.deepEqual(await e.checkout.procesarAvisos("servicio"), { procesados: 0, aislados: 2 });
  assert.equal(n(e, "SELECT count(*) n FROM m08_mp_avisos WHERE estado='pendiente' AND intento_id IS NULL"), 2);

  // Pérdida de autorización durante la reconsulta: Tx-V no persiste y el aviso sigue pendiente.
  const y = await emitido(t);
  const pagoY = y.e.mp.crearPago({ referencia: y.ref, preferencia: y.pref.id });
  y.e.ambito.enEscritura((s, ahora) => y.e.registro.registrar(s, y.intento, { preferencias: [], pagos: [],
    encontrados: [] }, ahora));
  y.e.checkout.recibirAviso(notificacion(pagoY, "req-y", y.e.estado.ahora));
  const original = y.e.mp.transporte;
  let primera = true;
  y.e.mp.transporte = async s => { if (primera && s.url.includes("/v1/payments/search")) { primera = false; y.e.estado.autorizado = false; } return original(s); };
  const reconstruido = new CheckoutPreferencias(y.e.ambito, y.e.repo, y.e.registro, y.e.m05, y.e.autorizar,
    adaptadorPreferencias(y.e.mp, y.e.boveda), () => y.e.estado.politica, randomUUID);
  await assert.rejects(reconstruido.recuperar("cliente", identidad(), y.intento), { message: "no_encontrado" });
  assert.equal(n(y.e, "SELECT count(*) n FROM m08_mp_recursos WHERE tipo='pago'"), 0);
  y.e.estado.autorizado = true;
  y.e.mp.transporte = original;
  assert.equal(y.e.db.prepare("SELECT estado FROM m08_mp_avisos").get()?.estado, "pendiente");

  // Misma entrega con contenido distinto: se conserva aparte y abre incidencia.
  assert.equal(e.checkout.recibirAviso({ ...notificacion(pago, "req-1", e.estado.ahora), accion: "payment.created",
    firma: notificacion(pago, "req-1", e.estado.ahora).firma }), "contradictorio");
  assert.equal(n(e, "SELECT count(*) n FROM m08_mp_avisos WHERE entrega='req-1'"), 2);
  assert.equal(situacion(e)?.tipo, "incidencia");
  assert.throws(() => e.db.exec("DELETE FROM m08_mp_avisos"), /inmutable/);
  assert.throws(() => e.db.exec("UPDATE m08_mp_avisos SET estado='pendiente' WHERE estado='procesado'"), /inmutable/);
});

test("R2B-CHK-07 Tx-V y Tx-C: rollback de confirmación conserva verificación; aplicación única y replay", async t => {
  const x = await emitido(t);
  x.e.mp.crearPago({ referencia: x.ref, preferencia: x.pref.id });
  assert.equal((await x.recuperar()).estado, "verificado");
  assert.throws(() => x.e.ambito.enEscritura(s => {
    assert.ok(x.e.continuidad.aplicarParaConfirmar(s, solicitud(x.intento)).ok);
    throw new Error("fallo de M05");
  }), /fallo de M05/);
  assert.equal(n(x.e, "SELECT count(*) n FROM m08_c_aplicaciones"), 0);
  assert.equal(situacion(x.e)?.tipo, "aprobado_verificado");
  const a = x.e.ambito.enEscritura(s => x.e.continuidad.aplicarParaConfirmar(s, solicitud(x.intento)));
  assert.ok(a.ok && !a.replay);
  const otro = x.e.montar(x.e.abrirConexion());
  assert.deepEqual(otro.ambito.enEscritura(s => otro.continuidad.aplicarParaConfirmar(s, solicitud(x.intento))),
    { ...a, replay: true });
  assert.deepEqual(x.e.ambito.enLectura(c => x.e.continuidad.resumen(c, sujeto())), { moneda: "PEN", totalCentimos: 10501,
    requeridoCentimos: 2501, aplicadoCentimos: 2501, pendienteCentimos: 8000, recepcionPosterior: null });
  assert.equal(n(x.e, "SELECT count(*) n FROM m08_c_aplicaciones"), 1);
});
