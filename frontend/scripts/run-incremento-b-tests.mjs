import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, "..");
const rolldownEntry = pathToFileURL(join(frontendDir, "node_modules", "rolldown", "dist", "index.mjs")).href;
const { rolldown } = await import(rolldownEntry);

// Recursos estáticos. Desde 6981153, `ReservaResumenFinanciero` importa el barril público de establecimientos (regla
// de fronteras de módulo), que reexporta páginas con imágenes y hojas de estilo. Vite las resuelve (una imagen es su
// URL y una hoja de estilos no exporta nada); rolldown sin Vite no tiene cargador para ellas. Se sustituyen por
// equivalentes inertes con la misma forma de importación. No cambia el código bajo prueba ni las expectativas.
const recursosEstaticos = {
  name: "urbanpulse-recursos-estaticos-pruebas",
  load(id) {
    const ruta = id.split("?")[0];
    if (/\.(svg|png|jpe?g|webp|gif|avif)$/i.test(ruta)) {
      const url = "/" + relative(frontendDir, ruta).split("\\").join("/");
      return { code: `export default ${JSON.stringify(url)};`, moduleType: "js", moduleSideEffects: false };
    }
    if (/\.css$/i.test(ruta)) return { code: "", moduleType: "js", moduleSideEffects: false };
    return null;
  },
};

const tmpOut = mkdtempSync(join(tmpdir(), "urbanpulse-inc-b-test-"));
const outFile = join(tmpOut, "incremento-b-unit-contract.test.mjs");

try {
  // platform: "node" resuelve la condición "node" de react-dom/server (server.node.js)
  // sin empaquetar la variante browser (MessageChannel persistente).
  const bundle = await rolldown({
    input: join(frontendDir, "tests", "incremento-b-unit-contract.test.ts"),
    platform: "node",
    plugins: [recursosEstaticos],
    external: ["node:test", "node:assert/strict"],
    transform: {
      define: {
        "import.meta.env.VITE_API_BASE_URL": '"/api"',
        "process.env.NODE_ENV": '"test"',
        // Constante de compilación que Vite define en vite.config.ts; la suite cubre el perfil HTTPS.
        __URBANPULSE_PROFILE__: '"https"',
      },
    },
  });
  // Un solo archivo: el barril incluye páginas con `lazy(() => import(...))`, que se integran en lugar de dividirse.
  await bundle.write({ file: outFile, format: "esm", codeSplitting: false });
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
