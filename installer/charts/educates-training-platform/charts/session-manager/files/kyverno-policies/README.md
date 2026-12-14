Kyverno Policies
================

This directory holds the Kyverno policies the session-manager chart bundles.
They are `ValidatingPolicy` resources of `policies.kyverno.io`, the policy type
Kyverno 1.19 recommends in place of the legacy `ClusterPolicy` of `kyverno.io`.
The chart applies the cluster policies across the cluster, and renders copies
of the workshop policies and the workshop object policies, which every
workshop environment shares, scoping each set its own way.

The policies that come from upstream are vendored from the branch
`release-1.20` of [kyverno/policies](https://github.com/kyverno/policies), at
commit `3a7e5e95`, although the operator bundles Kyverno 1.19,
`KyvernoAppVersion` in `installer/operator/vendored-charts/embed.go`. The
policies of that branch need Kyverno 1.19.1 or later, as their
`policies.kyverno.io/minversion` annotation says, so an `External` Kyverno must
be that version or later too. Its Pod Security policies check what Pod
Security Admission checks, which those of `release-1.19` do not. The operator
stays on Kyverno 1.19 because Kyverno 1.20 no longer serves `ClusterPolicy`,
which the `additionalKyvernoPolicies` values still accept.

Cluster policies
----------------

The policies under `cluster-policies/` are vendored from the
`pod-security-vpol` set of `kyverno/policies`. Both Pod Security Standards
profiles are installed whenever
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

The policies follow the Pod Security Standards of Kubernetes 1.35 and later.
On Kubernetes 1.34 they therefore admit a pod that sets `spec.hostUsers` to
`false` and runs as root, which Pod Security Admission of that release refuses.

Most of the policies match pods, the pod controllers and updates of the
ephemeral containers of a pod. `disallow-host-probes`,
`restrict-apparmor-profiles` and `disallow-proc-mount-strict` match pods alone,
and Kyverno applies them to the pod controllers itself. The policies also
evaluate in the background, so the chart gives the reports controller of
Kyverno read access to `pods/ephemeralcontainers`, as the workshop object
policies describe.

To check the cluster policies against Pod Security Admission on a cluster, run
the [Pod Security parity
harness](../../../../../../../hack/harnesses/pod-security-parity/README.md).

Copies of the workshop rules
----------------------------

When `workshopSecurity.rulesEngine` is `Kyverno`, the
`kyverno-workshop-policies.yaml` chart template renders two copies of each
workshop policy and workshop object policy, which every workshop environment
shares. The copy named `educates-deny-<policy>` has
`validationActions: [Deny]`, and the copy named `educates-audit-<policy>` has
`validationActions: [Audit]`, whatever action the file gives.

The copies select what they apply to by labels that session-manager puts on
the session namespaces and workshop objects of each workshop environment, as
`handlers/kyverno_rules.py` of session-manager does:

* `training.educates.dev/security-rules.action` - The
  `session.namespaces.security.rules.action` of the workshop, `enforce` or
  `audit`. The deny copies select any value other than `audit`, and the audit
  copies select `audit`.
* `security-rules.training.educates.dev/<policy>` - Set to `excluded` for each
  policy the workshop lists in `session.namespaces.security.rules.exclude`.
  Neither copy of the policy selects a namespace or object carrying it.

A namespace or object without the labels is therefore under the deny copies.
session-manager replaces any of these labels a workshop sets on its objects, so
that only the workshop definition decides which rules apply to them.

Kyverno labels the reports of a copy `vpol.kyverno.io/<copy>`, and the name
part of a label key may have at most 63 characters. A policy name may
therefore have at most 48 characters, and the chart fails to render with a
message naming a policy whose name is longer.

Before it creates the `environment.objects` of a workshop, session-manager
waits until Kyverno has configured each copy the workshop falls under in its
admission webhook, which the `WebhookConfigured` condition of a copy reports.
This is because Kyverno enforces a policy only once it has done so.

Workshop policies
-----------------

The policies under `workshop-policies/` are concatenated into the
`kyverno-policies.yaml` key of the `educates-config` secret when
`workshopSecurity.rulesEngine` is `Kyverno`, from which session-manager takes
their names. They are not applied across the cluster as they are.

Their copies are scoped with `spec.matchConstraints.namespaceSelector` to the
session namespaces, those labelled `training.educates.dev/component: session`.

The policies come from these sources:

* `disallow-cri-sock-mount.yaml`, `disallow-empty-ingress-host.yaml`,
  `restrict-service-external-ips.yaml` and `restrict-node-port.yaml` - From
  `best-practices-vpol/*` of `kyverno/policies`.
* `disallow-localhost-services.yaml`, `prevent-cr8escape.yaml` and
  `restrict-loadbalancer.yaml` - From `other-vpol/*` of `kyverno/policies`.
* `disallow-ingress-nginx-custom-snippets.yaml`, `restrict-annotations.yaml`
  and `restrict-ingress-paths.yaml` - Ported by hand to `ValidatingPolicy` from
  `nginx-ingress-cel/*` of the branch `release-1.19`, which has no `-vpol`
  variant, and which `release-1.20` no longer holds.
* `require-ingress-session-name.yaml` - Written for Educates, rewritten from
  the legacy JMESPath `ClusterPolicy` to `ValidatingPolicy` CEL. It reads the
  session name from `namespaceObject`.

User-supplied workshop policies
-------------------------------

The policies in `workshopSecurity.additionalKyvernoPolicies` are copied as the
workshop policies are. A legacy `ClusterPolicy` among them gets no shared copy.
It is deprecated, and session-manager logs a warning and copies it for each
workshop environment instead, as `educates-environment-<env>`, scoped to the
session namespaces of the workshop environment.

This follows the timeline of Kyverno, which deprecates `ClusterPolicy` in 1.18
and removes it in 1.20. Educates will drop support for a workshop
`ClusterPolicy` on the same schedule, so migrate them to `ValidatingPolicy`.

Workshop object policies
------------------------

The policies under `workshop-object-policies/` limit the RBAC that the objects
session-manager creates for a workshop environment can grant. When
`workshopSecurity.rulesEngine` is `Kyverno`, they are concatenated into their
own key of the `educates-config` secret, `kyverno-object-policies.yaml`, which
the policies of `workshopSecurity.additionalKyvernoPolicies` never join.

Their copies are scoped with `spec.matchConstraints.objectSelector` to the
objects carrying a `training.educates.dev/environment.name` label, in any
namespace or none, and have no namespace selector. session-manager puts that
label on every object it creates for a workshop environment. It puts the labels
for the action and the excluded policies on the objects whose content the
workshop decides, the `environment.objects`, `session.objects` and
`request.objects` of the workshop definition and the role binding it makes for
`session.namespaces.role`. The other objects it creates grant only roles of
Educates, so they fall under the deny copies, which they meet.

These policies are scoped by where the objects come from rather than by
session namespace for two reasons. A namespace selector never exempts a
cluster-scoped object other than a namespace, so a copy scoped by session
namespace would refuse every `ClusterRoleBinding` to `cluster-admin` in the
cluster, and no label of a workshop could lift it for the bindings of that
workshop. The bindings a workshop makes also often sit outside its session
namespaces, such as in the workshop namespace.

Kyverno puts the object selector on the admission webhook it registers for the
copies. A request for an object without the label never reaches Kyverno, so
these policies leave the RBAC requests of the rest of the cluster alone.

If a workshop asks for the `cluster-admin` role in a session namespace and
does not exclude `restrict-binding-clusteradmin`, session-manager refuses its
workshop environment when it is created. This is because the deny copy would
refuse the role binding session-manager makes for each workshop session.

The copies also evaluate in the background, and Kyverno reports such a policy
ready, and records background results for it, only once its reports controller
can get, list and watch every kind the policy matches. The chart therefore
gives the reports controller that access to roles, cluster roles and their
bindings, with the cluster role
`educates:session-manager:kyverno-reports-controller`, which carries the
`rbac.kyverno.io/aggregate-to-reports-controller` label. When
`clusterSecurity.policyEngine` is `Kyverno`, the same cluster role gives it
read access to `pods/ephemeralcontainers`, which the cluster policies match.

Note that session-manager waits on `WebhookConfigured` rather than on the
`ready` status of a copy. This is because a Kyverno whose reports controller
lacks the access still enforces the copies, while reporting them not ready.

The policies come from these sources:

* `restrict-binding-clusteradmin.yaml` - From `other-vpol/*` of
  `kyverno/policies`, unchanged. It refuses a `RoleBinding` or
  `ClusterRoleBinding` to the `cluster-admin` cluster role.
* `restrict-wildcard-roles.yaml` - Written for Educates. It refuses a `Role` or
  `ClusterRole` with a rule that has `*` in both its resources and its verbs,
  whatever its API groups, and admits a rule with `*` in only one of them.

Policies maintained by hand
---------------------------

The three nginx-ingress policies, `require-ingress-session-name` and
`restrict-wildcard-roles` have no upstream `-vpol` variant, so they are
maintained here by hand. When refreshing the bundle, do not overwrite them from
upstream.

`disallow-ingress-nginx-custom-snippets` matches both config maps and
ingresses. Its two original rules became one policy, whose validations are
each guarded by `request.kind.kind`.

The upstream policies nearest to `restrict-wildcard-roles`,
`restrict-wildcard-resources` and `restrict-wildcard-verbs`, each refuse a
wildcard on its own.

Note that these are security-critical CEL expressions. Validate them against
real resources, not only by rendering the chart.

Refreshing the bundle
---------------------

Re-vendor the policies whenever the bundled Kyverno chart is bumped in
`installer/operator/vendored-charts/`, and whenever `kyverno/policies` fixes a
policy the bundle carries. Take the newest release branch whose policies
declare a `policies.kyverno.io/minversion` the bundled Kyverno meets, and name
the branch and its commit at the top of this README.

To get the policies, clone the release branch by running:

```
git clone --depth 1 --branch release-1.NN https://github.com/kyverno/policies
```

Replace the YAML under `cluster-policies/`, `workshop-policies/` and
`workshop-object-policies/` with the files of the `*-vpol` directories, keeping
the file names flat. Drop the directory of each policy and its
`kustomization.yaml`, `.chainsaw-test`, `.kyverno-test` and
`artifacthub-pkg.yml` helpers, and copy only the files listed above. Leave the
five policies maintained by hand untouched.

To check the result, render the session-manager chart by running:

```
helm template session-manager installer/charts/educates-training-platform/charts/session-manager --set global.clusterIngress.domain=educates.test --set global.clusterSecurity.policyEngine=Kyverno --set workshopSecurity.rulesEngine=Kyverno
```

The cluster policies should render as `ValidatingPolicy` resources with
`validationActions: [Deny]`, the `kyverno-policies.yaml` and
`kyverno-object-policies.yaml` keys of the secret should render, and each
workshop policy and workshop object policy should render as an
`educates-deny-<policy>` and an `educates-audit-<policy>` copy, its name
unchanged. This is because the copies are named after their policy, and the
`exclude` list of a workshop names the policies.

The tests of session-manager render the chart when `helm` is installed, and
check the copies against the labels session-manager puts on session
namespaces and workshop objects. To check the copies, run:

```
cd session-manager && uv run --with pytest pytest tests
```

Then deploy the chart on a cluster and run the [Pod Security parity
harness](../../../../../../../hack/harnesses/pod-security-parity/README.md)
against it. Note that the harness checks only the cluster policies, so check a
change to a workshop policy against real resources too.

To refresh the session-manager subchart tarball the operator embeds, run:

```
make -C installer/operator package-local-charts
```

Then update the branch and the sources listed above.
