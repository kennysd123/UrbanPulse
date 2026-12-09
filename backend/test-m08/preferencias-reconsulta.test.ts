import assert from "node:assert/strict";
import { test } from "node:test";
import { PlanificadorReconsultas } from "../src/pagos/aplicacion/preferencias.js";
import { AdaptadorPreferenciasHttp, ErrorProveedor, pausaRetryAfter,
  type RespuestaHttp } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { APP, identidad, notificacion, VENCE } from "./arnes-preferencias.js";
import { ABIERTAS, CLIENTE, composicion, vincularDirecto, type Comp } from "./arnes-composicion.js";

const POLITICA = { baseMs: 10_000, maxMs: 600_000, maxPausaMs: 3_600_000, horizonteMs: 172_800_000, lote: 10, ventana: 200 };
const estadoIntento = (c: Comp, intento: string) =>
  c.e.db.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id=?").get(intento)?.estado;

test("R2B-REC-01 Retry-After y backoff exponencial con jitter acotado y pausa global", async () => {
  const ahora = Date.UTC(2026, 11, 6, 12, 0, 0);
  assert.equal(pausaRetryAfter("120", ahora), 120_000);
  assert.equal(pausaRetryAfter("99999", ahora), 3_600_000, "acotado");
  assert.equal(pausaRetryAfter("Sun, 06 Dec 2026 12:00:30 GMT", ahora), 30_000);
  assert.equal(pausaRetryAfter("Sun, 06 Dec 2026 11:00:00 GMT", ahora), 0);
  for (const malo of [null, "", "-1", "1.5", "mañana", "120, 30"]) assert.equal(pausaRetryAfter(malo, ahora), null);

  const respuesta = (estado: number, reintentar: string | null): RespuestaHttp =>
    ({ estado, cuerpo: "{}", redirigida: false, tipo: "application/json", reintentar });
  for (const [estado, cabecera, esperado] of [[429, "120", 120_000], [503, null, undefined], [429, "x", undefined]] as const) {
    const a = new AdaptadorPreferenciasHttp(async () => respuesta(estado, cabecera), {
      guardar: () => "r", leer: () => JSON.stringify({ acceso: "t", renovacion: "r" }), descartar: () => {} },
    { app: APP, titulo: "t", limiteMs: 100, limiteBytes: 1024, maxPaginas: 1, tamanoPagina: 1,
      backUrls: { success: "https://a/s", pending: "https://a/p", failure: "https://a/f" }, campoUrl: "init_point",
      hostsSalida: ["x"], toleranciaFirmaMs: 1, claveFirma: () => "k", reloj: () => ahora });
    await assert.rejects(a.consultarPago({ receptor: "r", propietario: "p", app: APP, vendedor: "1", version: 1,
      secretoRef: "r", vence: ahora + 1 }, "123"), (e: unknown) =>
      e instanceof ErrorProveedor && e.motivo === "limite" && e.estado === estado && e.reintentarTrasMs === esperado);
  }

  let azar = 0.5;
  const p = new PlanificadorReconsultas(POLITICA, () => azar);
  assert.equal(p.debido("i", 0), true);
  assert.equal(p.aplazar("i", 0), 7_500);
  assert.equal(p.aplazar("i", 0), 15_000);
  azar = 1;
  assert.equal(p.aplazar("i", 0), 40_000);
  azar = 0;
  for (let n = 0; n < 40; n++) p.aplazar("i", 0);
  assert.equal(p.pendiente("i")?.proximo, 300_000, "techo maxMs con jitter mínimo de la mitad");
  assert.equal(p.debido("i", 299_999), false);
  assert.equal(p.debido("i", 300_000), true);
  assert.equal(p.aplazar("j", 0, 120_000), 120_000, "Retry-After nunca acorta y pausa todo el ciclo");
  assert.equal(p.pausado(119_999), true);
  assert.equal(p.debido("otro", 119_999), false);
  assert.equal(p.pausado(120_000), false);
  assert.equal(p.aplazar("k", 0, 10 * 3_600_000) <= 3_600_000, true);
  p.olvidar("i");
  assert.equal(p.pendiente("i"), null);
  assert.throws(() => new PlanificadorReconsultas({ ...POLITICA, baseMs: 0 }));
  assert.throws(() => new PlanificadorReconsultas({ ...POLITICA, lote: 300 }));
});

test("R2B-REC-02 ciclo de reconsulta: 429 pausa, backoff, reinicio elegible y cierre al verificar", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  vincularDirecto(c);
  c.e.mp.modoCrear = "perder";
  const intento = await c.comp.checkout.iniciar(CLIENTE, identidad(), "k");
  assert.equal(estadoIntento(c, intento), "incierto");
  c.e.mp.modoCrear = "ok";

  c.control.limitar = "120";
  const r1 = await c.comp.ciclo();
  assert.deepEqual(r1.reconsulta, { consultados: 1, aplazados: 1, cerrados: 0 });
  assert.equal(c.comp.planificador.pausado(c.e.estado.ahora), true);
  assert.deepEqual((await c.comp.ciclo()).reconsulta, { consultados: 0, aplazados: 0, cerrados: 0 }, "pausa global");
  const llamadas = c.e.mp.llamadas.length;

  c.control.limitar = null;
  c.e.estado.ahora += 121_000;
  assert.deepEqual((await c.comp.ciclo()).reconsulta, { consultados: 1, aplazados: 1, cerrados: 0 }, "disponible sigue abierto");
  assert.ok(c.e.mp.llamadas.length > llamadas);
  assert.deepEqual((await c.comp.ciclo()).reconsulta, { consultados: 0, aplazados: 0, cerrados: 0 }, "en backoff");

  // Tras un reinicio el plan en memoria se pierde y el intento abierto vuelve a ser elegible.
  const reiniciado = c.sobre(c.e.abrirConexion());
  assert.deepEqual((await reiniciado.ciclo()).reconsulta, { consultados: 1, aplazados: 1, cerrados: 0 });

  const referencia = String(c.e.db.prepare("SELECT correlacion FROM m08_c_intentos WHERE intento_id=?").get(intento)?.correlacion);
  c.e.mp.crearPago({ referencia, preferencia: c.e.mp.prefs[0]!.id });
  c.e.estado.ahora = VENCE + 1;
  assert.deepEqual((await reiniciado.ciclo()).reconsulta, { consultados: 1, aplazados: 0, cerrados: 1 },
    "el pago aprobado tardío se verifica y conserva aunque la retención haya vencido");
  assert.equal(estadoIntento(c, intento), "aprobado_verificado");
  c.e.estado.ahora += 3_600_000;
  assert.deepEqual((await reiniciado.ciclo()).reconsulta, { consultados: 0, aplazados: 0, cerrados: 0 });
  const vigencia = c.comp.checkout.estado(CLIENTE, identidad().procesoId);
  assert.equal(vigencia.retencion.vigente, false);
  assert.equal(vigencia.intento?.estado, "aprobado_verificado");
  assert.equal(vigencia.aplicado, false, "verificar no confirma: Tx-C sigue siendo de M05");
});

test("R2B-REC-03 avisos: lease huérfano tras caída, reproceso al reiniciar y sin inanición", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  vincularDirecto(c);
  const intento = await c.comp.checkout.iniciar(CLIENTE, identidad(), "k");
  const referencia = String(c.e.db.prepare("SELECT correlacion FROM m08_c_intentos WHERE intento_id=?").get(intento)?.correlacion);
  const pago = c.e.mp.crearPago({ referencia, preferencia: c.e.mp.prefs[0]!.id });
  // Aviso sin vendedor (no atribuible) recibido antes que el aviso legítimo.
  assert.equal(c.comp.checkout.recibirAviso(notificacion("88888888", "entrega-0", c.e.estado.ahora, null)), "nuevo");
  c.e.estado.ahora += 1;
  assert.equal(c.comp.checkout.recibirAviso(notificacion(pago, "entrega-1", c.e.estado.ahora)), "nuevo");

  // El procesador toma el lote y cae antes de completar: ambos quedan con lease vigente.
  const tomados = c.comp.ambito.enEscritura((s, ahora) => c.comp.registro.tomarAvisos(s, ahora, 60_000, 1));
  assert.deepEqual(tomados.map(a => a.entrega), ["entrega-0"]);
  const tomados2 = c.comp.ambito.enEscritura((s, ahora) => c.comp.registro.tomarAvisos(s, ahora, 60_000, 1));
  assert.deepEqual(tomados2.map(a => a.entrega), ["entrega-1"], "el aviso atascado no bloquea al siguiente");
  c.e.db.close();

  const reiniciado = c.sobre(c.e.abrirConexion());
  assert.deepEqual((await reiniciado.ciclo()).avisos, { procesados: 0, aislados: 0 }, "lease aún vigente");
  c.e.estado.ahora += 60_000;
  const r = await reiniciado.ciclo();
  assert.deepEqual(r.avisos, { procesados: 1, aislados: 1 });
  const cx = c.e.abrirConexion();
  assert.equal(cx.prepare("SELECT estado FROM m08_c_intentos WHERE intento_id=?").get(intento)?.estado, "aprobado_verificado");
  assert.deepEqual(cx.prepare("SELECT entrega, estado, intento_id IS NOT NULL atribuido FROM m08_mp_avisos ORDER BY entrega")
    .all().map(f => ({ ...f })), [{ entrega: "entrega-0", estado: "pendiente", atribuido: 0 },
    { entrega: "entrega-1", estado: "procesado", atribuido: 1 }], "el no atribuible se conserva pendiente");
});

test("R2B-REC-04 pago adicional: incidencia conservada, sin enlace ni reconsulta y evidencia inmutable", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  vincularDirecto(c);
  const intento = await c.comp.checkout.iniciar(CLIENTE, identidad(), "k");
  const referencia = String(c.e.db.prepare("SELECT correlacion FROM m08_c_intentos WHERE intento_id=?").get(intento)?.correlacion);
  const pref = c.e.mp.prefs[0]!.id;
  c.e.mp.crearPago({ referencia, preferencia: pref });
  assert.deepEqual(await c.comp.checkout.recuperar(CLIENTE, identidad(), intento), { estado: "verificado" });
  c.e.mp.crearPago({ referencia, preferencia: pref, estado: "pending" });
  assert.deepEqual(await c.comp.checkout.recuperar(CLIENTE, identidad(), intento),
    { estado: "incidencia", motivo: "efecto_adicional_posible" });
  c.e.mp.pagos.at(-1)!.estado = "approved";
  assert.deepEqual(await c.comp.checkout.recuperar(CLIENTE, identidad(), intento),
    { estado: "incidencia", motivo: "multiplicidad_pagos" });
  c.e.mp.pagos.pop();
  assert.equal((await c.comp.checkout.recuperar(CLIENTE, identidad(), intento)).estado, "incidencia",
    "la desaparición posterior no borra la incidencia");
  assert.equal(c.comp.checkout.estado(CLIENTE, identidad().procesoId).incidencia, true);
  assert.equal(c.comp.ambito.enLectura((k, a) => c.comp.registro.inciertos(k, a, 172_800_000, 10)).length, 0);
  await assert.rejects(c.comp.checkout.iniciar(CLIENTE, identidad(), "otra"), { message: "conflicto" });
  for (const sql of ["DELETE FROM m08_c_evidencias", "UPDATE m08_c_evidencias SET incidencia=0",
    "DELETE FROM m08_mp_recursos", "DELETE FROM m08_mp_checkout", "DELETE FROM m08_mp_vinculos"]) {
    assert.throws(() => c.e.db.exec(sql), /inmutable/, sql);
  }
});
