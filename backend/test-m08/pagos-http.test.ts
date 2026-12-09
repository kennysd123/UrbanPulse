import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { crearSwaggerUsuarios } from "../src/usuarios/presentacion/swagger-usuarios.js";
import { clavePublicaCoherente, type CredencialObservada } from "../src/pagos/aplicacion/vinculos-preferencias.js";
import { AdaptadorOAuthHttp } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { PUERTAS_CERRADAS } from "../src/pagos/infraestructura/composicion-preferencias.js";
import { APP, ADQUIRIDA, clavePrueba, firmar, HUELLA, identidad, sujeto, VENCE } from "./arnes-preferencias.js";
import { ABIERTAS_TARJETA, composicion, ORIGEN, servidor, vincularDirecto, type Comp } from "./arnes-composicion.js";

// PAYMENTS-HTTP-COMPLETION-01: rutas HTTP de pago con tarjeta (Checkout API Payments) sobre la composición real,
// SQLite temporal y el doble HTTP de Mercado Pago. Ninguna llamada sale del proceso.
const P1 = identidad().procesoId;
const RUTA = `/api/v1/operaciones-gras/${P1}`;
const sesion = (tok: string) => ({ Cookie: `sesion=${tok}` });
const comando = (tok: string, extra: Record<string, string> = {}) => ({ ...sesion(tok), Origin: ORIGEN, ...extra });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cuerpo = Record<string, any>;
const j = async (r: Response | Promise<Response>) => (await (await r).json()) as Cuerpo;
const BRICK = { token: "ff8080814c11e237014c1ff593b57b4d", medioPago: "visa", emisorId: "1",
  identificacion: { tipo: "DNI", numero: "12345678" } };

async function montar(t: TestContext, opciones: { abiertas?: boolean; vincular?: boolean; clave?: string | null } = {}) {
  const c = composicion(t, { puertas: opciones.abiertas === false ? PUERTAS_CERRADAS : ABIERTAS_TARJETA, pagos: true });
  if (opciones.vincular !== false) vincularDirecto(c, c.comp, "receptor-hist", "1001", "tok-a", opciones.clave === undefined ? clavePrueba("1001") : opciones.clave);
  const base = await servidor(t, (req, res) => c.comp.atender(req, res));
  // Solo el servidor local de la prueba: cualquier otro destino de fetch falla.
  const pedir = (ruta: string, init: RequestInit = {}) => {
    assert.ok((base + ruta).startsWith("http://127.0.0.1:"));
    return fetch(base + ruta, { redirect: "manual", ...init });
  };
  const configuracion = (tok = "tok-cliente") => pedir(`${RUTA}/configuracion-pago`, { headers: sesion(tok) });
  const pagar = (clave: string, cuerpo: unknown = BRICK, tok = "tok-cliente", extra: Record<string, string> = {}) =>
    pedir(`${RUTA}/intentos-pago`, { method: "POST", headers: comando(tok, { "Content-Type": "application/json",
      "Idempotency-Key": clave, ...extra }), body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) });
  const recuperar = (intento: string, tok = "tok-cliente") =>
    pedir(`${RUTA}/intentos-pago/${intento}/recuperacion`, { method: "POST", headers: comando(tok) });
  const postsMp = () => c.e.mp.llamadas.filter(l => l.metodo === "POST" && l.ruta === "/v1/payments");
  const n = (sql: string) => Number(c.e.db.prepare(sql).get()?.n);
  return { c, pedir, configuracion, pagar, recuperar, postsMp, n };
}

function confirmar(c: Comp, intentoId: string) {
  return c.e.ambito.enEscritura(s => c.e.continuidad.aplicarParaConfirmar(s, { identidad: identidad(), intentoId,
    destino: sujeto(), huellaInstantanea: HUELLA, requeridoCentimos: 2501, receptorId: "receptor-hist", moneda: "PEN" }));
}

test("R2B-PAYH-01 configuración autorizada del Brick: solo el cliente titular, sin secretos; guardas cerradas sin rastro", async t => {
  const x = await montar(t);
  let r = await x.configuracion();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const cfg = await j(r);
  assert.deepEqual(cfg, { publicKey: clavePrueba("1001"), importeCentimos: 2501, moneda: "PEN", locale: "es-PE",
    maxCuotas: 1, venceEnMs: VENCE });
  assert.equal(JSON.stringify(cfg).includes("tok-a"), false, "sin credencial OAuth");
  assert.equal((await x.configuracion("tok-intruso")).status, 404, "acceso cruzado entre clientes: neutral");
  assert.equal((await x.configuracion("tok-hist")).status, 404, "el propietario no obtiene la configuración del cliente");
  assert.equal((await x.pedir(`${RUTA}/configuracion-pago`)).status, 401);
  assert.equal((await x.pedir(`/api/v1/operaciones-gras/proceso-x/configuracion-pago`, { headers: sesion("tok-cliente") })).status, 404);
  assert.equal(x.c.e.mp.llamadas.length, 0, "la configuración no consulta al proveedor");

  const cerrado = await montar(t, { abiertas: false });
  r = await cerrado.configuracion();
  assert.deepEqual([r.status, (await j(r)).error], [503, "pagos_electronicos_no_habilitados"]);
  r = await cerrado.pagar("k1");
  assert.deepEqual([r.status, r.headers.get("retry-after")], [503, "3600"]);
  assert.deepEqual([cerrado.postsMp().length, cerrado.n("SELECT count(*) n FROM m08_c_intentos"), cerrado.c.e.mp.llamadas.length],
    [0, 0, 0], "guardas cerradas: sin POST, sin intento, sin llamadas");
});

test("R2B-PAYH-02 public_key: ausente, de otro vendedor, vínculo suspendido y vendedor discordante", async t => {
  const sin = await montar(t, { clave: null });
  let r = await sin.configuracion();
  assert.deepEqual([r.status, (await j(r)).error], [503, "clave_publica_no_disponible"]);
  assert.equal((await sin.pagar("k1")).status, 409, "sin clave pública no se abre intento");
  assert.deepEqual([sin.postsMp().length, sin.n("SELECT count(*) n FROM m08_c_intentos")], [0, 0]);

  // La clave de un vendedor nunca se asocia a otro vínculo vigente.
  const x = await montar(t);
  assert.throws(() => vincularDirecto(x.c, x.c.comp, "receptor-b", "1002", "tok-b", clavePrueba("1001")), /UNIQUE/);
  vincularDirecto(x.c, x.c.comp, "receptor-b", "1002", "tok-b");
  assert.equal((await j(x.configuracion())).publicKey, clavePrueba("1001"), "solo la del receptor histórico");
  assert.throws(() => x.c.e.db.exec(`UPDATE m08_mp_vinculos SET clave_publica='${clavePrueba("1003")}'`), /inmutable/);
  assert.throws(() => x.c.e.db.exec(`UPDATE m08_mp_vinculos SET clave_publica=NULL`), /inmutable/);
  const w = await montar(t, { vincular: false });
  assert.throws(() => vincularDirecto(w.c, w.c.comp, "receptor-hist", "1009", "tok-z", "APP_USR-00000000-0000-4000-8000-000000001009"),
    /CHECK/, "solo claves de prueba (DH-MP-04 no autorizada)");
  assert.throws(() => vincularDirecto(w.c, w.c.comp, "receptor-hist", "1009", "tok-z", "TEST-0000000Z-0000-4000-8000-000000001009"), /CHECK/);

  // Vínculo suspendido: sin configuración ni pago.
  const v = x.c.comp.ambito.enLectura(s => x.c.comp.registro.vigente(s, "receptor-hist"))!;
  x.c.comp.ambito.enEscritura(s => { x.c.comp.registro.cambiar(s, v, "renovando"); x.c.comp.registro.cambiar(s, v, "suspendido"); });
  r = await x.configuracion();
  assert.deepEqual([r.status, (await j(r)).error], [503, "vinculo_no_disponible"]);
  assert.equal((await x.pagar("k1")).status, 409);
  assert.equal(x.postsMp().length, 0);

  // Un pago rechazado con la cuenta 1001 fija el vendedor histórico: otra cuenta del mismo propietario no cobra.
  const h = await montar(t);
  h.c.e.mp.modoTarjeta = "rejected";
  assert.equal((await j(h.pagar("k1"))).estado, "rechazado");
  const vh = h.c.comp.ambito.enLectura(s => h.c.comp.registro.vigente(s, "receptor-hist"))!;
  h.c.comp.ambito.enEscritura(s => h.c.comp.registro.cambiar(s, vh, "revocado"));
  vincularDirecto(h.c, h.c.comp, "receptor-hist", "1005", "tok-c");
  r = await h.configuracion();
  assert.deepEqual([r.status, (await j(r)).error], [409, "vendedor_discordante"]);
  assert.equal((await h.pagar("k2")).status, 409);
  assert.equal(h.postsMp().length, 1);
});

test("R2B-PAYH-03 creación: cuerpo estricto, importes del backend, idempotencia, verificación y confirmación única", async t => {
  const x = await montar(t);
  for (const malo of [{ ...BRICK, importe: 1 }, { ...BRICK, comision: 0 }, { ...BRICK, propietario: "otro" },
    { ...BRICK, referencia: "x" }, { ...BRICK, identificacion: { tipo: "DNI", numero: "1", extra: 1 } }, "[1]", "{"]) {
    const r = await x.pagar("k-malo", malo);
    assert.equal(r.status, 400, `manipulación rechazada: ${JSON.stringify(malo)}`);
  }
  let r = await x.pagar("k-pan", { ...BRICK, token: "4009175332806176" });
  assert.deepEqual([r.status, (await j(r)).error], [400, "solicitud_invalida"], "token con aspecto de PAN");
  assert.equal((await x.pagar("k1", BRICK, "tok-cliente", { Origin: "https://otro.example" })).status, 403);
  assert.equal((await x.pedir(`${RUTA}/intentos-pago`, { method: "POST", headers: comando("tok-cliente",
    { "Content-Type": "application/json" }), body: JSON.stringify(BRICK) })).status, 400, "sin Idempotency-Key");
  assert.equal((await x.pagar("k1", BRICK, "tok-cliente", { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await x.pagar("k1", { ...BRICK, token: "a".repeat(3000) })).status, 413);
  assert.equal((await x.pagar("k1", BRICK, "tok-intruso")).status, 404, "otro cliente: neutral");
  assert.deepEqual([x.postsMp().length, x.n("SELECT count(*) n FROM m08_c_intentos")], [0, 0]);

  r = await x.pagar("k1");
  assert.equal(r.status, 201);
  const creado = await j(r);
  assert.deepEqual(creado, { intentoId: creado.intentoId, estado: "verificado", aplicable: true });
  assert.equal(r.headers.get("location"), `${RUTA}/intentos-pago/${creado.intentoId}/recuperacion`);
  const post = x.postsMp()[0]!;
  const cuerpo = JSON.parse(post.cuerpo!) as Cuerpo;
  assert.deepEqual([cuerpo.transaction_amount, cuerpo.application_fee, cuerpo.installments, cuerpo.payer.email,
    cuerpo.token, post.cabeceras["X-Idempotency-Key"]], [25.01, 2.5, 1, "comprador@example.test", BRICK.token, creado.intentoId]);
  r = await x.pagar("k1");
  assert.deepEqual([r.status, await j(r)], [200, { intentoId: creado.intentoId, estado: "incierto", motivo: "repeticion" }]);
  assert.equal((await x.pagar("k2")).status, 409, "aprobado: sin nuevo intento");
  assert.equal(x.postsMp().length, 1);
  assert.deepEqual(await j(x.recuperar(creado.intentoId)), { estado: "verificado", aplicable: true });
  assert.equal((await x.recuperar(creado.intentoId, "tok-intruso")).status, 404);
  const a = confirmar(x.c, creado.intentoId);
  assert.equal(a.ok, true);
  assert.deepEqual(confirmar(x.c, creado.intentoId), { ...a, replay: true }, "confirmación única");
  assert.equal((await x.configuracion()).status, 409, "tras aplicar no se ofrece otro pago");
  // Ni el token de tarjeta ni el creq quedan en la base.
  const volcado = JSON.stringify(x.c.e.db.prepare("SELECT group_concat(contenido, ' ') t FROM m08_c_evidencias").get());
  assert.equal(volcado.includes(BRICK.token), false);
});

test("R2B-PAYH-04 rechazo 400 por confirmar, 401 incierto y nuevo intento solo tras búsqueda completa vacía", async t => {
  const x = await montar(t);
  x.c.e.mp.modoTarjeta = "400";
  let r = await x.pagar("k1");
  const p1 = await j(r);
  assert.deepEqual([r.status, r.headers.get("retry-after"), p1],
    [201, "30", { intentoId: p1.intentoId, estado: "incierto", motivo: "rechazo_por_confirmar", reintentarTrasMs: 30_000 }]);
  assert.equal((await x.pagar("k2")).status, 409, "sin confirmar ausencia de efecto: bloquea");
  assert.equal((await j(x.configuracion())).error, "intento_en_curso");
  assert.equal((await j(x.recuperar(p1.intentoId))).motivo, "rechazo_por_confirmar");
  x.c.e.estado.ahora += 30_000;
  assert.deepEqual(await j(x.recuperar(p1.intentoId)), { estado: "rechazado", motivo: "solicitud_rechazada" });
  x.c.e.mp.modoTarjeta = "approved";
  assert.equal((await j(x.pagar("k2"))).estado, "verificado", "nuevo intento con retención vigente");
  assert.equal(x.postsMp().length, 2);

  const y = await montar(t);
  y.c.e.mp.modoTarjeta = "401";
  const p2 = await j(y.pagar("k1"));
  assert.deepEqual(p2, { intentoId: p2.intentoId, estado: "incierto" }, "401 no prueba ausencia de pago");
  y.c.e.estado.ahora += 60_000;
  assert.equal((await j(y.recuperar(p2.intentoId))).estado, "incierto");
  assert.equal((await y.pagar("k2")).status, 409);

  // Timeout: incierto; la búsqueda encuentra el pago creado y lo verifica sin segundo POST.
  const z = await montar(t);
  z.c.e.mp.modoTarjeta = "colgar";
  const p3 = await j(z.pagar("k1"));
  assert.deepEqual(p3, { intentoId: p3.intentoId, estado: "incierto" });
  assert.deepEqual(await j(z.recuperar(p3.intentoId)), { estado: "verificado", aplicable: true });
  assert.equal(z.postsMp().length, 1);
});

test("R2B-PAYH-09 diagnóstico saneado del proveedor: 400 con cause[] e identificador, 401 incierto, nada hacia la web", async t => {
  const leer = (db: DatabaseSync, intento: string) => db.prepare(`SELECT json_extract(contenido,'$.diagnosticoMP') d
    FROM m08_c_evidencias WHERE intento_id=? AND json_extract(contenido,'$.diagnosticoMP') IS NOT NULL`).all(intento)
    .map(f => JSON.parse(String(f.d)) as unknown);
  const x = await montar(t);
  x.c.e.mp.modoTarjeta = "400";
  const p = await j(x.pagar("k1"));
  assert.equal(p.motivo, "rechazo_por_confirmar");
  assert.equal(JSON.stringify(p).includes("2034"), false, "la web no recibe el diagnóstico del proveedor");
  assert.deepEqual(leer(x.c.e.db, p.intentoId), [{ estadoHttp: 400, mensaje: "Invalid users involved", error: "bad_request",
    estado: "400", causas: [{ codigo: "2034", descripcion: "Invalid users involved [correo]" }], solicitud: "req-sim-400" }]);
  const todo = JSON.stringify(x.c.e.db.prepare("SELECT group_concat(contenido, ' ') t FROM m08_c_evidencias").get());
  assert.equal(todo.includes("comprador@example.test"), false, "correo retirado de la evidencia");
  // El diagnóstico no cambia la semántica: sigue por confirmar hasta la búsqueda completa vacía.
  x.c.e.estado.ahora += 30_000;
  assert.deepEqual(await j(x.recuperar(p.intentoId)), { estado: "rechazado", motivo: "solicitud_rechazada" });

  const y = await montar(t);
  y.c.e.mp.modoTarjeta = "401";
  const q = await j(y.pagar("k1"));
  assert.deepEqual(q, { intentoId: q.intentoId, estado: "incierto" });
  assert.deepEqual(leer(y.c.e.db, q.intentoId), [{ estadoHttp: 401, mensaje: "unauthorized", error: null, estado: null,
    causas: [], solicitud: "req-sim-401" }]);
});

test("R2B-PAYH-05 desafío 3DS: URL autorizada entregada, no autorizada retenida; creq fuera de la base", async t => {
  const x = await montar(t);
  x.c.e.mp.modoTarjeta = "reto";
  const p = await j(x.pagar("k1"));
  assert.deepEqual(p.desafio, { url: x.c.e.mp.urlReto, creq: "eyJtZXNzYWdlVHlwZSI6IkNSZXEifQ" });
  assert.equal(p.estado, "desafio");
  assert.equal((await x.pagar("k2")).status, 409, "desafío abierto: posible efecto financiero");
  const todo = JSON.stringify(x.c.e.db.prepare("SELECT group_concat(contenido, ' ') t FROM m08_c_evidencias").get());
  assert.equal(todo.includes("eyJtZXNzYWdlVHlwZSI6IkNSZXEifQ"), false, "creq no persistido");
  Object.assign(x.c.e.mp.pagosTarjeta[0]!.cuerpo, { status: "approved", status_detail: "accredited", three_ds_info: null });
  assert.deepEqual(await j(x.recuperar(p.intentoId)), { estado: "verificado", aplicable: true });

  const y = await montar(t);
  y.c.e.mp.modoTarjeta = "reto";
  y.c.e.mp.urlReto = "https://acs.atacante.example/challenge";
  const q = await j(y.pagar("k1"));
  assert.deepEqual(q, { intentoId: q.intentoId, estado: "pendiente", motivo: "desafio_no_validado" });
  assert.equal((await y.pagar("k2")).status, 409);
});

test("R2B-PAYH-06 retención vencida y pago tardío; aviso firmado encaminado a Payments", async t => {
  const x = await montar(t);
  x.c.e.estado.ahora = ADQUIRIDA + 590_000;
  x.c.e.mp.modoTarjeta = "in_process";
  const p = await j(x.pagar("k1"));
  assert.equal(p.estado, "pendiente");
  x.c.e.estado.ahora = VENCE + 60_000;
  let r = await x.configuracion();
  assert.deepEqual([r.status, (await j(r)).error], [409, "retencion_vencida"]);
  assert.equal((await x.pagar("k2")).status, 409);
  Object.assign(x.c.e.mp.pagosTarjeta[0]!.cuerpo, { status: "approved", status_detail: "accredited" });
  assert.deepEqual(await j(x.recuperar(p.intentoId)), { estado: "verificado", aplicable: false });
  assert.deepEqual(confirmar(x.c, p.intentoId), { ok: false, motivo: "destino_no_acreditado" });
  assert.equal(x.postsMp().length, 1);

  const v = await montar(t);
  v.c.e.estado.ahora = VENCE;
  assert.equal((await v.pagar("k1")).status, 409);
  assert.equal(v.postsMp().length, 0, "retención vencida: sin POST");

  // Aviso firmado de un pago cuyo POST quedó incierto: el ciclo lo atribuye y verifica por Payments.
  const w = await montar(t);
  w.c.e.mp.modoTarjeta = "colgar";
  const pw = await j(w.pagar("k1"));
  const pagoId = String(w.c.e.mp.pagosTarjeta[0]!.cuerpo.id);
  const entrega = "entrega-1";
  r = await w.pedir(`/notificaciones/mercado-pago?data.id=${pagoId}`, { method: "POST",
    headers: { "Content-Type": "application/json", "x-signature": firmar(entrega, pagoId, Math.floor(w.c.e.estado.ahora / 1000)),
      "x-request-id": entrega },
    body: `{"action":"payment.updated","api_version":"v1","data":{"id":"${pagoId}"},"live_mode":false,"type":"payment","user_id":1001}` });
  assert.deepEqual(await j(r), { recibido: "nuevo" });
  const ciclo = await w.c.comp.ciclo();
  assert.equal(ciclo.avisos?.procesados, 1);
  assert.equal(w.c.e.ambito.enLectura(s => w.c.e.continuidad.situacion(s, sujeto()))?.tipo, "aprobado_verificado");
  assert.deepEqual(await j(w.recuperar(pw.intentoId)), { estado: "verificado", aplicable: true });
  assert.equal(w.postsMp().length, 1);
});

test("R2B-PAYH-07 public_key desde la respuesta OAuth autorizada: forma, ambiente y coherencia con la credencial", async t => {
  const c = composicion(t);
  const oauth = new AdaptadorOAuthHttp(c.e.mp.transporte, c.e.boveda, { app: APP, secretoApp: () => "s",
    limiteMs: 200, limiteBytes: 64 * 1024 });
  const canjear = async (extra: Record<string, unknown>, acceso = "tok-oauth") => {
    c.e.mp.oauth = () => c.e.mp.json(200, { access_token: acceso, refresh_token: "r", token_type: "bearer",
      expires_in: 3600, scope: "offline_access payments", user_id: 1001, live_mode: false, ...extra });
    return oauth.canjear({ codigo: "TG-1", verificadorRef: c.e.boveda.guardar("verificador"), redirectUri: "https://x.example/cb",
      prueba: true }, c.e.estado.ahora);
  };
  const clave = clavePrueba("1001");
  assert.equal(clavePublicaCoherente(await canjear({ public_key: clave })), clave);
  assert.equal((await canjear({})).clavePublica, null, "ausente");
  assert.equal((await canjear({ public_key: "TEST-no-uuid" })).clavePublica, null, "forma inválida");
  assert.equal(clavePublicaCoherente(await canjear({ public_key: "APP_USR-00000000-0000-4000-8000-000000001001" })), null,
    "clave de producción");
  const appUsr = "APP_USR-1234567-123456-abcdef-10010";
  assert.equal(clavePublicaCoherente(await canjear({ public_key: clave }, appUsr)), null, "incoherente con credencial APP_USR");
  const sinClave: CredencialObservada = { secretoRef: "s", vendedor: "1", venceMs: 1, alcances: [], ambiente: "sandbox_explicito",
    pruebaSolicitada: true, estructura: { tipo: "TEST", app: null, usuario: null } };
  assert.equal(clavePublicaCoherente(sinClave), null, "vínculo histórico sin clave");
});

test("R2B-PAYH-08 OpenAPI de pago con tarjeta, sin rutas demo; pruebas sin destinos financieros externos", async t => {
  const c = composicion(t, { puertas: ABIERTAS_TARJETA, pagos: true });
  const { api, raiz } = c.comp.openapi;
  const docs = crearSwaggerUsuarios(false, api, raiz);
  let texto = "";
  docs({ method: "GET", url: "/openapi.json", resume() {} } as unknown as IncomingMessage,
    { writeHead() { return this; }, end(b: string) { texto = String(b); } } as unknown as ServerResponse);
  const doc = JSON.parse(texto) as Cuerpo;
  const cfg = doc.paths["/api/v1/operaciones-gras/{procesoId}/configuracion-pago"]?.get;
  assert.ok(cfg?.responses?.["200"] && cfg.responses["409"] && cfg.responses["503"]);
  const crear = doc.paths["/api/v1/operaciones-gras/{procesoId}/intentos-pago"]?.post;
  assert.equal(crear.requestBody.content["application/json"].schema.$ref, "#/components/schemas/R2BMpPagoTarjeta");
  for (const codigo of ["200", "201", "400", "401", "403", "404", "409", "413", "415", "503"]) assert.ok(crear.responses[codigo], codigo);
  const recuperacion = doc.paths["/api/v1/operaciones-gras/{procesoId}/intentos-pago/{intentoId}/recuperacion"]?.post;
  assert.ok(recuperacion.responses["200"].content["application/json"].examples.tardio);
  const esquemas = doc.components.schemas as Cuerpo;
  assert.equal(esquemas.R2BMpPagoTarjeta.additionalProperties, false);
  assert.deepEqual(Object.keys(esquemas.R2BMpPagoTarjeta.properties).sort(), ["emisorId", "identificacion", "medioPago", "token"]);
  assert.deepEqual(esquemas.R2BMpResultadoTarjeta.properties.estado.enum,
    ["verificado", "rechazado", "pendiente", "desafio", "incierto", "incidencia"]);
  assert.equal(Object.keys(doc.paths).some(p => /demo/i.test(p) && /pago|mercado|intentos/i.test(p)), false, "sin rutas financieras demo");
  // Los ejemplos documentados cumplen los esquemas cerrados.
  const ej = crear.requestBody.content["application/json"].examples.brick.value as Cuerpo;
  assert.deepEqual(Object.keys(ej).sort(), ["emisorId", "identificacion", "medioPago", "token"]);
  assert.equal(JSON.stringify(doc).includes("Bearer TEST"), false);

  // Sin red real: M08 no abre conexiones (solo Transporte inyectado) y las pruebas solo usan fetch hacia 127.0.0.1.
  const fuentes = (dir: string) => readdirSync(dir, { recursive: true }).map(String).filter(f => f.endsWith(".ts"))
    .map(f => ({ f, s: readFileSync(`${dir}/${f}`, "utf8") }));
  for (const { f, s } of fuentes("backend/src/pagos")) {
    assert.equal(/\bfetch\(|node:https|node:net|node:tls/.test(s), false, `M08 sin red propia: ${f}`);
  }
  for (const { f, s } of fuentes("backend/test-m08").filter(x => x.f !== "pagos-http.test.ts")) {
    assert.equal(/node:https|node:tls|globalThis\.fetch\s*=/.test(s), false, `${f}: sin clientes de red`);
    if (/\bfetch\(/.test(s)) assert.match(s, /fetch\(base \+ /, `${f}: fetch solo al servidor local`);
  }
});
