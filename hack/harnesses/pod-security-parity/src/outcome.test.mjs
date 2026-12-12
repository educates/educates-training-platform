import assert from "node:assert/strict";
import { test } from "node:test";
import { readOutcome } from "./outcome.mjs";

// The outputs below are kubectl's, captured from 'kubectl create
// --dry-run=server -f -' against Kubernetes 1.36 with the bundled Kyverno
// 1.19.2.

test("a dry run kubectl completes is admitted", () => {
  const outcome = readOutcome({ code: 0, stdout: "pod/good created (server dry run)\n", stderr: "" });
  assert.deepEqual(outcome, { verdict: "admitted" });
});

test("a Kyverno denial names the policy that refused the pod", () => {
  const stderr = `Error from server: error when creating "STDIN": admission webhook "vpol.validate.kyverno.svc-fail-a6ef15e9" denied the request: Policy restrict-volume-types failed: Only the following types of volumes may be used: configMap, csi, downwardAPI, emptyDir, ephemeral, image, persistentVolumeClaim, projected, and secret.\n`;
  const outcome = readOutcome({ code: 1, stdout: "", stderr });
  assert.equal(outcome.verdict, "denied");
  assert.deepEqual(outcome.by, ["restrict-volume-types"]);
  assert.equal(
    outcome.message,
    "Policy restrict-volume-types failed: Only the following types of volumes may be used: configMap, csi, downwardAPI, emptyDir, ephemeral, image, persistentVolumeClaim, projected, and secret.",
  );
});

test("a Kyverno denial by several policies names each of them", () => {
  const stderr = `Error from server: error when creating "STDIN": admission webhook "vpol.validate.kyverno.svc-fail-a6ef15e9" denied the request: Policy restrict-seccomp-strict failed: Use of custom Seccomp profiles is disallowed. The fields spec.containers[*].securityContext.seccompProfile.type, spec.initContainers[*].securityContext.seccompProfile.type, and spec.ephemeralContainers[*].securityContext.seccompProfile.type must be set to \`RuntimeDefault\` or \`Localhost\`, or inherited from spec.securityContext.seccompProfile.type. Windows Pods are exempt.; Policy disallow-capabilities-strict failed: Containers must drop \`ALL\` capabilities. Windows Pods are exempt.; Policy disallow-privilege-escalation failed: Privilege escalation is disallowed.  All containers must set the securityContext.allowPrivilegeEscalation field to \`false\`. Windows Pods are exempt.; Policy require-run-as-nonroot failed: Running as root is not allowed. Every container (spec.containers[*], spec.initContainers[*], and spec.ephemeralContainers[*]) must set securityContext.runAsNonRoot to \`true\`, or inherit \`true\` from spec.securityContext.runAsNonRoot. Neither spec.securityContext.runAsNonRoot nor container-level securityContext.runAsNonRoot may be set to \`false\`, unless the Pod sets spec.hostUsers to \`false\`.\n`;
  const outcome = readOutcome({ code: 1, stdout: "", stderr });
  assert.equal(outcome.verdict, "denied");
  assert.deepEqual(outcome.by, ["restrict-seccomp-strict", "disallow-capabilities-strict", "disallow-privilege-escalation", "require-run-as-nonroot"]);
});

test("a Pod Security denial is read as denied by PodSecurity, with the checks it broke", () => {
  const stderr = `Error from server (Forbidden): error when creating "STDIN": pods "many" is forbidden: violates PodSecurity "restricted:latest": allowPrivilegeEscalation != false (container "main" must set securityContext.allowPrivilegeEscalation=false), unrestricted capabilities (container "main" must set securityContext.capabilities.drop=["ALL"]), runAsNonRoot != true (pod or container "main" must set securityContext.runAsNonRoot=true), seccompProfile (pod or container "main" must set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost")\n`;
  const outcome = readOutcome({ code: 1, stdout: "", stderr });
  assert.equal(outcome.verdict, "denied");
  assert.deepEqual(outcome.by, ["PodSecurity"]);
  assert.match(outcome.message, /^violates PodSecurity "restricted:latest": allowPrivilegeEscalation != false/);
});

test("a pod the API server finds invalid is invalid, not denied", () => {
  const stderr = 'The Pod "invalid" is invalid: spec.containers[0].securityContext.procMount: Invalid value: "Unmasked": `hostUsers` must be false to use `Unmasked`\n';
  const outcome = readOutcome({ code: 1, stdout: "", stderr });
  assert.deepEqual(outcome, { verdict: "invalid", message: stderr.trim() });
});

test("any other failure, such as a missing namespace, is an error, not denied", () => {
  const stderr = 'Error from server (NotFound): error when creating "STDIN": namespaces "capture-missing" not found\n';
  const outcome = readOutcome({ code: 1, stdout: "", stderr });
  assert.deepEqual(outcome, { verdict: "error", message: stderr.trim() });
});
