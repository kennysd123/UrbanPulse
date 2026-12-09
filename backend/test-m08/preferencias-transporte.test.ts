import assert from "node:assert/strict";
import { test } from "node:test";
import { ErrorProveedor, ORIGEN_API_MP, transporteFetch,
  type SolicitudHttp } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { PUERTAS_CERRADAS, puertasDesdeEntorno } from "../src/pagos/infraestructura/composicion-preferencias.js";

const solicitud = (url = ORIGEN_API_MP + "/v1/payments/1", limiteBytes = 64): SolicitudHttp =>
  ({ metodo: "GET", url, cabeceras: { Authorization: "Bearer x" }, cuerpo: null, limiteBytes,
    senal: new AbortController().signal });

test("R2B-TRA-01 transporte fetch: origen HTTPS fijo, sin redirecciones, límite de lectura, UTF-8 y Retry-After", async () => {
  const vistas: { url: string; init: RequestInit }[] = [];
  let respuesta = () => new Response('{"id":1}', { status: 200, headers: { "content-type": "application/json" } });
  const t = transporteFetch({ fetch: (async (url: URL, init: RequestInit) => {
    vistas.push({ url: String(url), init });
    return respuesta();
  }) as typeof fetch });

  const ok = await t(solicitud());
  assert.deepEqual(ok, { estado: 200, cuerpo: '{"id":1}', redirigida: false, tipo: "application/json", reintentar: null,
    solicitud: null });
  assert.equal(vistas[0]!.init.redirect, "manual");
  assert.equal(vistas[0]!.init.cache, "no-store");
  assert.ok(vistas[0]!.init.signal);

  for (const url of ["http://api.mercadopago.com/x", "https://api.mercadopago.com.evil.example/x",
    "https://user:pw@api.mercadopago.com/x", "https://auth.mercadopago.com.pe/x"]) {
    await assert.rejects(t(solicitud(url)), (e: unknown) => e instanceof ErrorProveedor && e.motivo === "redireccion", url);
  }
  assert.equal(vistas.length, 1, "un destino no permitido nunca se solicita");

  respuesta = () => new Response(null, { status: 302, headers: { location: "https://evil.example/" } });
  assert.equal((await t(solicitud())).redirigida, true);
  respuesta = () => new Response("x".repeat(65), { status: 200, headers: { "content-type": "application/json" } });
  await assert.rejects(t(solicitud()), (e: unknown) => e instanceof ErrorProveedor && e.motivo === "tamano");
  respuesta = () => new Response(new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new Uint8Array(10)); c.close(); } }),
    { status: 200 });
  await assert.rejects(t(solicitud()), (e: unknown) => e instanceof ErrorProveedor && e.motivo === "tamano", "sin content-length");
  respuesta = () => new Response(new Uint8Array([0xff, 0xfe]), { status: 200 });
  await assert.rejects(t(solicitud()), (e: unknown) => e instanceof ErrorProveedor && e.motivo === "formato");
  respuesta = () => new Response("{}", { status: 429, headers: { "retry-after": "30", "content-type": "application/json" } });
  assert.equal((await t(solicitud())).reintentar, "30");
});

test("R2B-TRA-02 puertas desde configuración: cerradas salvo el literal true", () => {
  assert.deepEqual(puertasDesdeEntorno({}), PUERTAS_CERRADAS);
  assert.deepEqual(puertasDesdeEntorno({ SANDBOX_CONFIRMED: "TRUE", ALLOW_ORDER_CREATION: "1",
    URBANPULSE_MP_CRITERIO_AMBIENTE_APROBADO: "yes", URBANPULSE_MP_RECIBIR_AVISOS: " true" }), PUERTAS_CERRADAS);
  assert.deepEqual(puertasDesdeEntorno({ SANDBOX_CONFIRMED: "true", ALLOW_ORDER_CREATION: "false" }),
    { ...PUERTAS_CERRADAS, sandboxConfirmado: true });
});
