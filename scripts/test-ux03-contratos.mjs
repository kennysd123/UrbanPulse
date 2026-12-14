import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { rolldown } from "../frontend/node_modules/rolldown/dist/index.mjs";

async function contrato(t, nombre, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ux03-contrato-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "contrato.mjs");
  const bundle = await rolldown({
    input: fileURLToPath(new URL("../frontend/src/shared/" + nombre + ".ts", import.meta.url)),
    platform: "node",
    transform: { define: { "import.meta.env": JSON.stringify(env) } },
  });
  try {
    await bundle.write({ file, format: "esm", codeSplitting: false });
  } finally {
    await bundle.close();
  }
  return import(pathToFileURL(file).href);
}

test("UX03 · mapas y captura requieren dos habilitaciones independientes", async t => {
  const datos = { VITE_GEOAPIFY_API_KEY: "prueba-sin-valor-real" };
  const leer = async env => (await contrato(t, "mapas", env)).configuracionMapas;
  assert.equal((await leer(datos)).apiKey, "");
  assert.equal((await leer({ VITE_MAPAS_MODO: "real" })).habilitado, false);
  const visual = { ...datos, VITE_MAPAS_MODO: "real" };
  assert.equal((await leer(visual)).capturaHabilitada, false);
  assert.equal((await leer({ ...visual, VITE_MAPAS_CAPTURA_HABILITADA: "true" })).capturaHabilitada, true);
});

test("GEO01 · simulación aislada y degradación sin credenciales", async t => {
  const leer = async env => (await contrato(t, "mapas", env)).configuracionMapas;
  const sim = { VITE_MAPAS_MODO: "simulado", VITE_GEOAPIFY_API_KEY: "prueba-sin-valor-real" };
  assert.equal((await leer(sim)).habilitado, false);
  assert.equal((await leer({ ...sim, MODE: "test", PROD: true })).habilitado, false);
  const aislado = await leer({ ...sim, MODE: "test", PROD: false });
  assert.equal(aislado.modo, "simulado");
  assert.equal(aislado.apiKey, "");
  assert.equal((await leer({ VITE_MAPAS_MODO: "real", VITE_GEOAPIFY_API_KEY: "?" })).habilitado, false);
});

test("UX03 · rutas privadas, herencia, conflictos y revisión sin salir del origen", async t => {
  const api = await contrato(t, "ux03");
  const llamadas = [];
  t.mock.method(globalThis, "fetch", async (ruta, opciones) => {
    llamadas.push([ruta, opciones.method]);
    assert.equal(opciones.credentials, "include");
    assert.equal(opciones.cache, "no-store");
    assert.equal(opciones.redirect, "error");
    if (opciones.method === "PUT") {
      assert.equal(JSON.parse(opciones.body).dias, null);
      return Response.json({ error: "compromisos_vigentes", vigenteDesde: "2030-01-03" }, { status: 409 });
    }
    return Response.json({});
  });
  assert.throws(() => api.leerLimite("../otro", "r"));
  await api.leerLimite("e", "r");
  await assert.rejects(api.guardarLimite("e", { recursoId: "r", dias: null }),
    e => e.status === 409 && e.detalle.vigenteDesde === "2030-01-03");
  await api.resolverCorreccion("e", "s", { decision: "rechazada" });
  const ruta = "/api/v1/propietario/establecimientos/e/horarios-atencion?recursoId=r";
  assert.deepEqual(llamadas, [[ruta, "GET"], [ruta, "PUT"],
    ["/api/v1/admin/establecimientos/e/correcciones-ubicacion/s", "PATCH"]]);
});
