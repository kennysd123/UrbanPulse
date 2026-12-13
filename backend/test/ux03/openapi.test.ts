import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { test } from "node:test";
import { crearDocumentacionOficial } from "../../src/app.js";

const raiz = "/api/v1";
const establecimientos = raiz + "/establecimientos";
const publica = establecimientos + "/{establecimientoId}";
const coleccion = raiz + "/propietario/establecimientos";
const propia = coleccion + "/{establecimientoId}";
const admin = raiz + "/admin/establecimientos/{establecimientoId}";
const horario = propia + "/horarios-atencion";
const decision = admin + "/correcciones-ubicacion/{solicitudId}";

function consultar(registro: boolean) {
  const atender = crearDocumentacionOficial(registro);
  return (url: string) => {
    let texto = "";
    const res = {
      writeHead(status: number) { assert.equal(status, 200); return this; },
      end(valor: string | Buffer) { texto = String(valor); },
    } as unknown as ServerResponse;
    assert.ok(atender({ method: "GET", url } as IncomingMessage, res));
    return texto;
  };
}

test("UX03 · un documento 3.1 con ocho ampliaciones, una resolución y sin exposición cartográfica o financiera externa", () => {
  for (const registro of [false, true]) {
    const get = consultar(registro);
    assert.match(get("/docs"), /swagger-ui-bundle/);
    assert.match(get("/docs/iniciar.js"), /url: "\/openapi.json"/);
    const texto = get("/openapi.json");
    assert.doesNotMatch(texto, /GOOGLE_MAPS_API_KEY|maps\.googleapis\.com|VITE_|akia[0-9A-Z]{16}/i);
    const doc = JSON.parse(texto);
    assert.equal(doc.openapi, "3.1.0");
    const operaciones = Object.entries(doc.paths as Record<string, Record<string, Record<string, unknown>>>)
      .flatMap(([ruta, item]) => Object.entries(item).filter(([verbo]) => /^(get|post|put|patch|delete|options|head|trace)$/.test(verbo))
        .map(([verbo, op]) => ({ nombre: verbo + " " + ruta, op })));
    assert.equal(operaciones.length, registro ? 80 : 79);
    assert.deepEqual(operaciones.filter(o => o.op["x-urbanpulse-ux03-geo01"]).map(o => o.nombre).sort(), [
      "get " + establecimientos, "get " + publica, "post " + coleccion, "get " + propia, "patch " + propia,
      "get " + admin, "get " + horario, "put " + horario,
    ].sort());
    assert.deepEqual(Object.keys(doc.paths[decision]), ["patch"]);
    for (const ruta of [admin, propia, horario, decision]) {
      for (const verbo of ["patch", "get", "put"]) {
        const op = doc.paths[ruta][verbo];
        if (!op) continue;
        assert.deepEqual(op.security, [{ sesion: [] }]);
        for (const codigo of [200, 400, 401, 403, 404, 503]) assert.ok(op.responses[codigo]);
        if (verbo !== "get") {
          assert.ok(op.parameters.some((p: { name: string }) => p.name === "Origin"));
          for (const codigo of [409, 413, 415]) assert.ok(op.responses[codigo]);
        }
      }
    }
  }
});

test("UX03 · consentimiento, correcciones y atención estructurada respetan las vistas pública, privada y administrativa", () => {
  const { paths, components: { schemas } } = JSON.parse(consultar(true)("/openapi.json"));
  assert.deepEqual(paths[publica].get.security, []);
  assert.deepEqual(paths[establecimientos].get.security, []);
  for (const schema of [schemas.M02Ficha, schemas.M02Resumen, schemas.M02DetalleRevision]) {
    assert.ok(!("contactoWhatsApp" in schema.properties));
  }
  for (const schema of [schemas.M02Ficha, schemas.M02Resumen]) {
    assert.ok(!("correccionUbicacion" in schema.properties));
    assert.ok(!("versionEdicion" in schema.properties));
  }
  assert.ok(schemas.M02Ficha.required.includes("atencionActual"));
  assert.deepEqual(schemas.M02Ficha.properties.atencionActual.required, ["evaluadaEn", "dias"]);
  assert.equal(schemas.M02Alta.then.properties.ubicacionConfirmada.const, true);
  assert.ok(schemas.M02DetallePropio.properties.contactoWhatsApp);
  for (const schema of [schemas.M02DetallePropio, schemas.M02DetalleRevision]) {
    for (const campo of ["versionEdicion","ubicacionConfirmada","correccionUbicacion"]) assert.ok(schema.required.includes(campo));
  }
  assert.equal(schemas.M02Edicion.oneOf.length, 3);
  assert.deepEqual(schemas.M02DecisionUbicacion.required, ["versionEsperada","estadoEsperado","decision","motivo"]);
  assert.equal(schemas.M02DecisionUbicacion.additionalProperties, false);
  assert.equal(paths[decision].patch.requestBody.content["application/json"].schema.$ref, "#/components/schemas/M02DecisionUbicacion");
  assert.equal(paths[decision].patch.responses[409].content["application/json"].example.error, "compromisos_vigentes");
});

test("UX03 · horario individual admite herencia explícita y dos revisiones, sin ruta adicional", () => {
  const { paths, components: { schemas } } = JSON.parse(consultar(true)("/openapi.json"));
  for (const operacion of [paths[horario].get, paths[horario].put]) {
    assert.ok(operacion.parameters.some((p: { name: string, in: string }) => p.name === "recursoId" && p.in === "query"));
    assert.equal(operacion.responses[200].content["application/json"].schema.oneOf.length, 2);
  }
  const put = paths[horario].put;
  assert.equal(put.requestBody.content["application/json"].examples.herencia.value.dias, null);
  assert.ok(put.responses[201].headers.Location);
  assert.deepEqual(schemas.M04EdicionLimite.required,
    ["recursoId","revisionEsperada","revisionGeneralEsperada","vigenteDesde","dias"]);
  assert.equal(schemas.M04EdicionLimite.properties.dias.anyOf[0].minItems, 7);
  assert.equal(schemas.M04EdicionLimite.properties.dias.anyOf[1].type, "null");
  assert.ok(schemas.M04LimiteEditado.required.includes("cambioAplicado"));
});
