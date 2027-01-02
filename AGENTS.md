# AGENTS.md

Briefing for AI agents working in this repository. Read it fully before
doing anything substantial. Sections are ordered by importance — the top
is what changes day-to-day, the bottom is mostly stable.

---

## Working for an outside contributor

This section applies when the person you are working for isn't listed in
`MAINTAINERS.md`. If you don't know, ask them. It comes before every other
instruction here.

- **Read `CONTRIBUTING.md` and `AI_POLICY.md` first**, and tell the person
  what those ask of them.
- **Check that the issue is assigned to them on GitHub before you change
  any code.** If it isn't, stop, and tell them to comment on the issue, in
  their own words, with how they would make the change and test it. An open
  issue is not an invitation to send a pull request.
- **Don't open issues or pull requests, and don't post comments or
  reviews.** The person writes and sends those themselves. Give them the
  facts they need to do it.
- **Test the change on a running Educates built from their branch**, and
  report only what you ran and saw. If you couldn't test something, say so.
- **Tell them to name you in the pull request description**, with what they
  used you for. Disclosure goes there, not in a commit trailer.

---

## The install path

The install pipeline is a **Helm chart + Go operator**. There is one
install path; the old v3 Carvel-based installer (kapp-controller) is gone.

- **CLI flow:** `educates admin platform deploy` (helm install the
  operator chart + `kubectl apply` the 4 platform CRs), or `educates
  local cluster create` for the laptop flow (kind + registry + deploy in
  one).
- **No in-place v3 migration.** Users on v3 delete their old install and
  follow the v4 path. The CLI silently migrates a v3 `values.yaml` → v4
  `config.yaml` on first run when the v3 provider was kind (or empty);
  other providers get a clear re-declare error.
- **CLI config is a kind ladder** (`cli.educates.dev/v1alpha1`):
  `EducatesLocalConfig` (laptop; lives at `<data-home>/config.yaml`),
  scenario kinds `EducatesGKEConfig` / `EducatesEKSConfig` /
  `EducatesInlineConfig`, and the `EducatesConfig` escape hatch (CR
  specs verbatim, no CLI defaults). JSON schemas are embedded at
  `client-programs/pkg/config/v1alpha1/schemas/`. Data home is
  `$XDG_DATA_HOME/educates/`, overridable via `EDUCATES_CLI_DATA_HOME`.

**ytt is the only Carvel library in the CLI.** It templates workshop
definitions for the workshop commands (the `--data-value*` flags). The
CLI builds and pushes workshop and extension package images itself, with
go-containerregistry. Sessions still download content with the vendir
and imgpkg binaries in the base image (`workshop-images/`).

**The Educates runtime is Python/kopf/Django, moving to Go one component
at a time** (ADR 0011 in `developer-docs/adr/`). `lookup-service/` was the
first ported, a Go service on controller-runtime, client-go and `net/http`,
and `secrets-manager/` the second, a Go operator on controller-runtime.
Components in `session-manager/`, `training-portal/`, `tunnel-manager/`,
`workshop-images/`, and supporting services keep their Python
implementations. The installer is the operator + chart; it installs the
runtime but does not reimplement it.

---

## Repository scope: what's safe to change vs not

**Principle: stay inside the boundary of the feature you are working on.**
Every task is scoped to a feature or component, and that scope defines your
boundary. Inside the boundary you may create and modify freely: the files
the feature declares plus the files you were explicitly asked to change.
Outside the boundary, ask for explicit permission before changing anything.
Cross-boundary edits have wider implications (other owners, other release
cadences, extra coordination), so they are never made silently.

The boundary is whichever part of the project the feature lives in, not a
fixed "installer vs runtime" split. For example:

- **CLI work:** the boundary is `client-programs/`. Anything outside it (the
  installer, any runtime component, other tooling) needs explicit sign-off
  first.
- **Installer work:** the boundary is `installer/` plus `client-programs/`,
  because the CLI drives the install path and embeds the operator chart.
  Anything outside those two needs sign-off.
- **A runtime component** (for example `session-manager/`): the boundary is
  that component's directory plus the artifacts it directly owns and couples
  to. For `session-manager` that also includes `workshop-images/` (the base
  environment it spawns sessions from) and its own subchart under
  `installer/charts/educates-training-platform/charts/session-manager/`.
  Anything else needs sign-off. The same shape applies to `secrets-manager/`,
  `lookup-service/`, `training-portal/`, `tunnel-manager/`,
  `node-ca-injector/`, `assets-server/`, and `image-cache/`.

Documentation is governed by the release-notes and documentation-review
norms below, not by this boundary: update `project-docs/` (user-facing) and
`developer-docs/` for the feature you are working on as part of completing
it. You do not need separate permission to document your own change.

When a task genuinely needs a change outside its boundary (rare, for
example a runtime component that must consume a new installer config flag),
flag it explicitly and get agreement before touching the other area. A
clarifying question is cheaper than an unwanted cross-boundary edit.

---

## Working norms

How I expect to collaborate:

- **Ask before destructive operations.** `rm`, `git push`, `git reset --hard`,
  deleting files outside `/tmp` — confirm first.
- **Don't push to remote.** Commits are fine when asked; pushes are mine.
- **Small, focused commits with clear messages.** Conventional Commits style
  preferred (`feat(operator): ...`, `fix(crd): ...`).
- **No `Co-Authored-By: Claude` trailers in commit messages.** Commits are
  authored by me; collaboration with you is a working detail, not a
  history artefact. Plain commit message body, no attribution footer.
- **Don't run tests unless asked.** I'll often want to inspect intermediate
  state without test runs interfering.
- **Verify Helm chart values before suggesting them.** `helm show values
  <chart>` is the source of truth, not your training data.
- **Verify Kubernetes API semantics before suggesting them.** Especially
  finalizers, namespace deletion, controller-runtime cache behavior. When in
  doubt, ask me to verify, or read the source.
- **Prefer asking over assuming.** A clarifying question costs me 10 seconds.
  Wrong code costs me 30 minutes of debugging plus the time to undo it.
- **When uncertain about a design decision, stop and ask.** Don't pick a
  direction and run with it.
- **Always draft a plan or check-list when working with complex tasks.** If you
  envision the task is going to be long, either plan properly if needed, or at
  least create a task-list to track progress.
- **Open a maintainer's issues with `gh issue create`.** Use the "Describe the
  bug" and "Additional information" headings of the bug report form, and say
  how the problem was found. Leave out the questions about how the reporter
  uses Educates, and never invent an answer to them.
- **Use `scratch/` for temporary files.** The `scratch/` directory is ignored
  by git (only its `.gitignore` is tracked). It holds temporary working files,
  such as reference material given to an agent, plans or check-lists an agent
  is asked to generate, and throwaway scripts or test output. Its contents come
  and go, so never reference `scratch/` files by name from code or
  documentation that will be committed.
- **Every user-facing change needs a release-notes entry to be complete.** Before
  considering a change done, add or update the matching entry in
  `project-docs/release-notes/version-4.0.0.md` (New Features / Features Changed /
  Features Deprecated / Features Removed /
  Bugs Fixed). Purely internal changes — refactors, CI, tests, developer docs —
  are exempt. Write the entry with the `educates-docs-writing` skill, whose
  rules live in `.claude/skills/educates-docs-writing/`: `SKILL.md`, then
  `release-notes/STYLE.md`.
- **Every user-facing change needs a documentation review for completeness.** Before
  considering a change done, review the user facing documentation
  `project-docs`. Purely internal changes — refactors, CI, tests —
  are exempt. Write and review the docs with the `educates-docs-writing` skill,
  whose rules live in `.claude/skills/educates-docs-writing/`: `SKILL.md`
  routes each file to its type's `STYLE.md` and `EXAMPLES.md`.
---

## Build and run commands

### Install path

CLI-driven (laptop or single command from CI):

```bash
educates local secrets add ca educates-ca                     # one-time: generate a root CA, trusted once
educates local config init                                    # one-time: write a minimal config
educates local cluster create                                 # kind + registry + deploy in one
# Or after the cluster's already up:
educates admin platform deploy --local-config
educates admin platform render --local-config                 # dry-run / GitOps preview
educates admin platform delete                                # uninstall
```

Raw helm + kubectl path (no CLI):

```bash
helm install educates-installer ./installer/charts/educates-installer \
  --namespace educates-installer --create-namespace
kubectl apply -f educates-cluster-config.yaml
kubectl apply -f educates-secrets-manager.yaml
kubectl apply -f educates-lookup-service.yaml       # optional
kubectl apply -f educates-session-manager.yaml
```

### Operator project

The Go operator lives at `installer/operator/` (kubebuilder project,
with the standard `config/` kustomize tree stripped — `controller-gen`
writes CRDs and RBAC directly into the `educates-installer` chart).
Module path: `github.com/educates/educates-training-platform/installer/operator`,
in `go.work`. API packages: `api/config/v1alpha1` (EducatesClusterConfig)
and `api/platform/v1alpha1` (SecretsManager, LookupService,
SessionManager).

Make targets, all run from `installer/operator/`:

```bash
make manifests                 # Regenerate CRDs + RBAC into the chart
make generate                  # Regenerate deepcopy
make test                      # Run envtest (downloads binaries on first run)
make envtest                   # Just download envtest binaries
make docker-build              # Build local operator image (dev)
make smoke-test                # kind + helm install + apply CR + assert log line
make rbac-verify               # kind install+teardown under the fine-grained role (no cluster-admin)
make lint                      # golangci-lint
make vendor-charts             # Download upstream charts into vendored-charts/, verify SHA256
make verify-vendored-charts    # Re-verify SHA256 of tarballs already on disk
```

### Common

```bash
make build-client-programs                    # Build educates CLI binary
cd client-programs && go mod tidy             # Tidy CLI deps
cd node-ca-injector && go test ./...          # Run Go tests
make test-workshop-gateway                    # Workshop gateway unit tests (also run by the base image build), portal bundle and role token checks
make theme-tuner THEME=<directory>            # Edit a Theme on previews of the real pages (DEFAULTS=true: Educates' own token values, in every stylesheet that sets them)
make verify-theme-tuner                       # Theme tuner in Chrome, not in CI: run after changing the previewed pages, a theme token or the tuner
make build-project-docs                       # Build Sphinx docs
make prune-all                                # Clean caches and build artifacts
```

### CI parity (run the gating workflows locally)

```bash
make ci                                       # All CI checks (CLI, operator, Lookup Service, secrets-manager, workshop gateway)
make ci-cli                                   # client-programs-ci.yaml: vet/build/test + chart/schema drift
make ci-operator                              # installer-operator-ci.yaml: vet/build + manifest/deepcopy drift + envtest + lint
make ci-lookup-service                        # lookup-service-ci.yaml: vet/build + deepcopy drift + envtest REST suite + lint
make ci-secrets-manager                       # secrets-manager-ci.yaml: vet/build + deepcopy drift + envtest scenario suite + lint
make ci-workshop-gateway                      # workshop-gateway-ci.yaml: gateway unit tests + portal colour mode bundle drift + role token agreement + theme tuner tests and component map
make stage-renderer-files                     # Stage the gitignored CLI theme embed dir (also done by build-cli/ci-cli)
```

`ci-operator`, `ci-lookup-service` and `ci-secrets-manager` need the Go
version pinned in `installer/operator/go.mod`, `lookup-service/go.mod` and
`secrets-manager/go.mod` on `PATH` (or `GOTOOLCHAIN=go1.x.y`) to avoid
mixed-toolchain compile errors. See `developer-docs/build-instructions.md`.

---

## Architecture

### Runtime components

- **session-manager/** — Python/kopf operator managing workshop sessions,
  environments, allocations, training portals, vcluster integration. Main
  control plane.
- **secrets-manager/**: Go operator on controller-runtime that copies
  Secrets between namespaces and injects them into service accounts, as
  the `secrets.educates.dev` SecretCopier, SecretExporter, SecretImporter
  and SecretInjector resources ask, and reports their status and Events.
  It converges on events, with Secrets watched as metadata only and their
  data read live, and copies with server-side apply under the field
  manager `educates-secrets-manager`. The four CRDs in its subchart are the
  schema of record for its hand-written Go types. Its scenario suite runs
  the real composition in process against envtest, and the same scenarios
  run against a live cluster by kubeconfig. The image is a static binary
  on `gcr.io/distroless/static:nonroot`.
- **training-portal/** — Django web app, user-facing portal. Exposes REST API.
- **lookup-service/**: Go service giving a tenant's API client a workshop
  session on whichever training portal, on whichever cluster, offers the
  workshop. Watches its `lookup.educates.dev` configuration and each
  cluster's training resources with controller-runtime, and serves its REST
  API with `net/http`. Its REST suite runs it in process against envtest
  and asserts the responses captured from the Python service it replaced,
  in `lookup-service/testdata/golden/`. The image is a static binary on
  `gcr.io/distroless/static:nonroot`.
- **tunnel-manager/** — Hybrid Python/Go operator for network tunneling.
- **node-ca-injector/** — Go program injecting CA certificates into
  Kubernetes nodes.
- **workshop-images/** — Dockerfiles for workshop session containers.

### Installer

The installer has three layers:

1. **`educates-installer` Helm chart** (`installer/charts/educates-installer/`)
   — installs the operator, four CRDs, and RBAC. This is what users
   `helm install` (imperative) or what ArgoCD/Flux points at
   (declarative). Same artifact, both paths. Installed by `educates admin
   platform deploy` via an embedded copy at
   `client-programs/pkg/deployer/chart/files/`, or by raw `helm install`.
2. **Go operator** (`installer/operator/`) — reconciles the four CRDs.
   Uses the `helm.sh/helm/v4` SDK to install upstream cluster-service
   charts (cert-manager, contour, kyverno, external-dns) from vendored
   tarballs, and the runtime component charts. Has finalizers for clean
   uninstall (drain in reverse install order).
3. **Runtime component charts** — secrets-manager, lookup-service,
   session-manager. Installed by the operator into the shared `educates`
   namespace.

- **client-programs/** — Go CLI (`educates`). Holds the install pipeline
  (load → translate → helm install + apply CRs + wait Ready) and the
  workshop tooling (publish, deploy, render), which templates workshop
  definitions with ytt and builds and pushes images through `pkg/oci`.

### Go workspace

`go.work` covers `client-programs/`, `installer/operator/`,
`lookup-service/`, `node-ca-injector/` and `secrets-manager/`. Other Go
services (`assets-server/`, `image-puller/`) have their own `go.mod` and
are built only via Docker. CI runs no tests outside the workspace, so
`image-puller/`'s Dockerfile runs its tests in the build stage.

### The four CRDs

All cluster-scoped, all singletons named `cluster`. Components consume
`EducatesClusterConfig.status` as their input contract — they never read
its `.spec` directly. This is what lets Inline mode work without
components knowing the difference.

- **`EducatesClusterConfig`** (`config.educates.dev/v1alpha1`) —
  cluster-wide infrastructure and services. Two modes: `Managed`
  (operator installs cluster services) and `Inline` (user declares
  pre-existing resources). Publishes `status.ingress`,
  `status.bundledChartVersions`, and per-service Ready conditions
  (`CertificatesReady`, `IngressReady`, `DNSReady`,
  `PolicyEnforcementReady`).
- **`SecretsManager`** (`platform.educates.dev/v1alpha1`) —
  secrets-manager component. Gates on `EducatesClusterConfig.status`
  being Ready.
- **`LookupService`** (`platform.educates.dev/v1alpha1`) —
  lookup-service component. Gates on `SecretsManager` as SessionManager
  does.
- **`SessionManager`** (`platform.educates.dev/v1alpha1`) —
  session-manager component. Gates on `EducatesClusterConfig.status` and
  on `SecretsManager` being Ready at the secrets-manager chart version the
  operator embeds, so after an upgrade its chart's SecretCopier resources
  meet current CRDs; a development build's unchanged version passes at once.

---

## Key conventions and gotchas

**CRDs and Go types:**
- The Go API types under `installer/operator/api/` are the source of
  truth for CRD shape. CRDs and RBAC are generated from them via `make
  manifests` directly into the chart.
- Field names follow Kubernetes conventions: `camelCase` in YAML/JSON,
  `PascalCase` in Go structs, lowercase tags.
- Use `+kubebuilder:` markers for validation, defaults, printer columns.
- EducatesClusterConfig's structural CEL rules cover the singleton name,
  mode immutability (`oldSelf`), immutability of how each cluster service
  is provided (certificates, ingress controller, DNS and policy
  enforcement; `oldSelf`), mode-field exclusivity, and the `None`
  certificates provider's `none` block (its CA trust Secret) being
  allowed only with that provider. Teardown relies on
  the provider rules: it removes a cluster service only when the spec says
  the operator installed it. The three platform CRDs have singleton-name
  only.

**Status conventions:**
- Status is the public interface for component CRs and humans. Treat it as
  versioned API surface.
- Keep status minimal — only the inter-CR contract plus conditions.
- Use standard Kubernetes condition types (`Ready`, plus PascalCase
  domain-specific ones like `CertificatesReady`).

**RBAC:**
- The operator runs with two ClusterRoles bound to its ServiceAccount:
  `educates:installer:manager` (generated by `make manifests` from
  `+kubebuilder:rbac` markers — the operator's own API calls) and
  `educates:installer:charts` (generated by `make generate-installer-rbac`,
  a root Make target — the resources the operator applies via Helm on the
  vendored charts' behalf, plus `escalate`/`bind` so it can create the
  charts' own broader roles). The old unconditional cluster-admin binding is
  now gated behind `rbac.clusterAdmin` (default `false`) — an escape hatch,
  not the default path.
- The charts role is generated by rendering every vendored chart and mapping
  the resulting kinds through a curated resource map; an unmapped kind is a
  hard error, so a chart bump can't silently under-grant. `ci-operator`
  drift-checks it in `templates/rbac` alongside the marker-generated role;
  `make rbac-verify` proves sufficiency with a real kind install+teardown
  (envtest runs privileged and can't catch an under-grant). It builds the
  operator image and the runtime images the samples deploy from the
  checkout, tagged `rbac-verify`, and loads them into a kind cluster of its
  own, so it needs no published or local-registry image; `SKIP_BUILD=true`
  reuses the images of an earlier run.
- The EducatesClusterConfig reconciler has read-only `get/list/watch` on
  its referenced kinds (Secrets, ClusterIssuers, IngressClasses) plus full
  access on its own kind. Platform reconcilers carry full access on their
  own kinds plus what their charts install need.

**Watches:**
- Reconcilers watch referenced resources (Secrets, ClusterIssuers,
  IngressClasses), not just CR generation changes. External changes — like
  a deleted TLS secret — must propagate to status within seconds.
- Secret + IngressClass + Deployment are registered in `SetupWithManager`
  (cluster-scoped IngressClass; Deployments only in the cluster-service and
  platform namespaces). The Secret cache spans the operator namespace and
  every namespace the EducatesClusterConfig and SessionManager singletons
  reference at operator startup (`cmd/secretcache.go`); a reference edited
  later to a new namespace needs an operator restart for its watch.
- The SessionManager reconciler also watches Secrets, narrowed to its CA
  override's source and the key-free copy it derives from it.
- cert-manager.io ClusterIssuer + Certificate watches are **deferred** —
  registered at runtime by `CRDWatcher`
  (`internal/controller/config/crd_watcher.go`) once discovery confirms
  the CRDs exist (activation lag up to `PollInterval`, 15s in production).
  cert-manager CRDs are **not** a prerequisite for operator startup.
- Each watched kind has its own mapping function (`mapSecretToSingleton`,
  `mapIngressClassToSingleton`, etc., in `watches.go`) that drops events
  the reconciler can't act on — referenced-from-spec or operator-owned
  only — to avoid a cluster-wide reconcile flood. Deferred-watch kinds use
  the same machinery: `CRDWatcher.Targets` carries `(GVK, MapFunc)` pairs.

**cert-manager.io access split:**
- Watches go through CRDWatcher's deferred-registration path (no
  GVK-at-startup requirement). Get / Create / Update / SSA-patch calls use
  typed `cmv1.*`, and only run after `ensureCertManagerReady` confirms the
  CRDs are present, so typed GVK resolution always succeeds.
- On CRD removal post-activation (rare; mostly the end of Managed-mode
  teardown), the reconciler classifies the resulting `NoMatchError` /
  404-with-UnexpectedServerResponse via `isCertManagerCRDMissingErr` and
  surfaces `CertificatesReady=False reason=CertManagerCRDsMissing`,
  `phase=Degraded`.

**Helm SDK:**
- Target `helm.sh/helm/v4`, wrapped by `installer/operator/internal/helm`
  so reconcilers don't repeat `action.Configuration` boilerplate. Use
  `helm.NewClient(restCfg, ns)` in production and `helm.NewMemoryClient(ns)`
  in tests.
- Don't shell out to the `helm` binary; use the SDK in-process.
- Helm applies a chart's `crds/` only when it installs a release, so the
  operator server-side applies them itself (`crds.ApplyChart`) before every
  converge of each chart that ships them: the runtime subcharts, through
  `convergeRelease` in `internal/controller/platform/release.go`, and
  external-dns, in `reconcileExternalDNS`. Both install the release with
  `helm.SkipCRDs()`: Helm's own first-install apply of `crds/` doesn't
  force conflicts, so it fails on any field the operator owns that the API
  server normalises on storage, such as a printer column's `priority: 0`.
  A new vendored chart with a `crds/` directory needs the same
  pair, and only the production Helm client exercises it: the memory
  client skips `crds/` for every chart.
- Always verify chart values against the upstream chart's current
  `values.yaml`. Don't rely on memory.

**Vendored upstream charts:**
- Live at `installer/operator/vendored-charts/<name>-<version>.tgz`,
  integrity-recorded in `SHA256SUMS`. The operator loads them via
  `helm.LoadArchive`. Refresh with `make vendor-charts` after updating the
  version + hash entries. The operator is the sole installer of cluster
  services — there is no `educates-cluster-services` umbrella chart.
- The runtime subchart tarballs beside them (secrets-manager,
  lookup-service, session-manager, node-ca-injector, remote-access) are
  NOT vendored: they are gitignored build output of `make
  package-local-charts`, packaged from `installer/charts/educates-training-platform/charts/`.
  Every operator make target that compiles or builds the image packages
  them first. Never commit them; running `go build`/`go test` directly on
  a fresh clone needs `make package-local-charts` first.

**Readiness checks for cluster services:**
- `Deployment.status.availableReplicas == replicas` is necessary but not
  sufficient.
- For cert-manager: also verify API discovery responds (e.g.,
  `GET /apis/cert-manager.io/v1` returns 200).
- For Kyverno: similar webhook readiness check.
- For Contour: IngressClass exists and the controller is healthy.

**Operator image and namespace:**
- `make docker-build` builds a local image for dev; running `helm install`
  against the chart from a clone requires `make docker-build` + `kind
  load` first. Released images are published by the release workflow.
- The operator namespace is supplied via the `OPERATOR_NAMESPACE` env var
  (downward API in the chart Deployment). User-supplied Secrets referenced
  from `EducatesClusterConfig.spec.inline` must live there.

**Image relocation:**
- For air-gapped, prefer `helm dt wrap`/`unwrap` or equivalent at build
  time, not runtime.
- For online but mirrored registries, use the
  `EducatesClusterConfig.spec.imageRegistry.prefix` field.
- Don't replicate `kbld`-style runtime digest resolution in the operator;
  pin in published values files instead.

**Workshop and package images:**
- `client-programs/pkg/oci` holds the one reproducible layer builder that
  `educates workshop publish` and `educates package publish` share, and
  the `--registry-*` options both commands bind.
- Package image digests are part of the extension package image contract
  (ADRs 0003 and 0007 in `developer-docs/adr/`): the same source keeps
  giving the same digests under one Go release.
  `client-programs/pkg/packages/build_golden_test.go` pins them for each
  Go release. A code change that fails it moves the digest of every
  republished package. A Go upgrade that fails it records the new
  release's digests, and its release notes say that package and workshop
  image digests change.

**Local dev environment:**
- Local kind cluster expects port 5001 for the local Docker registry.
- Every local cluster is served through one router, the HAProxy container
  `educates-router`, which publishes ports 80 and 443 on the router address
  in `<data-home>/router.yaml` and routes each name to its cluster's
  control-plane node over the `kind` network. It also publishes port 6443
  and passes each connection through to the API server of the cluster
  whose control-plane node container its TLS server name names, which the
  API server certificate already covers; `educates admin lookup
  kubeconfig` writes that address with the node as `tls-server-name`.
  kind nodes publish no ports but the API server's, on a loopback port.
  `client-programs/pkg/localclusters` renders its configuration into
  `<data-home>/router/`, and `client-programs/pkg/router` runs it.
- macOS users may have an `educates resolver` providing `*.educates.test`
  resolution to the router address (typically `10.10.10.1`).

---

## Glossary

Educates uses domain-specific terms that have precise meanings:

- **Workshop** — a Kubernetes resource (Workshop CR) defining a workshop's
  content, environment requirements, session lifetime, etc. The recipe.
- **Workshop Environment** — a deployed instance of a workshop, ready to
  spawn sessions. Created by the training portal from a Workshop.
- **Workshop Session** — an actual user's session, with its own namespace,
  resources, and (optionally) vcluster.
- **Workshop objects**: the Kubernetes resources a workshop definition lists
  for session-manager to create with its workshop environment, each session,
  or each request (`environment.objects`, `session.objects`,
  `request.objects`). session-manager creates them with its own rights, not
  the attendee's, so they can reach beyond the session namespace.
- **Workshop security rule**: a policy session-manager applies to each
  workshop environment, limiting what its sessions and workshop objects may
  do. A workshop switches one off by naming it in
  `session.namespaces.security.rules.exclude`. The engine enforcing the rules
  is the workshop policy engine,
  `EducatesClusterConfig.spec.policyEnforcement.workshopPolicy`.
- **Training Portal** — a deployed instance of the user-facing UI. Multiple
  training portals can exist on one Educates install, each serving
  different workshops.
- **Theme**: a Secret holding the CSS, HTML and JavaScript files, fonts and
  images which the training portal, the workshop dashboard and the workshop
  instructions load after their own, selected by a training portal or as the
  install's default. It styles them by setting theme tokens, the
  `--educates-*` CSS custom properties (ADR 0015).
- **Theme tuner**: the tool in `hack/theme-tuner/` which drafts, checks and
  edits a Theme, or Educates' own token defaults, on previews of the real
  pages, light beside dark. It runs from a checkout, and isn't part of the
  `educates` CLI.
- **Portal admin credentials**: the username and password of a training
  portal's administrator account. Each portal has its own, unless its
  definition supplies them.
- **Portal robot credentials**: the username, password, and OAuth client id
  and secret that a REST API client, such as the educates CLI or the Lookup
  Service, uses to obtain an access token for one training portal. Each
  portal has its own, unless its definition supplies them.
- **Cluster service** — an operational dependency of Educates that lives at
  cluster scope (cert-manager, contour, kyverno, external-dns). Distinct
  from Educates components.
- **Educates component** — secrets-manager, lookup-service, session-manager.
  These three are individually deployable; session-manager depends on
  secrets-manager.
- **BYO** — Bring Your Own. Used when the user provides a cluster service
  themselves (their own cert-manager, their own ingress controller) and
  Educates uses it via External-mode discriminators or full Inline mode.
- **Managed mode** vs **Inline mode** — `EducatesClusterConfig.spec.mode`
  values. Managed = operator installs cluster services. Inline = user
  asserts what already exists.
- **Operator namespace** — the namespace where the operator runs and where
  it expects to find user-provided Secrets (TLS, CA, image-pull secrets)
  referenced by name in CRs.
- **CA trust Secret**: a Secret holding only a CA's public certificate,
  under `ca.crt`. Components receive CA trust solely as the operator's
  key-free copy, `educates-ingress-ca`, named in
  `EducatesClusterConfig.status.ingress.caCertificateSecretRef`.
- **CA key pair**: a `kubernetes.io/tls` Secret holding a CA's `tls.crt`,
  `tls.key` and `ca.crt`, from which cert-manager's CA issuer signs the
  wildcard certificate. In the local flow it is an intermediate CA the CLI
  mints per ingress domain from the CA root key pair, named
  `<domain>-ca-key-pair` and name-constrained to that domain; in the cluster
  it stays in the operator namespace, where the CLI syncs its local secrets
  cache, and the `cert-manager` namespace.
- **CA root key pair**: the local flow's root CA, cached by the CLI as
  `<name>-root-key-pair` next to its CA trust Secret `<name>`. One per CLI
  data home; its key never leaves the laptop.

---

## When in doubt

- If a question is about how to implement something concrete, ask in this
  session.
- If a question is architectural and there's no record of the decision,
  stop and ask rather than picking a direction.
- Default to asking. Asking is cheap.
