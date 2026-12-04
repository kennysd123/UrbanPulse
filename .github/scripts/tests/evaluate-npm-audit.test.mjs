import assert from "node:assert/strict";
import test from "node:test";
import {
  collectLockedDependencyPaths,
  evaluateAuditData,
  stableStringify,
  validateExceptionShape,
  verifyApprovalEvidence,
} from "../evaluate-npm-audit.mjs";

const now = new Date("2026-12-04T00:00:00.000Z");
const dependencyLock = {
  packages: {
    "": { dependencies: { "socket.io-client": "^4.8.4" } },
    "node_modules/socket.io-client": {
      version: "4.8.4",
      dependencies: { "engine.io-client": "^6.6.8" },
    },
    "node_modules/engine.io-client": {
      version: "6.6.8",
      dependencies: { ws: "~8.21.0" },
    },
    "node_modules/ws": { version: "8.22.0" },
  },
};
const auditReport = {
  auditReportVersion: 2,
  vulnerabilities: {
    ws: {
      name: "ws",
      severity: "high",
      via: [{ url: "https://github.com/advisories/GHSA-abcd-1234-wxyz" }],
      nodes: ["node_modules/ws"],
      range: "<8.23.0",
    },
  },
};
const exception = {
  advisory_ids: ["GHSA-ABCD-1234-WXYZ"],
  package: "ws",
  version: "8.22.0",
  dependency_chain: ["socket.io-client", "engine.io-client", "ws"],
  environment: "backend:all",
  exposure: "Node.js server dependency",
  mitigations: ["No public endpoint exposes the affected code path"],
  responsible: "security-owner",
  approval: {
    approver: "independent-reviewer",
    date: "2026-12-03",
    reference: "https://github.com/acme/UrbanPulse/pull/7#pullrequestreview-3",
  },
  expires_at: "2027-01-01T00:00:00Z",
};

function verifier() {
  return async (_record, context) => ({ ok: true, isChanged: context.isChanged });
}

function evaluate(overrides = {}) {
  return evaluateAuditData({
    report: auditReport,
    auditExitCode: 1,
    dependencyLock,
    project: "backend",
    mode: "all",
    exceptions: [],
    verifyApproval: verifier(),
    now,
    ...overrides,
  });
}

test("resolves exact installed version and dependency chain from the lockfile", () => {
  assert.deepEqual(collectLockedDependencyPaths(dependencyLock, "ws"), [{
    package: "ws",
    version: "8.22.0",
    dependency_chain: ["socket.io-client", "engine.io-client", "ws"],
    location: "node_modules/ws",
  }]);
});

test("distinguishes a valid temporary exception from remediation", async () => {
  const result = await evaluate({ exceptions: [exception] });
  assert.equal(result.status, "pass");
  assert.equal(result.classification, "Excepción temporal aprobada");
  assert.equal(result.findings[0].classification, "Excepción temporal aprobada");
  assert.deepEqual(result.findings[0].exception, {
    responsible: exception.responsible,
    mitigations: exception.mitigations,
    approver: exception.approval.approver,
    approvalDate: exception.approval.date,
    approvalReference: exception.approval.reference,
    expiresAt: exception.expires_at,
  });
});

test("clean audit is remediated and needs no exception", async () => {
  const result = await evaluate({
    report: { auditReportVersion: 2, vulnerabilities: {} },
    auditExitCode: 0,
  });
  assert.equal(result.status, "pass");
  assert.equal(result.classification, "Remediado");
});

test("rejects a new vulnerability without an exact exception", async () => {
  const result = await evaluate();
  assert.equal(result.status, "fail");
  assert.equal(result.classification, "Nuevo/no autorizado");
  assert.equal(result.findings[0].classification, "Nuevo/no autorizado");
});

test("rejects expired, incomplete, out-of-environment and out-of-chain exceptions", async (t) => {
  await t.test("expired", async () => {
    const expired = { ...exception, expires_at: "2026-12-03T23:59:59Z" };
    const result = await evaluate({ exceptions: [expired] });
    assert.equal(result.status, "fail");
    assert.equal(result.classification, "Excepción vencida");
    assert.ok(result.errors.some((item) => item.includes("expired")));
  });

  await t.test("incomplete", async () => {
    const incomplete = { ...exception, mitigations: [] };
    const result = await evaluate({ exceptions: [incomplete] });
    assert.equal(result.status, "fail");
    assert.ok(result.errors.some((item) => item.includes("mitigations")));
  });

  await t.test("wrong environment", async () => {
    const wrongEnvironment = { ...exception, environment: "backend:omit-dev" };
    const result = await evaluate({ exceptions: [wrongEnvironment] });
    assert.equal(result.status, "fail");
    assert.equal(result.findings[0].classification, "Nuevo/no autorizado");
  });

  await t.test("wrong chain", async () => {
    const wrongChain = { ...exception, dependency_chain: ["ws"] };
    const result = await evaluate({ exceptions: [wrongChain] });
    assert.equal(result.status, "fail");
    assert.equal(result.findings[0].classification, "Nuevo/no autorizado");
  });
});

test("rejects technical audit errors instead of treating them as clean", async () => {
  const result = await evaluate({
    report: { error: { code: "ENOAUDIT" } },
    auditExitCode: 1,
  });
  assert.equal(result.status, "error");
  assert.equal(result.classification, "Error técnico");
});

test("rejects self-approved or stale PR review evidence", async () => {
  const context = {
    eventName: "pull_request",
    isChanged: true,
    prNumber: "7",
    prHeadSha: "head-1",
    repository: "acme/UrbanPulse",
    serverUrl: "https://github.com",
    apiUrl: "https://api.github.com",
    token: "read-only-test-token",
  };
  const pull = { user: { login: "author" }, head: { sha: "head-1" }, merged_at: null };
  const review = {
    id: 3,
    html_url: exception.approval.reference,
    user: { login: "independent-reviewer" },
    state: "APPROVED",
    commit_id: "head-1",
    submitted_at: "2026-12-03T10:00:00Z",
  };
  const fetchFor = (author, commitId) => async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/pulls/7/reviews")) return Response.json([{ ...review, commit_id: commitId }]);
    if (url.pathname.endsWith("/pulls/7")) return Response.json({ ...pull, user: { login: author } });
    throw new Error("unexpected request");
  };

  const valid = await verifyApprovalEvidence(exception, context, fetchFor("author", "head-1"));
  assert.deepEqual(valid, { ok: true });

  const selfApproved = await verifyApprovalEvidence(exception, context, fetchFor("independent-reviewer", "head-1"));
  assert.equal(selfApproved.ok, false);
  assert.ok(selfApproved.reason.includes("cannot approve"));

  const stale = await verifyApprovalEvidence(exception, context, fetchFor("author", "old-head"));
  assert.equal(stale.ok, false);
  assert.ok(stale.reason.includes("current pull-request head"));
});

test("fails closed when a push cannot retrieve independent GitHub approval evidence", async () => {
  const result = await verifyApprovalEvidence(exception, {
    eventName: "push",
    repository: "acme/UrbanPulse",
    serverUrl: "https://github.com",
    apiUrl: "https://api.github.com",
  });
  assert.equal(result.ok, false);
  assert.equal(result.technical, true);
});

test("validates the UTC expiration and approval fields without coercion", () => {
  assert.deepEqual(validateExceptionShape(exception, { project: "backend", mode: "all", now }), []);
  assert.ok(validateExceptionShape({ ...exception, expires_at: "tomorrow" }, { now }).length > 0);
  assert.equal(
    stableStringify({ b: 2, a: [1, { z: true, c: null }] }),
    '{"a":[1,{"c":null,"z":true}],"b":2}',
  );
});
