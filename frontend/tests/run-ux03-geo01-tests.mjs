import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const testsDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testsDir, "..");
const rolldownEntry = pathToFileURL(
  join(frontendDir, "node_modules", "rolldown", "dist", "index.mjs"),
).href;
const { rolldown } = await import(rolldownEntry);

const recursosEstaticos = {
  name: "urbanpulse-recursos-estaticos-ux03-geo01-pruebas",
  load(id) {
    const ruta = id.split("?")[0];
    if (/\.(svg|png|jpe?g|webp|gif|avif)$/i.test(ruta)) {
      const url = "/" + relative(frontendDir, ruta).split("\\").join("/");
      return {
        code: `export default ${JSON.stringify(url)};`,
        moduleType: "js",
        moduleSideEffects: false,
      };
    }
    if (/\.css$/i.test(ruta)) {
      return { code: "", moduleType: "js", moduleSideEffects: false };
    }
    return null;
  },
};

const ux03Tests = readdirSync(testsDir)
  .filter((name) => /^ux03-geo01-.*\.test\.ts$/.test(name))
  .sort();

if (ux03Tests.length === 0) {
  console.error("No ux03-geo01-*.test.ts files found in frontend/tests");
  process.exit(1);
}

const tmpOut = mkdtempSync(join(tmpdir(), "urbanpulse-ux03-geo01-test-"));
const outFiles = [];

try {
  for (const fileName of ux03Tests) {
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
          "import.meta.env.VITE_MAPAS_MODO": '"deshabilitado"',
          "import.meta.env.VITE_MAPAS_CAPTURA_HABILITADA": '"false"',
          "import.meta.env.VITE_GEOAPIFY_API_KEY": '""',
          "import.meta.env.MODE": '"test"',
          "import.meta.env.PROD": "false",
          "import.meta.env": JSON.stringify({
            VITE_API_BASE_URL: "/api",
            VITE_APP_PROFILE: "https",
            VITE_MAPAS_MODO: "deshabilitado",
            VITE_MAPAS_CAPTURA_HABILITADA: "false",
            VITE_GEOAPIFY_API_KEY: "",
            MODE: "test",
            PROD: false,
          }),
          "process.env.NODE_ENV": '"test"',
          __URBANPULSE_PROFILE__: '"https"',
          __UX03_FRONTEND_SRC_DIR__: JSON.stringify(join(frontendDir, "src")),
        },
      },
    });
    await bundle.write({ file: outFile, format: "esm", codeSplitting: false });
    await bundle.close();
    outFiles.push(outFile);
  }

  const res = spawnSync(process.execPath, ["--test", ...outFiles], {
    stdio: "inherit",
    timeout: 60_000,
  });
  if (res.error) {
    throw res.error;
  }
  if (res.signal) {
    throw new Error(`El runner UX03-GEO01 terminó por señal ${res.signal}`);
  }
  process.exitCode = res.status ?? 1;
} finally {
  rmSync(tmpOut, { recursive: true, force: true });
}
