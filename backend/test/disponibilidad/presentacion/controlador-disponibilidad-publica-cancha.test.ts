import assert from "node:assert/strict";
import { request } from "node:http";
import { test } from "node:test";
import { ControladorDisponibilidadPublicaCancha } from "../../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { abrirBaseDisponibilidadDemo, CANCHA_DEMO, FECHA_DEMO } from "../infraestructura/fixture-disponibilidad-publica.js";

const ruta = (id: string) => `/api/v1/demo/canchas/${id}/disponibilidad`;
const query = `?fecha=${FECHA_DEMO}`;

test("protege el contrato HTTP, neutraliza 404 y conserva extremos y límites sintéticos", async t => {
  const { inicial } = abrirBaseDisponibilidadDemo(t);
  inicial.exec(`
    INSERT INTO demo_recursos_establecimiento (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo) VALUES
      ('borrador-otra', 'demo-est-borrador-01', 'Box sintético', 'karaoke_box', 1),
      ('retirada-cancha', 'demo-est-retirado-01', 'Cancha sintética', 'gras_sintetico', 1);
  `);
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { throw new Error("No invocado"); } },
    disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(inicial)),
  });
  const { url } = await servidor.iniciar();
  t.after(() => servidor.detener());
  const enviar = (path: string, method = "GET", body?: string) => new Promise<{
    status: number | undefined; headers: Record<string, unknown>; body: string;
  }>((resolve, reject) => {
    const req = request(url, {
      path, method,
      headers: body !== undefined ? { "Content-Length": Buffer.byteLength(body) } : {},
    }, res => {
      res.setEncoding("utf8");
      let texto = "";
      res.on("data", trozo => { texto += trozo; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: texto }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
  const comprobarError = async (path: string, status: number, error: string, method?: string, body?: string) => {
    const res = await enviar(path, method, body);
    assert.equal(res.status, status, path);
    assert.equal(res.headers["cache-control"], "no-store");
    assert.equal(JSON.parse(res.body).error, error);
    if (status === 405) assert.equal(res.headers.allow, "GET");
    return res.body;
  };
  const valida = ruta(CANCHA_DEMO) + query;
  for (const sufijo of ["", "?fecha=2025-02-29", "?fecha=%", "?fecha=2028-02-29%0A",
    query + "&fecha=2028-03-01", query + "&filtro=x", "?x=2028-02-29"]) {
    await comprobarError(ruta(CANCHA_DEMO) + sufijo, 400, "parametros_invalidos");
  }
  for (const id of ["", "a/b", "%ZZ", ".", "%2e%2e"]) {
    await comprobarError(ruta(id) + query, 400, "ruta_invalida");
  }
  await comprobarError(ruta("a".repeat(65)) + query, 400, "identificador_invalido");
  await comprobarError(valida + "/#", 400, "peticion_invalida");
  await comprobarError(valida + "/", 400, "parametros_invalidos");
  await comprobarError(ruta(CANCHA_DEMO) + "/extra" + query, 400, "ruta_invalida");
  await comprobarError(valida, 400, "peticion_invalida", "GET", "{}");
  for (const metodo of ["POST", "PUT", "DELETE", "OPTIONS"]) {
    await comprobarError(valida, 405, "metodo_no_permitido", metodo);
  }
  const head = await enviar(valida, "HEAD");
  assert.equal(head.status, 405);
  assert.equal(head.headers.allow, "GET");
  assert.equal(head.body, "");

  const neutral = await comprobarError(ruta("inexistente") + query, 404, "cancha_no_encontrada");
  for (const id of ["demo-rec-cancha-01-c", "borrador-otra", "retirada-cancha"]) {
    assert.equal(await comprobarError(ruta(id) + query, 404, "cancha_no_encontrada"), neutral);
  }
  await comprobarError(ruta("demo-rec-karaoke-01-a") + query, 400, "modalidad_fuera_de_alcance");

  const cambios = inicial.prepare("SELECT total_changes() AS total").get()?.total;
  const respuesta = await enviar(valida);
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers["content-type"], "application/json; charset=utf-8");
  assert.equal(respuesta.headers["cache-control"], "no-store");
  assert.equal((await enviar(valida)).body, respuesta.body);
  assert.equal(inicial.prepare("SELECT total_changes() AS total").get()?.total, cambios);
  const dato = JSON.parse(respuesta.body);
  assert.equal(dato.estadoConfiguracion, "acreditada");
  assert.deepEqual(dato.bloques.map((b: { resultado: string }) => b.resultado), [
    "no-determinable", "impedido", "no-determinable",
  ]);
  assert.equal(dato.bloques[1].motivo, "uso-incompatible");
  assert.deepEqual(dato.bloques[2].fin, { fecha: { anio: 2028, mes: 3, dia: 1 }, hora: { hora: 1, minuto: 0 } });
  assert.equal(dato.garantiaReserva, false);
  assert.equal(dato.retencionCreada, false);
  assert.doesNotMatch(respuesta.body, /bloqueId|interno-|ref:|ev:|emisor|concesion|inventario|importe/);

  inicial.exec("UPDATE demo_coberturas_ocupacion_sinteticas_cancha SET miembros_inventario_json = '{}'");
  await comprobarError(valida, 503, "lectura_no_acreditada");
});
