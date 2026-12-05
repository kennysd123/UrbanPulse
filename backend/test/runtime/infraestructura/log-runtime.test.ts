import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const moduloLogger = new URL("../../../src/runtime/infraestructura/log-runtime.js", import.meta.url);

test("emite únicamente los eventos del catálogo, con campos fijos y por el canal previsto", () => {
  const centinela = "TOKEN-PRUEBA /ruta/privada SQLITE-PRUEBA persona@example.invalid";
  const script = `
    import { logRuntime } from ${JSON.stringify(moduloLogger.href)};
    const centinela = ${JSON.stringify(centinela)};
    logRuntime("runtime_listening", new Error(centinela));
    logRuntime("startup_failed");
    logRuntime("shutdown_started");
    logRuntime("shutdown_completed");
    logRuntime("shutdown_failed");
    logRuntime("readiness_lost");
    logRuntime("readiness_restored");
    logRuntime("request_failed");
    logRuntime(centinela);
    logRuntime("constructor");
    logRuntime(new String("runtime_listening"));
    logRuntime({ toString() { throw new Error(centinela); } });
  `;
  const proceso = spawnSync(process.execPath, ["--input-type=module", "-"], {
    input: script, encoding: "utf8", timeout: 5000,
  });
  assert.ifError(proceso.error);
  assert.equal(proceso.status, 0);
  assert.ok(!proceso.stdout.includes(centinela));
  assert.ok(!proceso.stderr.includes(centinela));

  const verificarCanal = (texto: string) => {
    assert.ok(texto.endsWith("\n"));
    return texto.trimEnd().split("\n").map((linea) => {
      const registro = JSON.parse(linea);
      assert.deepEqual(Object.keys(registro).sort(), ["evento", "fecha", "nivel"]);
      assert.equal(new Date(registro.fecha).toISOString(), registro.fecha);
      return [registro.evento, registro.nivel];
    });
  };
  assert.deepEqual(verificarCanal(proceso.stdout), [
    ["runtime_listening", "info"],
    ["shutdown_started", "info"],
    ["shutdown_completed", "info"],
    ["readiness_restored", "info"],
  ]);
  assert.deepEqual(verificarCanal(proceso.stderr), [
    ["startup_failed", "error"],
    ["shutdown_failed", "error"],
    ["readiness_lost", "warn"],
    ["request_failed", "error"],
  ]);
});
