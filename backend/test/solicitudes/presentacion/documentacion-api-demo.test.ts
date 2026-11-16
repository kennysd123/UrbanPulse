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
