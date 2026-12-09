import assert from "node:assert/strict";
import { test } from "node:test";
import { clasificarPagosApi, diagnosticoDe, RechazoSolicitud, type PagoApi, type SolicitudPagoApi,
  type TarjetaTokenizada } from "../src/pagos/aplicacion/pagos-api.js";
import type { Vinculo } from "../src/pagos/aplicacion/preferencias.js";
import { AdaptadorPagosApiHttp } from "../src/pagos/infraestructura/adaptador-pagos-api-http.js";
import { diagnosticoRespuesta, ErrorProveedor, saneado, type RespuestaHttp, type SolicitudHttp } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { APP, bovedaMemoria } from "./arnes-preferencias.js";

// Checkout API Payments (DH-PAY-01): adaptador /v1/payments con transporte doble y clasificación de resultados.
const ACCESO = "acceso-vendedor-a";
const TOKEN_TARJETA = "ff8080814c11e237014c1ff593b57b4d";
const tarjeta: TarjetaTokenizada = { token: TOKEN_TARJETA, medio: "visa", emisor: "1",
  identificacion: { tipo: "DNI", numero: "123456789" } };
const solicitud: SolicitudPagoApi = { referencia: "corr-1", importe: 2000, comision: 100,
  pagadorEmail: "comprador@example.test", claveIdempotencia: "idem-1", descripcion: "Reserva gras" };
const ok = (cuerpo: string, estado = 201): RespuestaHttp => ({ estado, cuerpo, redirigida: false, tipo: "application/json" });
const pagoJson = (extra = "") => `{"id":90000000000000001,"status":"approved","status_detail":"accredited",` +
  `"transaction_amount":20.00,"currency_id":"PEN","collector_id":1001,"external_reference":"corr-1","live_mode":false,` +
  `"fee_details":[{"type":"mercadopago_fee","amount":0.80},{"type":"application_fee","amount":1.00}]${extra}}`;

function base(respuestas: (s: SolicitudHttp) => RespuestaHttp | Promise<RespuestaHttp>) {
  const boveda = bovedaMemoria();
  const ref = boveda.guardar(JSON.stringify({ acceso: ACCESO, renovacion: "r" }));
  const vinculo: Vinculo = { receptor: "receptor-hist", propietario: "hist", app: APP, vendedor: "1001", version: 1,
    secretoRef: ref, vence: Number.MAX_SAFE_INTEGER, ambiente: "identidad_sintetica" };
  const llamadas: SolicitudHttp[] = [];
  const adaptador = new AdaptadorPagosApiHttp(async s => { llamadas.push(s); return respuestas(s); }, boveda,
    { limiteMs: 200, limiteBytes: 64 * 1024, tamanoPagina: 2, maxPaginas: 5, notificacion: null });
  return { adaptador, vinculo, llamadas };
}

test("R2B-PAY-01 POST /v1/payments: credencial del vendedor, idempotencia, decimales exactos, application_fee y 3DS documentado", async () => {
  const { adaptador, vinculo, llamadas } = base(() => ok(pagoJson()));
  const p = await adaptador.crear(vinculo, solicitud, tarjeta);
  assert.equal(llamadas.length, 1);
  const l = llamadas[0]!;
  assert.equal(l.metodo, "POST");
  assert.equal(l.url, "https://api.mercadopago.com/v1/payments");
  assert.equal(l.cabeceras.Authorization, ["Bearer", ACCESO].join(" "));
  assert.equal(l.cabeceras["X-Idempotency-Key"], "idem-1");
  assert.match(l.cuerpo!, /"transaction_amount":20\.00,/);
  assert.match(l.cuerpo!, /"application_fee":1\.00/);
  const c = JSON.parse(l.cuerpo!) as Record<string, unknown>;
  assert.deepEqual([c.installments, c.capture, c.binary_mode, c.three_d_secure_mode, c.external_reference],
    [1, true, false, "optional", "corr-1"]);
  assert.equal("marketplace_fee" in c, false);
  assert.deepEqual(p, { id: "90000000000000001", referencia: "corr-1", vendedor: "1001", moneda: "PEN", importe: 2000,
    comisionObservada: 100, estado: "approved", detalle: "accredited", prueba: true, desafio: null });
  // Sin comisión: se omite application_fee.
  const sin = base(() => ok(pagoJson()));
  await sin.adaptador.crear(sin.vinculo, { ...solicitud, comision: null }, tarjeta);
  assert.equal(sin.llamadas[0]!.cuerpo!.includes("application_fee"), false);
});

test("R2B-PAY-02 solo 400/422 son rechazo candidato; 401/403/409/5xx/timeout inciertos; nunca reintenta; PAN sin envío", async () => {
  for (const estado of [400, 422]) {
    const { adaptador, vinculo, llamadas } = base(() => ({ ...ok('{"message":"invalid"}', estado) }));
    await assert.rejects(adaptador.crear(vinculo, solicitud, tarjeta),
      (e: unknown) => e instanceof RechazoSolicitud && e.estadoHttp === estado && !e.local);
    assert.equal(llamadas.length, 1);
  }
  for (const r of [() => ok("{}", 401), () => ok("{}", 403), () => ok("{}", 500), () => ok("{}", 409),
    () => new Promise<RespuestaHttp>(() => undefined)]) {
    const { adaptador, vinculo, llamadas } = base(r);
    await assert.rejects(adaptador.crear(vinculo, solicitud, tarjeta), (e: unknown) => e instanceof ErrorProveedor);
    assert.equal(llamadas.length, 1, "un único POST, sin reintento");
  }
  for (const t of [{ ...tarjeta, token: "4009175332806176" }, { ...tarjeta, token: "corto" }, { ...tarjeta, medio: "VISA;" }]) {
    const { adaptador, vinculo, llamadas } = base(() => ok(pagoJson()));
    await assert.rejects(adaptador.crear(vinculo, solicitud, t), (e: unknown) => e instanceof RechazoSolicitud && e.local);
    assert.equal(llamadas.length, 0, "sin envío ante PAN o datos inválidos");
  }
});

test("R2B-PAY-05 diagnóstico del proveedor: message, error, status, cause[] y x-request-id saneados; nunca el cuerpo crudo", async () => {
  const cuerpo = JSON.stringify({ message: "payer.email comprador@example.test invalid", error: "bad_request", status: 400,
    cause: [{ code: 2034, description: "Invalid users involved" }, { code: "4020", description: "notification_url invalid" },
      { code: "x y", description: "código inválido descartado" }, "no-objeto"],
    extra: { token: TOKEN_TARJETA } });
  const { adaptador, vinculo } = base(() => ({ ...ok(cuerpo, 400), solicitud: "0d1e2f3a-req" }));
  let capturado: unknown;
  await assert.rejects(adaptador.crear(vinculo, solicitud, tarjeta), (e: unknown) => { capturado = e; return e instanceof RechazoSolicitud; });
  const d = (capturado as RechazoSolicitud).diagnostico;
  assert.deepEqual(d, { estadoHttp: 400, mensaje: "payer.email [correo] invalid", error: "bad_request", estado: "400",
    causas: [{ codigo: "2034", descripcion: "Invalid users involved" }, { codigo: "4020", descripcion: "notification_url invalid" }],
    solicitud: "0d1e2f3a-req" });
  assert.equal(JSON.stringify(d).includes(TOKEN_TARJETA), false, "campos no listados nunca se conservan");

  // Saneado: credenciales, tokens, secuencias numéricas largas y controles; identificador inválido descartado.
  assert.equal(saneado(`a TEST-1234-abc b ${TOKEN_TARJETA} c 4009175332806176 d\u0007e`, 300),
    "a [credencial] b [token] c [numero] d e");
  assert.equal(saneado("x".repeat(500), 300)!.length, 300);
  assert.deepEqual(diagnosticoRespuesta({ ...ok("<html>no json</html>", 502), solicitud: "id con espacios" }),
    { estadoHttp: 502, mensaje: null, error: null, estado: null, causas: [], solicitud: null });
  assert.deepEqual(diagnosticoRespuesta(ok('{"cause":{"code":"E1","description":null}}', 422)).causas,
    [{ codigo: "E1", descripcion: null }]);

  // 401: incierto, pero con diagnóstico disponible para la evidencia.
  const r401 = base(() => ({ ...ok('{"message":"invalid_token"}', 401), solicitud: "rid-401" }));
  await assert.rejects(r401.adaptador.crear(r401.vinculo, solicitud, tarjeta),
    (e: unknown) => e instanceof ErrorProveedor && diagnosticoDe(e)?.solicitud === "rid-401" && diagnosticoDe(e)?.mensaje === "invalid_token");
  assert.equal(diagnosticoDe(new Error("x")), null);
});

test("R2B-PAY-03 consulta, búsqueda paginada completa, desafío 3DS y live_mode ausente que no prueba sandbox", async () => {
  const reto = `,"three_ds_info":{"external_resource_url":"https://acs.example.test/c","creq":"abc"}`;
  const { adaptador, vinculo, llamadas } = base(s => {
    if (s.url.includes("/v1/payments/search")) {
      const offset = new URL(s.url).searchParams.get("offset");
      return offset === "0" ? ok(`{"paging":{"total":3},"results":[${pagoJson()},${pagoJson().replace("90000000000000001", "2")}]}`, 200)
        : ok(`{"paging":{"total":3},"results":[${pagoJson().replace("90000000000000001", "3")}]}`, 200);
    }
    if (s.url.endsWith("/v1/payments/404")) return ok("{}", 404);
    return ok(pagoJson(reto).replace('"approved"', '"pending"').replace('"accredited"', '"pending_challenge"').replace(',"live_mode":false', ""), 200);
  });
  const lista = await adaptador.buscar(vinculo, "corr-1");
  assert.deepEqual(lista.map(p => p.id), ["90000000000000001", "2", "3"]);
  assert.equal(new URL(llamadas[0]!.url).searchParams.get("external_reference"), "corr-1");
  assert.equal(await adaptador.consultar(vinculo, "404"), null);
  const p = await adaptador.consultar(vinculo, "7");
  assert.deepEqual(p?.desafio, { url: "https://acs.example.test/c", creq: "abc" });
  assert.equal(p?.prueba, false, "live_mode ausente no acredita sandbox");
  const incoherente = base(() => ok(`{"paging":{"total":5},"results":[${pagoJson()}]}`, 200));
  await assert.rejects(incoherente.adaptador.buscar(incoherente.vinculo, "corr-1"), ErrorProveedor);
});

test("R2B-PAY-04 clasificación: aprobado único, comisión observada, rechazos, pendientes, desafío e incidencias", () => {
  const e = { referencia: "r", vendedor: "1001", importe: 2000, comision: 100 };
  const p = (id: string, estado: string, extra: Partial<PagoApi> = {}): PagoApi => ({ id, referencia: "r", vendedor: "1001",
    moneda: "PEN", importe: 2000, comisionObservada: 100, estado, detalle: "", prueba: true, desafio: null, ...extra });
  assert.deepEqual(clasificarPagosApi(e, []), { estado: "incierto" });
  assert.deepEqual(clasificarPagosApi(e, [p("1", "rejected"), p("2", "approved")]),
    { estado: "verificado", pagoId: "2", comision: { solicitada: 100, observada: 100 } });
  assert.equal(clasificarPagosApi(e, [p("1", "approved", { comisionObservada: null })]).estado, "verificado",
    "comisión no observada: verificado sin declarar Split");
  assert.equal(clasificarPagosApi(e, [p("1", "approved", { comisionObservada: 50 })]).motivo, "comision_discordante");
  assert.deepEqual(clasificarPagosApi(e, [p("1", "rejected", { detalle: "cc_rejected_other_reason" })]),
    { estado: "rechazado", pagoId: "1", motivo: "cc_rejected_other_reason" });
  assert.equal(clasificarPagosApi(e, [p("1", "in_process")]).estado, "pendiente");
  assert.deepEqual(clasificarPagosApi(e, [p("1", "pending", { detalle: "pending_challenge", desafio: { url: "https://a", creq: "c" } })]),
    { estado: "desafio", pagoId: "1", desafio: { url: "https://a", creq: "c" } });
  for (const [pagos, motivo] of [
    [[p("1", "approved"), p("2", "approved")], "multiplicidad_pagos"],
    [[p("1", "approved"), p("2", "pending")], "efecto_adicional_posible"],
    [[p("1", "approved", { prueba: false })], "pago_discordante"],
    [[p("1", "approved", { importe: 2001 })], "pago_discordante"],
    [[p("1", "approved", { vendedor: "1002" })], "pago_discordante"],
    [[p("1", "refunded")], "estado_incompatible"],
    [[p("1", "approved"), p("1", "approved")], "pago_duplicado_en_enumeracion"],
  ] as const) {
    assert.deepEqual([clasificarPagosApi(e, pagos).estado, clasificarPagosApi(e, pagos).motivo], ["incidencia", motivo]);
  }
});
