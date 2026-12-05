import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { unlinkSync, existsSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { SembradorDatosSinteticos } from "../../../src/establecimientos/infraestructura/sembrador-datos-sinteticos.js";

describe("SembradorDatosSinteticos — Infraestructura", () => {
  it("siembra exitosamente en un archivo nuevo aislado", () => {
    const ruta = join(tmpdir(), `urbanpulse-test-sembrador-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    if (existsSync(ruta)) unlinkSync(ruta);

    const sembrador = new SembradorDatosSinteticos();
    try {
      const res = sembrador.sembrarRutaNueva(ruta);
      assert.equal(res.registrosEstablecimientos, 6);
      assert.equal(res.registrosRecursos, 4);

      const db = new DatabaseSync(ruta);
      try {
        const ests = db.prepare("SELECT count(*) as cuenta FROM demo_establecimientos").get() as { cuenta: number };
        assert.equal(ests.cuenta, 6);

        const pubs = db.prepare("SELECT count(*) as cuenta FROM demo_establecimientos WHERE estado_publicacion = 'publicado'").get() as { cuenta: number };
        assert.equal(pubs.cuenta, 4);

        const recsActivos = db.prepare("SELECT count(*) as cuenta FROM demo_recursos_establecimiento WHERE activo = 1").get() as { cuenta: number };
        assert.equal(recsActivos.cuenta, 3);

        const recsInactivos = db.prepare("SELECT count(*) as cuenta FROM demo_recursos_establecimiento WHERE activo = 0").get() as { cuenta: number };
        assert.equal(recsInactivos.cuenta, 1);
      } finally {
        db.close();
      }
    } finally {
      if (existsSync(ruta)) unlinkSync(ruta);
    }
  });

  it("rechaza de forma estricta un archivo SQLite preexistente sin modificarlo", () => {
    const ruta = join(tmpdir(), `urbanpulse-test-preexistente-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    if (existsSync(ruta)) unlinkSync(ruta);

    // Crear archivo preexistente
    const dbInicial = new DatabaseSync(ruta);
    dbInicial.exec("CREATE TABLE preexistente (id INTEGER PRIMARY KEY);");
    dbInicial.close();

    const sembrador = new SembradorDatosSinteticos();
    try {
      assert.throws(() => {
        sembrador.sembrarRutaNueva(ruta);
      }, /El archivo de base de datos ya existe/i);

      // Comprobar que no fue alterado
      const dbComprobacion = new DatabaseSync(ruta);
      try {
        const tablas = dbComprobacion.prepare("SELECT count(*) as c FROM sqlite_master WHERE name='demo_establecimientos'").get() as { c: number };
        assert.equal(tablas.c, 0);
      } finally {
        dbComprobacion.close();
      }
    } finally {
      if (existsSync(ruta)) unlinkSync(ruta);
    }
  });

  it("rechaza la repetición de carga sobre el mismo archivo ya sembrado", () => {
    const ruta = join(tmpdir(), `urbanpulse-test-repetido-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    if (existsSync(ruta)) unlinkSync(ruta);

    const sembrador = new SembradorDatosSinteticos();
    try {
      // Primera siembra: éxito
      const res = sembrador.sembrarRutaNueva(ruta);
      assert.equal(res.registrosEstablecimientos, 6);

      // Segunda siembra consecutiva: debe ser rechazada inmediatamente
      assert.throws(() => {
        sembrador.sembrarRutaNueva(ruta);
      }, /El archivo de base de datos ya existe/i);
    } finally {
      if (existsSync(ruta)) unlinkSync(ruta);
    }
  });

  it("rechaza siembra cuando la ruta es un enlace simbólico existente", () => {
    const rutaDestino = join(tmpdir(), `urbanpulse-test-link-dest-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    const rutaEnlace = join(tmpdir(), `urbanpulse-test-link-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    if (existsSync(rutaDestino)) unlinkSync(rutaDestino);
    if (existsSync(rutaEnlace)) unlinkSync(rutaEnlace);

    let enlaceCreado = false;
    try {
      // Intentar crear archivo destino y symlink
      const dbTemp = new DatabaseSync(rutaDestino);
      dbTemp.close();
      try {
        symlinkSync(rutaDestino, rutaEnlace);
        enlaceCreado = true;
      } catch {
        // En Windows sin permisos de administrador o developer mode, symlinkSync arroja EPERM
      }

      if (enlaceCreado) {
        const sembrador = new SembradorDatosSinteticos();
        assert.throws(() => {
          sembrador.sembrarRutaNueva(rutaEnlace);
        }, /El archivo de base de datos ya existe/i);
      }
    } finally {
      if (enlaceCreado && existsSync(rutaEnlace)) {
        try { unlinkSync(rutaEnlace); } catch {}
      }
      if (existsSync(rutaDestino)) {
        try { unlinkSync(rutaDestino); } catch {}
      }
    }
  });

  it("ejecuta rollback y elimina el archivo parcial si ocurre un fallo durante la carga", () => {
    const ruta = join(tmpdir(), `urbanpulse-test-fallo-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    if (existsSync(ruta)) unlinkSync(ruta);

    class SembradorConFallo extends SembradorDatosSinteticos {
      // Sobrescribir para forzar un fallo a mitad de la inserción
      protected override insertarRecursos(): void {
        throw new Error("Fallo simulado durante la inserción de fixtures");
      }
    }

    const sembradorFallo = new SembradorConFallo();
    try {
      assert.throws(() => {
        sembradorFallo.sembrarRutaNueva(ruta);
      }, /Fallo simulado durante la inserción/);

      // El archivo no debe existir en disco porque la limpieza en catch/finally lo eliminó
      assert.equal(existsSync(ruta), false, "El archivo parcial debió ser eliminado tras el fallo");
    } finally {
      if (existsSync(ruta)) unlinkSync(ruta);
    }
  });

  it("no borra el archivo en limpieza si la ruta fue sustituida por otro archivo", () => {
    const ruta = join(tmpdir(), `urbanpulse-test-sustituido-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    const rutaOriginal = `${ruta}.original`;
    if (existsSync(ruta)) unlinkSync(ruta);

    class SembradorConSustitucion extends SembradorDatosSinteticos {
      protected override insertarEstablecimientos(db: DatabaseSync): void {
        // Conservar el original evita que el sistema recicle su inodo al crear el sustituto.
        db.close();
        renameSync(ruta, rutaOriginal);
        const dbSustituto = new DatabaseSync(ruta);
        dbSustituto.exec("CREATE TABLE sustituto (id INTEGER);");
        dbSustituto.close();
        throw new Error("Fallo para gatillar bloque de limpieza");
      }
    }

    const sembrador = new SembradorConSustitucion();
    try {
      assert.throws(() => {
        sembrador.sembrarRutaNueva(ruta);
      }, /Fallo para gatillar bloque de limpieza/);

      // La limpieza no debió borrar el archivo sustituto porque su identidad no coincide
      assert.equal(existsSync(ruta), true, "El archivo sustituto debe permanecer intacto");
    } finally {
      if (existsSync(ruta)) unlinkSync(ruta);
      if (existsSync(rutaOriginal)) unlinkSync(rutaOriginal);
    }
  });
});
