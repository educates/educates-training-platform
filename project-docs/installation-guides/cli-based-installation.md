CLI Based Installation
======================

The instructions below pertain to installing Educates into an existing Kubernetes cluster using the Educates CLI. The CLI embeds a copy of the operator Helm chart. It installs the chart, applies the four platform custom resources derived from your configuration file and waits for each to report it is ready.

Creating a configuration file
-----------------------------

Before installing Educates you need to create a configuration file for your scenario, using one of the `cli.educates.dev/v1alpha1` kinds. For example, for GKE you might use:

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesGKEConfig
gcp:
  project: my-gcp-project
domain: workshops.example.com
acme:
  email: admin@example.com
```

For all the configuration kinds and their fields see [configuration settings](configuration-settings). For the prerequisites of each infrastructure provider, such as cloud IAM and DNS zones, see [infrastructure providers](infrastructure-providers).

Previewing the installation
---------------------------

To see what would be installed, without making any changes to the cluster, run:

```shell
educates admin platform render --config config.yaml
```

This will print the operator chart values followed by the platform custom resources, in the order they depend on each other, as one YAML stream whose first document is the chart values. The output is the same each time for a given configuration file and version of the CLI. This makes it suitable for comparing, reviewing and committing to a Git repository for a [GitOps driven installation](helm-based-installation).

If you want to commit the chart values and the custom resources, you can write each to a file of its own, for use with `helm install -f` and `kubectl apply -f`, by running:

```
educates admin platform render --config config.yaml \
  --values-file values.yaml --resources-file resources.yaml
```

Any part not written to a file is still written to standard output, so either part can instead be piped to its command with `-f -`.

(cli-based-installation-deploy)=
Deploying the platform
----------------------

To install Educates into the cluster using your configuration file, run:

```shell
educates admin platform deploy --config config.yaml
```

This will first apply the custom resource definitions of the `educates-installer` operator chart, then install or upgrade the chart, and wait for the operator deployment to roll out. This ensures the operator the chart names is the one that reconciles the resources applied next.

The command then applies `EducatesClusterConfig` and waits for its `Ready` condition to be `True`. In Managed mode this is when the operator installs cert-manager, Contour and the other cluster services. It next applies `SecretsManager` and waits for it to be ready, and lastly applies `SessionManager` and, if enabled, `LookupService`, and waits for both.

Each wait accepts a `Ready` condition of `True` only once the operator has reconciled the configuration the command applied. This is the case when the `observedGeneration` of the condition has reached the generation of the resource, so if a redeploy changes a resource, the `Ready` condition from before the change does not count.

Note that a redeploy which leaves a resource unchanged, such as one with a newer release of the CLI and the same configuration, keeps its generation. The command then accepts the existing `Ready` condition of the resource, while the new operator may still be upgrading the component.

Progress for each step is reported as it happens. If the operator does not roll out, or a step does not become ready, within the timeout, the command fails and reports the phase or the `Ready` condition of the failing resource. The timeout applies to each resource in turn, and can be changed with the `--timeout` option.

You can inspect the status conditions of a resource with `kubectl describe educatesclusterconfig cluster`, or the equivalent for the other kinds. If you need to debug the installation, you can also supply the `--verbose` option, which streams the debug output of the Helm SDK.

Kubeconfig and context
----------------------

By default the Educates CLI will use the Kubernetes configuration found in the standard `kubeconfig` file, as named by `$KUBECONFIG` or otherwise `$HOME/.kube/config`, and its current context. If you want to use an alternate `kubeconfig` file you can supply the `--kubeconfig` option, and to select another context you can supply the `--context` option:

```shell
educates admin platform deploy --config config.yaml --kubeconfig kubeconfig.yaml --context educates-cluster
```

Updating configuration
----------------------

To amend the configuration of an existing installation, edit your configuration file and re-run the same deploy command:

```shell
educates admin platform deploy --config config.yaml
```

The Helm release is upgraded and the custom resources are applied again, and the operator reconciles the differences in place. Note that configuration changes will not necessarily affect training portals or workshop environments which have already been created, and may only affect those created after that point.

Note that how each cluster service is provided cannot be changed on an existing installation. The certificates provider, the ingress controller provider, the DNS provider, the policy enforcement engines and the Kyverno provider are all fixed when Educates is installed, and a deploy that would change one of them fails with a message naming the setting that cannot change. Setting or clearing `ingress.insecure` in the local configuration is one such change, as it changes the certificates provider.

To switch provider, delete the installation with `educates admin platform delete` and deploy again, or install into a new cluster. Settings within a bundled service, such as the options of the bundled external-dns, can still be changed by a deploy.

(deleting-the-installation)=
Deleting the installation
-------------------------

To delete Educates and the cluster services the operator installed, run:

```
educates admin platform delete
```

This will reverse what a deploy did. It deletes `SessionManager`, `LookupService`, `SecretsManager` and `EducatesClusterConfig` in that order, waiting for each to finish draining, and lastly uninstalls the operator chart. The finalizer of `EducatesClusterConfig` removes the cluster services the operator installed, in the reverse of the order they were installed.

No configuration file is needed, since the resources are always the four singletons named `cluster`.

A cluster service is only removed when Educates installed it. This means cert-manager is removed when the certificates provider is `BundledCertManager`, Contour when the ingress controller provider is `BundledContour` and external-dns when the DNS provider is `BundledExternalDNS`. Kyverno is removed when the Kyverno provider is `Bundled` and a policy engine is `Kyverno`.

A cluster service you installed yourself is left in place, even when it uses the release name and namespace of the bundled one, such as `cert-manager` or `contour`.

Before anything is deleted, a confirmation prompt lists everything about to be deleted. To skip the prompt, supply the `--yes` option, which is required in CI and other non-interactive shells.

By default the four custom resource definitions and the operator namespace are left in place, so that a later deploy can reuse them. The operator namespace also keeps the secrets a local deploy copied into it from the local secrets cache. To remove these as well, along with the `educates-secrets` namespace into which a release before 4.0.0 copied the cache, if it is still present, run:

```shell
educates admin platform delete --yes --purge
```

Neither form removes the custom resource definitions of the runtime components, such as `Workshop`, `TrainingPortal` and `SecretCopier`, which stay in place together with every resource of their kinds.
