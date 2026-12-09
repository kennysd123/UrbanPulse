import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { test } from "node:test";
import { crearSwaggerUsuarios } from "../src/usuarios/presentacion/swagger-usuarios.js";
import { firmar, identidad } from "./arnes-preferencias.js";
import { ABIERTAS, composicion, ORIGEN, RETORNO, servidor, tokensOAuth, vincularDirecto, type Comp } from "./arnes-composicion.js";

const sesion = (tok: string) => ({ Cookie: `sesion=${tok}` });
const comando = (tok: string, extra: Record<string, string> = {}) => ({ ...sesion(tok), Origin: ORIGEN, ...extra });
const P1 = identidad().procesoId;
const n = (c: Comp, sql: string) => Number(c.e.db.prepare(sql).get()?.n);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cuerpo = Record<string, any>;
const j = async (r: Response | Promise<Response>) => (await (await r).json()) as Cuerpo;

async function montar(t: Parameters<typeof composicion>[0], abiertas = true) {
  const c = composicion(t, abiertas ? { puertas: ABIERTAS } : {});
  const base = await servidor(t, (req, res) => c.comp.atender(req, res));
  const pedir = (ruta: string, init: RequestInit = {}) => fetch(base + ruta, { redirect: "manual", ...init });
  return { c, pedir };
}

function aviso(pago: string, entrega: string, ahoraMs: number, firma = firmar(entrega, pago, Math.floor(ahoraMs / 1000))) {
  return { method: "POST", headers: { "Content-Type": "application/json", "x-signature": firma, "x-request-id": entrega },
    body: `{"action":"payment.updated","api_version":"v1","data":{"id":"${pago}"},"id":123456789012345678,` +
      `"live_mode":false,"type":"payment","user_id":1001}` };
}

test("R2B-PRE-01 puertas cerradas por defecto: sin OAuth, sin preferencias, sin avisos y sin llamadas externas", async t => {
  const { c, pedir } = await montar(t, false);
  let r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago", { headers: sesion("tok-hist") });
  assert.equal(r.status, 200);
  assert.deepEqual(await j(r), { estado: "sin_vinculo", version: null, venceEnMs: null, cuenta: null });
  r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: comando("tok-hist") });
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("retry-after"), "3600");
  assert.equal((await j(r)).error, "vinculacion_no_habilitada");
  r = await pedir("/oauth/mercadopago/callback?state=abc&code=TG-1", { headers: sesion("tok-hist") });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=no_habilitado`);
  r = await pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST",
    headers: comando("tok-cliente", { "Idempotency-Key": "k-1" }) });
  assert.equal(r.status, 503);
  assert.equal((await j(r)).error, "pagos_electronicos_no_habilitados");
  // Hallazgo 02: la recuperación iniciada por el cliente tampoco consulta al proveedor sin SANDBOX_CONFIRMED.
  r = await pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago/cualquiera/recuperacion`, { method: "POST",
    headers: comando("tok-cliente") });
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("retry-after"), "3600");
  assert.equal((await j(r)).error, "pagos_electronicos_no_habilitados");
  r = await pedir("/notificaciones/mercado-pago?data.id=1", aviso("1", "e-1", c.e.estado.ahora));
  assert.equal(r.status, 503);
  r = await pedir(`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-cliente") });
  assert.equal(r.status, 200);
  const estado = await j(r);
  assert.equal(estado.pagoElectronicoDisponible, false);
  assert.equal(estado.intento, null);
  assert.equal(estado.retencion.vigente, true);
  assert.equal(c.e.mp.llamadas.length, 0);
  assert.equal(n(c, "SELECT count(*) n FROM m08_mp_custodia") + n(c, "SELECT count(*) n FROM m08_c_intentos") +
    n(c, "SELECT count(*) n FROM m08_mp_avisos"), 0);
  const ciclo = await c.comp.ciclo();
  assert.deepEqual([ciclo.avisos, ciclo.reconsulta, ciclo.renovaciones], [null, null, []]);
  assert.equal(c.e.mp.llamadas.length, 0);
});

test("R2B-PRE-02 sesión, origen, método, cuerpo, clave de idempotencia y respuestas neutrales", async t => {
  const { c, pedir } = await montar(t);
  const casos: [string, RequestInit, number, string | null][] = [
    ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: { Origin: ORIGEN } }, 401, "sesion_requerida"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: sesion("tok-hist") }, 403, "origen_no_permitido"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST",
      headers: { ...sesion("tok-hist"), Origin: "https://evil.example" } }, 403, "origen_no_permitido"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST",
      headers: comando("tok-hist", { "Content-Type": "application/json" }), body: "{}" }, 400, "solicitud_invalida"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: comando("tok-cliente") }, 404, "no_encontrado"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago", { method: "PUT", headers: comando("tok-hist") }, 405, "metodo_no_permitido"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago", { method: "DELETE", headers: sesion("tok-hist") }, 403, "origen_no_permitido"],
    [`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-intruso") }, 404, "no_encontrado"],
    [`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-hist") }, 404, "no_encontrado"],
    ["/api/v1/operaciones-gras/inexistente/estado-financiero", { headers: sesion("tok-cliente") }, 404, "no_encontrado"],
    ["/api/v1/operaciones-gras/%ZZ/estado-financiero", { headers: sesion("tok-cliente") }, 404, "no_encontrado"],
    [`/api/v1/operaciones-gras/${P1}/estado-financiero`, { method: "POST", headers: comando("tok-cliente") }, 405, "metodo_no_permitido"],
    [`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST", headers: comando("tok-cliente") }, 400, "solicitud_invalida"],
    [`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST",
      headers: comando("tok-cliente", { "Idempotency-Key": "k".repeat(129) }) }, 400, "solicitud_invalida"],
    [`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST",
      headers: comando("tok-intruso", { "Idempotency-Key": "k-1" }) }, 404, "no_encontrado"],
    [`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST",
      headers: comando("tok-cliente", { "Idempotency-Key": "k-1" }) }, 409, "conflicto"],
    [`/api/v1/operaciones-gras/${P1}/intentos-pago/otro/recuperacion`, { method: "POST", headers: comando("tok-cliente") }, 409, "conflicto"],
    ["/notificaciones/mercado-pago?data.id=1", { method: "GET" }, 405, "metodo_no_permitido"],
    ["/api/v1/operaciones-gras/x/otra-cosa", {}, 404, null],
  ];
  for (const [ruta, init, estado, error] of casos) {
    const r = await pedir(ruta, init);
    assert.equal(r.status, estado, `${init.method ?? "GET"} ${ruta}`);
    if (error === null) continue;
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await j(r)).error, error, ruta);
    if (estado === 401) assert.equal(r.headers.get("www-authenticate"), 'Session realm="UrbanPulse"');
    if (estado === 405) assert.ok(r.headers.get("allow"));
  }
  assert.equal(c.e.mp.llamadas.length, 0, "sin vínculo no hay despacho: la guarda rechaza antes del proveedor");
  assert.equal(n(c, "SELECT count(*) n FROM m08_c_intentos"), 0);
});

test("R2B-PRE-03 flujo HTTP: vincular, iniciar checkout, aviso firmado, verificar, consultar y revocar", async t => {
  const { c, pedir } = await montar(t);
  tokensOAuth(c.e);
  let r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: comando("tok-hist") });
  assert.equal(r.status, 201);
  const autorizacion = await j(r);
  const estado = new URL(autorizacion.urlAutorizacion).searchParams.get("state")!;
  assert.equal(typeof autorizacion.venceEnMs, "number");
  r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", { method: "POST", headers: comando("tok-hist") });
  assert.equal(r.status, 201, "una autorización pendiente no bloquea otra; cada state es de un solo uso");

  r = await pedir(`/oauth/mercadopago/callback?code=TG-1&state=${encodeURIComponent(estado)}`, { headers: sesion("tok-nuevo") });
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=rechazado&motivo=estado_invalido`, "otro propietario");
  const segundo = await j(pedir("/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones",
    { method: "POST", headers: comando("tok-hist") }));
  const estado2 = new URL(segundo.urlAutorizacion).searchParams.get("state")!;
  r = await pedir(`/oauth/mercadopago/callback?code=TG-1&state=${encodeURIComponent(estado2)}`, { headers: sesion("tok-hist") });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=habilitado`);
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago", { headers: sesion("tok-hist") });
  const vinculo = await j(r);
  assert.deepEqual({ ...vinculo, venceEnMs: typeof vinculo.venceEnMs }, { estado: "activo", version: 1,
    venceEnMs: "number", cuenta: "…1001" });

  r = await pedir(`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-cliente") });
  assert.equal((await j(r)).pagoElectronicoDisponible, true);
  const iniciar = () => pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago`, { method: "POST",
    headers: comando("tok-cliente", { "Idempotency-Key": "clave-http-1" }) });
  r = await iniciar();
  assert.equal(r.status, 201);
  const { intentoId } = await j(r);
  assert.equal(r.headers.get("location"), `/api/v1/operaciones-gras/${P1}/intentos-pago/${intentoId}/recuperacion`);
  assert.equal((await j(iniciar())).intentoId, intentoId, "repetición idempotente");
  assert.equal(c.e.mp.llamadas.filter(l => l.metodo === "POST" && l.ruta === "/checkout/preferences").length, 1);
  const recuperar = async () => j(pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago/${intentoId}/recuperacion`,
    { method: "POST", headers: comando("tok-cliente") }));
  const salida = await recuperar();
  assert.equal(salida.estado, "disponible");
  assert.match(salida.urlPago, /^https:\/\/www\.mercadopago\.com\.pe\//);

  const referencia = String(c.e.db.prepare("SELECT correlacion FROM m08_c_intentos").get()?.correlacion);
  const pago = c.e.mp.crearPago({ referencia, preferencia: c.e.mp.prefs[0]!.id });
  r = await pedir(`/notificaciones/mercado-pago?data.id=${pago}&type=payment`, aviso(pago, "entrega-a", c.e.estado.ahora));
  assert.equal(r.status, 200);
  assert.deepEqual(await j(r), { recibido: "nuevo" });
  r = await pedir(`/notificaciones/mercado-pago?data.id=${pago}&type=payment`, aviso(pago, "entrega-a", c.e.estado.ahora));
  assert.deepEqual(await j(r), { recibido: "duplicado" });
  r = await pedir(`/notificaciones/mercado-pago?data.id=${pago}`, aviso(pago, "entrega-b", c.e.estado.ahora, "ts=1,v1=00"));
  assert.equal(r.status, 401);
  const sinEntrega = aviso(pago, "entrega-c", c.e.estado.ahora);
  delete (sinEntrega.headers as Record<string, string>)["x-request-id"];
  assert.equal((await pedir(`/notificaciones/mercado-pago?data.id=${pago}`, sinEntrega)).status, 400);
  assert.equal((await pedir(`/notificaciones/mercado-pago?data.id=${pago}`, { ...aviso(pago, "entrega-d", c.e.estado.ahora),
    headers: { ...aviso(pago, "entrega-d", c.e.estado.ahora).headers, "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await pedir(`/notificaciones/mercado-pago?data.id=${pago}`, { ...aviso(pago, "entrega-e", c.e.estado.ahora),
    body: "{" + " ".repeat(17 * 1024) + "}" })).status, 413);
  assert.equal(n(c, "SELECT count(*) n FROM m08_mp_avisos"), 1, "solo el aviso auténtico deja rastro");

  assert.deepEqual(await recuperar(), { estado: "verificado" });
  const financiero = await j(pedir(`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-cliente") }));
  assert.deepEqual(financiero.intento, { intentoId, estado: "aprobado_verificado", electronico: true });
  assert.equal(financiero.aplicado, false);
  assert.equal(financiero.incidencia, false);

  r = await pedir("/api/v1/propietarios/me/vinculo-mercado-pago", { method: "DELETE", headers: comando("tok-hist") });
  assert.equal(r.status, 204);
  assert.equal((await j(pedir("/api/v1/propietarios/me/vinculo-mercado-pago", { headers: sesion("tok-hist") }))).estado,
    "sin_vinculo");
  assert.deepEqual(await recuperar(), { estado: "incierto", motivo: "sin_acceso" }, "sin vínculo no se consulta con otra credencial");

  // Denegación del consentimiento: el state se consume sin canje.
  const canjes = c.e.mp.llamadas.filter(l => l.ruta === "/oauth/token").length;
  const tercero = await j(pedir("/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones",
    { method: "POST", headers: comando("tok-hist") }));
  const estado3 = encodeURIComponent(new URL(tercero.urlAutorizacion).searchParams.get("state")!);
  r = await pedir(`/oauth/mercadopago/callback?error=access_denied&state=${estado3}`, { headers: sesion("tok-hist") });
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=rechazado&motivo=codigo_invalido`);
  r = await pedir(`/oauth/mercadopago/callback?code=TG-2&state=${estado3}`, { headers: sesion("tok-hist") });
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=rechazado&motivo=estado_invalido`);
  r = await pedir(`/oauth/mercadopago/callback?code=TG-2&state=${estado3}`);
  assert.equal(r.headers.get("location"), `${RETORNO}?vinculo=rechazado&motivo=sesion_requerida`);
  assert.equal(c.e.mp.llamadas.filter(l => l.ruta === "/oauth/token").length, canjes);
});

test("R2B-PRE-04 incidencia y Retry-After por HTTP; contrato OpenAPI agregable y referencias resueltas", async t => {
  const { c, pedir } = await montar(t);
  vincularDirecto(c);
  const intento = await c.comp.checkout.iniciar({ id: "cliente", rol: "cliente" }, identidad(), "k");
  const referencia = String(c.e.db.prepare("SELECT correlacion FROM m08_c_intentos").get()?.correlacion);
  c.control.limitar = "7";
  let r = await pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago/${intento}/recuperacion`, { method: "POST", headers: comando("tok-cliente") });
  assert.equal(r.headers.get("retry-after"), "7");
  assert.deepEqual(await j(r), { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: 7000 });
  c.control.limitar = null;
  const antes = c.e.mp.llamadas.length;
  c.e.estado.ahora += 3_000;
  r = await pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago/${intento}/recuperacion`, { method: "POST", headers: comando("tok-cliente") });
  assert.deepEqual(await j(r), { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: 4000 },
    "durante la pausa del proveedor tampoco el cliente dispara consultas");
  assert.equal(r.headers.get("retry-after"), "4");
  assert.equal(c.e.mp.llamadas.length, antes);
  c.e.estado.ahora += 4_000;
  c.e.mp.crearPago({ referencia, preferencia: c.e.mp.prefs[0]!.id });
  c.e.mp.crearPago({ referencia, preferencia: c.e.mp.prefs[0]!.id });
  r = await pedir(`/api/v1/operaciones-gras/${P1}/intentos-pago/${intento}/recuperacion`, { method: "POST", headers: comando("tok-cliente") });
  assert.deepEqual(await j(r), { estado: "incidencia", motivo: "multiplicidad_pagos" });
  assert.equal((await j(pedir(`/api/v1/operaciones-gras/${P1}/estado-financiero`, { headers: sesion("tok-cliente") })))
    .incidencia, true);

  const { api, raiz } = c.comp.openapi;
  const docs = crearSwaggerUsuarios(false, api, raiz);
  let texto = "";
  let codigo = 0;
  docs({ method: "GET", url: "/openapi.json", resume() {} } as unknown as IncomingMessage,
    { writeHead(s: number) { codigo = s; return this; }, end(b: string) { texto = String(b); } } as unknown as ServerResponse);
  assert.equal(codigo, 200);
  const doc = JSON.parse(texto) as { paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
    components: Record<string, Record<string, unknown>> };
  const esperadas: [string, string][] = [["/api/v1/propietarios/me/vinculo-mercado-pago", "get"],
    ["/api/v1/propietarios/me/vinculo-mercado-pago", "delete"], ["/api/v1/propietarios/me/vinculo-mercado-pago/autorizaciones", "post"],
    ["/api/v1/operaciones-gras/{procesoId}/estado-financiero", "get"], ["/api/v1/operaciones-gras/{procesoId}/intentos-pago", "post"],
    ["/api/v1/operaciones-gras/{procesoId}/intentos-pago/{intentoId}/recuperacion", "post"],
    ["/oauth/mercadopago/callback", "get"], ["/notificaciones/mercado-pago", "post"]];
  for (const [ruta, metodo] of esperadas) assert.ok(doc.paths[ruta]?.[metodo]?.responses, `${metodo} ${ruta}`);
  const refs: string[] = [];
  (function recorrer(v: unknown) {
    if (Array.isArray(v)) v.forEach(recorrer);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) k === "$ref" ? refs.push(String(x)) : recorrer(x);
  })(doc);
  for (const ref of refs.filter(x => x.includes("R2BMp"))) {
    const [, , seccion, nombre] = ref.split("/");
    assert.ok(doc.components[seccion!]?.[nombre!], `referencia sin resolver ${ref}`);
  }
  assert.ok(refs.some(x => x.includes("R2BMp")));
});
