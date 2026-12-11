import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, "..");
const rolldownEntry = pathToFileURL(join(frontendDir, "node_modules", "rolldown", "dist", "index.mjs")).href;
const { rolldown } = await import(rolldownEntry);

const testsDir = join(frontendDir, "tests");
const ux02Tests = readdirSync(testsDir)
  .filter((name) => /^ux02-.*\.test\.ts$/.test(name))
  .sort();

if (ux02Tests.length === 0) {
  console.error("No ux02-*.test.ts files found in frontend/tests");
  process.exit(1);
}

const tmpOut = mkdtempSync(join(tmpdir(), "urbanpulse-ux02-test-"));
const outFiles = [];

try {
  for (const fileName of ux02Tests) {
    const outFile = join(tmpOut, fileName.replace(/\.ts$/, ".mjs"));
    const bundle = await rolldown({
      input: join(testsDir, fileName),
      // platform: "node" resuelve react-dom/server a su variante Node (sin MessageChannel persistente),
      // como en run-incremento-b-tests.mjs; necesario para los renders estáticos de UX02 R3.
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
    outFiles.push(outFile);
  }

  const res = spawnSync(process.execPath, ["--test", ...outFiles], { stdio: "inherit" });
  process.exitCode = res.status ?? 1;
} finally {
  rmSync(tmpOut, { recursive: true, force: true });
}
