// E2E mínimo de la composición oficial de UrbanPulse (MAIN-CONSOLIDATION-UNIFIED-STARTUP-01).
//
// Requiere el sistema iniciado con `npm run dev` en el entorno de demostración y con registro de clientes
// habilitado ("registroClientes": true). Recorre la web oficial (proxy HTTPS de Vite → backend main.js):
//
//   node scripts/e2e/e2e-composicion-oficial.mjs <ca.pem> <url web> <url api> [--persistencia <archivo.json>]
//
// UX03 aislado en loopback: añadir --ux03 <archivo-nuevo.json> y tras reiniciar --ux03-reinicio <mismo-archivo.json>.
// Sin --persistencia ejecuta el recorrido y guarda los identificadores creados en el archivo indicado por
// URBANPULSE_E2E_SALIDA (opcional). Con --persistencia comprueba, tras un reinicio, que esas Reservas siguen
// confirmadas. Solo usa cuentas y datos sintéticos; nunca debe ejecutarse sobre una base con datos personales.
import https from "node:https";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const [, , caRuta, web, api, modo, archivo] = process.argv;
if (!caRuta || !web || !api) {
  console.error("Uso: node scripts/e2e/e2e-composicion-oficial.mjs <ca.pem> <url web> <url api> [--persistencia <archivo.json>]");
  process.exit(2);
}
const ca = readFileSync(caRuta);
const resultados = [];
const anotar = (id, ok, detalle = "") => {
  resultados.push({ id, ok });
  console.log(`${ok ? "OK   " : "FALLO"} ${id}${detalle ? " · " + detalle : ""}`);
};
const PASS = "DemoUrbanPulse2026!";
const EST = "huamanga-demo";

function cliente(base = web) {
  let cookie = "";
  return function pedir(metodo, ruta, cuerpo, { clave, sinOrigin } = {}) {
    const u = new URL(ruta, base);
    const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
    const cab = { Accept: "application/json, text/html" };
    if (cookie) cab.Cookie = cookie;
    if (metodo !== "GET" && !sinOrigin) cab.Origin = web;
    if (datos !== undefined) { cab["Content-Type"] = "application/json"; cab["Content-Length"] = Buffer.byteLength(datos); }
    if (clave) cab["Idempotency-Key"] = clave;
    return new Promise((ok, ko) => {
      const req = https.request(u, { method: metodo, headers: cab, ca }, (res) => {
        let b = ""; res.setEncoding("utf8"); res.on("data", (d) => (b += d));
        res.on("end", () => {
          const sc = res.headers["set-cookie"];
          if (sc) cookie = sc.map((c) => c.split(";")[0]).join("; ");
          let j = null; try { j = b ? JSON.parse(b) : null; } catch { j = null; }
          ok({ status: res.statusCode, body: j, texto: b, headers: res.headers });
        });
      });
      req.on("error", ko); if (datos !== undefined) req.write(datos); req.end();
    });
  };
}
const esperar = (ms) => new Promise((s) => setTimeout(s, ms));
const lima = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

async function iniciarSesion(correo, registrar = false) {
  const c = cliente();
  if (registrar) await c("POST", "/api/v1/usuarios/registro", { correo, contrasena: PASS });
  const r = await c("POST", "/api/v1/usuarios/sesion", { correo, contrasena: PASS });
  return { c, status: r.status };
}

// Solo con una base sintética de demostración dedicada a UX03. No se contacta con WhatsApp ni Maps.
if (modo === "--ux03" || modo === "--ux03-reinicio") {
  const { default: assert } = await import("node:assert/strict");
  assert.equal(new URL(web).hostname, "127.0.0.1");
  const { c, status } = await iniciarSesion("propietario@urbanpulse.test");
  assert.equal(status, 200);
  const propia = "/api/v1/propietario/establecimientos/" + EST;
  const publica = "/api/v1/establecimientos/" + EST;
  const numero = "+51900000001";
  const coordenadas = { latitud: -13.16, longitud: -74.22 };
  const dias = Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1, intervalos: [
    { horaApertura: "17:00", horaCierre: "01:00", diaSiguiente: true }] }));
  if (modo === "--ux03") {
    const actual = await c("GET", propia);
    assert.equal(actual.status, 200);
    assert.equal((await c("PATCH", propia, { versionEsperada: actual.body.versionEdicion,
      contactoWhatsApp: { numero, autorizarPublicacion: true } })).status, 200);
    assert.equal((await cliente()("GET", publica)).body.establecimiento.enlaceWhatsApp, "https://wa.me/" + numero.slice(1));
    assert.equal((await c("PATCH", propia, { contactoWhatsApp: null })).status, 200);
    const alta = await c("POST", "/api/v1/propietario/establecimientos", {
      nombrePublico: "Karaoke de prueba UX03", categoria: "karaoke", ubicacionConfirmada: true,
      ubicacion: { distrito: "ayacucho", direccionCivil: "Calle de prueba 100", coordenadas },
      contactoWhatsApp: { numero, autorizarPublicacion: false },
    });
    assert.equal(alta.status, 201);
    const ruta = "/api/v1/propietario/establecimientos/" + alta.body.establecimientoId;
    const guardado = await c("PATCH", ruta, { versionEsperada: alta.body.versionEdicion, atencionInformativa: dias });
    assert.equal(guardado.status, 200);
    writeFileSync(archivo, JSON.stringify({ id: alta.body.establecimientoId }), { flag: "wx" });
  }
  const { id } = JSON.parse(readFileSync(archivo, "utf8"));
  const detalle = await c("GET", "/api/v1/propietario/establecimientos/" + id);
  assert.equal(detalle.status, 200);
  assert.deepEqual(detalle.body.atencionInformativa, dias);
  assert.deepEqual(detalle.body.ubicacion.coordenadas, coordenadas);
  assert.equal(detalle.body.ubicacionConfirmada, true);
  assert.deepEqual(detalle.body.contactoWhatsApp, { numero, autorizarPublicacion: false });
  const ficha = await cliente()("GET", publica);
  assert.equal(ficha.status, 200);
  assert.equal(ficha.body.establecimiento.enlaceWhatsApp, undefined);
  assert.equal((await cliente()("GET", "/api/v1/establecimientos/" + id)).status, 404);
  const recurso = await cliente()("PATCH", "/api/v1/admin/establecimientos/" + EST + "/correcciones-ubicacion/prueba", {});
  assert.equal(recurso.status, 401);
  console.log("OK UX03 · proxy, revocación, borrador privado, consentimiento, punto y semana", modo);
  process.exit(0);
}

if (modo === "--persistencia") {
  const previo = JSON.parse(readFileSync(archivo, "utf8"));
  const { c, status } = await iniciarSesion(previo.cliente);
  anotar("P1 sesión del cliente tras el reinicio", status === 200, `${status}`);
  for (const reservaId of previo.reservas) {
    const r = await c("GET", `/api/v1/reservas-gras/${reservaId}`);
    anotar(`P2 Reserva ${reservaId} persiste confirmada`, r.status === 200 && r.body?.estado === "confirmada", `${r.status} ${r.body?.estado}`);
  }
  const prop = (await iniciarSesion("propietario@urbanpulse.test")).c;
  const lista = await prop("GET", `/api/v1/establecimientos/${EST}/reservas-gras?desde=${previo.fecha}&hasta=${previo.fecha}`);
  anotar("P3 el propietario sigue viendo las Reservas", lista.status === 200 && previo.reservas.every((id) => lista.texto.includes(id)), `${lista.status}`);
  console.log(`\nRESUMEN ${resultados.filter((x) => x.ok).length}/${resultados.length}`);
  process.exit(resultados.every((x) => x.ok) ? 0 : 1);
}

const manana = lima(Date.now() + 86_400_000);
const sufijo = Date.now().toString(36).slice(-5);

// 2. Acceso a la web oficial.
let r = await cliente()("GET", "/");
anotar("2 la web oficial responde", r.status === 200 && /<div id="root">|<!doctype html>/i.test(r.texto), `${r.status}`);

// 3-4. Registro e inicio de sesión del cliente; inicio de sesión del propietario.
const correoCliente = `cliente-e2e-${sufijo}@urbanpulse.test`;
const { c: cli, status: stCli } = await iniciarSesion(correoCliente, true);
anotar("3 registro e inicio de sesión del cliente", stCli === 200, `${stCli}`);
r = await cli("GET", "/api/v1/usuarios/sesion");
anotar("3 Mi cuenta: sesión con el correo propio", r.status === 200 && JSON.stringify(r.body).includes(correoCliente), `${r.status}`);
const { c: prop, status: stProp } = await iniciarSesion("propietario@urbanpulse.test");
anotar("4 inicio de sesión del propietario", stProp === 200, `${stProp}`);

// 5. Establecimientos.
r = await cli("GET", "/api/v1/establecimientos");
anotar("5 catálogo de establecimientos", r.status === 200 && r.texto.includes(EST), `${r.status}`);
r = await cli("GET", `/api/v1/establecimientos/${EST}`);
anotar("5 ficha del establecimiento", r.status === 200, `${r.status}`);

// 6. Horarios y tarifas.
const ht = async (id, quien = cli) => (await quien("GET", `/api/v1/canchas/${id}/horarios-tarifas?fecha=${manana}`)).body;
const bloque = (h, hora) => h?.bloques?.find((b) => b.inicio?.hora === hora);
const libre = (h) => h?.bloques?.filter((b) => b.estado === "libre").map((b) => b.inicio.hora) ?? [];
let hDemo = await ht("cancha-demo");
anotar("6 horarios y tarifas de la cancha independiente", hDemo?.estadoConfiguracion === "generada" && libre(hDemo).length > 0,
  `${hDemo?.estadoConfiguracion} libres=${libre(hDemo).length}`);

async function reservar(quien, recursoId, horas, opcion = "total") {
  const h = await ht(recursoId, quien);
  const claves = horas.map((x) => bloque(h, x)?.bloqueId);
  if (claves.some((c) => !c)) return { error: `bloques ausentes ${horas}` };
  const qs = new URLSearchParams({ fecha: manana });
  claves.forEach((c) => qs.append("clavesDeBloque", c));
  qs.set("opcion", opcion);
  const cond = await quien("GET", `/api/v1/recursos/${recursoId}/condiciones-gras?${qs}`);
  const ini = await quien("POST", "/api/v1/operaciones-gras",
    { establecimientoId: EST, recursoId, clavesDeBloque: claves, condicionesVersion: cond.body?.condicionesVersion, opcion },
    { clave: randomUUID() });
  return { cond, ini, procesoId: ini.body?.procesoId };
}
async function pagarYConfirmar(quien, procesoId) {
  const pago = await quien("POST", `/api/v1/operaciones-gras/${procesoId}/intentos-pago`, undefined, { clave: randomUUID() });
  let conf = null;
  for (let i = 0; i < 20; i++) {
    conf = await quien("POST", `/api/v1/operaciones-gras/${procesoId}/confirmacion`);
    if (conf.status === 200 || conf.status === 201) break;
    await esperar(500);
  }
  return { pago, conf, reservaId: conf?.body?.reservaId };
}
const libresDemo = libre(hDemo);
const consecutivas = libresDemo.find((h, i) => {
  const sig = libresDemo[i + 1];
  return sig && Number(sig.slice(0, 2)) === Number(h.slice(0, 2)) + 1;
});
const horaA = consecutivas ?? libresDemo[0];
const horaB = consecutivas ? libresDemo[libresDemo.indexOf(consecutivas) + 1] : libresDemo[1];

// 7. Reserva de una cancha independiente + 9. pago de demostración + 10. confirmación persistida.
const r1 = await reservar(cli, "cancha-demo", [horaA]);
anotar(`7 retención en la cancha independiente (${horaA})`, r1.ini?.status === 201, `${r1.ini?.status} ${r1.ini?.body?.error ?? ""}`);
const p1 = await pagarYConfirmar(cli, r1.procesoId);
anotar("9 pago de demostración (intento aceptado)", [200, 201, 202].includes(p1.pago.status), `${p1.pago.status} ${JSON.stringify(p1.pago.body).slice(0, 120)}`);
anotar("10 confirmación de la Reserva", (p1.conf?.status === 201 || p1.conf?.status === 200) && !!p1.reservaId, `${p1.conf?.status} ${p1.reservaId}`);
r = await cli("GET", `/api/v1/reservas-gras/${p1.reservaId}`);
anotar("10 la Reserva queda persistida como confirmada", r.status === 200 && r.body?.estado === "confirmada", `${r.status} ${r.body?.estado}`);

// 11. Reserva consecutiva inmediata del mismo cliente (decisión 15: la retención confirmada no bloquea).
const r2 = await reservar(cli, "cancha-demo", [horaB]);
anotar(`11 reserva consecutiva inmediata (${horaB}) sin RETENCION_ACTIVA_EXISTENTE`, r2.ini?.status === 201, `${r2.ini?.status} ${r2.ini?.body?.error ?? ""}`);
const p2 = await pagarYConfirmar(cli, r2.procesoId);
anotar("11 la reserva consecutiva se confirma", !!p2.reservaId, `${p2.conf?.status}`);

// 8. Reserva de una cancha divisible: alta de principal + divisiones A y B y reserva de la división A.
let est = (await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`)).body;
const nombres = { p: `Divisible ${sufijo}`, a: `Divisible ${sufijo} A`, b: `Divisible ${sufijo} B` };
r = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, {
  revisionEsperada: est?.revisionEspacial,
  altas: [{ ref: "p", nombre: nombres.p }, { ref: "a", nombre: nombres.a }, { ref: "b", nombre: nombres.b }],
  divisiones: [{ principal: "p", partes: ["a", "b"] }], activar: ["p", "a", "b"],
  declaracion: { tipo: "sin_compromisos_pendientes" },
}, { clave: randomUUID() });
anotar("8 el propietario configura una cancha divisible (principal + A + B)", r.status === 201, `${r.status} ${r.body?.error ?? ""}`);
const ids = Object.fromEntries((r.body?.resultado?.recursosCreados ?? []).map((x) => [x.ref, x.recursoId]));
for (let i = 0; i < 25; i++) {
  est = (await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`)).body;
  if (est?.estadoRevision === "vigente") break;
  await esperar(1000);
}
const hA = await ht(ids.a);
const horaDiv = libre(hA)[0];
const r3 = await reservar(cli, ids.a, [horaDiv]);
anotar(`8 reserva de la división A (${horaDiv})`, r3.ini?.status === 201, `${r3.ini?.status} ${r3.ini?.body?.error ?? ""}`);
const p3 = await pagarYConfirmar(cli, r3.procesoId);
anotar("8 la reserva divisible se confirma", !!p3.reservaId, `${p3.conf?.status}`);

// 14. Prevención de conflictos.
const { c: otro } = await iniciarSesion(`otro-e2e-${sufijo}@urbanpulse.test`, true);
const hOtro = await ht("cancha-demo", otro);
anotar("14 el bloque reservado se muestra no disponible a otro cliente", bloque(hOtro, horaA)?.estado !== "libre", JSON.stringify(bloque(hOtro, horaA)));
const choque = await reservar(otro, "cancha-demo", [horaA]);
anotar("14 las condiciones de un bloque reservado no ofrecen precio ni versión", choque.cond?.status === 200
  && choque.cond.body?.cobertura !== "Libre" && !choque.cond.body?.condicionesVersion && choque.ini?.status !== 201,
  `cobertura=${choque.cond?.body?.cobertura} ini=${choque.ini?.status}`);
// Competencia real: dos clientes obtienen condiciones vigentes del mismo bloque libre; solo el primero retiene.
const { c: tercero } = await iniciarSesion(`tercero-e2e-${sufijo}@urbanpulse.test`, true);
const horaC = libre(await ht("cancha-demo", otro))[0];
const hC = await ht("cancha-demo", otro);
const qsC = new URLSearchParams({ fecha: manana, clavesDeBloque: bloque(hC, horaC).bloqueId, opcion: "total" });
const condOtro = await otro("GET", `/api/v1/recursos/cancha-demo/condiciones-gras?${qsC}`);
const gana = await reservar(tercero, "cancha-demo", [horaC]);
const pierde = await otro("POST", "/api/v1/operaciones-gras", { establecimientoId: EST, recursoId: "cancha-demo",
  clavesDeBloque: [bloque(hC, horaC).bloqueId], condicionesVersion: condOtro.body?.condicionesVersion, opcion: "total" },
  { clave: randomUUID() });
anotar(`14 dos clientes compiten por ${horaC}: el primero retiene y el segundo recibe 409`,
  condOtro.body?.cobertura === "Libre" && gana.ini?.status === 201 && pierde.status === 409,
  `cond=${condOtro.body?.cobertura} primero=${gana.ini?.status} segundo=${pierde.status} ${pierde.body?.error ?? ""}`);
const hP = await ht(ids.p, otro);
anotar("14 la división A reservada bloquea la principal", bloque(hP, horaDiv)?.estado !== "libre", JSON.stringify(bloque(hP, horaDiv)));
const hB = await ht(ids.b, otro);
anotar("14 la división B sigue libre", bloque(hB, horaDiv)?.estado === "libre", JSON.stringify(bloque(hB, horaDiv)));

// 12. Mis reservas con cancha, establecimiento y ubicación.
r = await cli("GET", "/api/v1/reservas-gras");
const mias = r.body?.reservas ?? [];
const propia = mias.find((x) => x.reservaId === p1.reservaId);
anotar("12 Mis reservas lista las Reservas confirmadas", r.status === 200 && [p1.reservaId, p2.reservaId, p3.reservaId].every((id) => mias.some((x) => x.reservaId === id)), `${r.status} ${mias.length}`);
anotar("12 identificación: cancha, establecimiento y ubicación", !!propia?.identificacion?.recurso?.nombre
  && !!propia?.identificacion?.establecimiento?.nombre && !!propia?.identificacion?.establecimiento?.direccion,
  JSON.stringify(propia?.identificacion ?? null).slice(0, 200));

// 13. Agenda operativa del propietario con las Reservas confirmadas.
const qs = new URLSearchParams({ desde: `${manana}T00:00:00`, hasta: `${lima(Date.now() + 2 * 86_400_000)}T00:00:00`, zona: "America/Lima" });
r = await prop("GET", `/api/v1/propietario/establecimientos/${EST}/agenda-operativa?${qs}`);
anotar("13 agenda operativa con las Reservas confirmadas", r.status === 200 && [p1.reservaId, p2.reservaId, p3.reservaId].every((id) => r.texto.includes(id)), `${r.status}`);
r = await prop("GET", `/api/v1/establecimientos/${EST}/reservas-gras?desde=${manana}&hasta=${manana}`);
anotar("13 reservas del propietario", r.status === 200 && r.texto.includes(p1.reservaId), `${r.status}`);
r = await cli("GET", `/api/v1/propietario/establecimientos/${EST}/agenda-operativa?${qs}`);
anotar("13 el cliente no accede a la agenda operativa", r.status === 401 || r.status === 403 || r.status === 404, `${r.status}`);

// 15. Swagger único del backend oficial.
const directa = cliente(api);
r = await directa("GET", "/openapi.json");
const rutas = Object.keys(r.body?.paths ?? {});
anotar("15 OpenAPI único del backend", r.status === 200 && rutas.length >= 40 && rutas.some((x) => x.endsWith("/agenda-operativa")), `${r.status} rutas=${rutas.length}`);
r = await directa("GET", "/docs");
anotar("15 Swagger UI", r.status === 200 && r.texto.includes("swagger-ui"), `${r.status}`);

if (process.env.URBANPULSE_E2E_SALIDA) {
  writeFileSync(process.env.URBANPULSE_E2E_SALIDA, JSON.stringify({ cliente: correoCliente, fecha: manana,
    reservas: [p1.reservaId, p2.reservaId, p3.reservaId] }, null, 2));
}
console.log(`\nRESUMEN ${resultados.filter((x) => x.ok).length}/${resultados.length}`);
process.exit(resultados.every((x) => x.ok) ? 0 : 1);
