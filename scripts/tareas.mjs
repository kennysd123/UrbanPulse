// Tareas oficiales de compilación y pruebas de UrbanPulse (npm run build | npm test desde la raíz).
//
//   node scripts/tareas.mjs build               backend (dist/urbanpulse) + frontend oficial (perfil https)
//   node scripts/tareas.mjs test [--estricto]   todas las suites del backend y del frontend
//
// Cada suite se ejecuta con el Node que invoca este script. Los contadores se leen del resumen TAP/spec de
// node:test: una suite con fallos cuenta como fallida aunque su proceso termine con 0.
// La suite M08 del backend requiere la huella CF01 externa (URBANPULSE_CF01_HUELLA_PREVIA, 64 hex); sin ella se
// informa como OMITIDA y `--estricto` convierte cualquier omisión en fallo.
import { spawnSync } from "node:child_process";
import { globSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backend = join(raiz, "backend");
const frontend = join(raiz, "frontend");
const [, , tarea, ...opciones] = process.argv;
const estricto = opciones.includes("--estricto");
const tsc = (dir) => join(dir, "node_modules", "typescript", "bin", "tsc");

function ejecutar(nombre, args, { cwd = raiz, env = {}, capturar = true } = {}) {
  console.log(`\n=== ${nombre} ===`);
  const inicio = Date.now();
  const r = spawnSync(process.execPath, args, {
    cwd, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 256 * 1024 * 1024,
    stdio: capturar ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (r.error) throw r.error;
  const salida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (capturar) process.stdout.write(salida.length > 20_000 ? `…\n${salida.slice(-20_000)}` : salida);
  const contar = (clave) => {
    const m = [...salida.matchAll(new RegExp(`^(?:# |ℹ )${clave} (\\d+)`, "gm"))];
    return m.length ? m.reduce((t, x) => t + Number(x[1]), 0) : null;
  };
  return {
    nombre, codigo: r.status ?? 1, segundos: Math.round((Date.now() - inicio) / 1000),
    pruebas: contar("tests"), aprobadas: contar("pass"), fallidas: contar("fail"),
    omitidas: (contar("skipped") ?? 0) + (contar("todo") ?? 0), canceladas: contar("cancelled") ?? 0,
  };
}

function resumir(resultados) {
  console.log("\n=== Resumen ===");
  let falla = false;
  for (const r of resultados) {
    if (r.omitida) {
      console.log(`OMITIDA  ${r.nombre}: ${r.motivo}`);
      if (estricto) falla = true;
      continue;
    }
    const conteo = r.pruebas === null ? "" : ` · ${r.pruebas} pruebas, ${r.aprobadas} aprobadas, ${r.fallidas} fallidas, ${r.omitidas} omitidas`;
    const ok = r.codigo === 0 && !r.fallidas && !r.canceladas;
    if (!ok) falla = true;
    console.log(`${ok ? "OK      " : "FALLO   "} ${r.nombre}${conteo} (${r.segundos} s)`);
  }
  process.exitCode = falla ? 1 : 0;
}

function build() {
  const r = [
    ejecutar("Backend: TypeScript → dist/urbanpulse", [tsc(backend), "-p", "tsconfig.json", "--outDir", "dist/urbanpulse"], { cwd: backend }),
    ejecutar("Frontend: build oficial (perfil https)", [join(frontend, "node_modules", "vite", "bin", "vite.js"), "build"], {
      cwd: frontend, env: { URBANPULSE_PROPIETARIO_PERFIL: "https" },
    }),
  ];
  // El build de Vite no comprueba tipos: se acompaña de tsc --noEmit como en `npm run build` del frontend.
  r.splice(1, 0, ejecutar("Frontend: TypeScript", [tsc(frontend), "--noEmit"], { cwd: frontend }));
  resumir(r);
}

function suiteCompilada(nombre, tsconfig, patron, { cwdPruebas, env = {}, aislamiento = false } = {}) {
  const salida = mkdtempSync(join(backend, "dist", "tareas-"));
  try {
    // Como scripts/test-cf01-m08-r1.ps1: primero la composición completa y después la suite, en la misma carpeta.
    for (const config of ["tsconfig.json", tsconfig]) {
      const compilacion = ejecutar(`${nombre}: compilación ${config}`, [tsc(backend), "-p", config, "--outDir", salida], { cwd: backend, env });
      if (compilacion.codigo !== 0) return compilacion;
    }
    const pruebas = globSync(patron, { cwd: salida }).map((f) => join(salida, f)).sort();
    if (!pruebas.length) return { nombre, codigo: 1, segundos: 0, pruebas: 0, aprobadas: 0, fallidas: 1, omitidas: 0, canceladas: 0 };
    const args = ["--test", "--test-reporter=tap", ...(aislamiento ? ["--test-isolation=none"] : []), ...pruebas];
    return ejecutar(nombre, args, { cwd: cwdPruebas ?? backend, env: { TZ: "UTC", ...env } });
  } finally {
    rmSync(salida, { recursive: true, force: true });
  }
}

function test() {
  const resultados = [];
  resultados.push(ejecutar("Backend: regresión global", [join(backend, "scripts", "run-tests.mjs")], { cwd: backend }));
  resultados.push(suiteCompilada("Backend: M05-B", "test-m05b/tsconfig.json", "test-m05b/**/*.test.js"));
  const huella = process.env.URBANPULSE_CF01_HUELLA_PREVIA ?? "";
  if (/^[a-f0-9]{64}$/.test(huella)) {
    resultados.push(suiteCompilada("Backend: M08", "test-m08/tsconfig.json", "test-m08/*.test.js",
      { cwdPruebas: raiz, env: { URBANPULSE_CF01_HUELLA_PREVIA: huella }, aislamiento: true }));
  } else {
    resultados.push({ nombre: "Backend: M08", omitida: true,
      motivo: "requiere URBANPULSE_CF01_HUELLA_PREVIA (huella CF01 externa acreditada; ver README)" });
  }
  resultados.push(ejecutar("Frontend: TypeScript", [tsc(frontend), "--noEmit"], { cwd: frontend }));
  resultados.push(ejecutar("Frontend: fronteras de módulos", [join(frontend, "scripts", "check-module-boundaries.mjs")], { cwd: frontend }));
  for (const [nombre, script] of [
    ["Frontend: UX02", "run-ux02-tests.mjs"], ["Frontend: CF01", "run-cf01-tests.mjs"], ["Frontend: M08", "run-m08-tests.mjs"],
    ["Frontend: A5.2", "run-a52-tests.mjs"], ["Frontend: Incremento B", "run-incremento-b-tests.mjs"],
  ]) resultados.push(ejecutar(nombre, [join(frontend, "scripts", script)], { cwd: frontend }));
  resumir(resultados);
}

if (tarea === "build") build();
else if (tarea === "test") test();
else {
  console.error("Uso: node scripts/tareas.mjs build | test [--estricto]");
  process.exitCode = 2;
}
