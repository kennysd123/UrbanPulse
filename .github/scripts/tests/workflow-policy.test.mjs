import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const workflow = readFileSync(join(scriptDirectory, "..", "..", "workflows", "ci.yml"), "utf8");

test("pins every external GitHub Action to a full commit SHA", () => {
  const refs = [...workflow.matchAll(/^\s+uses:\s+([^@\s]+)@([^\s#]+)\s*$/gm)];
  assert.ok(refs.length >= 3);
  for (const [, action, sha] of refs) {
    assert.match(action, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);
    assert.match(sha, /^[a-f0-9]{40}$/);
  }
});

test("keeps CI read-only and excludes deployment and lifecycle operations", () => {
  assert.match(workflow, /^permissions:\s*\n\s+contents:\s+read\s*\n\s+pull-requests:\s+read/m);
  assert.doesNotMatch(workflow, /pull_request_target|id-token:\s*write|\$\{\{\s*secrets\./i);
  assert.doesNotMatch(workflow, /^\s*(?:git\s+(?:add|commit|push|merge|rebase)(?:\s|$)|openspec\s+(?:sync|archive)(?:\s|$)|npm\s+(?:update|audit\s+fix)(?:\s|$)|deploy(?:ment)?(?:\s|$))/im);
  assert.match(workflow, /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/);
  assert.match(workflow, /actions\/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce/);
  assert.match(workflow, /actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
});

test("uses parallel pinned Linux jobs, lockfile-only download caches and 14-day evidence", () => {
  assert.equal((workflow.match(/runs-on:\s+ubuntu-24\.04/g) ?? []).length, 2);
  assert.match(workflow, /NODE_VERSION:\s+"24\.22\.3"/);
  assert.match(workflow, /NPM_VERSION:\s+"11\.19\.1"/);
  assert.match(workflow, /cache-dependency-path:\s+backend\/package-lock\.json/);
  assert.match(workflow, /cache-dependency-path:\s+frontend\/package-lock\.json/);
  assert.equal((workflow.match(/package-manager-cache:\s+false/g) ?? []).length, 2);
  assert.equal((workflow.match(/retention-days:\s+14/g) ?? []).length, 2);
  assert.match(workflow, /cancel-in-progress:\s+\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}/);
});

test("separates the coverage run from TAP verification and includes independent M08", () => {
  assert.equal((workflow.match(/npm run coverage/g) ?? []).length, 1);
  assert.doesNotMatch(workflow, /npm\s+test/);
  assert.match(workflow, /verify-sec02-report\.mjs/);
  assert.match(workflow, /-HuellaCf01Previa "\$CF01_REFERENCE_HASH"/);
  assert.match(workflow, /CF01_REFERENCE_SHA:\s+"d592f6d2b28f7c3b944ef5df7c7f419ee4d63072"/);
  assert.match(workflow, /git archive "\$CF01_REFERENCE_SHA" backend\/package\.json backend\/tsconfig\.json backend\/src backend\/test/);
});

test("finalizers mark runtime-recording failures partial and fail the job", () => {
  assert.equal((workflow.match(/metadata\.complete = required\.every\(\(value\) => value === "success"\) && metadata\.errors\.length === 0/g) ?? []).length, 2);
  assert.equal((workflow.match(/if \(metadata\.result !== "pass"\) process\.exitCode = 1/g) ?? []).length, 2);
});

test("scans history and synthetic secret fixtures with redacted, sanitized Gitleaks reports", () => {
  assert.match(workflow, /synthetic_secret='AKIA[A-Z2-7]{8}'\s+synthetic_secret\+='[A-Z2-7]{8}'/);
  assert.match(workflow, /SYNTHETIC_SECRET="\$synthetic_secret" node/);
  assert.match(workflow, /const secret = process\.env\.SYNTHETIC_SECRET/);
  assert.match(workflow, /finding\.RuleID === "aws-access-token"/);
  assert.match(workflow, /if: \$\{\{ always\(\) && steps\.gitleaks_smoke\.outcome == 'success' \}\}/);
  assert.match(workflow, /"\$GITLEAKS_BIN"\s+git/);
  assert.match(workflow, /--log-opts "\$log_range"/);
  assert.equal((workflow.match(/--redact=100/g) ?? []).length, 2);
  assert.match(workflow, /findings,\s+valuesRedacted:\s+true/);
  assert.doesNotMatch(workflow, /scan-secrets\.mjs/);
});
