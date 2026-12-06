import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, "..");
const rolldownEntry = pathToFileURL(join(frontendDir, "node_modules", "rolldown", "dist", "index.mjs")).href;
const { rolldown } = await import(rolldownEntry);

const tmpOut = mkdtempSync(join(tmpdir(), "urbanpulse-inc-b-test-"));
const outFile = join(tmpOut, "incremento-b-unit-contract.test.mjs");

try {
  // platform: "node" resuelve la condición "node" de react-dom/server (server.node.js)
  // sin empaquetar la variante browser (MessageChannel persistente).
  const bundle = await rolldown({
    input: join(frontendDir, "tests", "incremento-b-unit-contract.test.ts"),
    platform: "node",
    external: ["node:test", "node:assert/strict"],
    transform: {
      define: {
        "import.meta.env.VITE_API_BASE_URL": '"/api"',
        "process.env.NODE_ENV": '"test"',
      },
    },
  });
  await bundle.write({ file: outFile, format: "esm" });
  await bundle.close();

  const res = spawnSync(process.execPath, ["--test", outFile], {
    stdio: "inherit",
    timeout: 30_000,
  });
  if (res.error) {
    throw res.error;
  }
  if (res.signal) {
    throw new Error(`El runner terminó por señal ${res.signal}`);
  }
  process.exitCode = res.status ?? 1;
} finally {
  rmSync(tmpOut, { recursive: true, force: true });
}
