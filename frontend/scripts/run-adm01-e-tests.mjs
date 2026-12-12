import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, "..");
const rolldownEntry = pathToFileURL(join(frontendDir, "node_modules", "rolldown", "dist", "index.mjs")).href;
const { rolldown } = await import(rolldownEntry);

const recursosEstaticos = {
  name: "urbanpulse-recursos-estaticos-adm01e-pruebas",
  load(id) {
    const ruta = id.split("?")[0];
    if (/\.(svg|png|jpe?g|webp|gif|avif)$/i.test(ruta)) {
      const url = "/" + relative(frontendDir, ruta).split("\\").join("/");
      return { code: `export default ${JSON.stringify(url)};`, moduleType: "js", moduleSideEffects: false };
    }
    if (/\.css$/i.test(ruta)) {
      return { code: "", moduleType: "js", moduleSideEffects: false };
    }
    return null;
  },
};

const testsDir = join(frontendDir, "tests");
const adm01eTests = readdirSync(testsDir)
  .filter((name) => /^adm01-e-.*\.test\.ts$/.test(name))
  .sort();

if (adm01eTests.length === 0) {
  console.error("No adm01-e-*.test.ts files found in frontend/tests");
  process.exit(1);
}

const tmpOut = mkdtempSync(join(tmpdir(), "urbanpulse-adm01e-test-"));
const outFiles = [];

try {
  for (const fileName of adm01eTests) {
    const outFile = join(tmpOut, fileName.replace(/\.ts$/, ".mjs"));
    const bundle = await rolldown({
      input: join(testsDir, fileName),
      platform: "node",
      plugins: [recursosEstaticos],
      external: ["node:test", "node:assert/strict", "node:fs", "node:path", "node:url"],
      transform: {
        define: {
          "import.meta.env.VITE_API_BASE_URL": '"/api"',
          "import.meta.env.VITE_APP_PROFILE": '"https"',
          "process.env.NODE_ENV": '"test"',
          __URBANPULSE_PROFILE__: '"https"',
          __ADM01_E_FRONTEND_SRC_DIR__: JSON.stringify(join(frontendDir, "src")),
        },
      },
    });
    await bundle.write({ file: outFile, format: "esm", codeSplitting: false });
    await bundle.close();
    outFiles.push(outFile);
  }

  const res = spawnSync(process.execPath, ["--test", ...outFiles], {
    stdio: "inherit",
    timeout: 45_000,
  });
  if (res.error) {
    throw res.error;
  }
  if (res.signal) {
    throw new Error(`El runner ADM01-E terminó por señal ${res.signal}`);
  }
  process.exitCode = res.status ?? 1;
} finally {
  rmSync(tmpOut, { recursive: true, force: true });
}
