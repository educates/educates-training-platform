(installation-instructions)=
Installation Instructions
=========================

The installation instructions given here are only needed if you are installing into a dedicated Kubernetes cluster and not using the [local Educates environment](quick-start-guide). Ensure you have read the general documentation about [cluster requirements](cluster-requirements) before proceeding with trying to install Educates into an existing Kubernetes cluster.

How installation works
----------------------

Educates is installed in two layers. The `educates-installer` Helm chart installs a Kubernetes operator, along with the custom resource definitions for four custom resources.

The four custom resources then drive the operator. Each is cluster scoped, and is a singleton named `cluster`:

* `EducatesClusterConfig` (`config.educates.dev/v1alpha1`) - The cluster wide infrastructure and services, being ingress, TLS certificates, DNS and security policy enforcement.
* `SecretsManager` (`platform.educates.dev/v1alpha1`) - The secrets manager component.
* `LookupService` (`platform.educates.dev/v1alpha1`) - The optional lookup service component.
* `SessionManager` (`platform.educates.dev/v1alpha1`) - The workshop session manager component, which requires `SecretsManager`.

The `EducatesClusterConfig` resource has two modes, set by `spec.mode`:

* `Managed` - The operator installs and manages the cluster services Educates depends on, being cert-manager, Contour, external-dns and Kyverno, from charts bundled with the operator. This mode is intended for a new cluster dedicated to Educates.
* `Inline` - You declare the equivalent resources which already exist in the cluster, such as your ingress class, the secret holding your wildcard TLS certificate and your policy engine, and the operator only validates and uses them. This mode is intended for a cluster which already has its own ingress controller and certificate management, for example on OpenShift.

Choosing an installation method
-------------------------------

There are two ways of performing the installation.

The first is to use the `educates` CLI. You describe your scenario in a single configuration file, and the CLI installs the chart, applies the custom resources and waits until each reports it is ready. This is the most convenient method and the right choice for most users.

The second is to use Helm and `kubectl` directly. You install the operator chart from the OCI registry with `helm install`, and apply the custom resources yourself with `kubectl apply`. This is the right choice for GitOps tools such as ArgoCD and Flux, or when you want full control over the resources.

Both methods install the same chart and custom resources, as the CLI is a convenience over the same mechanism rather than a separate one. You can therefore start with the CLI and switch to GitOps later. The `educates admin platform render` command writes the chart values and the custom resources the CLI would apply, to standard output or to a file each, ready to commit to a Git repository.

To perform the installation see the documentation on the method you intend using:

* [CLI Based Installation](cli-based-installation) - Installing Educates using the Educates CLI.
* [Helm Based Installation](helm-based-installation) - Installing Educates using Helm and `kubectl` directly.

Supported scenarios
-------------------

The CLI provides a configuration kind for each common scenario:

* `EducatesLocalConfig` - A local Kind cluster on your own machine, as described in the [quick start guide](quick-start-guide).
* `EducatesGKEConfig` - Google Kubernetes Engine (GKE), with ACME certificates and DNS records through CloudDNS, accessed using Workload Identity.
* `EducatesEKSConfig` - Amazon Elastic Kubernetes Service (EKS), with ACME certificates and DNS records through Route53, accessed using IRSA.
* `EducatesInlineConfig` - A cluster which already provides its own cluster services, being an ingress controller and a wildcard certificate, OpenShift included.
* `EducatesConfig` - An escape hatch giving full control, which carries the custom resource specs as they are, with no defaults added by the CLI.

See [infrastructure providers](infrastructure-providers) for scenario-specific requirements and [configuration settings](configuration-settings) for the full configuration reference.

If you are trying Educates for the first time it is recommended not to use an existing Kubernetes cluster, but to use the Educates CLI to create a local Educates environment, including a Kubernetes cluster, for you:

* [Quick Start Guide](quick-start-guide) - Quick start guide for installing Educates and deploying a workshop.
* [Local Environment](local-environment) - More detailed guide for installing a local Educates environment.

(access-to-educates-resources)=
Access to Educates resources
----------------------------

The installation creates cluster roles for working with the Educates custom resources, which it does not bind to anyone. If users or automation need to manage or inspect Educates resources, you can grant them the roles for each API group, one granting full access and one granting read access:

* `training.educates.dev` - The `educates:rbac:admin:training` and `educates:rbac:view:training` cluster roles, for resources such as `Workshop` and `TrainingPortal`.
* `secrets.educates.dev` - The `educates:rbac:admin:secrets` and `educates:rbac:view:secrets` cluster roles, for resources such as `SecretCopier`.
* `lookup.educates.dev` - The `educates:rbac:admin:lookup` and `educates:rbac:view:lookup` cluster roles, for the lookup service resources, created only when the lookup service is installed.
* `config.educates.dev` and `platform.educates.dev` - The `educates:rbac:admin:platform` and `educates:rbac:view:platform` cluster roles, for the `EducatesClusterConfig`, `SecretsManager`, `LookupService` and `SessionManager` resources.

The rules of each role are also aggregated into the builtin `admin` and `view` cluster roles. Note that `educates:rbac:view:secrets` grants no access to `SecretExporter` and `SecretImporter` resources, since the shared secret of an exporter is what authorizes the import of its secret.
