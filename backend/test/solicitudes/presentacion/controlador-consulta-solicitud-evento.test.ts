import assert from "node:assert/strict";
import { test } from "node:test";
import { request, type IncomingHttpHeaders } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ServidorSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-solicitudes-http.js";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import type { PuertoLecturaSolicitudEvento } from "../../../src/solicitudes/aplicacion/consultar-solicitud-evento.js";

const base = "/api/v1/solicitudes-evento";
type Respuesta = { codigo: number; headers: IncomingHttpHeaders; texto: string; json: any };
function enviar(puerto: number, path: string, method = "GET", body?: string,
  headers: Record<string, string> = {}): Promise<Respuesta> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: puerto, path, method, headers, agent: false }, res => {
      const partes: Buffer[] = [];
      res.on("data", parte => partes.push(Buffer.from(parte)));
      res.on("end", () => {
        const texto = Buffer.concat(partes).toString("utf8");
        resolve({ codigo: res.statusCode!, headers: res.headers, texto, json: texto ? JSON.parse(texto) : null });
      });
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(3000, () => req.destroy(Error("petición colgada")));
    req.end(body);
  });
}
function cabeceras(r: Respuesta): void {
  assert.equal(r.headers["content-type"], "application/json; charset=utf-8");
  assert.equal(Number(r.headers["content-length"]), Buffer.byteLength(r.texto));
  assert.equal(r.headers["cache-control"], "no-store");
  for (const nombre of ["location", "etag", "set-cookie", "retry-after"]) assert.equal(r.headers[nombre], undefined);
}
async function conServidor(lectura: PuertoLecturaSolicitudEvento | undefined,
  comprobar: (puerto: number) => Promise<void>): Promise<void> {
  const servidor = new ServidorSolicitudesHttp({ async guardarNueva() { assert.fail("GET no escribe"); } }, lectura);
  const info = await servidor.iniciar();
  assert.equal(info.host, "127.0.0.1");
  try { await comprobar(info.puerto); } finally { await servidor.detener(); }
}

test("F4-06/07/08/15: rutas originales, precedencia y rechazo sin consultas", async () => {
  await conServidor({ buscarPorId() { assert.fail("no debe consultar"); } }, async puerto => {
    for (const sufijo of ["", "a/b", "a/", "a\\b", "%", "%GG", "%C3%28", ".", "..", "%2e", "%2E%2e", "a#b", "%?q=1"]) {
      const r = await enviar(puerto, `${base}/${sufijo}`);
      assert.equal(r.codigo, 400, sufijo); cabeceras(r);
      assert.deepEqual(r.json, { error: "ruta_invalida", mensaje: "La ruta debe contener un único identificador correctamente codificado." });
    }
    for (const path of [`${base}/x?`, `${base}/x?q=1`, `${base}/%20?q=1`]) {
      const r = await enviar(puerto, path);
      assert.equal(r.codigo, 400); assert.equal(r.json.error, "peticion_invalida"); cabeceras(r);
    }
    const vacio = await enviar(puerto, `${base}/%20%20`);
    assert.deepEqual(vacio.json, { error: "identificador_invalido", mensaje: "El identificador de solicitud no puede estar vacío ni contener solo espacios." });
    const cuerpos: Record<string, string>[] = [{ "Content-Length": "99" }, { "Transfer-Encoding": "chunked" }];
    for (const headers of cuerpos) {
      // Se declara cuerpo sin enviarlo completo: la respuesta no debe esperar.
      const r = await enviar(puerto, `${base}/x`, "GET", undefined, headers);
      assert.equal(r.codigo, 400); assert.equal(r.headers.connection, "close");
      assert.deepEqual(r.json, { error: "peticion_invalida", mensaje: "La consulta por identificador no admite parámetros de consulta ni cuerpo." });
    }
    const absoluta = await enviar(puerto, `http://127.0.0.1:${puerto}${base}/x`);
    assert.equal(absoluta.codigo, 400); assert.equal(absoluta.json.error, "ruta_invalida");
    assert.equal(new URL(`${base}/..`, "http://localhost").pathname, "/api/v1/");
  });
});

test("F4-02/06/07: decodificación única, ausencia y Content-Length cero", async () => {
  const vistos: string[] = [];
  await conServidor({ buscarPorId(id) { vistos.push(id); return null; } }, async puerto => {
    for (const id of [" ID ", "Á", "a/b", "a\\b", "a%2Fb", "a+b", "a?b#c"]) {
      const r = await enviar(puerto, `${base}/${encodeURIComponent(id)}`, "GET", undefined, { "Content-Length": "0" });
      assert.equal(r.codigo, 404); cabeceras(r); assert.equal(vistos.at(-1), id);
      assert.deepEqual(r.json, { error: "solicitud_no_encontrada", mensaje: "No existe una solicitud con el identificador indicado." });
    }
    assert.equal(vistos.length, 7);
  });
});

test("F4-03/07/13: excepción y rechazo no se convierten en ausencia", async () => {
  for (const buscarPorId of [() => { throw Error("SQL secreto"); }, async () => { throw Error("SQL secreto"); }]) {
    await conServidor({ buscarPorId }, async puerto => {
      const r = await enviar(puerto, `${base}/x`); cabeceras(r);
      assert.equal(r.codigo, 503);
      assert.deepEqual(r.json, { error: "lectura_no_acreditada", mensaje: "No se pudo completar la lectura de la solicitud en el almacenamiento local." });
    });
  }
});

test("F4-08/11: colección, otros métodos y constructor anterior", async () => {
  for (const lectura of [undefined, { buscarPorId() { assert.fail("ruta no habilitada"); } }]) {
    await conServidor(lectura, async puerto => {
      const coleccion = await enviar(puerto, base);
      assert.equal(coleccion.codigo, 405); assert.equal(coleccion.headers.allow, "POST");
      for (const method of ["POST", "PUT", "DELETE", "HEAD", "OPTIONS"]) {
        assert.equal((await enviar(puerto, `${base}/x`, method)).codigo, 404);
      }
      assert.equal((await enviar(puerto, "/ajena")).codigo, 404);
      if (!lectura) assert.equal((await enviar(puerto, `${base}/x`)).codigo, 404);
    });
  }
});

test("F4-04/05/09/10/12/13/14: POST → Location → GET, sin escrituras y reapertura", async () => {
  const directorio = mkdtempSync(join(tmpdir(), "urbanpulse-f4-"));
  const archivo = join(directorio, "solicitudes.db");
  let db = new DatabaseSync(archivo);
  let repo = new RepositorioSolicitudesEventoSql(db);
  let servidor = new ServidorSolicitudesHttp(repo, repo);
  const datosGuardados: any[] = [];
  try {
    let info = await servidor.iniciar();
    assert.equal(info.host, "127.0.0.1");
    for (const modalidad of ["salon", "recreo"]) {
      for (let mascara = 0; mascara < 8; mascara++) {
        const dato = {
          solicitudId: ` ${modalidad}/${mascara}%2F+á?# `, clienteId: "cliente-demo", unidadId: "unidad-demo", modalidad,
          fechaEvento: { anio: 2026, mes: 12, dia: 20 }, cantidadPersonas: 40,
          serviciosSolicitados: mascara ? ["decoración", "sonido", "sonido"] : [],
          ...(mascara & 1 ? { horaInicio: { hora: 23, minuto: 0 } } : {}),
          ...(mascara & 2 ? { horaFin: { hora: 1, minuto: 0 } } : {}),
          ...(mascara & 4 ? { fechaFin: { anio: 2026, mes: 12, dia: 21 } } : {}),
        };
        const creado = await enviar(info.puerto, base, "POST", JSON.stringify(dato), { "Content-Type": "application/json" });
        assert.equal(creado.codigo, 201); assert.deepEqual(creado.json, { estado: "registrada", solicitud: dato });
        assert.equal(creado.headers["cache-control"], undefined);
        const antes = db.prepare("SELECT * FROM solicitudes_evento ORDER BY solicitud_id").all();
        const cambios = db.prepare("SELECT total_changes() AS cantidad").get();
        const r = await enviar(info.puerto, creado.headers.location!);
        assert.equal(r.codigo, 200); cabeceras(r);
        assert.deepEqual(r.json, { estado: "encontrada", solicitud: dato });
        assert.deepEqual(db.prepare("SELECT * FROM solicitudes_evento ORDER BY solicitud_id").all(), antes);
        assert.deepEqual(db.prepare("SELECT total_changes() AS cantidad").get(), cambios);
        datosGuardados.push(dato);
      }
    }
    const duplicado = await enviar(info.puerto, base, "POST", JSON.stringify(datosGuardados[0]), { "Content-Type": "application/json" });
    assert.equal(duplicado.codigo, 409);
    await servidor.detener(); repo.cerrar();
    db = new DatabaseSync(archivo); repo = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorSolicitudesHttp(repo, repo); info = await servidor.iniciar();
    for (const dato of datosGuardados) {
      const r = await enviar(info.puerto, `${base}/${encodeURIComponent(dato.solicitudId)}`);
      assert.equal(r.codigo, 200); assert.deepEqual(r.json.solicitud, dato);
    }
    repo.cerrar();
    assert.equal((await enviar(info.puerto, `${base}/x`)).codigo, 503);
  } finally {
    await servidor.detener();
    try { repo.cerrar(); } catch { /* La prueba también cierra antes de consultar. */ }
    rmSync(directorio, { recursive: true, force: true });
  }
});
