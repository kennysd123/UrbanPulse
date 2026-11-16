import test from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { ServidorSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-solicitudes-http.js";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";

async function conServidor(lectura: boolean, ejecutar: (url: string) => Promise<void>) {
  const repo = new RepositorioSolicitudesEventoSql(new DatabaseSync(":memory:"));
  const servidor = new ServidorSolicitudesHttp(repo, lectura ? repo : undefined);
  const info = await servidor.iniciar();
  assert.equal(info.host, "127.0.0.1");
  try { await ejecutar(info.url); } finally { await servidor.detener(); repo.cerrar(); }
}

test("Swagger: interfaz, recursos locales y documentación sin operaciones de negocio", async () => {
  const servidor = new ServidorSolicitudesHttp({ async guardarNueva() { assert.fail("documentación no escribe"); } },
    { buscarPorId() { assert.fail("documentación no consulta datos"); } });
  const { url } = await servidor.iniciar();
  try {
    for (const ruta of ["/docs", "/docs/"]) {
      const r = await fetch(url + ruta);
      assert.equal(r.status, 200);
      assert.match(r.headers.get("content-type")!, /text\/html/);
      const html = await r.text();
      assert.match(html, /Swagger UI/);
      for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        if (match[1] === "data:,") continue;
        assert.ok(match[1].startsWith("/docs/"));
        const asset = await fetch(url + match[1]);
        assert.equal(asset.status, 200);
        assert.match(asset.headers.get("content-type")!, match[1].endsWith(".css") ? /text\/css/ : /text\/javascript/);
        assert.ok((await asset.text()).length > 100);
      }
    }
    const init = await (await fetch(url + "/docs/swagger-initializer.js")).text();
    assert.match(init, /validatorUrl: null/);
    assert.match(init, /url: "\/openapi.json"/);
    assert.doesNotMatch(init, /https?:\/\//);
    const api: any = await (await fetch(url + "/openapi.json")).json();
    assert.equal(api.openapi, "3.0.3");
    assert.deepEqual(api.servers.map((s: { url: string }) => s.url), ["/"]);
    for (const ruta of ["/docs", "/docs/", "/openapi.json", "/docs/swagger-ui.css", "/docs/swagger-ui-bundle.js", "/docs/swagger-initializer.js"]) {
      const r = await fetch(url + ruta, { method: "POST" });
      assert.equal(r.status, 405); assert.equal(r.headers.get("allow"), "GET");
      await r.text();
    }
    for (const path of ["/docs/package.json", "/docs/../../package.json", "/docs/%2e%2e/package.json", "/docs/swagger-ui-bundle.js.map", "/docs/swagger-ui.css?file=package.json"]) {
      // HTTP nativo conserva el destino crudo, incluida la tentativa de traversal.
      await new Promise<void>((resolve, reject) => {
        request(url, { path }, res => {
          assert.equal(res.statusCode, 404, path);
          res.resume(); res.on("end", resolve);
        }).on("error", reject).end();
      });
    }
  } finally { await servidor.detener(); }
});

test("Swagger: ejemplos ejecutables, registro/consulta, duplicado y errores documentados", async () => {
  await conServidor(true, async url => {
    const api: any = await (await fetch(url + "/openapi.json")).json();
    const base = "/api/v1/solicitudes-evento";
    const post = api.paths[base].post;
    const get = api.paths[base + "/{solicitudId}"].get;
    assert.deepEqual(Object.keys(post.responses).sort(), ["201", "400", "405", "409", "413", "415", "500", "503"]);
    assert.deepEqual(Object.keys(get.responses).sort(), ["200", "400", "404", "500", "503"]);
    assert.ok(!api.components.schemas.SolicitudEvento.required.includes("horaInicio"));
    for (const item of Object.values(post.requestBody.content["application/json"].examples) as { value: any }[]) {
      const enviar = () => fetch(url + base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item.value) });
      const creada = await enviar(); assert.equal(creada.status, 201);
      assert.equal(creada.headers.get("location"), base + "/" + item.value.solicitudId);
      assert.deepEqual(await creada.json(), { estado: "registrada", solicitud: item.value });
      const consultada = await fetch(url + base + "/" + item.value.solicitudId);
      assert.equal(consultada.status, 200); assert.equal(consultada.headers.get("cache-control"), "no-store");
      assert.deepEqual(await consultada.json(), { estado: "encontrada", solicitud: item.value });
      const repetida = await enviar(); assert.equal(repetida.status, 409);
      assert.equal(((await repetida.json()) as { error: string }).error, "id_duplicado");
    }
    for (const [body, tipo, estado] of [["{", "application/json", 400], ["[]", "application/json", 400], ["{}", "application/json", 400], ["{}", "text/plain", 415], [" ".repeat(65537), "application/json", 413]] as const) {
      const r = await fetch(url + base, { method: "POST", headers: { "Content-Type": tipo }, body });
      assert.equal(r.status, estado); await r.text();
    }
    for (const [ruta, estado] of [[base + "/inexistente", 404], [base + "/id?q=x", 400], [base, 405]] as const) {
      const r = await fetch(url + ruta); assert.equal(r.status, estado); await r.text();
    }
  });
});

test("Swagger: instancia sin lectura omite GET y conserva su respuesta anterior", async () => {
  await conServidor(false, async url => {
    const api: any = await (await fetch(url + "/openapi.json")).json();
    assert.deepEqual(Object.keys(api.paths), ["/api/v1/solicitudes-evento"]);
    const r = await fetch(url + "/api/v1/solicitudes-evento/x");
    assert.equal(r.status, 404); await r.text();
  });
});

import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { RepositorioColeccionSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
import { crearOpenApiDemo } from "../../../src/solicitudes/presentacion/openapi-demo.js";

const rutaColeccion = "/api/v1/demo/solicitudes-evento";
test("F5 Swagger: capacidad opcional, esquemas, parámetros y ejemplos", () => {
  for (const lectura of [true, false]) {
    assert.deepEqual(crearOpenApiDemo(lectura), crearOpenApiDemo(lectura, false));
    assert.equal(crearOpenApiDemo(lectura).paths[rutaColeccion], undefined);
  }
  const api: any = crearOpenApiDemo(true, true);
  const operacion = api.paths[rutaColeccion].get;
  assert.equal(operacion.operationId, "consultarColeccionSolicitudesEvento");
  assert.equal(operacion.requestBody, undefined);
  assert.deepEqual(Object.keys(api.paths[rutaColeccion]), ["get"]);
  assert.deepEqual(operacion.parameters.map((p: any) => [p.name, p.in, p.required, p.schema]), [
    ["limite", "query", false, { type: "integer", default: 20, minimum: 1, maximum: 50 }],
    ["desplazamiento", "query", false, { type: "integer", default: 0, minimum: 0, maximum: 10000 }],
  ]);
  assert.deepEqual(Object.keys(operacion.responses).sort(), ["200", "400", "405", "500", "503"]);
  const schemas = api.components.schemas;
  assert.deepEqual(schemas.ColeccionSolicitudesEvento.properties.solicitudes.items, { $ref: "#/components/schemas/SolicitudEvento" });
  assert.deepEqual(schemas.SolicitudEvento, crearOpenApiDemo(true).components.schemas.SolicitudEvento);
  assert.deepEqual(schemas.NavegacionColeccion.required, ["limite", "desplazamiento", "hayMas", "siguienteDesplazamiento", "limiteNavegacionAlcanzado"]);
  assert.equal(schemas.NavegacionColeccion.properties.siguienteDesplazamiento.nullable, true);
  const ejemplos = operacion.responses["200"].content["application/json"].examples;
  assert.deepEqual(ejemplos.vacia.value.solicitudes, []);
  assert.equal(ejemplos.conDatos.value.solicitudes.length, 1);
  assert.deepEqual(ejemplos.limiteNavegacion.value.navegacion, { limite: 20, desplazamiento: 10000, hayMas: true, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: true });
  assert.match(operacion.description, /solicitud_id COLLATE BINARY ASC/);
  assert.match(operacion.description, /Sin instantánea/);
});

test("F5 Swagger: documentación no usa puertos de negocio y comparte recursos", async () => {
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail("no escribe"); } },
    lecturaIndividual: { buscarPorId() { assert.fail("no consulta"); } },
    lecturaColeccion: { async leerPagina() { assert.fail("no lista"); } },
  });
  const { url } = await servidor.iniciar();
  try {
    for (const ruta of ["/docs", "/docs/", "/docs/swagger-ui.css", "/docs/swagger-ui-bundle.js", "/docs/swagger-initializer.js", "/openapi.json"]) {
      const r = await fetch(url + ruta); assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
      assert.ok((await r.text()).length > 0);
    }
    const api: any = await (await fetch(url + "/openapi.json")).json();
    assert.deepEqual(api.servers.map((s: any) => s.url), ["/"]);
    assert.ok(api.paths[rutaColeccion]);
    await conServidor(true, async historico => {
      const anterior: any = await (await fetch(historico + "/openapi.json")).json();
      assert.equal(anterior.paths[rutaColeccion], undefined);
    });
  } finally { await servidor.detener(); }
});

test("F5 Swagger: correspondencia HTTP de ejemplos, errores y contratos históricos", async () => {
  const db = new DatabaseSync(":memory:"); const repo = new RepositorioSolicitudesEventoSql(db);
  const lector = new RepositorioColeccionSolicitudesEventoSql(db);
  let fallo: "ninguno" | "lectura" | "serializacion" = "ninguno";
  const servidor = new ServidorDemoSolicitudesHttp({ registro: repo, lecturaIndividual: repo,
    lecturaColeccion: { async leerPagina(p) {
      if (fallo === "lectura") throw Error("privado");
      if (fallo === "serializacion") return { solicitudes: [1n as any], hayMas: false };
      return lector.leerPagina(p);
    } },
  });
  const { url } = await servidor.iniciar();
  try {
    const api: any = await (await fetch(url + "/openapi.json")).json();
    const respuestas = api.paths[rutaColeccion].get.responses;
    const ejemplos = respuestas["200"].content["application/json"].examples;
    const origen = new URL(api.servers[0].url, url);
    const consultar = () => fetch(new URL(rutaColeccion, origen));
    assert.deepEqual(await (await consultar()).json(), ejemplos.vacia.value);
    const dato = ejemplos.conDatos.value.solicitudes[0];
    const creada = await fetch(url + "/api/v1/solicitudes-evento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dato) });
    assert.equal(creada.status, 201); await creada.json();
    const individual = await fetch(new URL(creada.headers.get("location")!, url));
    assert.deepEqual(await individual.json(), { estado: "encontrada", solicitud: dato });
    const r = await consultar(); assert.equal(r.status, 200);
    const texto = await r.text(); assert.deepEqual(JSON.parse(texto), ejemplos.conDatos.value);
    assert.equal(r.headers.get("cache-control"), respuestas["200"].headers["Cache-Control"].schema.enum[0]);
    assert.equal(Number(r.headers.get("content-length")), Buffer.byteLength(texto));
    for (const query of ["?limite=0", "?limite=51", "?desplazamiento=10001", "?limite=01", "?x=1", "?limite=1&limite=2"]) {
      const error = await fetch(url + rutaColeccion + query); assert.equal(error.status, 400);
      assert.deepEqual(await error.json(), respuestas["400"].content["application/json"].examples.parametros.value);
    }
    const cuerpo = await fetch(url + rutaColeccion, { method: "POST", body: "x" });
    assert.equal(cuerpo.status, 400); assert.deepEqual(await cuerpo.json(), respuestas["400"].content["application/json"].examples.peticion.value);
    for (const [codigo, method, modo] of [[405, "OPTIONS", "ninguno"], [503, "GET", "lectura"], [500, "GET", "serializacion"]] as const) {
      fallo = modo; const error = await fetch(url + rutaColeccion, { method });
      assert.equal(error.status, codigo); assert.deepEqual(await error.json(), respuestas[String(codigo)].content["application/json"].example);
      assert.equal(error.headers.get("cache-control"), "no-store");
      if (codigo === 405) assert.equal(error.headers.get("allow"), "GET");
    }
    const historica = await fetch(url + "/api/v1/solicitudes-evento");
    assert.equal(historica.status, 405); assert.equal(historica.headers.get("allow"), "POST"); await historica.text();
  } finally { await servidor.detener(); db.close(); }
});
