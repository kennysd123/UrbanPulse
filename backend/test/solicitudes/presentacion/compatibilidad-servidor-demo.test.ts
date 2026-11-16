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
import { ServidorSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-solicitudes-http.js";
test("diferencial HTTP histórico frente a servidor nuevo con SQLite real", async () => {
  const db = new DatabaseSync(":memory:"); const repo = new RepositorioSolicitudesEventoSql(db);
  const anterior = new ServidorSolicitudesHttp(repo, repo);
  const nuevo = new ServidorDemoSolicitudesHttp({ registro: repo, lecturaIndividual: repo, lecturaColeccion: { async leerPagina() { assert.fail("ruta histórica no usa colección"); } } });
  const a = await anterior.iniciar(); const b = await nuevo.iniciar();
  try {
    const base = "/api/v1/solicitudes-evento";
    for (const path of [base, base + "/ausente", base + "/%20", base + "/%GG", base + "/x?q=1", base + "/a/b", base + "/..", ruta + "/", "/ajena"]) {
      for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
        const x = await enviar(a.puerto, path, method); const y = await enviar(b.puerto, path, method);
        assert.equal(y.codigo, x.codigo, `${method} ${path}`); assert.equal(y.texto, x.texto);
        for (const h of ["allow", "content-type", "content-length", "cache-control", "location"]) assert.equal(y.headers[h], x.headers[h]);
      }
    }
    const dato = { solicitudId: " A/á%2F ", clienteId: "demo", unidadId: "demo", modalidad: "salon", fechaEvento: { anio: 2026, mes: 12, dia: 20 }, cantidadPersonas: 2, serviciosSolicitados: [] };
    const creado = await enviar(b.puerto, base, "POST", JSON.stringify(dato), { "Content-Type": "application/json" }); assert.equal(creado.codigo, 201);
    for (const puerto of [a.puerto, b.puerto]) {
      assert.deepEqual(JSON.parse((await enviar(puerto, creado.headers.location!)).texto), { estado: "encontrada", solicitud: dato });
      assert.equal((await enviar(puerto, base, "POST", JSON.stringify(dato), { "Content-Type": "application/json" })).codigo, 409);
      const coleccion = await enviar(puerto, base); assert.equal(coleccion.codigo, 405); assert.equal(coleccion.headers.allow, "POST");
    }
  } finally { await anterior.detener(); await nuevo.detener(); db.close(); }
});
