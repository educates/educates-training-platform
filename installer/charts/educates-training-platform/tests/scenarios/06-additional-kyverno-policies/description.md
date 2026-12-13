# Scenario 06 — Bundled + user Kyverno policies, end-to-end

Validates both Kyverno-policy paths the chart supports: cluster-wide
policies installed directly, and the per-workshop rules, which the chart
copies as `educates-deny-<policy>` and `educates-audit-<policy>`, and
whose legacy ClusterPolicy rules session-manager merges into an
`educates-environment-<env>` ClusterPolicy.

## What's tested

Two independent paths land in the cluster:

- **Cluster-wide path** — `clusterSecurity.policyEngine: Kyverno`
  causes the chart to apply both Pod Security Standards profiles
  (baseline + restricted) as cluster-wide ClusterPolicy resources.
- **Per-workshop path** — `workshopSecurity.rulesEngine: Kyverno`
  makes the chart copy the operational policies + the Educates-internal
  `require-ingress-session-name` as `educates-deny-<policy>` and
  `educates-audit-<policy>`, shared by every workshop environment and
  scoped by the labels session-manager puts on session namespaces. A
  legacy ClusterPolicy in `workshopSecurity.additionalKyvernoPolicies`
  goes into the `kyverno-policies.yaml` Secret feed instead, and
  session-manager spawns one `educates-environment-<env>` ClusterPolicy
  per workshop from it, cloning each rule with a namespace selector.

User-supplied extras travel on both paths through
`clusterSecurity.additionalKyvernoPolicies` (installed directly) and
`workshopSecurity.additionalKyvernoPolicies` (appended to the Secret
feed).

The `post-deploy.sh` hook asserts:

- Cluster-wide ClusterPolicies present:
  - `disallow-privileged-containers` (bundled baseline)
  - `require-run-as-nonroot` (bundled restricted)
  - `scenario-06-cluster-marker` (user-supplied via
    `clusterSecurity.additionalKyvernoPolicies`)
- Shared `educates-deny-<policy>` and `educates-audit-<policy>`
  ValidatingPolicy copies present, scoped by the rules action label, for:
  - `no-loadbalancer-service` (bundled operational — the
    `restrict-loadbalancer.yaml` file's policy is named
    `no-loadbalancer-service` upstream)
  - `require-ingress-session-name` (bundled Educates-internal)
  - `scenario-06-workshop-marker-vp` (user-supplied via
    `workshopSecurity.additionalKyvernoPolicies`)
- Per-environment `educates-environment-*` ClusterPolicy present with
  the rule `scenario-06-workshop-marker` (user-supplied legacy
  ClusterPolicy via `workshopSecurity.additionalKyvernoPolicies`)

## Layout

Same as scenario 01 (HTTP, nip.io domain). The user-supplied marker
policies are CEL ClusterPolicies that always evaluate `true` (never
deny anything) — they exist only to be detectable by name.

## Out of scope

- Verifying that the policies actually deny anything in practice —
  that would require crafting offending Pod specs and checking
  Kyverno violation events. The chart-side wiring (rule names reach
  the per-env policy and ClusterPolicies appear cluster-wide) is
  what's under test here, not Kyverno itself.
- Toggle-off coverage for the bundles. With the typed-values shape,
  toggling off is `clusterSecurity.policyEngine: None` /
  `workshopSecurity.rulesEngine: None`. Add a sibling scenario for
  the disabled case if needed.
