Helm Based Installation
=======================

The instructions below pertain to installing Educates into an existing Kubernetes cluster using Helm and `kubectl` directly, without the Educates CLI. This is the appropriate path for GitOps tooling (ArgoCD, Flux) or wherever you want to manage the installation as plain Kubernetes resources.

The installation consists of one Helm chart, which installs the operator and its custom resource definitions, and four custom resources which then drive the operator, as described in [installation instructions](installation-instructions).

Installing the operator
-----------------------

The `educates-installer` chart is published to an OCI registry with every release. To install it, run:

```
helm install educates-installer oci://ghcr.io/educates/charts/educates-installer \
  --version X.Y.Z \
  --namespace educates-installer --create-namespace
```

This will install the operator and the custom resource definitions for the four custom resources. Nothing else is installed at this point, as the operator waits for the custom resources to be created.

Applying the platform resources
-------------------------------

You next need the four custom resources for your scenario, either written yourself or rendered from a CLI configuration, as described in [rendering from a CLI configuration](helm-based-installation-render). Examples for each supported scenario can be found in [installer/samples](https://github.com/educates/educates-training-platform/tree/develop/installer/samples) in the project repository, and the specs are described in [configuration settings](configuration-settings).

To apply the custom resources in the order they depend on each other, run:

```
kubectl apply -f educates-cluster-config.yaml
kubectl wait --for=condition=Ready educatesclusterconfig/cluster --timeout=600s

kubectl apply -f educates-secrets-manager.yaml
kubectl apply -f educates-lookup-service.yaml       # optional
kubectl apply -f educates-session-manager.yaml

kubectl wait --for=condition=Ready secretsmanager/cluster sessionmanager/cluster --timeout=600s
```

Applying them in order is a convenience rather than a requirement. Each component waits on the status of the components it depends on, so applying all of them at once also converges. For example, `SessionManager` does not proceed until `EducatesClusterConfig` and `SecretsManager` report they are ready.

Waiting for each resource in turn gives clearer feedback on where a problem lies. The status conditions of each resource are where to look when troubleshooting a problem. To see them, run:

```
kubectl describe educatesclusterconfig cluster
```

Note that any secret referenced by name from `EducatesClusterConfig`, such as the secret holding a wildcard TLS certificate in Inline mode, or a custom CA, must exist in the operator namespace, `educates-installer` above, before the resource can become ready.

(helm-based-installation-render)=
Rendering from a CLI configuration
----------------------------------

If you have the Educates CLI available on any machine, it can write the chart values and the custom resources for one of its configuration files, each to a file of its own, so you need not write them by hand. To do this, run:

```
educates admin platform render --config config.yaml \
  --values-file values.yaml --resources-file resources.yaml
```

The file `values.yaml` holds the values for the `educates-installer` chart, such as the operator image, which defaults to the one for the version of the CLI. The file `resources.yaml` holds the custom resources, in the order they depend on each other. To install the operator with the values and then apply the custom resources, run:

```
helm install educates-installer oci://ghcr.io/educates/charts/educates-installer \
  --version X.Y.Z \
  --namespace educates-installer --create-namespace \
  -f values.yaml

kubectl apply -f resources.yaml
```

Helm creates the custom resource definitions before it installs the operator, so the custom resources can be applied as soon as `helm install` returns. Applying all of them at once converges, as each component waits for those it depends on.

Without the two options, the command prints both parts to standard output as one YAML stream, with the chart values as its first document. Note that Helm reads every document of a values file and merges them, so you should give Helm only the chart values written by `--values-file`, never the whole stream. Any part not written to a file is still written to standard output, so either part can instead be piped to its command with `-f -`.

GitOps
------

The chart and the four custom resources are all that a GitOps tool needs to manage. With Flux, the chart can be installed using:

```yaml
apiVersion: source.toolkit.fluxcd.io/v1
kind: HelmRepository
metadata:
  name: educates
  namespace: educates-installer
spec:
  type: oci
  url: oci://ghcr.io/educates/charts
  interval: 1h
---
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: educates-installer
  namespace: educates-installer
spec:
  chart:
    spec:
      chart: educates-installer
      version: X.Y.Z
      sourceRef:
        kind: HelmRepository
        name: educates
  interval: 1h
```

With ArgoCD, you would register `ghcr.io/educates/charts` as an OCI Helm repository and create an `Application` with `chart: educates-installer`. The four custom resources go in a second `Application`, or a later sync wave, so that they are applied after the custom resource definitions exist. From there the operator handles the order, as each component waits for those it depends on.

Chart values rendered with `--values-file` go under `spec.values` of the Flux `HelmRelease`, or in a config map or secret named by its `spec.valuesFrom`. With ArgoCD they go under `spec.source.helm.valuesObject` of the `Application`. The custom resources rendered with `--resources-file` are the custom resources to commit.

Uninstalling
------------

To uninstall Educates, first delete the custom resources and then uninstall the chart, so that the finalizers of the operator can remove what it installed. To do this, run:

```
kubectl delete sessionmanager/cluster lookupservice/cluster secretsmanager/cluster
kubectl delete educatesclusterconfig/cluster
helm uninstall educates-installer --namespace educates-installer
```

The `EducatesClusterConfig` needs to be deleted last. This is because its finalizer removes the cluster services the operator manages, Kyverno among them, and the platform components need those services while they drain. The components also use secrets owned by the `EducatesClusterConfig`, which are deleted with it, being `educates-ingress-ca` and the copies of the image pull secrets in the `educates` namespace.

In either mode, a deleted `EducatesClusterConfig` therefore waits while any platform resource exists, and finishes once they are gone. While it waits, its `Ready` condition is `False` with the reason `PlatformCRsPresent`, and its message names the resources.

Note that uninstalling the chart first would remove the operator that processes the finalizers, and the deletion would then never complete.

(helm-based-installation-runtime-chart)=
Installing the runtime chart without the operator
-------------------------------------------------

The `educates-training-platform` chart installs the runtime components, `secrets-manager`, `lookup-service` and `session-manager`, straight from Helm with no operator. You then provide the cluster services yourself and set the chart's values directly, as `helm show values` lists them.

The CA trust secret named by `global.clusterIngress.caCertificateRef` needs to hold the certificate of the CA under `ca.crt`. That is the only key of the secret the runtime components mount, so a private key it also holds does not reach their containers.

The chart's subcharts carry the custom resource definitions of the runtime components, the `secrets.educates.dev`, `lookup.educates.dev` and `training.educates.dev` kinds, in their `crds/` directories. Helm applies a chart's custom resource definitions only when it installs a release, never when it upgrades or uninstalls one.

You therefore need to apply them yourself before every install and upgrade, and tell Helm to leave them alone. To do this for an install, run:

```
helm show crds oci://ghcr.io/educates/charts/educates-training-platform --version X.Y.Z \
  | kubectl apply --server-side --force-conflicts -f -

helm install educates-runtime oci://ghcr.io/educates/charts/educates-training-platform \
  --version X.Y.Z \
  --namespace educates --create-namespace \
  --skip-crds \
  --values values.yaml
```

To upgrade, apply the custom resource definitions of the new version the same way, then run `helm upgrade` with that version. Skipping that step leaves the custom resource definitions at the schema of the release that first installed them, and the API server then drops every field a newer release adds from the resources you write.

The `--force-conflicts` option lets `kubectl` take over the fields set by Helm, or by an earlier apply under another field manager. The `--skip-crds` option matters with Helm 4, which creates the custom resource definitions of a chart with a server-side apply that does not force conflicts. Once they exist under another field manager, a `helm install` without `--skip-crds` can fail with `conflict occurred while applying object`.

Note that `helm uninstall` leaves the custom resource definitions in place, together with every resource of their kinds. If you want those resources gone as well, you can delete the custom resource definitions with `helm show crds ... | kubectl delete -f -`.

With Flux, the same is done by setting `spec.install.crds` and `spec.upgrade.crds` to `CreateReplace` on the `HelmRelease`. This is because the default for both, `Create`, never updates a custom resource definition that already exists.

The `secrets-manager.replicas` value sets how many replicas of the secrets manager run, 1 by default. The replicas elect a leader, so that one copies secrets while the others stand by to take over, and above 1 the chart also renders a `PodDisruptionBudget`. The operator does not set the value, so an install through the `SecretsManager` resource runs one replica.

Air-gapped and mirrored registries
----------------------------------

See [air-gapped installation](airgapped-installation) for mirroring the release images into an internal registry and pointing the installation at it.
