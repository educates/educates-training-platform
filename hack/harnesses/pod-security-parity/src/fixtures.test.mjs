import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXTURES } from "./fixtures.mjs";

// The checks Pod Security Admission registers, with the level each belongs
// to, as policy.DefaultChecks() of k8s.io/pod-security-admission gives them
// in Kubernetes 1.36.
const CHECKS = {
  privileged: "baseline",
  hostNamespaces: "baseline",
  hostPathVolumes: "baseline",
  hostPorts: "baseline",
  capabilities_baseline: "baseline",
  appArmorProfile: "baseline",
  seLinuxOptions: "baseline",
  procMount: "baseline",
  seccompProfile_baseline: "baseline",
  sysctls: "baseline",
  windowsHostProcess: "baseline",
  hostProbesAndHostLifecycle: "baseline",
  allowPrivilegeEscalation: "restricted",
  capabilities_restricted: "restricted",
  runAsNonRoot: "restricted",
  runAsUser: "restricted",
  seccompProfile_restricted: "restricted",
  restrictedVolumes: "restricted",
  procMount_restricted: "restricted",
};

// Verdicts no pod can get from a check at its level. The API server refuses
// a procMount other than Default unless spec.hostUsers is false, and the
// baseline procMount check admits every procMount when it is false.
const UNREACHABLE = new Set(["procMount:denied"]);

const LEVELS = ["baseline", "restricted"];
const VERDICTS = ["admitted", "denied"];

test("every fixture has a name of its own", () => {
  const names = FIXTURES.map((f) => f.name);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test("every fixture expects admitted or denied at both levels", () => {
  for (const f of FIXTURES) {
    for (const level of LEVELS) assert.ok(VERDICTS.includes(f.expect?.[level]), `${f.name} at ${level}: ${f.expect?.[level]}`);
  }
});

test("every fixture's manifest carries the fixture's name and kind", () => {
  for (const f of FIXTURES) {
    assert.equal(f.manifest.metadata.name, f.name);
    assert.equal(f.manifest.kind, f.kind, f.name);
  }
});

test("every fixture names the Pod Security checks it exercises", () => {
  for (const f of FIXTURES) {
    assert.ok(f.checks.length > 0, f.name);
    for (const check of f.checks) assert.ok(check in CHECKS, `${f.name} names unknown check ${check}`);
  }
});

test("every Pod Security check has a pod it admits and a pod it denies, at its level", () => {
  const missing = [];
  for (const [check, level] of Object.entries(CHECKS)) {
    for (const verdict of VERDICTS) {
      if (UNREACHABLE.has(`${check}:${verdict}`)) continue;
      const covered = FIXTURES.some((f) => f.kind === "Pod" && f.checks.includes(check) && f.expect[level] === verdict);
      if (!covered) missing.push(`${check} ${verdict} at ${level}`);
    }
  }
  assert.deepEqual(missing, []);
});
