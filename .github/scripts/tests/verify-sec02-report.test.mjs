import assert from "node:assert/strict";
import test from "node:test";
import { SEC02_CASES, verifySec02Report } from "../verify-sec02-report.mjs";

function tap({ skipCase, omitSummary = false } = {}) {
  const cases = SEC02_CASES.map((title, index) => {
    const skipped = title === skipCase;
    return `${skipped ? "ok" : "ok"} ${index + 1} - ${title}${skipped ? " # SKIP unavailable" : ""}`;
  });
  const summary = omitSummary ? "" : [
    "# tests 4",
    "# suites 0",
    `# pass ${skipCase ? 3 : 4}`,
    "# fail 0",
    "# cancelled 0",
    `# skipped ${skipCase ? 1 : 0}`,
    "# todo 0",
  ].join("\n");
  return `TAP version 13\n${cases.join("\n")}\n1..4\n${summary}\n`;
}

test("accepts a complete successful suite with all four SEC-02 cases", () => {
  const result = verifySec02Report(tap(), 0);
  assert.equal(result.status, "pass");
  assert.deepEqual(result.errors, []);
  assert.equal(result.sec02.filter((item) => item.passed).length, 4);
});

test("allows unrelated skipped tests while requiring SEC-02 and TAP counts to reconcile", () => {
  const report = tap()
    .replace("1..4\n", "    ok 1 - unrelated test # SKIP platform-specific\n1..4\n")
    .replace("# tests 4", "# tests 5")
    .replace("# skipped 0", "# skipped 1");
  const result = verifySec02Report(report, 0);
  assert.equal(result.status, "pass");
  assert.deepEqual(result.errors, []);
});

test("rejects a skipped SEC-02 case even when its TAP result is marked ok", () => {
  const result = verifySec02Report(tap({ skipCase: SEC02_CASES[1] }), 0);
  assert.equal(result.status, "fail");
  assert.ok(result.errors.some((error) => error.includes("skipped")));
});

test("rejects exit-code zero when the TAP summary is absent", () => {
  const result = verifySec02Report(tap({ omitSummary: true }), 0);
  assert.equal(result.status, "fail");
  assert.ok(result.errors.some((error) => error.includes("TAP summary is missing")));
});

test("rejects a successful-looking TAP report if coverage failed", () => {
  const result = verifySec02Report(tap(), 1);
  assert.equal(result.status, "fail");
  assert.ok(result.errors[0].includes("coverage exit code must be 0"));
});
