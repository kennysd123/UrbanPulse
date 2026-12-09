import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sesion, Vinculo } from "../src/pagos/aplicacion/preferencias.js";
import { centimosDe, decimalDe, ErrorProveedor, NumeroFuente, parsearJson,
  type RespuestaHttp } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { desafioS256, ErrorSeguridad, verificarFirmaAviso } from "../src/pagos/infraestructura/seguridad-preferencias.js";
import { adaptadorPreferencias, APP, bovedaMemoria, CLAVE_FIRMA, firmar, MercadoPagoSimulado,
  notificacion } from "./arnes-preferencias.js";

function base() {
  const mp = new MercadoPagoSimulado();
  const boveda = bovedaMemoria();
  mp.tokens.set("tok-a", "1001");
  const ref = boveda.guardar(JSON.stringify({ acceso: "tok-a", renovacion: "r" }));
  const vinculo: Vinculo = { receptor: "receptor-hist", propietario: "hist", app: APP, vendedor: "1001", version: 1,
    secretoRef: ref, vence: Number.MAX_SAFE_INTEGER };
  const sesion: Sesion = { intento: "i-1", referencia: "corr-1", vinculo, acceso: vinculo, importe: 2501,
    desde: Date.UTC(2026, 11, 6, 12, 8), vence: Date.UTC(2026, 11, 6, 12, 10), politica: "comision-v1", comision: 250,
    preferencia: null };
  return { mp, boveda, vinculo, sesion, adaptador: adaptadorPreferencias(mp, boveda) };
}

test("R2B-HTTP-01 creación: origen fijo, Bearer por referencia, PEN y decimales exactos, vencimiento absoluto", async () => {
  const { mp, sesion, vinculo, adaptador } = base();
  const p = await adaptador.crear(sesion, vinculo);
  assert.equal(mp.llamadas.length, 1);
  const [llamada] = mp.llamadas;
  assert.equal(llamada!.metodo, "POST");
  assert.equal(llamada!.ruta, "/checkout/preferences");
  assert.equal(llamada!.cabeceras.Authorization, "Bearer tok-a");
  assert.equal(llamada!.cabeceras["Content-Type"], "application/json");
  assert.match(llamada!.cuerpo!, /"unit_price":25\.01[,}]/);
  assert.match(llamada!.cuerpo!, /"marketplace_fee":2\.50[,}]/);
  const cuerpo = JSON.parse(llamada!.cuerpo!);
  assert.deepEqual(cuerpo.items, [{ id: "reserva-gras", title: "Reserva UrbanPulse", quantity: 1, currency_id: "PEN", unit_price: 25.01 }]);
  assert.equal(cuerpo.external_reference, "corr-1");
  assert.equal(cuerpo.expires, true);
  assert.equal(cuerpo.expiration_date_from, "2026-12-06T12:08:00.000Z");
  assert.equal(cuerpo.expiration_date_to, "2026-12-06T12:10:00.000Z");
  assert.equal(JSON.stringify(cuerpo).includes("tok-a"), false);
  assert.deepEqual({ ...p, url: undefined }, { id: p.id, referencia: "corr-1", vendedor: "1001", moneda: "PEN",
    importe: 2501, comision: 250, vence: sesion.vence, url: undefined });
  assert.match(p.url, /^https:\/\/www\.mercadopago\.com\.pe\//);
  const sinComision = await adaptador.crear({ ...sesion, comision: null }, vinculo);
  assert.equal(JSON.parse(mp.llamadas[1]!.cuerpo!).marketplace_fee, undefined);
  assert.equal(sinComision.comision, null);
});

test("R2B-HTTP-02 POST sin reintentos: timeout, 5xx, redirección, tamaño y respuesta malformada", async () => {
  for (const modo of ["colgar", "error", "malformado"] as const) {
    const { mp, sesion, vinculo, adaptador } = base();
    mp.modoCrear = modo;
    await assert.rejects(adaptador.crear(sesion, vinculo), (e: ErrorProveedor) =>
      e.motivo === (modo === "colgar" ? "timeout" : modo === "error" ? "http" : "formato"));
    assert.equal(mp.llamadas.filter(l => l.metodo === "POST").length, 1, modo);
  }
  const respuestas: RespuestaHttp[] = [
    { estado: 302, cuerpo: "", redirigida: false, tipo: null },
    { estado: 200, cuerpo: "{}", redirigida: true, tipo: "application/json" },
    { estado: 201, cuerpo: "x".repeat(70 * 1024), redirigida: false, tipo: "application/json" },
    { estado: 201, cuerpo: "{}", redirigida: false, tipo: "text/html" },
  ];
  for (const [i, r] of respuestas.entries()) {
    const { mp, boveda, sesion, vinculo } = base();
    const original = mp.transporte;
    mp.transporte = async s => { await original(s); return r; };
    const adaptador = adaptadorPreferencias(mp, boveda);
    await assert.rejects(adaptador.crear(sesion, vinculo),
      (e: ErrorProveedor) => e.motivo === ["redireccion", "redireccion", "tamano", "formato"][i]);
    assert.equal(mp.llamadas.length, 1);
  }
  const { mp, sesion, vinculo, adaptador } = base();
  await assert.rejects(adaptador.crear(sesion, { ...vinculo, secretoRef: "inexistente" }), { motivo: "credencial" });
  assert.equal(mp.llamadas.length, 0, "sin credencial custodiada no hay envío");
});

test("R2B-HTTP-03 normalización estricta: decimales, exponentes, IDs grandes, host y vigencia", async () => {
  assert.equal(centimosDe(new NumeroFuente("25.01")), 2501);
  assert.equal(centimosDe(new NumeroFuente("25.1")), 2510);
  assert.equal(centimosDe(new NumeroFuente("0")), 0);
  for (const malo of ["25.005", "2.5e1", "-1", "01.00", "1e400"]) {
    assert.throws(() => centimosDe(new NumeroFuente(malo)), { motivo: "formato" }, malo);
  }
  assert.equal(decimalDe(2501), "25.01");
  assert.equal(decimalDe(7), "0.07");
  assert.equal(decimalDe(Number.MAX_SAFE_INTEGER), "90071992547409.91");
  const grande = parsearJson('{"id":9007199254740993,"a":0.1}') as Record<string, NumeroFuente>;
  assert.equal(grande.id!.texto, "9007199254740993");
  assert.equal(grande.a!.texto, "0.1");
  assert.throws(() => parsearJson("{"), { motivo: "formato" });

  const { adaptador, sesion, vinculo } = base();
  const valida = await adaptador.crear(sesion, vinculo);
  const crudo = (cambio: Record<string, unknown>) => parsearJson(JSON.stringify({
    id: valida.id, collector_id: 1001, external_reference: "corr-1", expires: true,
    expiration_date_to: "2026-12-06T07:10:00.000-05:00",
    items: [{ quantity: 1, currency_id: "PEN", unit_price: 25.01 }],
    init_point: "https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=x", ...cambio }));
  assert.equal(adaptador.preferencia(crudo({})).vence, sesion.vence);
  for (const cambio of [{ expires: false }, { init_point: "http://www.mercadopago.com.pe/x" },
    { init_point: "https://evil.example/x" }, { init_point: "https://www.mercadopago.com.pe:8443/x" },
    { expiration_date_to: "06/12/2026" }, { items: [] }, { id: "../x" },
    { items: [{ quantity: 2, currency_id: "PEN", unit_price: 25.01 }] }]) {
    assert.throws(() => adaptador.preferencia(crudo(cambio)), { motivo: "formato" }, JSON.stringify(cambio));
  }
});

test("R2B-HTTP-04 consulta: paginación completa, detalle, avisados, orden comercial y live_mode ausente", async () => {
  const { mp, sesion, vinculo, adaptador } = base();
  for (let i = 0; i < 3; i++) await adaptador.crear(sesion, vinculo);
  const [p1] = mp.prefs;
  const ids = [
    mp.crearPago({ referencia: "corr-1", preferencia: p1!.id, estado: "rejected" }),
    mp.crearPago({ referencia: "corr-1", preferencia: p1!.id }),
    mp.crearPago({ referencia: "corr-1", preferencia: null, live: "omitido", id: "9007199254740993" }),
  ];
  const avisado = mp.crearPago({ referencia: "otra", preferencia: null });
  const datos = await adaptador.consultar(sesion, vinculo, [avisado]);
  assert.equal(datos.incompleto, false);
  assert.equal(datos.preferencias.length, 3);
  assert.deepEqual(datos.pagos.map(p => p.id), [...ids, avisado]);
  assert.equal(datos.pagos[1]!.preferencia, p1!.id);
  assert.equal(datos.pagos[1]!.prueba, true);
  assert.equal(datos.pagos[1]!.importe, 2501);
  assert.equal(datos.pagos[2]!.prueba, false, "live_mode ausente no prueba sandbox");
  assert.equal(datos.pagos[2]!.preferencia, "");
  assert.equal(datos.pagos[2]!.id, "9007199254740993");
  const busquedas = mp.llamadas.filter(l => l.ruta.startsWith("/checkout/preferences/search"));
  assert.deepEqual(busquedas.map(l => /offset=([0-9]+)/.exec(l.ruta)![1]), ["0", "2"]);

  mp.totalInconsistente = true;
  assert.equal((await adaptador.consultar(sesion, vinculo, [])).incompleto, true);
  mp.totalInconsistente = false;
  const perdida = await adaptador.consultar({ ...sesion, preferencia: "1001-pref-inexistente" }, vinculo, ["123"]);
  assert.equal(perdida.incompleto, true);
  assert.deepEqual(perdida.encontrados, [{ tipo: "preferencia", id: "1001-pref-inexistente" }, { tipo: "pago", id: "123" }]);
  assert.equal(await adaptador.consultarPago(vinculo, "999"), null);
  mp.tokens.delete("tok-a");
  await assert.rejects(adaptador.consultar(sesion, vinculo, []), { motivo: "acceso" });
});

test("R2B-HTTP-05 aviso: HMAC-SHA256, ventana, ID normalizado, ambigüedad y huella estable", () => {
  const { adaptador } = base();
  const ahora = Date.UTC(2026, 11, 6, 12, 0);
  const n = notificacion("123456", "req-1", ahora);
  const a = adaptador.autenticar(n, ahora);
  assert.deepEqual({ ...a, huella: a.huella.length }, { app: APP, entrega: "req-1", pago: "123456", vendedor: "1001", huella: 64 });
  assert.equal(adaptador.autenticar({ ...n, firma: firmar("req-1", "123456", Math.floor(ahora / 1000) + 1) }, ahora).huella,
    a.huella, "reentrega con otra firma conserva la huella de contenido");
  const rechazos: [Partial<typeof n>, string][] = [
    [{ firma: n.firma.replace(/.$/, c => c === "0" ? "1" : "0") }, "firma_invalida"],
    [{ firma: firmar("req-1", "123456", Math.floor(ahora / 1000), "otra-clave") }, "firma_invalida"],
    [{ firma: firmar("req-1", "123456", Math.floor(ahora / 1000) - 301) }, "fuera_de_ventana"],
    [{ firma: n.firma + ",v1=" + "0".repeat(64) }, "firma_ambigua"],
    [{ firma: "v1=" + "0".repeat(64) }, "firma_ambigua"],
    [{ entrega: "req-2" }, "firma_invalida"],
    [{ cuerpoId: "999" }, "aviso_ambiguo"],
    [{ tipo: "merchant_order" }, "aviso_ambiguo"],
    [{ app: "otra-app" }, "aviso_ambiguo"],
    [{ usuario: "../1" }, "aviso_ambiguo"],
  ];
  for (const [cambio, motivo] of rechazos) {
    assert.throws(() => adaptador.autenticar({ ...n, ...cambio }, ahora),
      (e: ErrorSeguridad) => e instanceof ErrorSeguridad && e.motivo === motivo, JSON.stringify(cambio));
  }
  const alfanumerico = verificarFirmaAviso({ firma: firmar("req-9", "abc123", Math.floor(ahora / 1000)), entrega: "req-9",
    id: "ABC123" }, CLAVE_FIRMA, ahora, 1000);
  assert.equal(alfanumerico.id, "abc123");
  assert.throws(() => verificarFirmaAviso({ firma: n.firma, entrega: "req-1", id: "123456" }, "", ahora, 1000),
    { motivo: "clave_ausente" });
});

test("R2B-HTTP-06 PKCE S256 conforme al vector RFC 7636 y verificador válido", () => {
  assert.equal(desafioS256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  assert.throws(() => desafioS256("corto"), { motivo: "verificador_invalido" });
  assert.throws(() => desafioS256("x".repeat(129)), { motivo: "verificador_invalido" });
});
