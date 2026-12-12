import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeCase } from "./verdict.mjs";

const admitted = { verdict: "admitted" };
const deniedByKyverno = { verdict: "denied", by: ["restrict-volume-types"], message: "Only the following types of volumes may be used" };
const deniedByPodSecurity = { verdict: "denied", by: ["PodSecurity"], message: 'violates PodSecurity "restricted:latest"' };

function pod(name, expect, extra = {}) {
  return { name, kind: "Pod", checks: ["restrictedVolumes"], expect, ...extra };
}

test("a pod both engines treat as expected passes", () => {
  const result = judgeCase(pod("nfs-volume", { baseline: "admitted", restricted: "denied" }), "restricted", {
    kyverno: deniedByKyverno,
    podSecurity: deniedByPodSecurity,
  }, "v1.36.4");
  assert.equal(result.status, "pass", result.detail);
});

test("Kyverno denying a pod Pod Security admits fails", () => {
  const result = judgeCase(pod("image-volume", { baseline: "admitted", restricted: "admitted" }), "restricted", {
    kyverno: deniedByKyverno,
    podSecurity: admitted,
  }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, "Kyverno denied (restrict-volume-types), Pod Security admitted");
});

test("Kyverno admitting a pod Pod Security denies fails", () => {
  const result = judgeCase(pod("nfs-volume", { baseline: "admitted", restricted: "denied" }), "restricted", {
    kyverno: admitted,
    podSecurity: deniedByPodSecurity,
  }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, "Kyverno admitted, Pod Security denied");
});

test("a fixture the API server refuses as invalid fails, whatever was expected", () => {
  const invalid = { verdict: "invalid", message: 'The Pod "proc-mount-unmasked" is invalid: spec.containers[0].securityContext.procMount: Invalid value' };
  const result = judgeCase(pod("proc-mount-unmasked", { baseline: "denied", restricted: "denied" }), "baseline", {
    kyverno: invalid,
    podSecurity: invalid,
  }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, `the API server refused the fixture: ${invalid.message}`);
});

test("a dry run that could not be made fails with its error", () => {
  const error = { verdict: "error", message: 'namespaces "pss-parity-kyverno-baseline" not found' };
  const result = judgeCase(pod("image-volume", { baseline: "admitted", restricted: "admitted" }), "baseline", {
    kyverno: error,
    podSecurity: admitted,
  }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, `the Kyverno dry run failed: ${error.message}`);
});

test("a case Pod Security decides as expected only from a later Kubernetes is skipped on an earlier one", () => {
  const userNamespaceRoot = {
    name: "run-as-user-zero-user-namespace",
    kind: "Pod",
    checks: ["runAsUser"],
    expect: { baseline: "admitted", restricted: "admitted" },
    podSecuritySince: "1.35",
  };
  const result = judgeCase(userNamespaceRoot, "restricted", { kyverno: admitted, podSecurity: deniedByPodSecurity }, "v1.34.11");
  assert.equal(result.status, "skip");
  assert.equal(result.detail, "Pod Security admits this from Kubernetes 1.35, and the server runs v1.34.11: Kyverno admitted, Pod Security denied");
});

test("a case Pod Security decides as expected from a given Kubernetes is judged on that release and later", () => {
  const userNamespaceRoot = {
    name: "run-as-user-zero-user-namespace",
    kind: "Pod",
    checks: ["runAsUser"],
    expect: { baseline: "admitted", restricted: "admitted" },
    podSecuritySince: "1.35",
  };
  for (const version of ["v1.35.0", "v1.36.4", "v1.40.1"]) {
    const result = judgeCase(userNamespaceRoot, "restricted", { kyverno: admitted, podSecurity: deniedByPodSecurity }, version);
    assert.equal(result.status, "fail", `${version}: ${result.detail}`);
  }
});

test("a workload, which Pod Security only warns about, is judged on Kyverno alone", () => {
  const deployment = { name: "deployment-privileged", kind: "Deployment", checks: ["privileged"], expect: { baseline: "denied", restricted: "denied" } };
  const denied = { verdict: "denied", by: ["disallow-privileged-containers"], message: "Privileged mode is disallowed" };
  assert.equal(judgeCase(deployment, "baseline", { kyverno: denied }, "v1.36.4").status, "pass");
  const result = judgeCase(deployment, "baseline", { kyverno: admitted }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, "Kyverno admitted, the fixture expects denied");
});

test("both engines agreeing against the fixture's expectation fails on the fixture", () => {
  const result = judgeCase(pod("image-volume", { baseline: "admitted", restricted: "admitted" }), "restricted", {
    kyverno: deniedByKyverno,
    podSecurity: deniedByPodSecurity,
  }, "v1.36.4");
  assert.equal(result.status, "fail");
  assert.equal(result.detail, `the fixture expects admitted, but Pod Security denied: violates PodSecurity "restricted:latest"`);
});
