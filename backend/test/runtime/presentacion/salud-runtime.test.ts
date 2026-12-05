import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import {
  atenderSaludRuntime,
  openapiSaludRuntime,
} from "../../../src/runtime/presentacion/salud-runtime.js";

test("salud responde 200, 503 y 200 sin divulgar fallos de la señal", async (t) => {
  const centinela = "D:/privado/fixture.sqlite token-sintetico SELECT privado";
  let disponible: () => boolean = () => true;

  // F04 despacha solo peticiones ya validadas. Aquí se prueba el contrato de F09-A.
  const servidor = createServer((req, res) => atenderSaludRuntime(req, res, disponible));
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  t.after(() => new Promise<void>((resolve, reject) => {
    servidor.close((error) => error ? reject(error) : resolve());
  }));
  const direccion = servidor.address();
  assert.ok(direccion && typeof direccion === "object");
  const url = `http://127.0.0.1:${direccion.port}/healthz`;

  for (const caso of [
    { codigo: 200, estado: "ok", senal: () => true },
    { codigo: 503, estado: "unavailable", senal: () => false },
    { codigo: 200, estado: "ok", senal: () => true },
    { codigo: 503, estado: "unavailable", senal: () => { throw new Error(centinela); } },
    { codigo: 503, estado: "unavailable", senal: () => undefined as unknown as boolean },
  ] as const) {
    disponible = caso.senal;
    const respuesta = await fetch(url);
    assert.equal(respuesta.status, caso.codigo);
    assert.equal(respuesta.headers.get("content-type"), "application/json; charset=utf-8");
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    const cuerpo = await respuesta.text();
    assert.equal(cuerpo, JSON.stringify({ status: caso.estado }));
    assert.ok(!cuerpo.includes(centinela));

    const contrato = openapiSaludRuntime.get.responses[caso.codigo];
    assert.deepEqual(contrato.content["application/json"].example, JSON.parse(cuerpo));
    assert.deepEqual(contrato.headers["Cache-Control"].schema.enum, ["no-store"]);
    const esquema = contrato.content["application/json"].schema;
    assert.deepEqual(esquema.required, ["status"]);
    assert.deepEqual(esquema.properties.status.enum, [caso.estado]);
    assert.equal(esquema.additionalProperties, false);
  }
});

test("el fragmento OpenAPI ofrece solo GET y documenta los rechazos del despachador", () => {
  assert.deepEqual(Object.keys(openapiSaludRuntime), ["get"]);
  const { get } = openapiSaludRuntime;
  assert.deepEqual(get.security, []);
  assert.ok(!Object.hasOwn(get, "parameters"));
  assert.ok(!Object.hasOwn(get, "requestBody"));
  assert.deepEqual(Object.keys(get.responses).sort(), ["200", "400", "405", "503"]);
  assert.deepEqual(get.responses["405"].headers.Allow.schema.enum, ["GET"]);
});
