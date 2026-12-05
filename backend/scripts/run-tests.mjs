import { spawnSync } from "node:child_process";
import { globSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const backend = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const repo = dirname(backend);
const mode = process.argv[2] ?? "test";
const require = createRequire(import.meta.url);
const env = { ...process.env, TZ: "UTC" };
delete env.NODE_V8_COVERAGE;

function run(args) {
  const child = spawnSync(process.execPath, args, { cwd: backend, env, stdio: "inherit" });
  if (child.error) throw child.error;
  if (child.signal) console.error(`Proceso interrumpido: ${child.signal}`);
  return child.status ?? 1;
}

function inside(parent, target) {
  const path = relative(parent, target);
  return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

function files(cwd, pattern) {
  return globSync(pattern, { cwd }).map((file) => file.replaceAll("\\", "/")).sort();
}

function execute(build) {
  let exit = run([require.resolve("typescript/bin/tsc"), "-p", "tsconfig.json", "--sourceMap", "--outDir", build]);
  if (exit !== 0) return exit;

  // Estas pruebas se compilan con tsconfig.demo-publica.json fuera de la huella histórica.
  const expected = files(join(backend, "test"), "**/*.test.ts")
    .filter((file) => !file.startsWith("demo-publica/") && !file.startsWith("runtime/"))
    .map((file) => file.replace(/\.ts$/, ".js"));
  const emitted = files(join(build, "test"), "**/*.test.js");
  if (!expected.length || JSON.stringify(expected) !== JSON.stringify(emitted)) {
    throw new Error(`Inventario de pruebas distinto al compilado. Fuente: ${expected.join(", ")}. Compilado: ${emitted.join(", ")}`);
  }

  const buildPath = relative(backend, build).replaceAll("\\", "/");
  const product = `${buildPath}/src`;
  const tests = `${buildPath}/test/**/*.test.js`;
  const args = ["--test", "--test-concurrency=2", "--test-reporter=tap"];
  const evidenceRoot = resolve(process.env.URBANPULSE_EVIDENCE_DIR ?? join(tmpdir(), "UrbanPulse-Sprint02"));
  if (inside(repo, evidenceRoot)) throw new Error("La carpeta de evidencia debe estar fuera del checkout.");
  mkdirSync(evidenceRoot, { recursive: true });
  const physicalEvidenceRoot = realpathSync(evidenceRoot);
  if (inside(repo, physicalEvidenceRoot)) throw new Error("La carpeta de evidencia apunta al checkout.");
  const report = mkdtempSync(join(physicalEvidenceRoot, `${mode}-`));
  console.log(`Evidencia: ${report}`);
  const revision = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" });
  const inputs = {
    mode, node: process.version, npm: env.npm_config_user_agent?.split(" ")[0] ?? null,
    platform: process.platform, arch: process.arch, tz: env.TZ,
    head: revision.status === 0 ? revision.stdout.trim() : null,
    date: new Date().toISOString(), tests: emitted,
  };
  if (mode === "native") {
    args.push("--test-reporter-destination=stdout", "--experimental-test-coverage",
      `--test-coverage-include=${product}/**/*.js`, "--test-reporter=lcov",
      `--test-reporter-destination=${join(report, "lcov.info")}`);
  }
  args.push(tests);

  if (mode === "c8") {
    const manifest = require.resolve("c8/package.json");
    const { version, bin } = require(manifest);
    inputs.c8 = version;
    exit = run([resolve(dirname(manifest), typeof bin === "string" ? bin : bin.c8),
      "--all", `--src=${product}`, `--include=${product}/**/*.js`,
      "--reporter=html", "--reporter=lcov", "--reporter=text-summary",
      `--reports-dir=${report}`, `--temp-directory=${join(report, "v8")}`,
      process.execPath, ...args]);
  } else {
    exit = run(args);
  }
  writeFileSync(join(report, "run.json"), JSON.stringify({ ...inputs, exit }, null, 2) + "\n");
  return exit;
}

if (!["test", "native", "c8"].includes(mode)) throw new Error(`Modo de ejecución desconocido: ${mode}`);
const dist = join(backend, "dist");
mkdirSync(dist, { recursive: true });
if (realpathSync(dist) !== dist) throw new Error("dist debe ser un directorio local del backend.");
const build = mkdtempSync(join(dist, "test-run-"));
try {
  process.exitCode = execute(build);
} finally {
  if (dirname(build) === dist && basename(build).startsWith("test-run-") && realpathSync(build) === build) {
    rmSync(build, { recursive: true, force: true });
  }
}
