import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Excepciones justificadas de fronteras (lista explícita; vacía por defecto).
 * Formato: { from: "ruta/relativa", to: "ruta/relativa", reason: "..." }
 */
export const JUSTIFIED_EXCEPTIONS = [];

/**
 * Grafo permitido de dependencias entre módulos de negocio.
 * Las dependencias hacia `shared` y `assets` están permitidas para todos los módulos.
 */
export const ALLOWED_MODULE_DEPS = {
  usuarios: [],
  establecimientos: ["usuarios"],
  recursos: ["establecimientos", "usuarios"],
  disponibilidad: ["establecimientos", "recursos", "usuarios"],
  reservas: ["establecimientos", "recursos", "usuarios"],
  pagos: ["establecimientos", "usuarios"],
  solicitudes: ["usuarios"],
};

const CODE_EXTENSIONS = new Set([".ts", ".tsx"]);

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full));
    } else if (entry.isFile() && CODE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files.sort();
}

function toPosixRel(rootDir, targetFile) {
  return path.relative(rootDir, targetFile).split(path.sep).join("/");
}

function classify(relPath) {
  if (relPath.startsWith("app/") || relPath === "styles.css") {
    return { layer: "app", module: null };
  }
  if (relPath.startsWith("shared/")) {
    return { layer: "shared", module: null };
  }
  if (relPath.startsWith("assets/")) {
    return { layer: "assets", module: null };
  }
  const match = relPath.match(/^modules\/([^/]+)\/(.+)$/);
  if (match) {
    return { layer: "module", module: match[1], inner: match[2] };
  }
  return { layer: "other", module: null };
}

function resolveImport(fromFile, specifier, rootDir) {
  if (!specifier.startsWith(".")) return null;
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const resolved = path.resolve(candidate);
      if (resolved.startsWith(rootDir + path.sep) || resolved === rootDir) {
        return resolved;
      }
      return null;
    }
  }
  return null;
}

function extractSpecifiers(filePath) {
  const sourceText = fs.readFileSync(filePath, "utf8");
  const scriptKind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022, true, scriptKind);
  const specifiers = [];

  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specifiers;
}

function findCycles(adjMap) {
  const state = new Map(); // 0=unvisited, 1=visiting, 2=visited
  const stack = [];
  const cycles = [];
  const seenSignatures = new Set();

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    const neighbors = adjMap.get(node) ?? [];
    for (const next of neighbors) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        const idx = stack.indexOf(next);
        const cycle = [...stack.slice(idx), next];
        const sig = cycle.join(" -> ");
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          cycles.push(cycle);
        }
      } else if (nextState === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of adjMap.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node);
    }
  }
  return cycles;
}

export function checkBoundaries(rootDir) {
  const absRoot = path.resolve(rootDir);
  const files = collectFiles(absRoot);
  const fileGraph = new Map();
  const moduleGraph = new Map();
  const violations = [];

  for (const mod of Object.keys(ALLOWED_MODULE_DEPS)) {
    moduleGraph.set(mod, new Set());
  }

  for (const file of files) {
    const fromRel = toPosixRel(absRoot, file);
    const fromInfo = classify(fromRel);
    const specifiers = extractSpecifiers(file);
    const targets = [];

    for (const spec of specifiers) {
      const resolved = resolveImport(file, spec, absRoot);
      if (!resolved) continue;
      const toRel = toPosixRel(absRoot, resolved);
      targets.push(toRel);

      const isCodeTarget = CODE_EXTENSIONS.has(path.extname(toRel));
      if (!isCodeTarget) continue;

      const excepted = JUSTIFIED_EXCEPTIONS.some((ex) => ex.from === fromRel && ex.to === toRel);
      if (excepted) continue;

      const toInfo = classify(toRel);

      // Regla: shared no depende de modules ni app
      if (fromInfo.layer === "shared" && (toInfo.layer === "module" || toInfo.layer === "app")) {
        violations.push(`[shared-boundary] ${fromRel} no debe importar de ${toRel}`);
      }

      // Regla: modules no depende de app
      if (fromInfo.layer === "module" && toInfo.layer === "app") {
        violations.push(`[module-to-app] ${fromRel} no debe importar de ${toRel}`);
      }

      if (toInfo.layer === "module") {
        const isPublicEntry = toInfo.inner === "index.ts" || toInfo.inner === "index.tsx";
        const sameModule = fromInfo.layer === "module" && fromInfo.module === toInfo.module;

        // Regla: sin imports al propio index.ts dentro del mismo módulo
        if (sameModule && isPublicEntry && fromInfo.inner !== toInfo.inner) {
          violations.push(`[self-barrel] ${fromRel} no debe importar su propio barrel ${toRel}`);
        }

        // Regla: consumo externo solo vía index.ts
        if (!sameModule && !isPublicEntry) {
          violations.push(`[private-module-import] ${fromRel} debe importar a través de modules/${toInfo.module}/index.ts, no de ${toRel}`);
        }

        // Regla: grafo permitido entre módulos
        if (fromInfo.layer === "module" && !sameModule) {
          if (!moduleGraph.has(fromInfo.module)) {
            moduleGraph.set(fromInfo.module, new Set());
          }
          moduleGraph.get(fromInfo.module).add(toInfo.module);

          const allowed = ALLOWED_MODULE_DEPS[fromInfo.module];
          if (!allowed || !allowed.includes(toInfo.module)) {
            violations.push(`[disallowed-module-dep] Módulo '${fromInfo.module}' (${fromRel}) no tiene permitido depender de '${toInfo.module}' (${toRel})`);
          }
        }
      }
    }

    fileGraph.set(fromRel, targets.filter((t) => CODE_EXTENSIONS.has(path.extname(t))));
  }

  const fileCycles = findCycles(fileGraph);
  for (const cycle of fileCycles) {
    violations.push(`[file-cycle] Dependencia circular entre archivos: ${cycle.join(" -> ")}`);
  }

  const modAdj = new Map([...moduleGraph.entries()].map(([k, v]) => [k, [...v]]));
  const moduleCycles = findCycles(modAdj);
  for (const cycle of moduleCycles) {
    violations.push(`[module-cycle] Dependencia circular entre módulos: ${cycle.join(" -> ")}`);
  }

  return {
    rootDir: absRoot,
    filesScanned: files.length,
    moduleGraph: Object.fromEntries([...moduleGraph.entries()].map(([k, v]) => [k, [...v].sort()])),
    exceptions: JUSTIFIED_EXCEPTIONS,
    violations,
  };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isCli) {
  const rootArgIdx = process.argv.indexOf("--root");
  const targetRoot = rootArgIdx !== -1 && process.argv[rootArgIdx + 1]
    ? path.resolve(process.argv[rootArgIdx + 1])
    : path.resolve(import.meta.dirname, "../src");

  const result = checkBoundaries(targetRoot);
  console.log(`Files scanned: ${result.filesScanned}`);
  console.log(`Module graph: ${JSON.stringify(result.moduleGraph)}`);
  console.log(`Exceptions: ${result.exceptions.length}`);
  if (result.violations.length > 0) {
    console.error(`Boundary violations (${result.violations.length}):`);
    for (const v of result.violations) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }
  console.log("Boundary check passed: 0 violations, 0 cycles.");
}
