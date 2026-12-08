Kyverno Policies
================

This directory holds the Kyverno policies the session-manager chart bundles.
They are `ValidatingPolicy` resources of `policies.kyverno.io`, the policy type
Kyverno 1.19 recommends in place of the legacy `ClusterPolicy` of `kyverno.io`.
The chart applies them in two independent ways, mirroring the split in version
3 between `01-clusterpolicies.yaml` and `06-secrets.yaml`.

Cluster policies
----------------

The policies under `cluster-policies/` are vendored from the
`pod-security-vpol` set of
[kyverno/policies](https://github.com/kyverno/policies), from the branch
`release-1.19`, which matches the Kyverno version the operator bundles,
`KyvernoAppVersion` in `installer/operator/vendored-charts/embed.go`.
Both Pod Security Standards profiles are installed whenever
`clusterSecurity.policyEngine` is `Kyverno`. This is because workshops do not
pick a profile, so both must be present.

The upstream files carry `validationActions: [Audit]`, and the
`kyverno-cluster-policies.yaml` chart template renders every bundled policy
with `validationActions: [Deny]` instead, so a pod that breaks the profile its
namespace must satisfy is rejected. Leave the action of the files as upstream
has it, so that refreshing them stays a plain copy.

The upstream policies ship without a namespace scope and would match every pod
in the cluster, those of the system namespaces included. The legacy
`ClusterPolicy` path was narrowed by the `resourceFilters` config map of
Kyverno, but a `ValidatingPolicy` compiles to a native
`ValidatingAdmissionPolicy` and ignores those filters.

The chart template therefore injects a `spec.matchConstraints.namespaceSelector`
matching the labels session-manager puts on the namespaces it manages, as the
version 3 `ClusterPolicy` scoping did. The labels are:

* `training.educates.dev/policy.engine` - The policy engine in lower case,
  `kyverno`.
* `training.educates.dev/policy.name` - One of the profiles the namespace must
  satisfy. A `restricted` namespace must also satisfy baseline, so the
  baseline profile selects `baseline` and `restricted`, and the restricted
  profile selects `restricted` alone.

The policies come from these upstream directories:

* `cluster-policies/baseline/` - From `pod-security-vpol/baseline/*`, the Pod
  Security Standards baseline profile.
* `cluster-policies/restricted/` - From `pod-security-vpol/restricted/*`, the
  Pod Security Standards restricted profile.

The upstream `pod-security-vpol` baseline drops the alternate
`disallow-host-ports-range` policy that the CEL set carried, folding it into
`disallow-host-ports`. The bundle follows that curation, as
`disallow-host-ports` rejects every non-zero `hostPort`, which covers
everything the range policy rejected.

Workshop policies
-----------------

The policies under `workshop-policies/` are concatenated into the
`kyverno-policies.yaml` key of the `educates-config` secret when
`workshopSecurity.rulesEngine` is `Kyverno`. session-manager reads the stream
and creates a copy of each policy for each workshop environment, named
`educates-environment-<env>-<policy>`, as `handlers/kyverno_rules.py` of
session-manager does. They are not applied across the cluster.

Each copy is scoped to the session namespaces of its workshop environment with
`spec.matchConstraints.namespaceSelector`. Its action follows the
`session.namespaces.security.rules.action` of the workshop, overriding the
action of the bundled file, so `enforce` gives `Deny` and `audit` gives
`Audit`.

The policies come from these sources:

* `disallow-cri-sock-mount.yaml`, `disallow-empty-ingress-host.yaml`,
  `restrict-service-external-ips.yaml` and `restrict-node-port.yaml` - From
  `best-practices-vpol/*` of `kyverno/policies`.
* `disallow-localhost-services.yaml`, `prevent-cr8escape.yaml` and
  `restrict-loadbalancer.yaml` - From `other-vpol/*` of `kyverno/policies`.
* `disallow-ingress-nginx-custom-snippets.yaml`, `restrict-annotations.yaml`
  and `restrict-ingress-paths.yaml` - Ported by hand to `ValidatingPolicy` from
  `nginx-ingress-cel/*`, which has no `-vpol` variant.
* `require-ingress-session-name.yaml` - Written for Educates, rewritten from
  the legacy JMESPath `ClusterPolicy` to `ValidatingPolicy` CEL. It reads the
  session name from `namespaceObject`.

User-supplied workshop policies
-------------------------------

The policies in `workshopSecurity.additionalKyvernoPolicies` are copied for
each workshop environment in the same way. A policy of a new type, such as
`ValidatingPolicy`, is scoped natively. A legacy `ClusterPolicy` is still
scoped but deprecated, and session-manager logs a warning and continues.

This follows the timeline of Kyverno, which deprecates `ClusterPolicy` in 1.18
and removes it in 1.20. Educates will drop support for a workshop
`ClusterPolicy` on the same schedule, so migrate them to `ValidatingPolicy`.

Policies maintained by hand
---------------------------

The three nginx-ingress policies and `require-ingress-session-name` have no
upstream `-vpol` variant, so they are maintained here by hand. When refreshing
the bundle, do not overwrite them from upstream.

`disallow-ingress-nginx-custom-snippets` matches both config maps and
ingresses. Its two original rules became one policy, whose validations are
each guarded by `request.kind.kind`.

Note that these are security-critical CEL expressions. Validate them against
real resources, not only by rendering the chart.

Refreshing the bundle
---------------------

Re-vendor the policies whenever the bundled Kyverno chart is bumped in
`installer/operator/vendored-charts/`. The branch must match the new
`KyvernoAppVersion`, so Kyverno `v1.19.x` takes the branch `release-1.19`.

To get the policies, clone the matching release branch by running:

```
git clone --depth 1 --branch release-1.NN https://github.com/kyverno/policies
```

Replace the YAML under `cluster-policies/` and `workshop-policies/` with the
files of the `*-vpol` directories, keeping the file names flat. Drop the
directory of each policy and its `kustomization.yaml`, `.chainsaw-test`,
`.kyverno-test` and `artifacthub-pkg.yml` helpers, and copy only the files
listed above. Leave the four policies maintained by hand untouched.

To check the result, render the session-manager chart by running:

```
helm template session-manager installer/charts/educates-training-platform/charts/session-manager --set global.clusterIngress.domain=educates.test --set global.clusterSecurity.policyEngine=Kyverno --set workshopSecurity.rulesEngine=Kyverno
```

The cluster policies should render as `ValidatingPolicy` resources with
`validationActions: [Deny]`, the `kyverno-policies.yaml` key of the secret
should render, and the names of the policies in its stream should be
unchanged. This is because session-manager names each copy after its policy,
and the `exclude` list of a workshop names the policies.

To refresh the session-manager subchart tarball the operator embeds, run:

```
make -C installer/operator package-local-charts
```

Then update the branch and the sources listed above.
