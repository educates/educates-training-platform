Pod Security Parity Harness
===========================

This directory holds a harness that checks the Kyverno cluster policies the
session-manager chart bundles against Pod Security Admission. On a cluster
whose cluster policy engine is Kyverno, it dry runs the same pods at the
`baseline` and `restricted` levels under both, and checks that Kyverno admits
and denies what Pod Security Admission does. Run it whenever the policies
under
`installer/charts/educates-training-platform/charts/session-manager/files/kyverno-policies/cluster-policies/`
change, as the README beside them describes.

What it checks
--------------

The fixtures, in `src/fixtures.mjs`, are pods that each differ from a pod
meeting the `restricted` level in one setting, and a few workloads whose pod
template does. Each fixture names the Pod Security checks it exercises and
what Pod Security Admission does with it at each level. Together they give
every one of the 19 checks of Pod Security Admission a pod it admits and a
pod it denies, except a `baseline` denial by the `procMount` check, which no
pod the API server accepts can get.

A run first reads the names of the bundled cluster policies from the chart,
and waits up to two minutes for Kyverno to configure its admission webhook for
each, so that it enforces them.

It then creates four namespaces. `pss-parity-kyverno-baseline` and
`pss-parity-kyverno-restricted` carry the labels session-manager puts on a
session namespace, so that the bundled policies select them, and
`pod-security.kubernetes.io/enforce: privileged`, so that Pod Security
Admission leaves them alone. `pss-parity-pod-security-baseline` and
`pss-parity-pod-security-restricted` enforce their level with Pod Security
Admission alone.

It dry runs each fixture in the Kyverno namespace of each level, and each pod
fixture in the Pod Security namespace of the level too, then deletes the
namespaces.

The run passes when every check passes:

* Every bundled cluster policy is on the cluster and ready. A policy that is
  enforced but not ready, such as one whose reports controller lacks access to
  a kind it matches, fails with the condition Kyverno reports.
* Pod Security Admission does with each pod what its fixture expects. A pod it
  treats otherwise fails on the fixture, since the fixture is wrong or
  Kubernetes changed the check.
* Kyverno does with each pod what Pod Security Admission does, and with each
  workload what its fixture expects, since Pod Security Admission only warns
  about a workload.

A fixture the API server refuses as invalid fails, and so does a dry run that
cannot be made, such as one in a missing namespace.

Note that the bundled policies follow the Pod Security Standards of
Kubernetes 1.35 and later. A fixture for a check that release changed is
skipped on an earlier Kubernetes, and the run reports what each engine did
with it.

Running the harness
-------------------

The harness needs Node 22.12 or later and `kubectl`. `package.json` pins the
Node version for Volta, which `run.sh` uses when it is installed.

To check a branch on a cluster of its own, build it, create a named local
cluster from the build, run the harness against the cluster and delete the
cluster when you are done, by running:

```
make local-build PACKAGE_VERSION=mytag
hack/harnesses/local-cluster.sh create mycheck --tag mytag
hack/harnesses/pod-security-parity/run.sh --local-cluster mycheck
hack/harnesses/local-cluster.sh delete mycheck
```

To check the cluster of a kube context instead, run:

```
hack/harnesses/pod-security-parity/run.sh --context my-context
```

A run takes about a minute. With `--keep` it leaves the namespaces in place,
and the next run deletes them before it starts.

Note that the harness never changes the bundled policies, so it checks what
the cluster runs, not what the checkout holds. A subchart template change
reaches a local cluster only once the cluster is created from a build that
holds it.

The tests of the harness's own logic run with:

```
cd hack/harnesses/pod-security-parity && npm test
```
