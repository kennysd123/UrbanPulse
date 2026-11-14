import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  unlinkSync,
  existsSync,
  writeFileSync,
  mkdtempSync,
  symlinkSync,
  rmSync,
  mkdirSync,
  statSync,
  realpathSync,
} from "node:fs";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { randomUUID } from "node:crypto";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import type { SolicitudInicialEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
import {
  validarRutaSqlite,
  encontrarRaizRepositorio,
  resolverRutaCanonica,
  resolverRutaCanonicaExistente,
  resolverRutaCanonicaSegura,
  rutaEstaDentroDeDirectorio,
  esDirectorioInsensibleAMayusculas,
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

  it("rechaza si el directorio padre es en realidad un archivo regular", () => {
    const tempFile = join(tmpdir(), `archivo-padre-${randomUUID()}.txt`);
    writeFileSync(tempFile, "no soy un directorio");
    try {
      const rutaInvalida = join(tempFile, "base.db");
      assert.throws(
        () => validarRutaSqlite(rutaInvalida),
        /La ruta padre de la base de datos no es un directorio/,
      );
    } finally {
      if (existsSync(tempFile)) unlinkSync(tempFile);
    }
  });

  it("respeta el casing observado del volumen sin inferirlo del sistema operativo", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-casing-"));
    const repo = join(tempDir, "Repo");
    const variante = join(tempDir, "rEPO");
    mkdirSync(repo);
    try {
      // Oráculo independiente: existencia e identidad de ambas grafías.
      const insensible = existsSync(variante) &&
        statSync(repo).ino === statSync(variante).ino &&
        statSync(repo).dev === statSync(variante).dev;
      assert.equal(esDirectorioInsensibleAMayusculas(repo), insensible);
      if (insensible) {
        assert.throws(() => validarRutaSqlite(join(variante, "nuevo.db"), repo), /fuera de TODO/);
      } else {
        mkdirSync(variante);
        assert.equal(rutaEstaDentroDeDirectorio(variante, repo), false);
        assert.equal(validarRutaSqlite(join(variante, "nuevo.db"), repo), join(variante, "nuevo.db"));
      }
      assert.throws(() => validarRutaSqlite(join(repo, "nuevo.db"), repo), /fuera de TODO/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("resolverRutaCanonicaExistente falla de forma explicita (fail-closed) ante rutas inexistentes o inaccesibles", () => {
    const rutaInexistente = join(tmpdir(), `inexistente-${randomUUID()}.db`);
    assert.throws(
      () => resolverRutaCanonicaExistente(rutaInexistente),
      { code: "ENOENT" },
    );
  });

  it("resolverRutaCanonicaSegura preserva archivos nuevos sobre directorios existentes", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-segura-"));
    try {
      const archivoNuevo = join(tempDir, "nuevo.db");
      const resuelta = resolverRutaCanonicaSegura(archivoNuevo);
      const tempDirCanonica = resolverRutaCanonicaExistente(tempDir);
      assert.equal(resuelta, join(tempDirCanonica, "nuevo.db"));
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("rechaza si no se puede verificar la raiz del repositorio", () => {
    const raizInvalida = join(
      tmpdir(),
      `raiz-inexistente-${randomUUID()}`,
      `sub-${randomUUID()}`,
    );
    const rutaValida = join(tmpdir(), "valida.db");
    assert.throws(
      () => validarRutaSqlite(rutaValida, raizInvalida),
      /No se pudo verificar la raiz del repositorio/,
    );
  });

  it("comprueba pertenencia canónica con rutaEstaDentroDeDirectorio", () => {
    assert.equal(rutaEstaDentroDeDirectorio(raizRepo, raizRepo), true);
    assert.equal(
      rutaEstaDentroDeDirectorio(join(raizRepo, "backend"), raizRepo),
      true,
    );
    assert.equal(
      rutaEstaDentroDeDirectorio(join(tmpdir(), "otra-cosa"), raizRepo),
      false,
    );
  });

  it("enlace simbólico válido hacia dentro del repositorio es rechazado (SEC-02)", (t) => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-sym-test-"));
    const linkPath = join(tempDir, "link-al-repo.db");
    const targetDentroRepo = join(raizRepo, "backend", "package.json");
    try {
      symlinkSync(targetDentroRepo, linkPath);
    } catch (err) {
      if (process.platform !== "win32" || !["EPERM", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "")) throw err;
      // En Windows sin Developer Mode ni elevación administrativa, symlinkSync arroja EPERM
      t.skip("Privilegios del sistema operativo insuficientes para crear enlaces simbólicos en este entorno (requiere SeCreateSymbolicLinkPrivilege o Developer Mode)");
      rmSync(tempDir, { recursive: true, force: true });
      return;
    }

    try {
      assert.throws(
        () => validarRutaSqlite(linkPath),
        /se resuelve mediante enlace simbolico dentro del repositorio/,
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("enlace simbólico roto es rechazado de forma explícita fail-closed (SEC-02)", (t) => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-sym-roto-"));
    const linkPath = join(tempDir, "link-roto.db");
    const targetInexistente = join(tmpdir(), `inexistente-${randomUUID()}.db`);
    try {
      symlinkSync(targetInexistente, linkPath);
    } catch (err) {
      if (process.platform !== "win32" || !["EPERM", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "")) throw err;
      t.skip("Privilegios del sistema operativo insuficientes para crear enlaces simbólicos en este entorno (requiere SeCreateSymbolicLinkPrivilege o Developer Mode)");
      rmSync(tempDir, { recursive: true, force: true });
      return;
    }

    try {
      assert.throws(
        () => validarRutaSqlite(linkPath),
        { code: "ENOENT" },
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("enlace simbólico válido hacia fuera del repositorio es aceptado si cumple restricciones (SEC-02)", (t) => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-sym-fuera-"));
    const linkPath = join(tempDir, "link-fuera.db");
    const targetFueraRepo = join(tempDir, "archivo-real-fuera.db");
    writeFileSync(targetFueraRepo, "dummy db content");

    try {
      symlinkSync(targetFueraRepo, linkPath);
    } catch (err) {
      if (process.platform !== "win32" || !["EPERM", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "")) throw err;
      t.skip("Privilegios del sistema operativo insuficientes para crear enlaces simbólicos en este entorno (requiere SeCreateSymbolicLinkPrivilege o Developer Mode)");
      rmSync(tempDir, { recursive: true, force: true });
      return;
    }

    try {
      const res = validarRutaSqlite(linkPath);
      assert.equal(res, linkPath);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("encuentra el marcador .git más cercano sin depender de los ascendentes de tmpdir", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-git-"));
    try {
      writeFileSync(join(tempDir, ".git"), "gitdir: marcador-de-prueba");
      const hijo = join(tempDir, "hijo");
      mkdirSync(hijo);
      assert.equal(encontrarRaizRepositorio(hijo), resolverRutaCanonicaExistente(tempDir));
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  for (const code of ["EPERM", "EACCES", "EIO"]) {
    it(`no oculta ${code} al resolver un ancestro de un archivo nuevo`, (t) => {
      const tempDir = mkdtempSync(join(tmpdir(), "up-error-"));
      const native = realpathSync.native;
      const causa = Object.assign(new Error("fallo inyectado sin texto de permisos"), { code });
      t.mock.method(realpathSync, "native", ((ruta: string) => {
        if (ruta === tempDir) throw causa;
        return native(ruta);
      }) as typeof realpathSync.native);
      try {
        assert.throws(() => resolverRutaCanonica(join(tempDir, "ausente", "nuevo.db")), { code, cause: causa });
        assert.throws(() => validarRutaSqlite(join(tempDir, "nuevo.db")), { code });
      } finally {
        t.mock.restoreAll();
        rmSync(tempDir, { recursive: true, force: true });
      }
    });

    it(`rechaza ${code} al resolver un enlace (inyección de fallo de filesystem)`, (t) => {
      const tempDir = mkdtempSync(join(tmpdir(), "up-link-error-"));
      const ruta = join(tempDir, "enlace.db");
      const lstat = fs.lstatSync;
      const native = realpathSync.native;
      const causa = Object.assign(new Error("fallo inyectado"), { code });
      t.mock.method(fs, "lstatSync", ((entrada: string) => {
        if (entrada === ruta) return { isSymbolicLink: () => true };
        return lstat(entrada);
      }) as typeof fs.lstatSync);
      syncBuiltinESMExports();
      t.mock.method(realpathSync, "native", ((entrada: string) => {
        if (entrada === ruta) throw causa;
        return native(entrada);
      }) as typeof realpathSync.native);
      try {
        assert.throws(() => resolverRutaCanonica(ruta), { code, cause: causa });
        assert.throws(() => validarRutaSqlite(ruta), { code });
      } finally {
        t.mock.restoreAll();
        syncBuiltinESMExports();
        rmSync(tempDir, { recursive: true, force: true });
      }
    });
  }

  for (const code of ["EPERM", "EACCES"]) {
    it(`no interpreta lstat ${code} como archivo inexistente`, (t) => {
      const ruta = join(tmpdir(), `up-lstat-${randomUUID()}.db`);
      const original = fs.lstatSync;
      t.mock.method(fs, "lstatSync", ((entrada: string) => {
        if (entrada === ruta) throw Object.assign(new Error("fallo inyectado"), { code });
        return original(entrada);
      }) as typeof fs.lstatSync);
      syncBuiltinESMExports();
      try {
        assert.throws(() => resolverRutaCanonica(ruta), { code });
        assert.throws(() => validarRutaSqlite(ruta), { code });
      } finally {
        t.mock.restoreAll();
        syncBuiltinESMExports();
      }
    });
  }

  it("rechaza ENOENT de realpath sobre una entrada existente", (t) => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-existing-"));
    const ruta = join(tempDir, "existente.db");
    writeFileSync(ruta, "");
    const native = realpathSync.native;
    t.mock.method(realpathSync, "native", ((entrada: string) => {
      if (entrada === ruta) throw Object.assign(new Error("fallo inyectado"), { code: "ENOENT" });
      return native(entrada);
    }) as typeof realpathSync.native);
    try {
      assert.throws(() => resolverRutaCanonica(ruta), { code: "ENOENT" });
      assert.throws(() => validarRutaSqlite(ruta), { code: "ENOENT" });
    } finally {
      t.mock.restoreAll();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("rechaza enlaces rotos usados como ancestros sin reconstruirlos", (t) => {
    const tempDir = mkdtempSync(join(tmpdir(), "up-ancestor-"));
    const enlace = join(tempDir, "roto");
    try {
      try {
        symlinkSync(join(tempDir, "ausente"), enlace, "dir");
      } catch (err) {
        if (process.platform !== "win32" || !["EPERM", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "")) throw err;
        t.skip("Windows no permite crear enlaces simbólicos en este entorno");
        return;
      }
      assert.throws(() => resolverRutaCanonica(enlace), { code: "ENOENT" });
      assert.throws(() => resolverRutaCanonica(join(enlace, "nuevo.db")), { code: "ENOENT" });
      assert.throws(() => validarRutaSqlite(join(enlace, "nuevo.db")));
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("acepta una ruta absoluta válida fuera del repositorio", () => {
    const rutaValida = join(tmpdir(), `urbanpulse-valida-${randomUUID()}.db`);
    const resultado = validarRutaSqlite(rutaValida);
    assert.equal(resultado, rutaValida);
  });
});
