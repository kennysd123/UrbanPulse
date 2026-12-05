import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { componerDemoPublica } from "../../src/app-demo-publica.js";
import { openapiDemoPublica } from "../../src/demo-publica/presentacion/openapi-demo-publica.js";
import { abrirBaseHttps } from "../../src/piloto/infraestructura/base-https.js";
import { atenderSaludRuntime, openapiSaludRuntime } from "../../src/runtime/presentacion/salud-runtime.js";
import type { EventoRuntime } from "../../src/demo-publica/presentacion/http-demo-publica.js";

test("DEMO pública compone SQLite v5, web, salud y solo tres lecturas de negocio", async t => {
  const carpeta = await mkdtemp(join(tmpdir(), "urbanpulse-f04-"));
  const webDist = join(carpeta, "web");
  await mkdir(join(webDist, "assets"), { recursive: true });
  await writeFile(join(webDist, "index.html"), "<main>UrbanPulse</main>");
  await writeFile(join(webDist, "assets", "establecimientos.https.api-1.js"), "export {};");
  const db = abrirBaseHttps(join(carpeta, "fixture.sqlite"));
  t.after(async () => {
    if (db.isOpen) db.close();
    await rm(carpeta, { recursive: true, force: true });
  });

  db.exec(`
    INSERT INTO establecimientos(id,nombre,categoria,distrito,direccion,estado,autoriza)
    VALUES ('cancha','Cancha sintética','cancha','ayacucho','Calle ficticia','publicado',0),
           ('privado','Borrador sintético','cancha','ayacucho','Calle ficticia','borrador',0);
    INSERT INTO recursos(id,establecimiento_id,nombre,modalidad,activo)
    VALUES ('gras','cancha','Gras sintético','gras_sintetico',1);
  `);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 5);

  const eventos: EventoRuntime[] = [];
  let senal = true;
  let cierres = 0;
  const runtime = await componerDemoPublica({
    db,
    disponible: () => senal,
    cerrar: () => { cierres++; db.close(); },
  }, webDist, { atenderSaludRuntime, logRuntime: e => eventos.push(e) });
  await runtime.escuchar(0, "127.0.0.1");
  t.after(() => runtime.cerrar());
  const direccion = runtime.servidor.address();
  assert.ok(direccion && typeof direccion !== "string");
  const origen = `http://127.0.0.1:${direccion.port}`;
  const pedir = (ruta: string, init?: RequestInit) => fetch(origen + ruta, init);
  const catalogo = "/api/v1/establecimientos";
  const agenda = "/api/v1/canchas/gras/agenda";
  const fecha = "2028-02-29";

  const lista = await pedir(catalogo + "?q=Cancha");
  assert.equal(lista.status, 200);
  const listaTexto = await lista.text();
  assert.match(listaTexto, /Cancha sintética/);
  assert.doesNotMatch(listaTexto, /Borrador sintético/);
  assert.equal((await pedir(catalogo + "?desconocido=1")).status, 400);
  assert.equal((await pedir(catalogo + "?q=NoExiste")).status, 200);
  const ficha = await pedir(catalogo + "/cancha");
  assert.equal(ficha.status, 200);
  const fichaPublica = await ficha.json() as { establecimiento: { recursos: { recursoId: string }[] } };
  assert.deepEqual(fichaPublica.establecimiento.recursos.map(r => r.recursoId), ["gras"]);
  const ausente = await pedir(catalogo + "/ausente");
  const privada = await pedir(catalogo + "/privado");
  assert.equal(privada.status, 404);
  assert.equal(await privada.text(), await ausente.text());
  const publicacion = await pedir(agenda + "?fecha=" + fecha);
  assert.equal(publicacion.status, 200);
  const jornada = await publicacion.json() as { estadoConfiguracion: string; bloques: unknown[] };
  assert.equal(jornada.estadoConfiguracion, "indeterminada");
  assert.deepEqual(jornada.bloques, []);
  assert.equal((await pedir(agenda + "?fecha=2027-02-29")).status, 400);
  assert.equal((await pedir("/api/v1/canchas/ausente/agenda?fecha=" + fecha)).status, 404);

  for (const ruta of ["/", "/establecimientos", "/establecimientos/cancha", "/establecimientos/cancha/recursos/gras?fecha=" + fecha]) {
    const respuesta = await pedir(ruta);
    assert.equal(respuesta.status, 200);
    assert.match(respuesta.headers.get("content-type") ?? "", /^text\/html/);
    assert.equal(await respuesta.text(), "<main>UrbanPulse</main>");
  }
  const script = await pedir("/assets/establecimientos.https.api-1.js");
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type") ?? "", /^text\/javascript/);

  for (const ruta of ["/api", "/api/desconocida", "/api/v1/solicitudes-evento", "/api/v1/usuarios/registro",
    "/api/v1/propietario/establecimientos", "/api/v1/admin/establecimientos", "/api/v1/reservas", "/api/v1/pagos",
    "/docs", "/docs/", "/openapi.json", "/socket.io/", "/solicitudes/nueva", "/cuenta", "/assets/falta.js"]) {
    for (const metodo of ["GET", "POST"]) {
      const respuesta = await pedir(ruta, { method: metodo, headers: { Authorization: "Bearer prueba-f04" } });
      assert.equal(respuesta.status, 404, metodo + " " + ruta);
      assert.match(respuesta.headers.get("content-type") ?? "", /^application\/json/);
    }
  }
  for (const ruta of [catalogo, catalogo + "/cancha", agenda + "?fecha=" + fecha, "/healthz"]) {
    for (const method of ["POST", "HEAD", "OPTIONS"]) {
      const respuesta = await pedir(ruta, { method });
      assert.equal(respuesta.status, 405);
      assert.equal(respuesta.headers.get("allow"), "GET");
      if (method === "HEAD") assert.equal(await respuesta.text(), "");
    }
  }

  for (const [valor, estado, status] of [[true, 200, "ok"], [false, 503, "unavailable"],
    [false, 503, "unavailable"], [true, 200, "ok"]] as const) {
    senal = valor;
    const respuesta = await pedir("/healthz");
    assert.equal(respuesta.status, estado);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    assert.deepEqual(await respuesta.json(), { status });
  }
  assert.equal((await pedir("/healthz?x=1")).status, 400);
  assert.equal(db.prepare("SELECT count(*) AS total FROM establecimientos").get()?.total, 2);
  await Promise.all([runtime.cerrar(), runtime.cerrar()]);
  assert.equal(cierres, 1);
  assert.deepEqual(eventos, ["runtime_listening", "readiness_lost", "readiness_restored", "shutdown_started", "shutdown_completed"]);
});

test("OpenAPI describe solo los cuatro GET y resuelve sus referencias locales", () => {
  const documento = openapiDemoPublica(openapiSaludRuntime);
  assert.deepEqual(Object.keys(documento.paths).sort(), [
    "/api/v1/canchas/{recursoId}/agenda", "/api/v1/establecimientos",
    "/api/v1/establecimientos/{establecimientoId}", "/healthz",
  ]);
  for (const path of Object.values(documento.paths)) {
    assert.deepEqual(Object.keys(path), ["get"]);
    const respuestas = Object.keys(path.get.responses);
    for (const estado of ["200", "400", "405", "503"]) assert.ok(respuestas.includes(estado), estado);
  }
  for (const [, ref] of JSON.stringify(documento).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) {
    assert.ok(Object.hasOwn(documento.components.schemas, ref), ref);
  }
});
