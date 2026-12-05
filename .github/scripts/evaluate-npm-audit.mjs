import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const EXCEPTION_REGISTRY = ".github/security/dependency-exceptions.json";
const MODES = ["all", "omit-dev"];
const ZERO_SHA = /^0+$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function validateExceptionShape(exception, { project, mode, now = new Date() } = {}) {
  const errors = [];
  if (!isRecord(exception)) return ["exception must be an object"];
  if (!Array.isArray(exception.advisory_ids) || !exception.advisory_ids.length
      || exception.advisory_ids.some((id) => !/^(GHSA-[0-9A-Z-]+|CVE-\d{4}-\d+)$/i.test(id))
      || new Set(exception.advisory_ids.map((id) => String(id).toUpperCase())).size !== exception.advisory_ids.length) {
    errors.push("advisory_ids must contain GHSA or CVE identifiers");
  }
  for (const field of ["package", "version", "exposure", "responsible"]) {
    if (!nonEmptyString(exception[field])) errors.push(`${field} must be a non-empty string`);
  }
  if (!Array.isArray(exception.dependency_chain) || !exception.dependency_chain.length
      || exception.dependency_chain.some((entry) => !nonEmptyString(entry))
      || (nonEmptyString(exception.package) && exception.dependency_chain.at(-1) !== exception.package)) {
    errors.push("dependency_chain must be a non-empty package path ending in package");
  }
  if (!/^((backend|frontend):(all|omit-dev))$/.test(exception.environment ?? "")) {
    errors.push("environment must identify backend/frontend and all/omit-dev");
  } else if (project && mode && exception.environment !== `${project}:${mode}`) {
    errors.push(`environment does not match ${project}:${mode}`);
  }
  if (!Array.isArray(exception.mitigations) || !exception.mitigations.length
      || exception.mitigations.some((item) => !nonEmptyString(item))) {
    errors.push("mitigations must contain at least one non-empty string");
  }
  if (!isRecord(exception.approval)) {
    errors.push("approval must be an object");
  } else {
    if (!nonEmptyString(exception.approval.approver)) errors.push("approval.approver must be a non-empty string");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exception.approval.date ?? "")
        || !Number.isFinite(Date.parse(`${exception.approval.date}T00:00:00Z`))
        || new Date(`${exception.approval.date}T00:00:00Z`).toISOString().slice(0, 10) !== exception.approval.date) {
      errors.push("approval.date must be a valid UTC calendar date");
    } else if (Date.parse(`${exception.approval.date}T00:00:00Z`) > now.getTime()) {
      errors.push("approval.date cannot be in the future");
    }
    if (!nonEmptyString(exception.approval.reference)) errors.push("approval.reference must be a non-empty URL");
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(exception.expires_at ?? "")
      || !Number.isFinite(Date.parse(exception.expires_at))
      || new Date(exception.expires_at).toISOString().replace(/\.000Z$/, "Z") !== exception.expires_at) {
    errors.push("expires_at must be a UTC timestamp");
  } else if (Date.parse(exception.expires_at) <= now.getTime()) {
    errors.push("exception has expired");
  }
  return errors;
}

function extractAdvisoryIds(via) {
  const ids = new Set();
  for (const item of via ?? []) {
    const text = typeof item === "string" ? item : JSON.stringify(item);
    for (const match of text.matchAll(/\b(?:GHSA-[0-9A-Z-]+|CVE-\d{4}-\d+)\b/gi)) {
      ids.add(match[0].toUpperCase());
    }
  }
  return [...ids].sort();
}

export function collectDependencyPaths(tree, targetPackage) {
  if (!isRecord(tree) || !isRecord(tree.dependencies)) return [];
  const rootDependencies = tree.dependencies;
  const found = [];

  function visit(name, node, chain, location, ancestors) {
    if (!isRecord(node) || ancestors.has(node)) return;
    const nextChain = [...chain, name];
    let nodeLocation = typeof node.path === "string" ? node.path.replaceAll("\\", "/") : location;
    if (nodeLocation && !nodeLocation.includes("node_modules/")) {
      nodeLocation = `node_modules/${nodeLocation}`;
    }
    if (name === targetPackage && nonEmptyString(node.version)) {
      found.push({ package: name, version: node.version, dependency_chain: nextChain, location: nodeLocation });
    }
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(node);
    if (!isRecord(node.dependencies)) return;
    for (const [childName, child] of Object.entries(node.dependencies)) {
      let childLocation = typeof child?.path === "string"
        ? child.path.replaceAll("\\", "/")
        : `${nodeLocation || "node_modules"}/node_modules/${childName}`;
      const rootChild = rootDependencies[childName];
      if (nodeLocation === "" && childLocation === `node_modules/node_modules/${childName}`) {
        childLocation = `node_modules/${childName}`;
      } else if (nodeLocation === "" || nodeLocation === "node_modules") {
        childLocation = `node_modules/${childName}`;
      } else if (isRecord(rootChild) && rootChild.version === child?.version) {
        childLocation = `node_modules/${childName}`;
      }
      visit(childName, child, nextChain, childLocation, nextAncestors);
    }
  }

  for (const [name, node] of Object.entries(rootDependencies)) {
    const location = typeof node?.path === "string" ? node.path.replaceAll("\\", "/") : `node_modules/${name}`;
    visit(name, node, [], location, new Set());
  }

  const unique = new Map();
  for (const item of found) {
    unique.set(`${item.version}\u0000${item.dependency_chain.join("\u0000")}\u0000${item.location}`, item);
  }
  return [...unique.values()];
}

export function collectLockedDependencyPaths(lockfile, targetPackage) {
  if (!isRecord(lockfile?.packages) || !isRecord(lockfile.packages[""])) return [];
  const packages = lockfile.packages;
  const root = packages[""];
  const found = [];

  function resolveLocation(parentLocation, name) {
    let prefix = parentLocation;
    for (;;) {
      const candidate = prefix ? `${prefix}/node_modules/${name}` : `node_modules/${name}`;
      if (Object.hasOwn(packages, candidate)) return candidate;
      if (!prefix) return null;
      const ancestor = prefix.lastIndexOf("/node_modules/");
      prefix = ancestor >= 0 ? prefix.slice(0, ancestor) : "";
    }
  }

  function visit(location, chain, ancestors) {
    const entry = packages[location];
    if (!isRecord(entry) || ancestors.has(location)) return;
    const packageName = location.slice(location.lastIndexOf("node_modules/") + "node_modules/".length);
    const nextChain = [...chain, packageName];
    if (packageName === targetPackage && nonEmptyString(entry.version)) {
      found.push({
        package: packageName,
        version: entry.version,
        dependency_chain: nextChain,
        location,
      });
    }
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(location);
    const dependencies = {
      ...(isRecord(entry.dependencies) ? entry.dependencies : {}),
      ...(isRecord(entry.optionalDependencies) ? entry.optionalDependencies : {}),
      ...(isRecord(entry.peerDependencies) ? entry.peerDependencies : {}),
    };
    for (const name of Object.keys(dependencies)) {
      const child = resolveLocation(location, name);
      if (child) visit(child, nextChain, nextAncestors);
    }
  }

  const direct = {
    ...(isRecord(root.dependencies) ? root.dependencies : {}),
    ...(isRecord(root.devDependencies) ? root.devDependencies : {}),
    ...(isRecord(root.optionalDependencies) ? root.optionalDependencies : {}),
  };
  for (const name of Object.keys(direct)) {
    const location = resolveLocation("", name);
    if (location) visit(location, [], new Set());
  }

  const unique = new Map();
  for (const item of found) unique.set(`${item.location}\u0000${item.version}\u0000${item.dependency_chain.join("\u0000")}`, item);
  return [...unique.values()];
}

export function buildAuditFindings(report, dependencyLock, project, mode) {
  if (!isRecord(report) || !isRecord(report.vulnerabilities)) {
    return { error: "audit report has no vulnerabilities object", findings: [] };
  }
  const findings = [];
  const errors = [];
  const environment = `${project}:${mode}`;

  for (const [packageName, vulnerability] of Object.entries(report.vulnerabilities)) {
    if (!isRecord(vulnerability)) {
      errors.push(`invalid npm audit entry for ${packageName}`);
      continue;
    }
    const paths = collectLockedDependencyPaths(dependencyLock, vulnerability.name ?? packageName);
    if (!paths.length) {
      errors.push(`dependency tree has no installed path for ${packageName}`);
      continue;
    }
    const auditedNodes = Array.isArray(vulnerability.nodes) ? vulnerability.nodes : [];
    const matchedPaths = auditedNodes.length
      ? paths.filter((path) => auditedNodes.includes(path.location))
      : paths;
    const selectedPaths = matchedPaths.length ? matchedPaths : paths;
    const advisoryIds = extractAdvisoryIds(vulnerability.via);
    for (const path of selectedPaths) {
      findings.push({
        package: vulnerability.name ?? packageName,
        version: path.version,
        advisory_ids: advisoryIds,
        dependency_chain: path.dependency_chain,
        environment,
        severity: nonEmptyString(vulnerability.severity) ? vulnerability.severity : "unknown",
        range: nonEmptyString(vulnerability.range) ? vulnerability.range : null,
      });
    }
  }
  return { findings, errors };
}

function sameStrings(left, right) {
  return Array.isArray(left) && Array.isArray(right)
    && stableStringify([...left].sort()) === stableStringify([...right].sort());
}

function matchingExceptions(finding, exceptions) {
  return exceptions.filter((exception) => exception.package === finding.package
    && exception.version === finding.version
    && exception.environment === finding.environment
    && Array.isArray(exception.advisory_ids)
    && Array.isArray(finding.advisory_ids)
    && stableStringify(exception.advisory_ids.map((id) => String(id).toUpperCase()).sort())
      === stableStringify(finding.advisory_ids.map((id) => String(id).toUpperCase()).sort())
    && sameStrings(exception.dependency_chain, finding.dependency_chain));
}

function safeFinding(finding, classification, reason, exception) {
  const result = {
    package: finding.package,
    version: finding.version,
    advisory_ids: finding.advisory_ids,
    dependency_chain: finding.dependency_chain,
    environment: finding.environment,
    severity: finding.severity,
    range: finding.range,
    classification,
    reason,
  };
  if (exception) {
    result.exception = {
      responsible: exception.responsible,
      mitigations: exception.mitigations,
      approver: exception.approval.approver,
      approvalDate: exception.approval.date,
      approvalReference: exception.approval.reference,
      expiresAt: exception.expires_at,
    };
  }
  return result;
}

export async function evaluateAuditData({
  report,
  auditExitCode,
  dependencyLock,
  project,
  mode,
  exceptions,
  changedExceptions = [],
  context = {},
  verifyApproval = async () => ({ ok: false, technical: true, reason: "approval verifier unavailable" }),
  now = new Date(),
}) {
  const environment = `${project}:${mode}`;
  const output = {
    project,
    environment,
    auditExitCode,
    status: "pass",
    classification: "Remediado",
    findings: [],
    errors: [],
  };

  if (!Number.isInteger(auditExitCode) || auditExitCode < 0 || auditExitCode > 1) {
    output.status = "error";
    output.classification = "Error técnico";
    output.errors.push("npm audit command failed or returned an unsupported exit code");
    return output;
  }
  if (!isRecord(report) || !Number.isInteger(report.auditReportVersion) || !isRecord(report.vulnerabilities)) {
    output.status = "error";
    output.classification = "Error técnico";
    output.errors.push("npm audit output is not a valid audit report");
    return output;
  }
  if (auditExitCode === 1 && Object.keys(report.vulnerabilities).length === 0) {
    output.status = "error";
    output.classification = "Error técnico";
    output.errors.push("npm audit exited non-zero without a vulnerability report");
    return output;
  }

  const parsed = buildAuditFindings(report, dependencyLock, project, mode);
  if (parsed.error || parsed.errors.length) {
    output.status = "error";
    output.classification = "Error técnico";
    output.errors.push(...(parsed.errors ?? [parsed.error]));
    return output;
  }

  for (const exception of exceptions) {
    const shapeErrors = validateExceptionShape(exception, { now });
    if (shapeErrors.length) {
      output.status = "fail";
      output.classification = "No conforme";
      output.errors.push(...shapeErrors.map((error) => `exception rejected: ${error}`));
    }
  }

  const relevantExceptions = exceptions.filter((exception) => exception?.environment === environment);
  for (const exception of relevantExceptions) {
    const shapeErrors = validateExceptionShape(exception, { project, mode, now });
    if (shapeErrors.length) {
      output.status = "fail";
      output.classification = "No conforme";
      output.errors.push(...shapeErrors.map((error) => `exception rejected: ${error}`));
    }
  }

  const used = new Set();
  for (const finding of parsed.findings) {
    const candidates = matchingExceptions(finding, relevantExceptions);
    if (candidates.length !== 1) {
      output.status = "fail";
      output.findings.push(safeFinding(
        finding,
        "Nuevo/no autorizado",
        candidates.length === 0 ? "no exact, current exception matches this finding" : "duplicate exact exceptions",
      ));
      continue;
    }
    const exception = candidates[0];
    used.add(exception);
    const shapeErrors = validateExceptionShape(exception, { project, mode, now });
    if (shapeErrors.length) {
      output.status = "fail";
      const classification = shapeErrors.includes("exception has expired")
        ? "Excepción vencida"
        : "Nuevo/no autorizado";
      output.findings.push(safeFinding(finding, classification, shapeErrors.join("; ")));
      continue;
    }
    const isChanged = changedExceptions.some((record) => stableStringify(record) === stableStringify(exception));
    const approval = await verifyApproval(exception, { ...context, isChanged, currentException: exception });
    if (!approval.ok) {
      output.status = approval.technical ? "error" : "fail";
      output.findings.push(safeFinding(
        finding,
        approval.technical ? "Error técnico" : "Nuevo/no autorizado",
        approval.reason,
      ));
      continue;
    }
    output.findings.push(safeFinding(
      finding,
      "Excepción temporal aprobada",
      `valid until ${exception.expires_at}`,
      exception,
    ));
  }

  for (const exception of relevantExceptions) {
    if (!used.has(exception)) {
      output.status = "fail";
      output.errors.push(`unused or out-of-scope exception for ${exception.package ?? "unknown package"}`);
    }
  }
  if (!parsed.findings.length && auditExitCode !== 0) {
    output.status = "error";
    output.errors.push("npm audit exit code and parsed findings are inconsistent");
  }
  if (output.status === "error") {
    output.classification = "Error técnico";
  } else if (output.status === "fail") {
    output.classification = output.findings.some((finding) => finding.classification === "Excepción vencida")
      || output.errors.some((error) => error.includes("exception has expired"))
      ? "Excepción vencida"
      : "Nuevo/no autorizado";
  } else {
    output.classification = parsed.findings.length ? "Excepción temporal aprobada" : "Remediado";
  }
  return output;
}

function registryChangedRecords(baseSha, currentRecords, root, run = spawnSync) {
  if (!baseSha || ZERO_SHA.test(baseSha)) return [...currentRecords];
  const baseCommit = run("git", ["cat-file", "-e", `${baseSha}^{commit}`], { cwd: root, encoding: "utf8" });
  if (baseCommit.error || baseCommit.status !== 0) throw new Error("comparison base commit is unavailable");
  const baseFile = run("git", ["show", `${baseSha}:${EXCEPTION_REGISTRY}`], { cwd: root, encoding: "utf8" });
  let baseRecords = [];
  if (baseFile.status === 0) {
    const parsed = JSON.parse(baseFile.stdout);
    if (!Array.isArray(parsed)) throw new Error("base exception registry is not an array");
    baseRecords = parsed;
  } else {
    const exists = run("git", ["cat-file", "-e", `${baseSha}:${EXCEPTION_REGISTRY}`], { cwd: root, encoding: "utf8" });
    if (!exists.error && exists.status === 0) throw new Error("could not read base exception registry");
  }
  const old = new Set(baseRecords.map(stableStringify));
  return currentRecords.filter((record) => !old.has(stableStringify(record)));
}

function parseJsonOutput(result, description) {
  if (result.error || result.signal || typeof result.stdout !== "string") {
    throw new Error(`${description} command did not produce output`);
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(`${description} output is invalid JSON`);
  }
}

function runCommand(command, args, options) {
  return spawnSync(command, args, { ...options, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
}

export async function verifyApprovalEvidence(exception, context, fetchImpl = globalThis.fetch) {
  const reference = exception?.approval?.reference;
  let url;
  try {
    url = new URL(reference);
  } catch {
    return { ok: false, reason: "approval reference is not a valid URL" };
  }
  const serverUrl = context.serverUrl ?? "https://github.com";
  const expectedOrigin = new URL(serverUrl).origin;
  const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)$/);
  const reviewMatch = url.hash.match(/^#pullrequestreview-(\d+)$/);
  const [owner, repo, number] = match?.slice(1) ?? [];
  const reviewId = reviewMatch?.[1];
  if (url.origin !== expectedOrigin || !owner || !repo || !number || !reviewId) {
    return { ok: false, reason: "approval reference must identify a GitHub pull-request review" };
  }
  if (context.repository && `${owner}/${repo}`.toLowerCase() !== context.repository.toLowerCase()) {
    return { ok: false, reason: "approval reference points outside the current repository" };
  }
  if (!fetchImpl || !nonEmptyString(context.token) || !nonEmptyString(context.apiUrl)) {
    return { ok: false, technical: true, reason: "GitHub read-only approval evidence is unavailable" };
  }
  const apiBase = context.apiUrl.replace(/\/+$/, "");
  const headers = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${context.token}`,
    "x-github-api-version": "2022-11-28",
  };
  async function get(path) {
    let response;
    try {
      response = await fetchImpl(`${apiBase}${path}`, { headers });
    } catch {
      throw new Error("GitHub API request failed");
    }
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
    return response.json();
  }

  try {
    const pull = await get(`/repos/${owner}/${repo}/pulls/${number}`);
    if (!pull?.user?.login || !pull?.head?.sha) throw new Error("pull request identity is incomplete");
    const reviews = [];
    for (let page = 1; page <= 100; page++) {
      const batch = await get(`/repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100&page=${page}`);
      if (!Array.isArray(batch)) throw new Error("pull request reviews response is invalid");
      reviews.push(...batch);
      if (batch.length < 100) break;
      if (page === 100) throw new Error("pull request review pagination limit exceeded");
    }
    const review = reviews.find((item) => String(item.id) === reviewId);
    if (!review || review.html_url !== reference || !review.user?.login) {
      return { ok: false, reason: "referenced approval review is absent or mismatched" };
    }
    const approver = exception.approval.approver.toLowerCase();
    if (review.user.login.toLowerCase() !== approver || review.state !== "APPROVED") {
      return { ok: false, reason: "referenced review does not approve the exception as its named approver" };
    }
    if (pull.user.login.toLowerCase() === approver) {
      return { ok: false, reason: "pull-request author cannot approve their own exception" };
    }
    const latestReview = reviews
      .filter((item) => item.user?.login?.toLowerCase() === approver && nonEmptyString(item.submitted_at))
      .sort((left, right) => String(left.submitted_at).localeCompare(String(right.submitted_at))
        || Number(left.id) - Number(right.id))
      .at(-1);
    if (latestReview?.id !== review.id || latestReview.state !== "APPROVED"
        || review.commit_id !== pull.head.sha) {
      return { ok: false, reason: "approval is not the latest approval of the current pull-request head" };
    }
    if (exception.approval.date !== review.submitted_at?.slice(0, 10)) {
      return { ok: false, reason: "approval date does not match the recorded review date" };
    }

    const currentPR = context.eventName === "pull_request";
    if (context.isChanged && currentPR) {
      if (String(context.prNumber) !== number || context.prHeadSha !== pull.head.sha) {
        return { ok: false, reason: "changed exception is not approved on this pull request head" };
      }
    } else {
      if (!pull.merged_at) return { ok: false, reason: "exception approval pull request was not merged" };
      const files = [];
      for (let page = 1; page <= 100; page++) {
        const batch = await get(`/repos/${owner}/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
        if (!Array.isArray(batch)) throw new Error("pull request files response is invalid");
        files.push(...batch);
        if (batch.length < 100) break;
        if (page === 100) throw new Error("pull request file pagination limit exceeded");
      }
      if (!files.some((file) => file.filename === EXCEPTION_REGISTRY)) {
        return { ok: false, reason: "approval pull request did not change the exception registry" };
      }
      const content = await get(`/repos/${owner}/${repo}/contents/${EXCEPTION_REGISTRY}?ref=${encodeURIComponent(pull.head.sha)}`);
      if (content.encoding !== "base64" || typeof content.content !== "string") {
        throw new Error("pull request exception registry content is unavailable");
      }
      const records = JSON.parse(Buffer.from(content.content, "base64").toString("utf8"));
      if (!Array.isArray(records) || !records.some((record) => stableStringify(record) === stableStringify(exception))) {
        return { ok: false, reason: "approved pull request does not contain this exact exception" };
      }
      if (context.eventName === "push" && context.testedSha) {
        if (!pull.merge_commit_sha) return { ok: false, reason: "approval pull request has no merged commit identity" };
        const merged = runCommand("git", ["merge-base", "--is-ancestor", pull.merge_commit_sha, context.testedSha], { cwd: context.root });
        if (merged.error || merged.status !== 0) {
          return { ok: false, reason: "approved exception pull request is not in the tested push history" };
        }
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, technical: true, reason: "GitHub approval evidence could not be verified" };
  }
}

export async function evaluateProject({
  root,
  repositoryRoot = resolve(root, ".."),
  project,
  evidenceDirectory,
  context,
  commandRunner = runCommand,
}) {
  const registryPath = resolve(repositoryRoot, EXCEPTION_REGISTRY);
  const exceptions = JSON.parse(readFileSync(registryPath, "utf8"));
  if (!Array.isArray(exceptions)) throw new Error("current exception registry is not an array");
  const changedExceptions = registryChangedRecords(context.comparisonBaseSha, exceptions, repositoryRoot);
  const identity = {
    prHeadSha: context.prHeadSha || null,
    prBaseSha: context.prBaseSha || null,
    comparisonBaseSha: context.comparisonBaseSha || null,
    testedSha: context.testedSha || null,
    runId: context.runId || null,
    runAttempt: context.runAttempt || null,
  };
  const treeResult = commandRunner("npm", ["ls", "--all", "--json"], { cwd: root });
  let dependencyLock;
  let treeError = null;
  try {
    if (treeResult.status !== 0) throw new Error("npm dependency tree command failed");
    const tree = parseJsonOutput(treeResult, "npm ls");
    if (!isRecord(tree) || !isRecord(tree.dependencies)) throw new Error("npm dependency tree is incomplete");
    dependencyLock = JSON.parse(readFileSync(resolve(root, "package-lock.json"), "utf8"));
    if (!isRecord(dependencyLock.packages)) throw new Error("package-lock does not include installed package paths");
  } catch {
    treeError = "npm dependency tree or lockfile could not be verified";
  }

  mkdirSync(resolve(evidenceDirectory, "audits"), { recursive: true });
  const summaries = [];
  for (const mode of MODES) {
    const args = ["audit", "--json"];
    if (mode === "omit-dev") args.push("--omit=dev");
    const result = commandRunner("npm", args, { cwd: root });
    let report;
    let parseError = null;
    try {
      report = parseJsonOutput(result, `npm audit ${mode}`);
    } catch {
      parseError = "npm audit command or JSON report could not be verified";
    }

    let summary;
    if (treeError) {
      summary = {
        project,
        environment: `${project}:${mode}`,
        status: "error",
        classification: "Error técnico",
        auditExitCode: result.status,
        findings: [],
        errors: [treeError],
      };
    } else if (parseError) {
      summary = {
        project,
        environment: `${project}:${mode}`,
        status: "error",
        classification: "Error técnico",
        auditExitCode: result.status,
        findings: [],
        errors: [parseError],
      };
    } else {
      summary = await evaluateAuditData({
        report,
        auditExitCode: result.status,
        dependencyLock,
        project,
        mode,
        exceptions,
        changedExceptions,
        context,
        verifyApproval: (exception, verificationContext) =>
          verifyApprovalEvidence(exception, { ...context, ...verificationContext }),
      });
    }
    summary.identity = identity;
    summaries.push(summary);
    writeFileSync(
      resolve(evidenceDirectory, "audits", `${project}-${mode}.json`),
      `${JSON.stringify(summary, null, 2)}\n`,
    );
  }
  return {
    project,
    status: summaries.every((summary) => summary.status === "pass") ? "pass" : "fail",
    reports: summaries,
  };
}

function argumentsFromCli(argv) {
  const values = new Map();
  for (let index = 2; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || !value) throw new Error("arguments must be provided as --name value pairs");
    values.set(key.slice(2), value);
  }
  for (const key of ["root", "project", "evidence-dir"]) {
    if (!values.has(key)) throw new Error(`missing required argument --${key}`);
  }
  return values;
}

async function main() {
  const args = argumentsFromCli(process.argv);
  const packageRoot = resolve(args.get("root"));
  const repositoryRoot = resolve(packageRoot, "..");
  const context = {
    eventName: process.env.GITHUB_EVENT_NAME,
    repository: process.env.GITHUB_REPOSITORY,
    serverUrl: process.env.GITHUB_SERVER_URL,
    apiUrl: process.env.GITHUB_API_URL,
    token: process.env.GITHUB_TOKEN,
    prNumber: process.env.PR_NUMBER,
    prHeadSha: process.env.PR_HEAD_SHA,
    testedSha: process.env.TESTED_SHA,
    comparisonBaseSha: process.env.COMPARISON_BASE_SHA,
    runId: process.env.GITHUB_RUN_ID,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT,
    root: repositoryRoot,
  };
  const result = await evaluateProject({
    root: packageRoot,
    repositoryRoot,
    project: args.get("project"),
    evidenceDirectory: resolve(args.get("evidence-dir")),
    context,
  });
  console.log(`${result.project} npm audit: ${result.status}`);
  if (result.status !== "pass") {
    for (const report of result.reports) {
      for (const error of report.errors) console.error(`${report.environment}: ${error}`);
      for (const finding of report.findings.filter((item) => item.classification !== "Excepción temporal aprobada")) {
        console.error(`${report.environment}: ${finding.package} ${finding.version} ${finding.classification}`);
      }
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(() => {
    console.error("npm audit evaluation failed closed due to an input or technical error");
    process.exitCode = 1;
  });
}
