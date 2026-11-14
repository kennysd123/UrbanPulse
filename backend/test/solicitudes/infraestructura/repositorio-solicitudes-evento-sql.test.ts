import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import type { SolicitudInicialEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
import {
  validarRutaSqlite,
  encontrarRaizRepositorio,
} from "../../../src/app-demo.js";

function solicitudBase(parcial: Partial<SolicitudInicialEvento> = {}): SolicitudInicialEvento {
  return {
    solicitudId: randomUUID(),
    clienteId: "cli-test-001",
    unidadId: "unidad-test-001",
    modalidad: "salon",
    fechaEvento: { anio: 2026, mes: 12, dia: 15 },
    cantidadPersonas: 50,
    serviciosSolicitados: ["sonido", "decoración"],
    ...parcial,
  };
}

describe("RepositorioSolicitudesEventoSql — pruebas con archivo temporal", () => {
  const rutaDb = join(tmpdir(), `urbanpulse-test-repo-${randomUUID()}.db`);
  let db: DatabaseSync;
  let repo: RepositorioSolicitudesEventoSql;

  before(() => {
    db = new DatabaseSync(rutaDb);
    repo = new RepositorioSolicitudesEventoSql(db);
  });

  after(() => {
    try { repo.cerrar(); } catch { /* ignore */ }
    if (existsSync(rutaDb)) unlinkSync(rutaDb);
  });

  it("inserta una solicitud completa con horarios parciales y la recupera", async () => {
    const sol = solicitudBase({
      horaInicio: { hora: 10, minuto: 30 },
    });
    const resultado = await repo.guardarNueva(sol);
    assert.equal(resultado, "guardada");

    const recuperada = repo.buscarPorId(sol.solicitudId);
    assert.ok(recuperada);
    assert.equal(recuperada.solicitudId, sol.solicitudId);
    assert.equal(recuperada.modalidad, "salon");
    assert.deepStrictEqual(recuperada.horaInicio, { hora: 10, minuto: 30 });
    assert.equal(recuperada.horaFin, undefined);
    assert.equal(recuperada.fechaFin, undefined);
  });

  it("inserta solicitud con período completo", async () => {
    const sol = solicitudBase({
      modalidad: "recreo",
      horaInicio: { hora: 9, minuto: 0 },
      horaFin: { hora: 17, minuto: 0 },
      fechaFin: { anio: 2026, mes: 12, dia: 16 },
    });
    const resultado = await repo.guardarNueva(sol);
    assert.equal(resultado, "guardada");

    const recuperada = repo.buscarPorId(sol.solicitudId);
    assert.ok(recuperada);
    assert.equal(recuperada.modalidad, "recreo");
    assert.deepStrictEqual(recuperada.horaInicio, { hora: 9, minuto: 0 });
    assert.deepStrictEqual(recuperada.horaFin, { hora: 17, minuto: 0 });
    assert.deepStrictEqual(recuperada.fechaFin, { anio: 2026, mes: 12, dia: 16 });
  });

  it("inserta solicitud sin horas y conserva NULL", async () => {
    const sol = solicitudBase();
    const resultado = await repo.guardarNueva(sol);
    assert.equal(resultado, "guardada");

    const recuperada = repo.buscarPorId(sol.solicitudId);
    assert.ok(recuperada);
    assert.equal(recuperada.horaInicio, undefined);
    assert.equal(recuperada.horaFin, undefined);
    assert.equal(recuperada.fechaFin, undefined);
  });

  it("rechaza id duplicado", async () => {
    const sol = solicitudBase();
    await repo.guardarNueva(sol);
    const dup = await repo.guardarNueva(sol);
    assert.equal(dup, "id-duplicado");
  });

  it("conserva serviciosSolicitados como JSON", async () => {
    const sol = solicitudBase({
      serviciosSolicitados: ["piscina", "zona-parrilla", "karaoke"],
    });
    await repo.guardarNueva(sol);
    const recuperada = repo.buscarPorId(sol.solicitudId);
    assert.ok(recuperada);
    assert.deepStrictEqual(
      [...recuperada.serviciosSolicitados],
      ["piscina", "zona-parrilla", "karaoke"],
    );
  });

  it("buscarPorId devuelve null para id inexistente", () => {
    const resultado = repo.buscarPorId("inexistente-" + randomUUID());
    assert.equal(resultado, null);
  });
});

describe("RepositorioSolicitudesEventoSql — persistencia tras cierre y reapertura", () => {
  const rutaDb = join(tmpdir(), `urbanpulse-test-persist-${randomUUID()}.db`);
  const solicitudFija = solicitudBase({
    solicitudId: "persist-test-" + randomUUID(),
    horaInicio: { hora: 14, minuto: 0 },
    horaFin: { hora: 18, minuto: 30 },
    serviciosSolicitados: ["buffet"],
  });

  after(() => {
    if (existsSync(rutaDb)) unlinkSync(rutaDb);
  });

  it("escribe con la primera conexión y cierra", async () => {
    const db1 = new DatabaseSync(rutaDb);
    const repo1 = new RepositorioSolicitudesEventoSql(db1);
    const resultado = await repo1.guardarNueva(solicitudFija);
    assert.equal(resultado, "guardada");
    repo1.cerrar();
  });

  it("abre una segunda conexión y lee el dato escrito anteriormente", () => {
    const db2 = new DatabaseSync(rutaDb);
    const repo2 = new RepositorioSolicitudesEventoSql(db2);
    const recuperada = repo2.buscarPorId(solicitudFija.solicitudId);
    assert.ok(recuperada, "La solicitud debería sobrevivir al reinicio de la conexión");
    assert.equal(recuperada.solicitudId, solicitudFija.solicitudId);
    assert.deepStrictEqual(recuperada.horaInicio, { hora: 14, minuto: 0 });
    assert.deepStrictEqual(recuperada.horaFin, { hora: 18, minuto: 30 });
    assert.deepStrictEqual([...recuperada.serviciosSolicitados], ["buffet"]);
    repo2.cerrar();
  });
});

describe("RepositorioSolicitudesEventoSql — error de almacenamiento", () => {
  it("propaga error cuando la DB está cerrada (no es UNIQUE)", async () => {
    const rutaDb = join(tmpdir(), `urbanpulse-test-error-${randomUUID()}.db`);
    const db = new DatabaseSync(rutaDb);
    const repo = new RepositorioSolicitudesEventoSql(db);
    repo.cerrar();
    try {
      await repo.guardarNueva(solicitudBase());
      assert.fail("Debería haber lanzado un error al guardar en DB cerrada");
    } catch (err) {
      assert.ok(err instanceof Error);
    } finally {
      if (existsSync(rutaDb)) unlinkSync(rutaDb);
    }
  });
});

describe("Validación de seguridad de URBANPULSE_SQLITE_PATH (app-demo)", () => {
  const raizRepo = encontrarRaizRepositorio();

  it("rechaza si la variable no está definida o está vacía", () => {
    assert.throws(
      () => validarRutaSqlite(undefined),
      /URBANPULSE_SQLITE_PATH es obligatoria/,
    );
    assert.throws(
      () => validarRutaSqlite("   "),
      /URBANPULSE_SQLITE_PATH es obligatoria/,
    );
  });

  it("rechaza rutas relativas", () => {
    assert.throws(
      () => validarRutaSqlite("./mi-base-local.db"),
      /debe ser una ruta absoluta/,
    );
  });

  it("rechaza ubicaciones dentro del repositorio UrbanPulse", () => {
    // Intento en la raíz del repositorio
    const rutaEnRaiz = join(raizRepo, "base-peligrosa.db");
    assert.throws(
      () => validarRutaSqlite(rutaEnRaiz),
      /debe residir fuera de TODO el repositorio UrbanPulse/,
    );

    // Intento en backend/
    const rutaEnBackend = join(raizRepo, "backend", "base-backend.db");
    assert.throws(
      () => validarRutaSqlite(rutaEnBackend),
      /debe residir fuera de TODO el repositorio UrbanPulse/,
    );

    // Intento en Doc/
    const rutaEnDoc = join(raizRepo, "Doc", "base-doc.db");
    assert.throws(
      () => validarRutaSqlite(rutaEnDoc),
      /debe residir fuera de TODO el repositorio UrbanPulse/,
    );
  });

  it("rechaza si el directorio padre no existe", () => {
    const rutaInexistente = join(
      tmpdir(),
      `directorio-inexistente-${randomUUID()}`,
      "base.db",
    );
    assert.throws(
      () => validarRutaSqlite(rutaInexistente),
      /El directorio padre para la base de datos no existe/,
    );
  });

  it("acepta una ruta absoluta válida fuera del repositorio", () => {
    const rutaValida = join(tmpdir(), `urbanpulse-valida-${randomUUID()}.db`);
    const resultado = validarRutaSqlite(rutaValida);
    assert.equal(resultado, rutaValida);
  });
});
