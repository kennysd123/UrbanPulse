import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ARCHIVE_ROOT = "openspec/changes/archive/";
const ACTIVE_ROOT = "openspec/changes/";
const OPENSPEC_VERSION = process.env.OPENSPEC_VERSION ?? "1.13.1";

export function comparisonForEvent(eventName, event, testedSha) {
  if (eventName === "pull_request") {
    const base = event?.pull_request?.base?.sha;
    const head = event?.pull_request?.head?.sha;
    if (!/^[a-f0-9]{40}$/i.test(base ?? "") || !/^[a-f0-9]{40}$/i.test(head ?? "")) {
      throw new Error("pull_request payload is missing immutable base/head SHAs");
    }
    return {
      eventName,
      comparisonBaseSha: base,
      diffHeadSha: head,
      testedSha,
      range: `${base}...${head}`,
      fullValidation: false,
    };
  }
  if (eventName === "push") {
    const before = event?.before;
    const after = event?.after;
    if (!/^[a-f0-9]{40}$/i.test(after ?? "") || after !== testedSha) {
      throw new Error("push payload after SHA does not match TESTED_SHA");
    }
    if (!/^[a-f0-9]{40}$/i.test(before ?? "")) throw new Error("push payload is missing before SHA");
    if (/^0+$/.test(before)) {
      return {
        eventName,
        comparisonBaseSha: null,
        diffHeadSha: after,
        testedSha,
        range: null,
        fullValidation: true,
      };
    }
    return {
      eventName,
      comparisonBaseSha: before,
      diffHeadSha: after,
      testedSha,
      range: `${before}..${after}`,
      fullValidation: false,
    };
  }
  throw new Error(`unsupported event type: ${eventName}`);
}

export function parseNameStatus(output) {
  const fields = output.split("\0").filter((field) => field.length > 0);
  const changes = [];
  for (let index = 0; index < fields.length;) {
    const status = fields[index++];
    if (/^[RC]/.test(status)) {
      const oldPath = fields[index++];
      const newPath = fields[index++];
      if (!oldPath || !newPath) throw new Error("incomplete rename/copy record from git diff");
      changes.push({ status, oldPath, newPath });
    } else {
      const path = fields[index++];
      if (!path) throw new Error("incomplete path record from git diff");
      changes.push({ status, path });
    }
  }
  return changes;
}

function isActiveChange(path) {
  return path.startsWith(ACTIVE_ROOT) && !path.startsWith(ARCHIVE_ROOT);
}

function changeName(path) {
  if (!isActiveChange(path)) return null;
  return path.slice(ACTIVE_ROOT.length).split("/")[0] ?? null;
}

function archivedName(path) {
  if (!path.startsWith(ARCHIVE_ROOT)) return null;
  const name = path.slice(ARCHIVE_ROOT.length).split("/")[0] ?? "";
  return name.replace(/^\d{4}-\d{2}-\d{2}-/, "");
}

export function analyzeOpenSpecPaths(changes) {
  const activeChanges = new Set();
  const archivedChanges = new Set();
  const deletions = [];
  const deletionErrors = [];
  let canonicalSpecsChanged = false;
  let archiveChanged = false;
  let configChanged = false;

  for (const change of changes) {
    const paths = change.status.startsWith("R")
      ? [{ path: change.oldPath, deleted: true }, { path: change.newPath, added: true }]
      : change.status.startsWith("C")
        ? [{ path: change.oldPath }, { path: change.newPath, added: true }]
      : [{ path: change.path, deleted: change.status === "D", added: change.status === "A" }];
    for (const item of paths) {
      const name = changeName(item.path);
      if (name) {
        activeChanges.add(name);
        if (item.deleted) deletions.push(item.path);
      }
      const archive = archivedName(item.path);
      if (archive) {
        archivedChanges.add(archive);
        archiveChanged = true;
      }
      if (item.path.startsWith("openspec/specs/")) canonicalSpecsChanged = true;
      if (item.path === ".openspec.yaml" || item.path === "openspec/config.yaml") configChanged = true;
      if (item.deleted && item.path.startsWith(ARCHIVE_ROOT)) deletionErrors.push(item.path);
    }
  }

  const archivePaths = changes.flatMap((change) => {
    if (change.status.startsWith("R") || change.status.startsWith("C")) return [change.newPath];
    return change.status === "A" ? [change.path] : [];
  }).filter((path) => path.startsWith(ARCHIVE_ROOT));
  for (const deleted of deletions) {
    const name = changeName(deleted);
    const suffix = deleted.slice(`${ACTIVE_ROOT}${name}/`.length);
    const paired = archivePaths.some((path) => archivedName(path) === name
      && path.slice(`${ARCHIVE_ROOT}${path.slice(ARCHIVE_ROOT.length).split("/")[0]}/`.length) === suffix);
    if (!paired) deletionErrors.push(deleted);
  }
  for (const change of changes) {
    if (change.status === "D" && change.path.startsWith("openspec/specs/")) deletionErrors.push(change.path);
    if (change.status.startsWith("R") && change.oldPath.startsWith("openspec/specs/")) {
      deletionErrors.push(change.oldPath);
    }
    if (change.status === "D" && change.path === ".openspec.yaml") deletionErrors.push(change.path);
  }

  return {
    activeChanges: [...activeChanges].sort(),
    archivedChanges: [...archivedChanges].sort(),
    canonicalSpecsChanged,
    archiveChanged,
    configChanged,
    deletionErrors: [...new Set(deletionErrors)].sort(),
  };
}

// OpenSpec emits ERROR, WARNING and INFO levels. `--strict` fails only on ERROR and WARNING; INFO entries are
// advisory notes (for example "Requirement text is very long") and stay visible without being treated as
// strict findings or regressions.
export function isAdvisoryFinding(finding) {
  return typeof finding.severity === "string" && finding.severity.toUpperCase() === "INFO";
}

export function compareFindings(baseFindings, currentFindings) {
  // The validated item (spec or change id) is part of the identity: the same path in another spec is a different
  // finding, so an existing note in one spec cannot mask a new finding in another.
  const signature = (finding) => JSON.stringify({
    item: finding.item ?? null,
    code: finding.code ?? null,
    severity: finding.severity ?? null,
    path: finding.path ?? finding.file ?? null,
    message: finding.message ?? String(finding),
  });
  const base = new Set(baseFindings.map(signature));
  return {
    inherited: currentFindings.filter((finding) => base.has(signature(finding))),
    regressions: currentFindings.filter((finding) => !base.has(signature(finding))),
  };
}

function diagnosticItems(value) {
  const output = [];
  const diagnosticKeys = new Set(["diagnostics", "errors", "warnings", "findings", "issues", "problems"]);
  function visit(item, parentKey = "", owner = null) {
    if (Array.isArray(item)) {
      for (const entry of item) visit(entry, parentKey, owner);
      return;
    }
    if (!item || typeof item !== "object") {
      if (diagnosticKeys.has(parentKey) && typeof item === "string") output.push({ item: owner, message: item });
      return;
    }
    const hasMessage = typeof item.message === "string" || typeof item.code === "string"
      || typeof item.severity === "string" || typeof item.level === "string";
    if (hasMessage && diagnosticKeys.has(parentKey)) {
      output.push({
        item: owner,
        code: item.code ?? item.id ?? null,
        severity: item.severity ?? item.level ?? null,
        path: item.path ?? item.file ?? item.location ?? null,
        message: item.message ?? item.title ?? JSON.stringify(item),
      });
      return;
    }
    // An OpenSpec report item ({ id, type, issues }) owns the diagnostics nested under it.
    const nextOwner = typeof item.id === "string" && Array.isArray(item.issues)
      ? (typeof item.type === "string" ? `${item.type}:${item.id}` : item.id)
      : owner;
    for (const [key, child] of Object.entries(item)) visit(child, key, nextOwner);
  }
  visit(value);
  return output;
}

function commandResult(result, description) {
  if (result.error || result.signal || typeof result.stdout !== "string") {
    throw new Error(`${description} did not return a process result`);
  }
  let json;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    throw new Error(`${description} did not return valid JSON`);
  }
  return { exitCode: result.status, json, findings: diagnosticItems(json) };
}

function invokeOpenSpec(cwd, args, runner) {
  return commandResult(runner("npm", [
    "exec", "--yes", `--package=@fission-ai/openspec@${OPENSPEC_VERSION}`, "--",
    "openspec", "validate", ...args, "--strict", "--json",
  ], { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }), `openspec validate ${args.join(" ")}`);
}

function baseSnapshot(baseSha, root, runner) {
  const temp = mkdtempSync(join(tmpdir(), "urbanpulse-openspec-base-"));
  const archive = runner("git", ["archive", "--format=tar", baseSha, "openspec"], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (archive.error || archive.status !== 0 || !archive.stdout?.length) {
    rmSync(temp, { recursive: true, force: true });
    throw new Error("could not export OpenSpec comparison base");
  }
  const archivePath = join(temp, "base.tar");
  writeFileSync(archivePath, archive.stdout);
  mkdirSync(join(temp, "root"), { recursive: true });
  // Relative paths: GNU tar reads a Windows drive prefix ("D:\...") as a remote host.
  const unpack = runner("tar", ["-xf", join("..", "base.tar")], { cwd: join(temp, "root"), encoding: "utf8" });
  if (unpack.error || unpack.status !== 0) {
    rmSync(temp, { recursive: true, force: true });
    throw new Error("could not prepare OpenSpec comparison base");
  }
  return { temp, root: join(temp, "root") };
}

function commandScopes(paths, fullValidation) {
  if (fullValidation || paths.configChanged) return [["--all"], ["--archived"]];
  const commands = [];
  for (const name of paths.activeChanges) commands.push([name]);
  if (paths.canonicalSpecsChanged) commands.push(["--specs"]);
  if (paths.archiveChanged) commands.push(["--archived"]);
  return commands;
}

export async function validateOpenSpecDiff({ root, eventName, event, testedSha, outputPath, runner = spawnSync }) {
  const comparison = comparisonForEvent(eventName, event, testedSha);
  const diffArgs = ["diff", "--name-status", "-z", "-M"];
  if (comparison.range) diffArgs.push(comparison.range);
  else diffArgs.push("--", "openspec");
  const diff = runner("git", diffArgs, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (diff.error || diff.status !== 0) throw new Error("git diff could not determine the OpenSpec scope");
  const allChanges = parseNameStatus(diff.stdout);
  const scopedChanges = comparison.fullValidation
    ? allChanges.filter((change) => {
      const paths = change.status.startsWith("R") ? [change.oldPath, change.newPath] : [change.path];
      return paths.some((path) => path.startsWith("openspec/") || path === ".openspec.yaml");
    })
    : allChanges.filter((change) => {
      const paths = change.status.startsWith("R") ? [change.oldPath, change.newPath] : [change.path];
      return paths.some((path) => path.startsWith("openspec/") || path === ".openspec.yaml");
    });
  const paths = analyzeOpenSpecPaths(scopedChanges);
  paths.activeChanges = paths.activeChanges.filter((name) =>
    existsSync(join(root, "openspec", "changes", name)));
  const result = {
    status: "pass",
    comparison,
    changes: scopedChanges,
    scope: paths,
    validations: [],
    inheritedFindings: [],
    regressions: [],
    advisories: [],
    errors: [],
  };
  if (paths.deletionErrors.length) {
    result.status = "fail";
    result.errors.push(...paths.deletionErrors.map((path) => `OpenSpec deletion is not paired with a coherent Archive: ${path}`));
  }

  const scopes = commandScopes(paths, comparison.fullValidation);
  let snapshot;
  try {
    if (comparison.comparisonBaseSha && scopes.length) snapshot = baseSnapshot(comparison.comparisonBaseSha, root, runner);
    for (const args of scopes) {
      const current = invokeOpenSpec(root, args, runner);
      const currentAdvisories = current.findings.filter(isAdvisoryFinding);
      const currentStrict = current.findings.filter((finding) => !isAdvisoryFinding(finding));
      const record = {
        args,
        currentExitCode: current.exitCode,
        currentFindings: currentStrict,
        currentAdvisories,
      };
      result.advisories.push(...currentAdvisories.map((finding) => ({ scope: args.join(" "), ...finding })));
      let baseline;
      if (snapshot) {
        const baseArgs = [...args];
        if (args.length === 1 && !args[0].startsWith("--")) {
          const baseChangePath = join(snapshot.root, "openspec", "changes", args[0]);
          if (!existsSync(baseChangePath)) {
            baseline = { exitCode: 0, findings: [] };
          } else {
            baseline = invokeOpenSpec(snapshot.root, baseArgs, runner);
          }
        } else {
          baseline = invokeOpenSpec(snapshot.root, baseArgs, runner);
        }
        const compared = compareFindings(baseline.findings.filter((finding) => !isAdvisoryFinding(finding)), currentStrict);
        record.baseExitCode = baseline.exitCode;
        record.inheritedFindings = compared.inherited;
        record.regressions = compared.regressions;
        result.inheritedFindings.push(...compared.inherited);
        result.regressions.push(...compared.regressions);
        if (compared.regressions.length) {
          result.status = "fail";
          result.errors.push(`OpenSpec validation introduced ${compared.regressions.length} finding(s) for ${args.join(" ")}`);
        }
      }
      result.validations.push(record);
      if (current.exitCode !== 0) {
        result.status = "fail";
        result.errors.push(`OpenSpec strict validation failed for ${args.join(" ")}`);
      }
    }
  } finally {
    if (snapshot) rmSync(snapshot.temp, { recursive: true, force: true });
  }

  const currentFindings = result.validations.flatMap((validation) => validation.currentFindings);
  const n04 = currentFindings.filter((finding) => /\bN04\b/i.test(`${finding.code ?? ""} ${finding.message ?? ""}`));
  const inheritedN04 = result.inheritedFindings.filter((finding) =>
    /\bN04\b/i.test(`${finding.code ?? ""} ${finding.message ?? ""}`));
  result.n04 = {
    present: n04.length > 0,
    inherited: inheritedN04.length > 0,
    visible: n04,
    suppressed: false,
    autoApproved: false,
  };
  if (outputPath) writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  if (result.status !== "pass") {
    for (const error of result.errors) console.error(error);
    for (const finding of result.inheritedFindings) {
      console.warn(`Inherited OpenSpec finding remains visible: ${finding.code ?? finding.message}`);
    }
    for (const finding of result.regressions) {
      console.error(`New OpenSpec finding: ${finding.code ?? finding.message}`);
    }
  } else {
    console.log(`OpenSpec diff validation passed (${result.validations.length} strict scope(s)).`);
  }
  if (result.advisories.length) {
    console.log(`OpenSpec reported ${result.advisories.length} INFO advisory note(s); they are recorded in the evidence and are not strict findings.`);
  }
  return result;
}

async function main() {
  const root = resolve(process.cwd());
  const outputPath = resolve(process.env.EVIDENCE_DIR ?? tmpdir(), "openspec-validation.json");
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const result = await validateOpenSpecDiff({
    root,
    eventName: process.env.GITHUB_EVENT_NAME,
    event,
    testedSha: process.env.TESTED_SHA,
    outputPath,
  });
  if (result.status !== "pass") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(() => {
    console.error("OpenSpec diff validation failed closed due to an input or technical error");
    process.exitCode = 1;
  });
}
