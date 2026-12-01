import assert from "node:assert/strict";
import { test } from "node:test";
import { componerRegistroPrivadoDemo } from "../../../src/app-demo-establecimientos.js";
import {
  ControladorDisponibilidadPublicaCancha, RUTA_DISPONIBILIDAD_CANCHA,
} from "../../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import type { operacionDisponibilidadCancha } from "../../../src/disponibilidad/presentacion/openapi-disponibilidad-publica-cancha.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { abrirBaseDisponibilidadDemo, CANCHA_DEMO } from "../infraestructura/fixture-disponibilidad-publica.js";

type Documento = {
  openapi: string;
  paths: Record<string, unknown>;
  components: { securitySchemes?: unknown };
};

test("Swagger y OpenAPI reflejan los ejemplos reales de la consulta y preservan RF08", async t => {
  const { inicial } = abrirBaseDisponibilidadDemo(t);
  const privada = componerRegistroPrivadoDemo(inicial);
  const repo = new RepositorioDisponibilidadPublicaCanchaSql(inicial);
  const abrir = async (disponibilidadCancha?: ControladorDisponibilidadPublicaCancha) => {
    const servidor = new ServidorDemoSolicitudesHttp({
      registro: { async guardarNueva() { throw new Error("No invocado"); } },
      conEstablecimientos: true, registroEstablecimiento: privada.controlador, disponibilidadCancha,
    });
    t.after(() => servidor.detener());
    return (await servidor.iniciar()).url;
  };
  const actual = await abrir(new ControladorDisponibilidadPublicaCancha({
    async leer(id, fecha) {
      if (id === "provocar-500") throw new Error("detalle interno");
      return repo.leer(id, fecha);
    },
  }));
  const anterior = await abrir();
  const swagger = await fetch(actual + "/docs");
  assert.equal(swagger.status, 200);
  assert.match(await swagger.text(), /swagger-ui/i);
  assert.match(await (await fetch(actual + "/docs/swagger-initializer.js")).text(), /\/openapi\.json/);
  const vigente = await (await fetch(actual + "/openapi.json")).json() as Documento;
  const sinDisponibilidad = await (await fetch(anterior + "/openapi.json")).json() as Documento;
  assert.equal(vigente.openapi, "3.0.3");
  assert.equal(sinDisponibilidad.paths[RUTA_DISPONIBILIDAD_CANCHA], undefined);
  const { [RUTA_DISPONIBILIDAD_CANCHA]: rutaNueva, ...resto } = vigente.paths;
  const operacion = rutaNueva as { get: typeof operacionDisponibilidadCancha };
  assert.deepEqual(resto, sinDisponibilidad.paths);
  assert.deepEqual(vigente.components.securitySchemes, sinDisponibilidad.components.securitySchemes);
  assert.deepEqual(Object.keys(operacion.get.responses), ["200", "400", "404", "405", "500", "503"]);
  assert.deepEqual(operacion.get.parameters.map((p: { name: string; required: boolean }) => [p.name, p.required]), [
    ["recursoId", true], ["fecha", true],
  ]);
  const lectura = (fecha: string, id = CANCHA_DEMO) => actual +
    RUTA_DISPONIBILIDAD_CANCHA.replace("{recursoId}", id) + "?fecha=" + fecha;
  const contrato200 = operacion.get.responses["200"];
  for (const fecha of ["2028-02-29", "2028-03-01", "2028-03-02"]) {
    const respuesta = await fetch(lectura(fecha));
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get("cache-control"), contrato200.headers["Cache-Control"].schema.enum[0]);
    const esperado = Object.values(contrato200.content["application/json"].examples)
      .map(ejemplo => (ejemplo as { value: { fecha: string } }).value)
      .find(valor => valor.fecha === fecha);
    assert.deepEqual(await respuesta.json(), esperado);
  }

  const compararError = async (url: string, status: number, error: string, method = "GET") => {
    const respuesta = await fetch(url, { method });
    const codigo = String(status) as "400" | "404" | "405" | "500" | "503";
    const contrato = operacion.get.responses[codigo];
    assert.equal(respuesta.status, status);
    assert.equal(respuesta.headers.get("cache-control"), contrato.headers["Cache-Control"].schema.enum[0]);
    assert.deepEqual(await respuesta.json(), contrato.content["application/json"].examples[error].value);
    if (status === 405) assert.equal(respuesta.headers.get("allow"), contrato.headers.Allow?.schema.enum[0]);
  };
  await compararError(lectura("2025-02-29"), 400, "parametros_invalidos");
  await compararError(lectura("2028-02-29", "no-existe"), 404, "cancha_no_encontrada");
  await compararError(lectura("2028-02-29"), 405, "metodo_no_permitido", "OPTIONS");
  await compararError(lectura("2028-02-29", "provocar-500"), 500, "error_fatal");
  inicial.exec("DROP TABLE demo_efectos_ocupacion_sinteticas_cancha");
  await compararError(lectura("2028-02-29"), 503, "lectura_no_acreditada");

  const credencial = privada.emitir("propietario");
  assert.equal(credencial.estado, "emitida");
  if (credencial.estado !== "emitida") return;
  try {
    const ruta = "/api/v1/propietario/establecimientos";
    for (const base of [actual, anterior]) {
      assert.equal((await fetch(base + ruta)).status, 401);
      assert.equal((await fetch(base + ruta, { headers: { Authorization: "Bearer " + credencial.credencial } })).status, 200);
    }
  } finally {
    privada.revocar(credencial.credencialId);
  }
});
