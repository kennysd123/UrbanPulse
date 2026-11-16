import assert from "node:assert/strict";
import { test } from "node:test";
import { request } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { RepositorioColeccionSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
function enviar(puerto: number, path: string, method = "GET", body?: string, headers: Record<string, string> = {}): Promise<{ codigo: number; headers: import("node:http").IncomingHttpHeaders; texto: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: puerto, path, method, headers, agent: false }, res => {
      const partes: Buffer[] = [];
      res.on("data", p => partes.push(Buffer.from(p)));
      res.on("end", () => resolve({ codigo: res.statusCode!, headers: res.headers, texto: Buffer.concat(partes).toString("utf8") }));
      res.on("error", reject);
    });
    req.on("error", reject); req.setTimeout(3000, () => req.destroy(Error("petición bloqueada"))); req.end(body);
  });
}
const ruta = "/api/v1/demo/solicitudes-evento";
test("HTTP: contratos, parámetros, cuerpos, métodos y fallos", async () => {
  let llamadas = 0; let falla = false; let serializacion = false;
  const servidor = new ServidorDemoSolicitudesHttp({ registro: { async guardarNueva() { assert.fail(); } }, lecturaIndividual: { buscarPorId() { assert.fail(); } }, lecturaColeccion: {
    async leerPagina() { llamadas++; if (falla) throw Error("SQL privado"); return { solicitudes: serializacion ? [1n as any] : [], hayMas: false }; }
  } });
  const info = await servidor.iniciar(); assert.equal(info.host, "127.0.0.1");
  try {
    for (const query of ["", "?", "?limite=1&desplazamiento=10000", "?limite=50"]) {
      const r = await enviar(info.puerto, ruta + query); assert.equal(r.codigo, 200);
      assert.equal(r.headers["cache-control"], "no-store");
      assert.equal(r.headers["content-type"], "application/json; charset=utf-8");
      assert.equal(Number(r.headers["content-length"]), Buffer.byteLength(r.texto));
    }
    const antes = llamadas;
    for (const query of ["?x=1", "?limite=", "?limite=1&limite=2", "?limite=01", "?limite=+1", "?limite=%31", "?limite=1.0", "?limite=1e1", "?limite=0", "?limite=51", "?desplazamiento=-1", "?desplazamiento=10001", "?limite=99999999999999999999999999", "?limite=1&", "?limite=1&&desplazamiento=0"]) {
      const r = await enviar(info.puerto, ruta + query); assert.equal(r.codigo, 400, query);
      assert.deepEqual(JSON.parse(r.texto), { error: "parametros_invalidos", mensaje: "Solo se admiten limite entre 1 y 50 y desplazamiento entre 0 y 10000, sin repeticiones." });
    }
    for (const path of [ruta + "#x", `http://127.0.0.1:${info.puerto}${ruta}`]) {
      const r = await enviar(info.puerto, path); assert.equal(r.codigo, 400); assert.equal(JSON.parse(r.texto).error, "peticion_invalida");
    }
    for (const headers of [{ "Content-Length": "99" }, { "Transfer-Encoding": "chunked" }] as Record<string, string>[]) {
      const r = await enviar(info.puerto, ruta, "GET", undefined, headers); assert.equal(r.codigo, 400); assert.equal(r.headers.connection, "close");
    }
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "HEAD"]) {
      const r = await enviar(info.puerto, ruta, method); assert.equal(r.codigo, 405); assert.equal(r.headers.allow, "GET");
      assert.equal(r.headers["cache-control"], "no-store");
      if (method === "HEAD") { assert.equal(r.texto, ""); assert.ok(Number(r.headers["content-length"]) > 0); }
    }
    assert.equal(llamadas, antes);
    assert.equal((await enviar(info.puerto, ruta, "GET", undefined, { "Content-Length": "0" })).codigo, 200);
    falla = true; const error = await enviar(info.puerto, ruta); assert.equal(error.codigo, 503);
    assert.deepEqual(JSON.parse(error.texto), { error: "lectura_no_acreditada", mensaje: "No se pudo completar la lectura de la colección en el almacenamiento local." });
    falla = false; serializacion = true; const inesperado = await enviar(info.puerto, ruta); assert.equal(inesperado.codigo, 500);
    assert.deepEqual(JSON.parse(inesperado.texto), { error: "error_interno", mensaje: "Ocurrió un error inesperado al procesar la consulta de colección." });
  } finally { await servidor.detener(); }
});
test("integración HTTP y SQLite: POST, colección sin escrituras y GET individual", async () => {
  const db = new DatabaseSync(":memory:"); const repo = new RepositorioSolicitudesEventoSql(db);
  const servidor = new ServidorDemoSolicitudesHttp({ registro: repo, lecturaIndividual: repo, lecturaColeccion: new RepositorioColeccionSolicitudesEventoSql(db) });
  const info = await servidor.iniciar();
  try {
    const dato = { solicitudId: "á/1", clienteId: "demo", unidadId: "demo", modalidad: "recreo", fechaEvento: { anio: 2026, mes: 12, dia: 20 }, cantidadPersonas: 1, serviciosSolicitados: ["música", "música"] };
    const post = await enviar(info.puerto, "/api/v1/solicitudes-evento", "POST", JSON.stringify(dato), { "Content-Type": "application/json" }); assert.equal(post.codigo, 201);
    const antes = db.prepare("SELECT total_changes() n").get();
    const pagina = JSON.parse((await enviar(info.puerto, ruta + "?limite=1")).texto);
    assert.deepEqual(pagina, { estado: "consultada", solicitudes: [dato], navegacion: { limite: 1, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false } });
    assert.deepEqual(JSON.parse((await enviar(info.puerto, post.headers.location!)).texto).solicitud, dato);
    assert.deepEqual(db.prepare("SELECT total_changes() n").get(), antes);
    db.close(); assert.equal((await enviar(info.puerto, ruta)).codigo, 503);
  } finally { await servidor.detener(); try { db.close(); } catch {} }
});
