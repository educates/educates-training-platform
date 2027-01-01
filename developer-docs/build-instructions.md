Build Instructions
==================

If you are hoping to contribute to Educates, before you attempt to build a local version of Educates and start modifying any code, read our [contribution guidelines](../CONTRIBUTING.md) and reach out to us to discuss any changes you are considering.

Local Kubernetes environment
----------------------------

To do development on the core Educates platform you will need access to a Kubernetes cluster. For this we recommend you use a local Kubernetes cluster created using [Kind](https://kind.sigs.k8s.io/). Rather than you create this Kind cluster yourself, you can create it using the `educates` CLI. This will ensure that the Kind cluster is setup properly for how the Educates code is structured for doing local development.

When creating a local Kubernetes cluster with Educates the `educates create-cluster` command is used. For the case of wanting to do local development on Educates itself, you need to disable installation of the services required by Educates, and the core Educates platform. Provided you are using version 3.0 or later of the Educates CLI this is done using the command:

```
educates create-cluster --cluster-only
```

You can subsequently delete the local Kubernetes environment by running:

```
educates delete-cluster
```

Ensure you read the main Educates documentation quick start guide for any requirements around running the local Kubernetes cluster and Educates, deployed using the `educates` CLI.

Local docker image registry
---------------------------

When the local Kubernetes cluster is created using `educates create-cluster`, a local docker image registry will also be deployed to the local docker environment.

The docker image registry will be available at `localhost:5001` and will be used to hold container images built from the Educates source code. This image registry will also be used as the source of images when Educates is deployed to the local Kubernetes cluster.

If over time the amount of storage consumed by the local docker image cache increases to the point where overall available space within the local docker environment runs low, you can try to clean out unreferenced image layers by running:

```
docker image prune
```

The local docker image registry created using the Educates CLI can also grow in size due to unreferenced images. To prune unreferenced image layers kept by the local docker image registry you can run:

```
educates local registry prune
```

If you need to delete the local docker image registry and redeloy it, you can run:

```
educates local registry delete
```

to delete it, and:

```
educates local registry deploy
```

to recreate it. You will however need to push any previously built images to the local docker image registry again if this is done.

Note that this later command will create/update service resources in the Kubernetes cluster which are used to map and make available the local docker registry in the cluster. The original `educates create-cluster` command will also configure `containerd` within the Kubernetes cluster to trust the local docker image registry. It is thus important to use the `educates` CLI to deploy the local docker image registry rather than attempting to deploy a local docker image registry yourself.

Defining installer configuration
--------------------------------

Before building and deploying Educates from source code, you will need a configuration describing the target cluster and what is to be installed. The local configuration is managed by the `educates` CLI itself and lives in its data home as `config.yaml`, the data home being `$XDG_DATA_HOME/educates` unless `EDUCATES_CLI_DATA_HOME` names another directory, and you can create a minimal configuration by running:

```
educates local config init
```

You can inspect it with `educates local config view` and change it with `educates local config edit`. The local configuration uses the `EducatesLocalConfig` format and needs only its `apiVersion` and `kind`, but can also set the ingress domain, as in:

```
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesLocalConfig
ingress:
  domain: 192-168-1-1.nip.io
```

The `EducatesLocalConfig` kind implies an opinionated configuration suitable for a Kubernetes cluster created using Kind. This includes the automatic deployment and configuration of an ingress router for the cluster using Contour and the installation of Kyverno for implementing cluster and workshop security policies, with cert-manager installed as well when the cluster is served over HTTPS with certificates issued from the CA root key pair the CLI caches.

The `domain` should be set to be a `nip.io` address mapping to the IP address of your local host where you are doing development, or some other FQDN which maps to your local host. If left unset, the cluster takes the `nip.io` name of the router address kept in `router.yaml` in the data home, which starts out as the IP address of your host, and is then served over plain HTTP.

If the configuration requires additional secrets these will need added to the local Kubernetes cluster in the namespace required by the configuration. If these secrets had previously been added to the local secrets cache, you can copy them to the local Kubernetes cluster by running:

```
educates local secrets sync
```

Building Educates from source
-----------------------------

Building Educates from source needs `docker`, Go and `helm`, the last to repackage the runtime subcharts the operator embeds.

To build everything needed for local testing, which is the `educates` CLI, the core platform images and the installer operator image, you can run from the repository root:

```
make
```

This will run the default target, `local-build`, which:

* Builds the `educates` CLI for your host platform into `client-programs/bin/educates-<os>-<arch>`, with compiled-in defaults pointing at the local image registry at `localhost:5001` and the tag `latest`.
* Deploys the local image registry container using that CLI, if it isn't already running.
* Builds the core platform images and the operator image for your host architecture only, and pushes them to the local registry.
* Regenerates the committed embedded artefacts, which are the operator CRDs and the operator chart and JSON schemas embedded in the CLI, when their sources changed. If `git status` shows changes after `make`, the regenerated files should be committed.
* Packages the runtime subchart tarballs the operator embeds, from their sources under `installer/charts/educates-training-platform/charts/`. These are gitignored build output rather than committed files, and every target which compiles the operator or builds its image packages them first.

Note that to run `go build` or `go test` directly in `installer/operator/` on a fresh clone, you need to run `make package-local-charts` first, since `//go:embed` needs the tarballs to exist.

You can then deploy the locally built system by running:

```
client-programs/bin/educates-<os>-<arch> local cluster create
```

Because the CLI was built with a version which is not a release version, `latest`, it acts as a development build and points every core platform image, such as secrets-manager, lookup-service, session-manager, training-portal and the workshop base environment, at `localhost:5001/educates-<name>:latest`. The operator image is defaulted from the same compiled-in registry and version, as a release build of the CLI also does, so no configuration editing is needed.

Explicit `imageVersions` or `operator.image` entries in your local configuration always win over these defaults, so any overrides left over from earlier workflows should be removed unless you want them.

The build can be changed with these make variables, set in the environment or as `make VAR=value`:

* `TARGET_PLATFORMS` - The image platforms, by default the current host architecture only, for example `linux/arm64` on Apple silicon. A build for several architectures, such as `TARGET_PLATFORMS=linux/amd64,linux/arm64`, has to be asked for and is slow under emulation.
* `IMAGE_REPOSITORY` and `PACKAGE_VERSION` - The registry and tag for images, by default `localhost:5001` and `latest`.
* `PUSH_IMAGES` - Set to `false` to load images into the Docker daemon instead of pushing them, which builds for a single platform only. The images are then built with the current Docker context's own builder, such as `desktop-linux` on Docker Desktop, in place of the `educates-multiarch-builder` buildx builder.
* `CLI_VERSION` and `CLI_IMAGE_REPOSITORY` - The version and image registry compiled into the CLI, by default `PACKAGE_VERSION` and `IMAGE_REPOSITORY`. A semantic version as `CLI_VERSION` makes the binary behave like a release build, with no defaulting of the core platform images to the local registry.

Any single image can be rebuilt with `make image-<name>`, for example `make image-training-portal`. The `make image-operator` target refreshes the embedded subchart tarballs first. To see the full list of targets, you can run `make help`.

After rebuilding runtime component images, the deployed components need restarting to pick them up, which you can do by running:

```
make restart-training-platform
```

This will restart the secrets-manager and session-manager deployments. Images tagged `latest` are pulled with the `Always` pull policy, so a restart picks up a rebuilt image.

For the operator itself, rebuild its image with `make image-operator` and then run:

```
kubectl rollout restart deployment -n educates-installer
```

The [operator README](../installer/operator/README.md) describes the operator development loop, and the make targets there, such as `make smoke-test` and `make test`.

To check that the operator can install and tear down the platform under its fine-grained roles, without cluster-admin, you can run:

```
make -C installer/operator rbac-verify
```

This needs no cluster and no earlier build. It builds the operator image and the runtime images the samples deploy from the checkout, for the host architecture and under the tag `rbac-verify`, so that the `latest` images of a local build are left alone, then creates a kind cluster of its own, `educates-rbac-verify`, loads the images into it and deletes the cluster when it ends.

Setting `SKIP_BUILD=true` reuses the images an earlier run built, and `KEEP_CLUSTER=true` keeps the cluster.

Note that the script switches the current context of the kube config to its cluster, so set `KUBECONFIG` to a file of its own if you want to leave yours as it is.

If the cluster is already up and you only want to deploy the platform again, you can run:

```
client-programs/bin/educates-<os>-<arch> admin platform deploy --local-config
```

To delete everything deployed to the cluster, use:

```
educates admin platform delete
```

Container image conventions
---------------------------

The `session-manager`, `tunnel-manager` and `training-portal` images of the Python runtime components share one layout, and a change to one of them should normally be mirrored in the others.

The `lookup-service` and `secrets-manager` images are built from Go instead, as the operator's is. A builder stage on `golang` cross-compiles a static binary which the final stage packages on `gcr.io/distroless/static:nonroot`, and for these two images the build runs with the Go workspace off and `-trimpath`, their `.dockerignore` files keeping the build context to the module's sources.

Those images have no shell. They keep the system CA certificates the distroless base ships, but have neither the combined bundle at `/opt/app-root/ca-bundle.crt` that the Python images build, described below, nor the environment variables which point at that bundle.

The lookup service trusts the system roots, and also the cluster ingress CA, from the `ca.crt` the chart mounts and names with its `--ingress-ca-file` flag. The secrets-manager talks only to the Kubernetes API server, which it trusts through the CA certificate Kubernetes mounts beside its service account token, so it needs neither.

The base image of the Python images is `debian:trixie-slim`, pinned by codename only. A rebuild picks up the current Debian point release and security rebuilds, and the codename is bumped when Debian stable moves on, which happens roughly every two years, so there is no six-monthly base image bump as there was with Fedora.

The `image-cache` image is the exception, and uses `gcr.io/distroless/base-debian13:nonroot`, since `zot` is a self-contained binary.

Each Python image is built in two stages. A `builder` stage carries `uv`, downloads the Python interpreter and syncs the virtual environment, and for `training-portal` also compiles `mod_wsgi` against the Debian Apache and collects the Django static files.

The final stage installs only the runtime packages, which are `ca-certificates` and `curl`, plus `apache2-bin` and `media-types` for `training-portal`. It creates the `default` user as UID 1001 and copies `/opt/app-root/python` and `/opt/app-root/venv` from the builder, or for `training-portal` the whole of `/opt/app-root`.

Both trees have to land at the same absolute paths they were built at, because the virtual environment records the interpreter path. The final image contains no `uv` binary, compiler or development packages.

Each component runs on a CPython managed by `uv`, rather than the distribution's Python, as `UV_PYTHON_PREFERENCE=only-managed` sets. The `.python-version` file in each component directory pins the minor version `3.14` and floats on the patch release, so a rebuild takes the newest patch release `uv` knows about.

The interpreter is trimmed in the same `RUN` step that installs it, removing the standard library test suite, the static library and the desktop-only modules, so the removed files never land in an image layer. The `uv` version itself is pinned by the `COPY --from=ghcr.io/astral-sh/uv:<minor>` line, and is the one thing which needs a periodic bump.

The `LANG` and `LC_ALL` locale variables are `C.UTF-8`, which Debian provides without installing locale data.

For CA certificates, the final stage copies `/etc/ssl/certs/ca-certificates.crt` to `/opt/app-root/ca-bundle.crt`, and sets `SSL_CERT_FILE`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE`, `GIT_SSL_CAINFO` and `NODE_EXTRA_CA_CERTS` to that path. The file always exists, so consumers which fail on a missing bundle, such as `requests`, `curl`, `git` and `uv`, work when no private CA is configured. Sessions opened with `kubectl exec` inherit the variables too.

When the cluster ingress CA Secret is mounted at `/opt/app-root/certs/ingress-ca`, the component's start script adds the `ca.crt` from it to the bundle before starting the application. The bundle is rebuilt only on container start, so a rotated CA takes effect on the next restart.

Note that these variables should be set in the Dockerfile, never in a start script, so that they are visible to anything run in the container. This is also why `curl` is installed in the runtime images, since from a `kubectl exec` session it can be used to test an endpoint signed by the ingress CA without any further setup.

Debian compiles several Apache modules into the `apache2` binary, among them `mod_log_config`, `mod_logio`, `mod_unixd`, `mod_version` and `mod_watchdog`. An unconditional `LoadModule` for a builtin module is a fatal configuration error. Any `LoadModule` in `training-portal/src/httpd.conf` or another include file has to be wrapped in `<IfModule !name_module>`, so that the same file works with builds that ship the module as a shared object.

On Debian, `/bin/sh` is `dash`. Scripts which need bash features have to use `#!/bin/bash`, and `RUN` heredocs which do have to either start with that shebang or follow a `SHELL ["/bin/bash", "-c"]` instruction.

The workshop base environment image and the images derived from it have their own conventions and remain Fedora based.

Building additional workshop images
-----------------------------------

The default `make` only builds the main workshop base image. The Java and Python variants of the workshop images are optional. When a workshop uses one which isn't built locally, the image published to `ghcr.io/educates` at the version the session-manager chart names is used.

If you want to build them locally, you can run:

```
make build-workshop-images
```

or `make build-all-images` to build everything at once, the CLI container image included.

Note that this will consume a lot more storage space in the local docker environment. In general you will probably want to configure the local docker environment with 100Gi or more of storage space to be used across local image caching, the local docker image registry and the Kubernetes cluster itself.

Individual workshop images can be built with the generic image target:

```
make image-base-environment
make image-jdk17-environment
make image-conda-environment
```

If you want a locally built language image to be used by deployed workshops, you need to add a matching `imageVersions` entry to the local configuration, since only the core set is defaulted automatically. For the Java 17 image the entry would be:

```
imageVersions:
- name: jdk17-environment
  image: localhost:5001/educates-jdk17-environment:latest
```

Building the Educates CLI program
---------------------------------

If needing to work on just the `educates` CLI it can be built using the command:

```
make build-cli
```

You can then run the `educates` CLI program from the `client-programs/bin` subdirectory. The name of the compiled CLI will incorporate the target system and machine architecture, for example `educates-darwin-arm64`.

The `make build-client-programs` target remains as an alias of `make build-cli`.

Note that when building the `educates` CLI from local source code with `make`, the embedded project version defaults to `latest` and the embedded image registry to `localhost:5001`, so the CLI behaves as a development build, defaulting the platform images to your local registry as described above. The operator Helm chart and configuration schemas embedded in the CLI are refreshed from your source tree as part of the build.

To build a CLI which behaves like a release binary, pass a semantic version, as in:

```
make build-cli CLI_VERSION=4.0.0 CLI_IMAGE_REPOSITORY=ghcr.io/educates
```

Running CI checks locally
-------------------------

The GitHub actions workflows which gate pull requests, [client-programs-ci.yaml](../.github/workflows/client-programs-ci.yaml), [installer-operator-ci.yaml](../.github/workflows/installer-operator-ci.yaml), [lookup-service-ci.yaml](../.github/workflows/lookup-service-ci.yaml), [secrets-manager-ci.yaml](../.github/workflows/secrets-manager-ci.yaml) and [workshop-gateway-ci.yaml](../.github/workflows/workshop-gateway-ci.yaml), run make targets you can also run locally, so you can check exactly what CI checks, with no second copy of the steps to drift out of step.

To run all of the checks, or those of one workflow, you can run from the repository root:

```
make ci
make ci-cli
make ci-operator
make ci-lookup-service
make ci-secrets-manager
make ci-workshop-gateway
```

where `make ci` runs the checks of all five workflows, for the CLI, the operator, the lookup service, the secrets-manager and the workshop gateway, and each other target the checks of one of them.

The `make ci-cli` target is what the client-programs workflow runs. It stages the embedded theme files, described below, then runs `go vet`, `go build` and `go test` against `client-programs`, and finally the drift checks of the embedded chart and the CLI schemas, `verify-installer-chart` and `verify-cli-schemas`.

The `make ci-operator` target is what the installer operator workflow runs. It runs `hack/lint-chart-versions.sh`, then `go vet` and `go build` against `installer/operator`, the drift check of the generated CRDs and RBAC, `make manifests` and `make generate-installer-rbac` followed by a `git diff`, and the drift check of the DeepCopy code, `make generate` followed by a `git diff`. It then runs the envtest suite with `make test` and `golangci-lint` with `make lint`.

Note that because the drift checks regenerate files in place and fail on any difference, a failure may leave generated files modified in your working tree. The diff is exactly what CI is flagging, so it should be reviewed, and committed if it is a legitimate regeneration.

The `make ci-lookup-service` target is what the lookup-service workflow runs. It runs `go vet` and `go build` against `lookup-service`, the DeepCopy drift check, `make -C lookup-service generate` followed by a `git diff`, the test suites with `make -C lookup-service test` and `golangci-lint` with `make -C lookup-service lint`.

Among the lookup service's test suites is the REST suite, which runs the service in process against envtest and compares its responses with the golden responses under `lookup-service/testdata/golden`.

The `make ci-secrets-manager` target is what the secrets-manager workflow runs. It runs `go vet` and `go build` against `secrets-manager`, the DeepCopy drift check, `make -C secrets-manager generate` followed by a check that `git status` shows no change under `secrets-manager/api`, the test suites with `make -C secrets-manager test` and `golangci-lint` with `make -C secrets-manager lint`.

Among the secrets-manager's test suites is the scenario suite, which runs the secrets-manager in process against envtest with the custom resource definitions of its subchart, so the workflow also runs when those custom resource definitions change.

The `make ci-workshop-gateway` target is what the workshop gateway workflow runs. It runs `make test-workshop-gateway`, which builds the workshop gateway, runs its unit tests, checks that the training portal's committed colour mode bundle matches the fresh build and checks that the role tokens agree across the stylesheets which declare them, as the section on running the workshop gateway unit tests below describes.

It then runs `make test-theme-tuner`, the tests of the theme tuner, and `make verify-theme-tuner-components`, which checks that the component map of the theme tuner agrees with the theme tokens. The [README](../hack/theme-tuner/README.md) of the theme tuner describes both.

The workflow sets up Node.js 24, the version the base environment image installs, and uv, Hugo and ytt, which the tests of the theme tuner render pages of the training portal and the workshop instructions with. It installs those three with [install-preview-tools.sh](../hack/theme-tuner/install-preview-tools.sh), which reads their versions and checksums from the [Dockerfile](../workshop-images/base-environment/Dockerfile) of the base environment image, so that CI follows an upgrade there.

Note that in CI a test fails when a tool it needs is missing, whereas it is skipped when you run the tests locally. This is because GitHub sets the `CI` environment variable to `true`, which the tests look for. If you want a missing tool to fail the tests locally too, you can run:

```
CI=true make ci-workshop-gateway
```

The workflow runs when any of the following changes:

* The workshop gateway, the theme tuner or the default theme in the chart of the session manager.
* The source code of the training portal in `training-portal/src/project`, its locked packages or its Python version.
* The Hugo theme and the Hugo configuration of the workshop instructions, or the test workshop that the theme tuner shows them with.
* The Dockerfile of the base environment image, as it gives the versions of the tools.
* The page of the user docs on workshop themes, as a test of the theme tuner reads it.

The Hugo renderer of the CLI embeds theme files with `//go:embed` from `client-programs/pkg/renderer/files/`, but that directory is ignored by git and is populated at build time from the workshop base environment, from `workshop-images/base-environment/opt/eduk8s/etc/themes`. Without it `go vet`, `go build` and `go test` fail with `pattern all:files/*: no matching files found`.

Both `make build-cli` and `make ci-cli` stage it automatically, but if you ever need it on its own, you can run:

```
make stage-renderer-files
```

The operator, lookup service and secrets-manager modules are pinned to a specific Go version, in `installer/operator/go.mod`, `lookup-service/go.mod` and `secrets-manager/go.mod`. If you have more than one Go toolchain installed, set `GOTOOLCHAIN` to that version with a command such as `GOTOOLCHAIN=goX.Y.Z make ci-operator`, or make sure the pinned toolchain is the one on your `PATH`. Otherwise some build steps may mix toolchains and fail with a `compile: version "…" does not match go tool version "…"` error.

CI is unaffected, since it provisions a single Go version with `actions/setup-go`.

Running the workshop gateway unit tests
---------------------------------------

The workshop gateway, which serves the workshop dashboard of each workshop session, has unit tests which run with the test runner of Node.js. Building the base environment image runs them, and the image does not build if any of them fail.

To run the tests without building the image, you can run from the repository root:

```
make test-workshop-gateway
```

This will install the dependencies of the workshop gateway from its lock file, in `workshop-images/base-environment/opt/gateway`, build the workshop gateway with `npm run compile`, then run `npm test` there, which compiles the tests into `build-test` and runs them. You need Node.js and npm on your `PATH`.

The tests are in the `test` directory of the workshop gateway, outside of `src`, so that they are not compiled into the `build` directory the workshop gateway runs from. They test code of the workshop dashboard which does not need a browser, such as the countdown of the time remaining in a workshop session in `src/frontend/scripts/countdown.ts`, which is given the clock, the requests to the training portal and the page as functions that a test can stand in for.

The build of the workshop gateway also bundles the colour mode code of the training portal's pages, from the colour mode sources the workshop dashboard uses, into `build/training-portal/educates-color-mode.js`. The training portal builds its image from `training-portal` alone, so it commits a copy of the bundle as `training-portal/src/project/static/scripts/educates-color-mode.js`. After the tests, `make test-workshop-gateway` fails if the committed copy differs from the bundle it built. The committed copy starts with a comment naming the command which updates it.

If you change the colour mode sources, you can update the committed copy by running:

```
make update-training-portal-color-mode
```

The workshop dashboard, the workshop instructions and the training portal's pages each load only their own stylesheet, so Educates' role tokens are declared, with the same light and dark values, in `src/frontend/styles/educates.css` of the workshop gateway, in `static/styles/educates.css` of the `educates` Hugo theme under `workshop-images/base-environment/opt/eduk8s/etc/themes` and in `training-portal/src/project/static/styles/project.css`. Last of all, `make test-workshop-gateway` runs `hack/check-theme-role-tokens.sh`, which fails if one of the three lacks a role token, or gives one another value in light or dark mode than the workshop dashboard's stylesheet does. If you change the value of a role token, change it in all three files.

You can make such a change with the theme tuner, which saves the value in all three files at once. To open it on the values Educates gives the theme tokens, you can run:

```
make theme-tuner DEFAULTS=true
```

After a save it also lists the lines of the workshop themes page, in the user documentation, which still give the old value.

Cleaning up available storage space
-----------------------------------

Running successive builds of the container images will incrementally result in more and more storage space being consumed as all layers of builds will be cached even if no longer being used.

Commands such as `docker image prune` can prune images from the local docker build cache, but will not reclaim storage for unused image layers in the local docker image registry.

To clean up available storage space across the local docker image build cache, the local docker image registry, and also any local file system space used to to local source code builds you can run:

```
make prune-all
```

Note that this will run `docker system prune` rather than `docker image prune`, which will also result in unused docker networks and volumes being cleaned up.

If you only want to remove the files that builds leave in the source tree, you can run:

```
make prune-builds
```

This will remove everything the build targets stage or generate but which is not tracked by git, such as the copy of the CLI source staged into the base environment image context, the packaged runtime subchart tarballs, Python virtual environments and `node_modules` directories. The `scratch/` directory is never touched.

Note that it is worth running before switching to an older support branch, since those files are only ignored by git on the branch which creates them, and would otherwise show up as untracked files on the other branch.

Also note that this doesn't reclaim space used by the image cache of `containerd` on the Kubernetes cluster nodes. If you are doing a lot of work on Educates, especially changes to the workshop base images and you deploy workshops using many successive versions of the images, eventually you can run out of storage space due to the `containerd` image cache. In this case there isn't really anything simple you do can except for deleting the Kubernetes cluster and starting over.

Building docs.educates.dev locally
----------------------------------

If you are working on updates or additions to the project documentation served at docs.educates.dev, you might want to preview your changes locally before opening a pull request. To build and preview the documentation locally, you can run:

```
make build-project-docs
make open-project-docs
```

This will build the documentation with Sphinx, in a Python virtual environment of its own under `project-docs/venv`, and open it in your browser.

Sample workshops for testing
----------------------------

A set of sample workshops are provided for testing and demonstrating different features of the Educates platform. These are not intended for end user consumption but serve as minimal pre-canned workshops for verifying platform functionality.

For details on the available sample workshops and instructions on how to deploy them, see the [workshop samples README](../workshop-samples/README.md).

Checking a change in real sessions
----------------------------------

The [harnesses](../hack/harnesses/README.md) under `hack/harnesses` check a build by hand in real workshop sessions on a local cluster. The `local-cluster.sh` helper there creates a named local cluster from the build `make local-build PACKAGE_VERSION=<tag>` produces, beside any cluster you already run, and deletes it again.

The session acceptance harness requests sessions of a set of fixture workshops, several of them built from the samples above. It walks their instructions in Chrome, runs `kubectl` inside the workshop container, holds the console open and connects over the SSH tunnel, then reports what it saw.

Looking at a component's states by hand
---------------------------------------

The [validation kits](../hack/kits/README.md) under `hack/kits` leave a known set of states, healthy and failing, in an existing cluster, for you to inspect with `kubectl get`, `kubectl describe` and the events. The secrets-manager kit, for example, puts each of its four resource kinds into failing states it reports.

The `hack/kits/kit.sh` script applies a kit's states with `apply` and checks with `verify` that the cluster shows each state as the kit describes it, while `break` and `fix` move a scenario between its states and `delete` removes everything the kit made.

A kit needs Bash and `kubectl`, and for a local cluster the `educates` CLI. It runs on a named local cluster of its own made with `local-cluster.sh`, as a harness does, or on any cluster you name by its kube context.

Looking at a theme on the pages of Educates
-------------------------------------------

The [theme tuner](../hack/theme-tuner/README.md) under `hack/theme-tuner` shows a theme on the pages of the workshop dashboard, the workshop instructions and the training portal, in light and dark mode, without a cluster. It takes the pages from your checkout, so you can also use it to look at a change to their stylesheets. To open it on the directory of a theme, you can run:

```
make theme-tuner THEME=<directory>
```

If you change one of those pages, a theme token or the theme tuner, you can check that the theme tuner still works with the change by running:

```
make verify-theme-tuner
```

This will drive the theme tuner in headless Chrome. Note that CI doesn't run this check, as it needs Chrome and the tools which render the pages.
