// Tareas oficiales de compilación y pruebas de UrbanPulse (npm run build | npm test desde la raíz).
//
//   node scripts/tareas.mjs build               backend (dist/urbanpulse) + frontend oficial (perfil https)
//   node scripts/tareas.mjs test [--estricto]   todas las suites del backend y del frontend
//
// Cada suite se ejecuta con el Node que invoca este script. Los contadores se leen del resumen TAP/spec de
// node:test: una suite con fallos cuenta como fallida aunque su proceso termine con 0.
// La suite M08 del backend requiere la huella CF01 previa: se toma de URBANPULSE_CF01_HUELLA_PREVIA (64 hex) o, si no
// existe, se deriva como en CI compilando CF01_REFERENCE_SHA. Si no puede obtenerse se informa como OMITIDA y
// `--estricto` convierte cualquier omisión en fallo.
import { spawnSync } from "node:child_process";
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
  // Conservar los nombres TAP que quedarían fuera del extracto de una regresión larga.
  if (capturar && salida.length > 20_000) {
    const fallos = salida.slice(0, -20_000).match(/^\s*not ok .+$/gm);
    if (fallos) console.error(fallos.join("\n"));
  }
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

// Huella CF01 previa para M08, obtenida igual que en CI ("Compute independent CF01 reference"): se compila el commit
// inmutable CF01_REFERENCE_SHA declarado en .github/workflows/ci.yml y se llama a huellaComposicionPiloto(). No se
// recalcula a partir de la composición que se verifica ni se sustituye por un valor fijo.
function huellaCf01Referencia() {
  const git = (args, opciones = {}) => spawnSync("git", args, { cwd: raiz, encoding: "utf8", ...opciones });
  const ci = readFileSync(join(raiz, ".github", "workflows", "ci.yml"), "utf8");
  const referencia = /^\s*CF01_REFERENCE_SHA:\s*"([a-f0-9]{40})"\s*$/m.exec(ci)?.[1];
  if (!referencia) return { error: "CF01_REFERENCE_SHA no está declarado en .github/workflows/ci.yml" };
  if (git(["merge-base", "--is-ancestor", referencia, "HEAD"]).status !== 0) {
    return { error: `el commit de referencia CF01 ${referencia} no es ancestro de HEAD` };
  }
  console.log(`\n=== Huella CF01 de referencia (${referencia.slice(0, 7)}, como en CI) ===`);
  mkdirSync(join(backend, "dist"), { recursive: true });
  const carpeta = mkdtempSync(join(backend, "dist", "cf01-referencia-"));
  const modulos = join(carpeta, "backend", "node_modules");
  try {
    const archivo = git(["archive", "--format=tar", "-o", join(carpeta, "referencia.tar"), referencia,
      "backend/package.json", "backend/tsconfig.json", "backend/src", "backend/test"]);
    // Rutas relativas: el tar de Git para Windows interpreta "D:\..." como un host remoto.
    const extraccion = archivo.status === 0 ? spawnSync("tar", ["-xf", "referencia.tar"], { cwd: carpeta, encoding: "utf8" }) : archivo;
    if (extraccion.status !== 0) return { error: `no se pudo exportar ${referencia}: ${extraccion.stderr ?? ""}`.trim() };
    symlinkSync(join(backend, "node_modules"), modulos, "junction");
    const compilacion = spawnSync(process.execPath, [tsc(backend), "-p", join(carpeta, "backend", "tsconfig.json"),
      "--outDir", join(carpeta, "backend", "dist")], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (compilacion.status !== 0) return { error: `la compilación de ${referencia} falló: ${(compilacion.stdout ?? "").slice(-2000)}` };
    const modulo = pathToFileURL(join(carpeta, "backend", "dist", "src", "disponibilidad", "infraestructura", "politica-operativa-piloto.js")).href;
    const calculo = spawnSync(process.execPath, ["--input-type=module", "-e",
      "const m = await import(process.argv[1]); console.log(m.huellaComposicionPiloto());", modulo], { encoding: "utf8" });
    const huella = (calculo.stdout ?? "").trim();
    if (calculo.status !== 0 || !/^[a-f0-9]{64}$/.test(huella)) return { error: "la huella CF01 de referencia no es válida" };
    console.log(`Huella CF01 previa: ${huella}`);
    return { huella, referencia };
  } finally {
    try { unlinkSync(modulos); } catch { /* el enlace no llegó a crearse */ }
    rmSync(carpeta, { recursive: true, force: true });
  }
}

function test() {
  const resultados = [];
  resultados.push(ejecutar("Backend: regresión global", [join(backend, "scripts", "run-tests.mjs")], { cwd: backend }));
  resultados.push(suiteCompilada("Backend: M05-B", "test-m05b/tsconfig.json", "test-m05b/**/*.test.js"));
  // Una huella explícita en URBANPULSE_CF01_HUELLA_PREVIA tiene prioridad; si no existe, se deriva como en CI.
  const explicita = process.env.URBANPULSE_CF01_HUELLA_PREVIA ?? "";
  const cf01 = /^[a-f0-9]{64}$/.test(explicita) ? { huella: explicita } : huellaCf01Referencia();
  if (cf01.huella) {
    resultados.push(suiteCompilada("Backend: M08", "test-m08/tsconfig.json", "test-m08/*.test.js",
      { cwdPruebas: raiz, env: { URBANPULSE_CF01_HUELLA_PREVIA: cf01.huella }, aislamiento: true }));
  } else {
    resultados.push({ nombre: "Backend: M08", omitida: true, motivo: `sin huella CF01 previa: ${cf01.error}` });
  }
  resultados.push(ejecutar("Frontend: TypeScript", [tsc(frontend), "--noEmit"], { cwd: frontend }));
  resultados.push(ejecutar("Frontend: fronteras de módulos", [join(frontend, "scripts", "check-module-boundaries.mjs")], { cwd: frontend }));
  for (const [nombre, script] of [
    ["Frontend: UX02", "run-ux02-tests.mjs"], ["Frontend: CF01", "run-cf01-tests.mjs"], ["Frontend: M08", "run-m08-tests.mjs"],
    ["Frontend: A5.2", "run-a52-tests.mjs"], ["Frontend: Incremento B", "run-incremento-b-tests.mjs"],
    ["Frontend: ADM01", "run-adm01-tests.mjs"], ["Frontend: ADM01-E", "run-adm01-e-tests.mjs"],
  ]) resultados.push(ejecutar(nombre, [join(frontend, "scripts", script)], { cwd: frontend }));
  resultados.push(ejecutar("Frontend: paginación de disponibilidad",
    ["--test", "--test-reporter=tap", join(frontend, "scripts", "test-availability-pagination.mjs")], { cwd: frontend }));
  resultados.push(ejecutar("UX03-GEO01: frontend", [join(frontend, "tests", "run-ux03-geo01-tests.mjs")], { cwd: frontend }));
  resultados.push(ejecutar("UX03-GEO01: contratos", ["--test", "--test-reporter=tap", join(raiz, "scripts", "test-ux03-contratos.mjs")]));
  resumir(resultados);
}

if (tarea === "build") build();
else if (tarea === "test") test();
else {
  console.error("Uso: node scripts/tareas.mjs build | test [--estricto]");
  process.exitCode = 2;
}
