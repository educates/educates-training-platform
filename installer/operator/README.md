Installer Operator
==================

This directory holds the source code for the Educates installer operator, a Go
operator that reconciles the four Educates custom resources,
`EducatesClusterConfig`, `SecretsManager`, `LookupService` and `SessionManager`.
It is shipped as the `educates-installer` Helm chart in
[installer/charts/educates-installer](../charts/educates-installer/).

The installer architecture and an overview of the custom resources are described
in [AGENTS.md](../../AGENTS.md) at the root of the repository.

Layout
------

* `api/config/v1alpha1/` - The `EducatesClusterConfig` types.
* `api/platform/v1alpha1/` - The `SecretsManager`, `LookupService` and
  `SessionManager` types, and the types they share.
* `internal/controller/config/` and `internal/controller/platform/` - The
  reconcilers for the config and platform custom resources.
* `internal/runtimeadmission/` - The envtest suite for the admission policies
  the session-manager chart ships. It applies the chart's CRDs, policies and
  roles to a real API server and checks what each policy admits and refuses,
  impersonating the service accounts involved.
* `cmd/main.go` - The manager, which wires up all four controllers.

The `config/` kustomize tree a kubebuilder project has by default is left out on
purpose. Instead `controller-gen` writes the CRDs and RBAC directly into the
chart.

Make targets
------------

The Makefile in this directory has the following targets:

* `make manifests` - Regenerates the CRDs and the ClusterRole into the
  `educates-installer` chart.
* `make generate` - Regenerates the DeepCopy methods.
* `make test` - Runs the tests against envtest, downloading the envtest binaries
  on the first run.
* `make setup-envtest` - Downloads the envtest binaries only.
* `make docker-build` - Builds the operator image, named by `IMG`, which
  defaults to `controller:latest`.
* `make smoke-test` - Runs a smoke test on a local kind cluster.
* `make rbac-verify` - Installs and tears down the platform on a local kind
  cluster with the operator under its fine-grained role and cluster-admin off,
  and checks that no request is refused by RBAC. It builds the operator and
  runtime images it runs from the checkout, tagged `rbac-verify`, and
  `SKIP_BUILD=true` reuses them.
* `make lint` - Runs `golangci-lint`.
* `make build` - Builds the manager binary.
* `make run` - Runs the manager from your host against the current kubeconfig
  context.

To reproduce the full installer operator CI job locally in one command, run from
the root of the repository:

```
make ci-operator
```

This will run the chart version lint, `go vet` and `go build`, the drift checks
of the CRDs, RBAC and DeepCopy methods, envtest and `golangci-lint`. For more
details see "Running CI checks locally" in the [build
instructions](../../developer-docs/build-instructions.md#running-ci-checks-locally).
