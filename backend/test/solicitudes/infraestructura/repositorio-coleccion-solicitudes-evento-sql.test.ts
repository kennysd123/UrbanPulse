import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { RepositorioColeccionSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
import type { SolicitudInicialEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
const dato = (id: string): SolicitudInicialEvento => ({ solicitudId: id, clienteId: "sintético", unidadId: "demo", modalidad: "salon", fechaEvento: { anio: 2026, mes: 12, dia: 20 }, cantidadPersonas: 2, serviciosSolicitados: ["música", "música"] });
test("SQLite: páginas, orden BINARY, datos, cero escrituras y reapertura", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-f5-")); const ruta = join(dir, "demo.db");
  let db = new DatabaseSync(ruta);
  try {
    let registro = new RepositorioSolicitudesEventoSql(db);
    let lectura = new RepositorioColeccionSolicitudesEventoSql(db);
    assert.deepEqual(await lectura.leerPagina({ limite: 1, desplazamiento: 0 }), { solicitudes: [], hayMas: false });
    const datos: SolicitudInicialEvento[] = [];
    for (const modalidad of ["salon", "recreo"] as const) for (let mascara = 0; mascara < 8; mascara++) {
      const d = { ...dato(`${modalidad}-${mascara}`), modalidad,
        ...(mascara & 1 ? { horaInicio: { hora: 23, minuto: 0 } } : {}),
        ...(mascara & 2 ? { horaFin: { hora: 1, minuto: 0 } } : {}),
        ...(mascara & 4 ? { fechaFin: { anio: 2026, mes: 12, dia: 21 } } : {}) };
      datos.push(d); await registro.guardarNueva(d);
    }
    for (const id of ["á", "Z", "a", " A", "a/b%?"]) { const d = dato(id); datos.push(d); await registro.guardarNueva(d); }
    const esperados = datos.sort((a, b) => Buffer.compare(Buffer.from(a.solicitudId), Buffer.from(b.solicitudId)));
    const antes = db.prepare("SELECT * FROM solicitudes_evento ORDER BY solicitud_id").all();
    const cambios = db.prepare("SELECT total_changes() n").get();
    assert.deepEqual((await lectura.leerPagina({ limite: 50, desplazamiento: 0 })).solicitudes, esperados);
    for (const limite of [1, datos.length - 1, datos.length]) {
      const p = await lectura.leerPagina({ limite, desplazamiento: 0 });
      assert.deepEqual(p.solicitudes, esperados.slice(0, limite)); assert.equal(p.hayMas, datos.length > limite);
    }
    assert.deepEqual(await lectura.leerPagina({ limite: 20, desplazamiento: 10000 }), { solicitudes: [], hayMas: false });
    assert.deepEqual(db.prepare("SELECT * FROM solicitudes_evento ORDER BY solicitud_id").all(), antes);
    assert.deepEqual(db.prepare("SELECT total_changes() n").get(), cambios);
    db.close(); db = new DatabaseSync(ruta); lectura = new RepositorioColeccionSolicitudesEventoSql(db);
    assert.deepEqual((await lectura.leerPagina({ limite: 50, desplazamiento: 0 })).solicitudes, esperados);
    db.prepare("UPDATE solicitudes_evento SET servicios_solicitados = ? WHERE solicitud_id = ?").run("{", " A");
    await assert.rejects(lectura.leerPagina({ limite: 20, desplazamiento: 0 }));
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
});
test("adaptador no crea esquema; errores SQLite y conexión ajena", async () => {
  const db = new DatabaseSync(":memory:"); const lectura = new RepositorioColeccionSolicitudesEventoSql(db);
  assert.equal(db.prepare("SELECT name FROM sqlite_master").all().length, 0);
  await assert.rejects(lectura.leerPagina({ limite: 1, desplazamiento: 0 }));
  db.close(); await assert.rejects(lectura.leerPagina({ limite: 1, desplazamiento: 0 }));
});
test("OFFSET puede repetir un elemento tras una inserción anterior: no hay instantánea", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const registro = new RepositorioSolicitudesEventoSql(db); const lectura = new RepositorioColeccionSolicitudesEventoSql(db);
    await registro.guardarNueva(dato("b"));
    assert.equal((await lectura.leerPagina({ limite: 1, desplazamiento: 0 })).hayMas, false);
    await registro.guardarNueva(dato("c"));
    const primera = await lectura.leerPagina({ limite: 1, desplazamiento: 0 });
    await registro.guardarNueva(dato("a"));
    const segunda = await lectura.leerPagina({ limite: 1, desplazamiento: 1 });
    assert.equal(primera.solicitudes[0].solicitudId, segunda.solicitudes[0].solicitudId);
  } finally { db.close(); }
});
