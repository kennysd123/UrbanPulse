import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  analyzeOpenSpecPaths,
  compareFindings,
  comparisonForEvent,
  parseNameStatus,
  validateOpenSpecDiff,
} from "../validate-openspec-diff.mjs";

const sha = (character) => character.repeat(40);

test("uses immutable PR base/head and separate tested SHA", () => {
  const result = comparisonForEvent("pull_request", {
    pull_request: { base: { sha: sha("a") }, head: { sha: sha("b") } },
  }, sha("c"));
  assert.equal(result.range, `${sha("a")}...${sha("b")}`);
  assert.equal(result.testedSha, sha("c"));
});

test("uses before-to-tested range for push and full validation for a zero before SHA", () => {
  const push = comparisonForEvent("push", { before: sha("a"), after: sha("b") }, sha("b"));
  assert.equal(push.range, `${sha("a")}..${sha("b")}`);
  assert.equal(push.fullValidation, false);

  const firstPush = comparisonForEvent("push", { before: sha("0"), after: sha("b") }, sha("b"));
  assert.equal(firstPush.range, null);
  assert.equal(firstPush.fullValidation, true);
  assert.equal(firstPush.comparisonBaseSha, null);
});

test("parses additions, deletions and renames from NUL-delimited git diff output", () => {
  assert.deepEqual(parseNameStatus([
    "M", "openspec/changes/change-a/tasks.md",
    "R100", "openspec/changes/change-b/tasks.md", "openspec/changes/archive/2026-12-04-change-b/tasks.md",
    "D", "openspec/specs/old/spec.md",
    "",
  ].join("\0")), [
    { status: "M", path: "openspec/changes/change-a/tasks.md" },
    {
      status: "R100",
      oldPath: "openspec/changes/change-b/tasks.md",
      newPath: "openspec/changes/archive/2026-12-04-change-b/tasks.md",
    },
    { status: "D", path: "openspec/specs/old/spec.md" },
  ]);
});

test("rejects unpaired OpenSpec deletions and accepts a matching active-to-archive move", () => {
  const unpaired = analyzeOpenSpecPaths([
    { status: "D", path: "openspec/changes/change-a/tasks.md" },
  ]);
  assert.deepEqual(unpaired.deletionErrors, ["openspec/changes/change-a/tasks.md"]);

  const archived = analyzeOpenSpecPaths([
    {
      status: "R100",
      oldPath: "openspec/changes/change-a/tasks.md",
      newPath: "openspec/changes/archive/2026-12-04-change-a/tasks.md",
    },
  ]);
  assert.deepEqual(archived.deletionErrors, []);
  assert.equal(archived.archiveChanged, true);
  assert.deepEqual(archived.activeChanges, ["change-a"]);
});

test("detects changes to the repository OpenSpec configuration", () => {
  const result = analyzeOpenSpecPaths([
    { status: "M", path: "openspec/config.yaml" },
  ]);
  assert.equal(result.configChanged, true);
});

test("fails closed and identifies an unpaired OpenSpec deletion", async () => {
  const root = mkdtempSync(join(tmpdir(), "urbanpulse-openspec-deletion-"));
  try {
    const path = "openspec/changes/change-a/tasks.md";
    const result = await validateOpenSpecDiff({
      root,
      eventName: "push",
      event: { before: sha("a"), after: sha("b") },
      testedSha: sha("b"),
      runner: (command) => {
        assert.equal(command, "git");
        return { status: 0, stdout: `D\0${path}\0`, stderr: "" };
      },
    });
    assert.equal(result.status, "fail");
    assert.ok(result.errors.some((error) => error.includes(path)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("classifies inherited N04 separately from a new finding without suppressing either", () => {
  const base = [{ code: "N04", severity: "warning", path: "change-a/spec.md", message: "inherited" }];
  const current = [
    { code: "N04", severity: "warning", path: "change-a/spec.md", message: "inherited" },
    { code: "N05", severity: "error", path: "change-a/spec.md", message: "new" },
  ];
  const result = compareFindings(base, current);
  assert.equal(result.inherited.length, 1);
  assert.equal(result.regressions.length, 1);
});

test("reports inherited diagnostics as visible and fails on a newly introduced strict finding", async () => {
  const root = mkdtempSync(join(tmpdir(), "urbanpulse-openspec-test-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["config", "user.email", "ci@example.test"], { cwd: root });
    execFileSync("git", ["config", "user.name", "CI Test"], { cwd: root });
    mkdirSync(join(root, "openspec"), { recursive: true });
    writeFileSync(join(root, "openspec", "config.yaml"), "schema: spec-driven\n");
    const changeRoot = join(root, "openspec", "changes", "change-a");
    mkdirSync(changeRoot, { recursive: true });
    writeFileSync(join(changeRoot, "proposal.md"), "base proposal\n");
    execFileSync("git", ["add", "openspec/config.yaml", "openspec"], { cwd: root });
    execFileSync("git", ["commit", "-qm", "base"], { cwd: root });
    const baseSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    writeFileSync(join(changeRoot, "proposal.md"), "updated proposal\n");
    execFileSync("git", ["add", "openspec"], { cwd: root });
    execFileSync("git", ["commit", "-qm", "head"], { cwd: root });
    const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    const event = { pull_request: { base: { sha: baseSha }, head: { sha: headSha } } };
    const runner = (command, args, options) => {
      if (command === "npm") {
        const diagnostics = options.cwd === root
          ? [{ code: "N04", severity: "warning", path: "change-a/spec.md", message: "inherited" },
            { code: "N05", severity: "error", path: "change-a/spec.md", message: "new" }]
          : [{ code: "N04", severity: "warning", path: "change-a/spec.md", message: "inherited" }];
        return { status: 0, stdout: JSON.stringify({ findings: diagnostics }), stderr: "" };
      }
      return spawnSync(command, args, options);
    };

    const result = await validateOpenSpecDiff({
      root,
      eventName: "pull_request",
      event,
      testedSha: headSha,
      runner,
    });
    assert.equal(result.status, "fail");
    assert.equal(result.n04.present, true);
    assert.equal(result.n04.inherited, true);
    assert.equal(result.n04.suppressed, false);
    assert.equal(result.n04.autoApproved, false);
    assert.equal(result.regressions.length, 1);
    assert.equal(result.validations[0].currentExitCode, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function openSpecReport(issuesById) {
  return {
    items: Object.entries(issuesById).map(([id, issues]) => ({ id, type: "spec", valid: true, issues })),
    summary: { totals: { items: Object.keys(issuesById).length } },
    version: "1.0",
  };
}

function gitRepositoryWithSpecChange() {
  const root = mkdtempSync(join(tmpdir(), "urbanpulse-openspec-levels-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["config", "user.email", "ci@example.test"], { cwd: root });
  execFileSync("git", ["config", "user.name", "CI Test"], { cwd: root });
  const specRoot = join(root, "openspec", "specs", "spec-a");
  mkdirSync(specRoot, { recursive: true });
  writeFileSync(join(specRoot, "spec.md"), "base spec\n");
  execFileSync("git", ["add", "openspec"], { cwd: root });
  execFileSync("git", ["commit", "-qm", "base"], { cwd: root });
  const baseSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  writeFileSync(join(specRoot, "spec.md"), "updated spec\n");
  execFileSync("git", ["add", "openspec"], { cwd: root });
  execFileSync("git", ["commit", "-qm", "head"], { cwd: root });
  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  return { root, baseSha, headSha };
}

test("keys findings by OpenSpec item so an existing note in one spec cannot mask a finding in another", () => {
  const base = [{ item: "spec:spec-a", code: null, severity: "WARNING", path: "requirements[0]", message: "same" }];
  const current = [
    { item: "spec:spec-a", code: null, severity: "WARNING", path: "requirements[0]", message: "same" },
    { item: "spec:spec-b", code: null, severity: "WARNING", path: "requirements[0]", message: "same" },
  ];
  const result = compareFindings(base, current);
  assert.equal(result.inherited.length, 1);
  assert.equal(result.regressions.length, 1);
  assert.equal(result.regressions[0].item, "spec:spec-b");
});

test("reads OpenSpec levels: new INFO notes stay visible as advisories, new WARNING findings still fail", async () => {
  const { root, baseSha, headSha } = gitRepositoryWithSpecChange();
  try {
    const note = { level: "INFO", path: "requirements[3]", message: "Requirement text is very long (>500 characters). Consider breaking it down." };
    const warning = { level: "WARNING", path: "requirements[4]", message: "Requirement must contain SHALL or MUST" };
    const event = { before: baseSha, after: headSha };
    const run = (currentIssues) => validateOpenSpecDiff({
      root,
      eventName: "push",
      event,
      testedSha: headSha,
      runner: (command, args, options) => {
        if (command !== "npm") return spawnSync(command, args, options);
        const report = options.cwd === root
          ? openSpecReport({ "spec-a": currentIssues })
          : openSpecReport({ "spec-a": [] });
        return { status: 0, stdout: JSON.stringify(report), stderr: "" };
      },
    });

    const advisoryOnly = await run([note]);
    assert.equal(advisoryOnly.status, "pass");
    assert.equal(advisoryOnly.regressions.length, 0);
    assert.equal(advisoryOnly.advisories.length, 1);
    assert.equal(advisoryOnly.advisories[0].item, "spec:spec-a");
    assert.equal(advisoryOnly.advisories[0].severity, "INFO");

    const withWarning = await run([note, warning]);
    assert.equal(withWarning.status, "fail");
    assert.equal(withWarning.regressions.length, 1);
    assert.equal(withWarning.regressions[0].severity, "WARNING");
    assert.equal(withWarning.regressions[0].item, "spec:spec-a");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
