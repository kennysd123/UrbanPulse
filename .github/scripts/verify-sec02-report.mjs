import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const SEC02_CASES = [
  "enlace simbólico válido hacia dentro del repositorio es rechazado (SEC-02)",
  "enlace simbólico roto es rechazado de forma explícita fail-closed (SEC-02)",
  "enlace simbólico válido hacia fuera del repositorio es aceptado si cumple restricciones (SEC-02)",
  "rechaza enlaces rotos usados como ancestros sin reconstruirlos",
];

export function verifySec02Report(tap, coverageExitCode) {
  const summary = Object.create(null);
  const results = [];
  const countKeys = new Set();
  let planCount = null;
  let tapHeaders = 0;
  let topLevelResults = 0;

  for (const line of tap.split(/\r?\n/)) {
    if (line === "TAP version 13") tapHeaders++;
    const count = line.match(/^\s*#\s+(tests|suites|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/);
    if (count) {
      if (countKeys.has(count[1])) {
        summary[count[1]] = null;
        continue;
      }
      countKeys.add(count[1]);
      summary[count[1]] = Number(count[2]);
      continue;
    }

    const plan = line.match(/^1\.\.(\d+)\s*$/);
    if (plan) {
      if (planCount !== null) planCount = Number.NaN;
      else planCount = Number(plan[1]);
      continue;
    }

    const result = line.match(/^(\s*)(not\s+)?ok\s+\d+\s+-\s+(.+?)(?:\s+#\s+(SKIP|TODO)\b.*)?$/);
    if (result) {
      if (!result[1].length) topLevelResults++;
      results.push({
        title: result[3],
        passed: !result[2],
        skipped: result[4] === "SKIP",
      });
    }
  }

  const cases = SEC02_CASES.map((title) => {
    const matches = results.filter((result) => result.title === title);
    return {
      title,
      count: matches.length,
      passed: matches.length === 1 && matches[0].passed && !matches[0].skipped,
    };
  });

  const errors = [];
  if (!Number.isInteger(coverageExitCode) || coverageExitCode !== 0) {
    errors.push(`coverage exit code must be 0; received ${coverageExitCode}`);
  }
  if (tapHeaders !== 1) errors.push(`expected one TAP v13 stream; found ${tapHeaders}`);
  for (const key of ["tests", "suites", "pass", "fail", "cancelled", "skipped"]) {
    if (!Number.isInteger(summary[key])) errors.push(`TAP summary is missing ${key}`);
  }
  if (Number.isInteger(summary.fail) && summary.fail !== 0) errors.push(`TAP reports ${summary.fail} failed tests`);
  if (Number.isInteger(summary.cancelled) && summary.cancelled !== 0) errors.push(`TAP reports ${summary.cancelled} cancelled tests`);
  if (Number.isInteger(summary.tests) && Number.isInteger(summary.suites)
      && results.length !== summary.tests + summary.suites) {
    errors.push(`TAP contains ${results.length} results for ${summary.tests} tests and ${summary.suites} suites`);
  }
  if (!Number.isInteger(planCount) || planCount !== topLevelResults) {
    errors.push("top-level TAP plan is missing, duplicated, or does not match the result count");
  }
  if (Number.isInteger(summary.tests) && Number.isInteger(summary.pass)
      && Number.isInteger(summary.fail) && Number.isInteger(summary.cancelled)
      && Number.isInteger(summary.skipped) && Number.isInteger(summary.todo)
      && summary.tests !== summary.pass + summary.fail + summary.cancelled + summary.skipped + summary.todo) {
    errors.push("TAP test outcomes do not reconcile with the total");
  }
  for (const result of cases) {
    if (!result.passed) errors.push(`SEC-02 case is missing, duplicated, failed, or skipped: ${result.title}`);
  }

  return {
    status: errors.length === 0 ? "pass" : "fail",
    coverageExitCode,
    summary,
    sec02: cases,
    errors,
  };
}

function argument(name) {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const inputPath = argument("--tap");
  const outputPath = argument("--output");
  const exitCode = Number(argument("--coverage-exit-code"));
  const result = verifySec02Report(readFileSync(inputPath, "utf8"), exitCode);
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`SEC-02 report: ${result.status}; ${result.sec02.filter((test) => test.passed).length}/4 cases passed.`);
  if (result.errors.length) {
    for (const error of result.errors) console.error(error);
    process.exitCode = 1;
  }
}
