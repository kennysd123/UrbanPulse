import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { huellaEsquema } from "../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { abrirBaseHttps, enEscritura, MIGRACIONES_HTTPS_V7, MIGRACIONES_HTTPS_V8 } from "../src/piloto/infraestructura/base-https.js";
import { DISPARADORES_PREFERENCIAS_MP, INDICES_PREFERENCIAS_MP, TABLAS_PREFERENCIAS_MP } from "../src/pagos/infraestructura/migracion-preferencias.js";

const HUELLA_R2B = "3e0bb5df80c32553d246b73a1b2c72698eec354674faee0194b625a1643314f6";

test("SQLite v8 conserva una base v7 y coincide con la instalación limpia", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "urbanpulse-m08-migracion-"));
  const rutaAnterior = join(carpeta, "anterior.sqlite");
  const anterior = abrirBaseHttps(rutaAnterior, MIGRACIONES_HTTPS_V7);
  anterior.prepare("INSERT INTO usuarios_cuenta VALUES (?, ?, ?, ?)").run("cliente", "cliente@example.test", 1, 123);
  anterior.prepare("INSERT INTO usuarios_rol VALUES (?, ?)").run("cliente", "cliente");
  anterior.close();
  const rutaNueva = join(carpeta, "nueva.sqlite");
  const limpia = abrirBaseHttps(rutaNueva, MIGRACIONES_HTTPS_V8);
  const actualizada = abrirBaseHttps(rutaAnterior, MIGRACIONES_HTTPS_V8);
  try {
    for (const db of [limpia, actualizada]) {
      assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 8);
      assert.equal(huellaEsquema(db), HUELLA_R2B);
      assert.equal(db.prepare("SELECT huella_esquema FROM disponibilidad_instancia").get()?.huella_esquema, HUELLA_R2B);
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
      const existe = db.prepare("SELECT type FROM sqlite_schema WHERE name=?");
      for (const nombre of TABLAS_PREFERENCIAS_MP) assert.equal(existe.get(nombre)?.type, "table");
      for (const nombre of INDICES_PREFERENCIAS_MP) assert.equal(existe.get(nombre)?.type, "index");
      for (const nombre of DISPARADORES_PREFERENCIAS_MP) assert.equal(existe.get(nombre)?.type, "trigger");
      assert.throws(() => db.prepare("INSERT INTO usuarios_rol VALUES (?, ?)").run("sin-cuenta", "cliente"), /FOREIGN KEY/);
    }
    assert.equal(actualizada.prepare("SELECT correo FROM usuarios_cuenta WHERE id='cliente'").get()?.correo, "cliente@example.test");
    assert.equal(actualizada.prepare("SELECT rol FROM usuarios_rol WHERE cuenta_id='cliente'").get()?.rol, "cliente");
    const otra = new DatabaseSync(rutaAnterior, { timeout: 25 });
    try {
      enEscritura(actualizada, () => {
        assert.throws(() => enEscritura(otra, () => {}), /locked/i);
        assert.equal(otra.prepare("PRAGMA user_version").get()?.user_version, 8);
      });
      enEscritura(otra, () => assert.equal(otra.isTransaction, true));
    } finally {
      otra.close();
    }
  } finally {
    limpia.close();
    actualizada.close();
  }
});
