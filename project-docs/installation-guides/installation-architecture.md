(installation-architecture)=
Installation Architecture
=========================

Installing Educates involves three kinds of objects, each at a different level of the stack. The CLI configuration kinds are local YAML files describing your scenario, read only by the `educates` CLI. The operator custom resources are the Kubernetes API objects which drive the operator, and are the declarative contract of an installation.

The Helm charts are what put the workloads on the cluster, and are installed either by you or by the operator.

The guides for [CLI based installation](cli-based-installation) and [Helm based installation](helm-based-installation) say which commands to run. What follows explains how the three layers relate, and how the output of each becomes the input of the next, so that you can predict, inspect and debug what an installation does at every step.

The three layers
----------------

The three layers, and who writes or installs each, are:

```
 you author                 you (or the CLI) apply           the operator installs
┌─────────────────────┐    ┌──────────────────────────┐    ┌──────────────────────────────┐
│ CLI config kind     │    │ educates-installer chart │    │ vendored cluster-service     │
│ cli.educates.dev    │───▶│ (operator + CRDs + RBAC) │    │ charts: cert-manager,        │
│ EducatesGKEConfig,  │    ├──────────────────────────┤    │ contour, kyverno,            │
│ EducatesEKSConfig,  │───▶│ 4 custom resources       │───▶│ external-dns   (Managed mode)│
│ EducatesLocalConfig,│    │ EducatesClusterConfig    │    ├──────────────────────────────┤
│ EducatesInlineConfig│    │ SecretsManager           │    │ embedded runtime subcharts:  │
│ EducatesConfig      │    │ LookupService            │    │ secrets-manager,             │
└─────────────────────┘    │ SessionManager           │    │ lookup-service,              │
   local file only         └──────────────────────────┘    │ session-manager (+ extras)   │
                              cluster API objects          └──────────────────────────────┘
                                                              Helm releases on the cluster
```

CLI configuration kinds
-----------------------

A CLI configuration kind, with the API version `cli.educates.dev/v1alpha1`, is a single local YAML file. It is validated against a published JSON schema, and is never applied to the cluster.

Each kind describes one scenario and fixes what is always true of it. An `EducatesGKEConfig` always means Contour, ACME certificates through CloudDNS, external-dns and Kyverno, with Workload Identity, so the file only needs the few values that vary, being the project, the domain and the ACME email address. When no scenario kind fits, `EducatesConfig` carries the custom resource specs as they are.

For every kind and its fields see [configuration settings](configuration-settings).

This layer is optional. It exists for convenience, and only the CLI ever reads it.

Operator custom resources
-------------------------

The operator custom resources, of the `config.educates.dev` and `platform.educates.dev` API groups, are four cluster scoped singletons, each named `cluster`. They are the declarative interface of an installation. Whether the YAML was written by hand, rendered by the CLI or synced by ArgoCD, the operator behaves the same.

* `EducatesClusterConfig` - Cluster wide concerns, being ingress, certificates, DNS and policy enforcement. In Managed mode the operator installs the cluster services, and in Inline mode you declare what already exists.
* `SecretsManager`, `LookupService` and `SessionManager` - One for each Educates runtime component.

Two rules shape this layer.

The first is that status is the interface between resources. The component resources never read `EducatesClusterConfig.spec`, and instead use its `status`, being the validated ingress contract, the resolved policy engines and the image registry. This is what hides Inline mode from the components, since once the status is published, Managed and Inline installs look the same.

The second is that components wait on their dependencies. `SessionManager` does not install until `EducatesClusterConfig` and `SecretsManager` report `Ready=True`, so the order in which they are applied is a convenience, not a requirement for correctness.

Helm charts
-----------

The Helm charts fall into three groups, each installed differently.

The `educates-installer` chart is the operator chart. It holds the operator deployment, the four custom resource definitions and the RBAC rules. It is the only chart you or your GitOps tool install, and the CLI embeds a copy of it and installs the same chart.

The vendored upstream charts, for cert-manager, Contour, Kyverno and external-dns, are embedded in the operator image as tarballs whose integrity is checked. The `EducatesClusterConfig` reconciler installs them in Managed mode, and never in Inline mode.

The `educates-training-platform` chart is the runtime umbrella chart. It has the `secrets-manager`, `lookup-service` and `session-manager` subcharts, and the optional `node-ca-injector` and `remote-access` extras. The operator installs the components from copies of these subcharts embedded in its image, as one Helm release for each component resource.

The umbrella chart can also be installed on its own, without the operator, if you want to manage the values of the runtime directly with Helm. Its custom resource definitions then need to be applied by hand before every install and upgrade, as described in [Helm based installation](helm-based-installation).

How values flow through the pipeline
------------------------------------

Each stage of an installation takes the object the previous stage produced, and derives the values for the next. What each stage produces can be inspected, as the sections below show.

Translating the configuration
-----------------------------

In the first stage, the CLI loads your configuration file and validates it against the JSON schema of its kind, rejecting any unknown fields.

It then applies defaults. Some are fixed, such as `lookupService: true`. Others are derived from other fields, such as `cert-manager@<project>.iam.gserviceaccount.com`, or come from the CLI binary, such as the tag of the operator image.

The translator in the CLI then combines what the kind always sets with your fields. It produces the values for the `educates-installer` chart, being the operator image, the log level and the image pull secrets, and the four custom resources.

To see what the next stage will apply, without making any changes to the cluster, run:

```
educates admin platform render --config config.yaml
```

The output is the same each time for a given configuration file and version of the CLI. Written to files of their own with `--values-file` and `--resources-file`, and committed to Git, the chart values and the custom resources are where the CLI path hands over to the GitOps path. From here on, nothing remembers that a CLI configuration kind was ever used.

Installing the operator
-----------------------

In the second stage, `helm install`, run by `educates admin platform deploy`, by your pipeline or by your GitOps tool, creates the custom resource definitions, the RBAC rules and the operator deployment. The operator starts idle, and everything from here on is driven by the custom resources.

To see the values the chart was installed with, run:

```
helm -n educates-installer get values educates-installer
```

(installing-the-cluster-services)=
Installing the cluster services
-------------------------------

In the third stage, in Managed mode, the `EducatesClusterConfig` reconciler renders the values for each vendored upstream chart from the spec, then installs the charts with the Helm SDK, in process. Each release is installed into a namespace of the same name. The releases, and the values derived for them, are:

* `contour` - From `ingress.domain`, `ingress.ingressClassName` and `ingress.controller.bundledContour.*`. The values include `contour.replicaCount`, `contour.ingressClass.{name,create,default}`, `envoy.service.type` and the service annotation `external-dns.kubernetes.io/hostname: *.<domain>.`, which is also set as `external-dns.alpha.kubernetes.io/hostname` for external-dns releases before 0.22.
* `cert-manager` - From `ingress.certificates.bundledCertManager.*`. The values include `crds.enabled`, and the `ClusterIssuer` and the wildcard `Certificate` are created directly by the operator, not through chart values.
* `external-dns` - From `dns.bundledExternalDNS.*`. The values include `provider`, `sources`, `domainFilters: [<domain>]`, `txtOwnerId` and the service account annotations for Workload Identity or IRSA.
* `kyverno` - From `policyEnforcement.*`, using the defaults of the chart.

When `imageRegistry.prefix` is set, each chart also gets the values that move all of its images, hooks included, to their upstream repository paths under the prefix. These are `imageRegistry` for cert-manager, `global.imageRegistry` for Contour and `image.repository` for external-dns. For Kyverno they are `global.image.registry`, `webhooksCleanup.image.registry` and `test.image.registry`.

When `imageRegistry.pullSecrets` names pull secrets, the reconciler copies each one from the operator namespace into the namespace of a chart before it installs or upgrades the release. It also gives every chart `global.imagePullSecrets`, which each chart applies to all of its pods, hooks included. In both modes it also copies them into the `educates` namespace, creating it if needed, before it reports `Ready`, so they are there when the runtime components install.

The copies keep the name of their source and follow it on every reconcile, and if a name is dropped from the list, its copies are deleted. Every copy is owned by the `EducatesClusterConfig`, so the finalizer leaves them in place for Helm hooks to pull images with while it drains, and the garbage collector removes them once the `EducatesClusterConfig` is deleted.

The external-dns chart carries two custom resource definitions, `DNSEndpoint` and `DNSRecord`. Helm applies the custom resource definitions of a chart only when it first installs a release, so the reconciler applies these itself before every install or upgrade of `external-dns`, and has Helm skip them, which makes the operator their only writer. An operator upgrade that bundles a newer external-dns therefore brings their new schemas with it.

Note that custom resource definitions are shared by the whole cluster, and the operator always replaces these with the version it bundles. Any other external-dns installation on the same cluster therefore runs against that version too.

Note that the bundled external-dns reads only annotations with the `external-dns.kubernetes.io/` prefix. If its `sources` include resources of your own, such as `ingress`, annotate them with that prefix rather than `external-dns.alpha.kubernetes.io/`, or external-dns removes the DNS records it created for them.

The charts for cert-manager, Contour and Kyverno ship their custom resource definitions as part of their releases, which upgrade them along with everything else.

After it installs or upgrades a cluster service, the reconciler waits for the workloads of the service to roll out before the service counts as ready. These are the three cert-manager deployments, the Contour deployment and its Envoy daemon set, the external-dns deployment and the four Kyverno controller deployments.

A workload has rolled out once its controller has observed its spec, and every replica runs that spec and is available. For a daemon set, every node it should run on must run a pod of the current spec, but a pod that is not available because its node is not `Ready`, or no longer exists, does not count against it, since such a node runs no new workload pods. The `Available` condition of a workload is not enough on its own, since right after an upgrade it still describes the pods of the previous release.

Until the rollout completes, the condition for the service is `False`, with the reason `WaitingForCertManager` for `CertificatesReady`, `WaitingForContour` for `IngressReady`, `WaitingForExternalDNS` for `DNSReady` and `WaitingForKyverno` for `PolicyEnforcementReady`.

A node that is `Ready` but cannot run the Envoy pod keeps `IngressReady` at `False`, while a node that is not `Ready` does not. During an upgrade, though, a node that is not `Ready` keeps the Envoy daemon set from rolling out. This is because the daemon set controller cannot replace the pod on that node, and with the default `maxUnavailable` of `1` it then stops replacing the pods on the other nodes too.

While a cluster service has not rolled out, `EducatesClusterConfig` is not `Ready`, so the components wait for it, reporting `WaitingForClusterConfig`, without changing their own releases. A rollout that does not complete, such as one whose image cannot be pulled, keeps them waiting.

Note that an upgrade of the operator alone, even one that bundles a newer cluster service chart, leaves `EducatesClusterConfig` unchanged. The `Ready` condition the previous operator set therefore stays in place until the new operator reconciles it, and `kubectl wait --for=condition=Ready` can return on it.

With the `StaticCertificate` certificates provider no cert-manager is installed. The reconciler instead checks the wildcard certificate you name, and copies only its `tls.crt` and `tls.key` into `educates-wildcard-tls`, a secret the operator owns, which it publishes in place of one issued by cert-manager.

With the `None` provider no certificate is involved at all. If `none.caCertificateSecretRef` names a CA trust secret, for the certificate a load balancer or proxy in front of the cluster presents, the reconciler derives `educates-ingress-ca` from it, as it does from the CA trust secret of a static certificate.

Kyverno is installed only with the `Bundled` Kyverno provider, and only when the `clusterPolicy` or `workshopPolicy` engine is `Kyverno`. With either provider, `Bundled` or `External`, a `Kyverno` engine also makes the stage wait until the cluster serves the Kyverno `ValidatingPolicy` kinds Educates creates, with the `PolicyEnforcementReady` condition `False` and reason `KyvernoNotFound` until it does.

Note that the stage checks the kinds an `External` Kyverno serves, not its version. The Kyverno must be version 1.19.1 or later, since the security policies Educates creates are written for that version.

In Inline mode this stage installs nothing. The reconciler only validates that the referenced secrets and ingress class exist, and that Kyverno serves the policy kinds Educates creates when a declared engine is `Kyverno`. It also checks the wildcard certificate as it checks a `StaticCertificate`, and derives `educates-ingress-ca` from the CA secret when one is named.

Either way, the stage ends by publishing the status of the `EducatesClusterConfig`. This holds the validated ingress contract, the resolved policy engines, the image registry, the resolved extension package delivery and the versions of the installed charts.

The ingress contract holds `status.ingress.domain` and references to the secrets of the wildcard certificate and the CA, and can also name a `ClusterIssuer`. Whenever a CA is configured, in either mode, the CA secret reference names `educates-ingress-ca`, a secret the operator owns in the operator namespace holding only `ca.crt`, which the operator derives from your CA secrets and keeps up to date. The extension package delivery, `status.packageDelivery.imageMount`, is settled against what the cluster supports.

To see the values the operator computed for a cluster service, and the status it published, you can run:

```
helm -n contour get values contour                  # what the operator computed for a cluster service
kubectl get educatesclusterconfig cluster -o yaml   # the published status contract
```

Installing the runtime components
---------------------------------

In the fourth stage, each component reconciler waits for the resources it depends on, then merges its own spec with the status of the `EducatesClusterConfig` into values for its runtime subchart. It then installs the subchart into the shared `educates` namespace, as one release for each component resource.

The `SecretsManager` reconciler installs the `secrets-manager` release, giving it `logLevel`, the image override, the resources and the pull secrets from `status.imageRegistry`.

The `LookupService` reconciler installs the `lookup-service` release, giving it `logLevel`, the TLS reference from the status, or the override on the resource, and `ingress.host`, composed as `<spec.ingress.prefix>.<status.ingress.domain>`. It publishes `<status.ingress.protocol>://<host>` as `status.url`, so the URL is `http` on a plain HTTP install.

The `SessionManager` reconciler installs the `session-manager` release. Its values take `clusterIngress.{domain,tlsCertificateRef,caCertificateRef}`, `clusterSecurity.policyEngine` and `workshopSecurity.rulesEngine` from the status, the last replaced by the `workshopPolicyOverride` of the resource when one is set. It also sets `packageDelivery.imageMount.enabled` from the resolved `status.packageDelivery.imageMount`, and adds everything from its own spec, such as themes, analytics, storage, network and ingress overrides.

The `packageDelivery.imageMount.enabled` value decides whether extension packages declared as an image are mounted into a workshop session or have their contents fetched.

The `nodeCATrust` and `remoteAccess` modes of the `SessionManager` decide two extra releases, `node-ca-injector` and `remote-access`. In `Auto` mode, `node-ca-injector` is installed whenever the status publishes a CA secret reference or the `SessionManager` sets a CA override. It is given the CA the session manager uses as its `clusterIngress.caCertificateRef`, which is `educates-session-manager-ingress-ca` when overridden, and otherwise the reference from the status.

While either engine is `Kyverno`, the session manager installs only once the cluster serves the Kyverno policy kinds Educates creates. This is because its chart installs Kyverno policies, among them the copies of the workshop security rules which every workshop environment shares. Its `KyvernoAvailable` condition reports the outcome.

A component reports `Ready` only once the deployment of its release has rolled out. This means the deployment controller has observed its spec, every replica runs that spec, no replica of an earlier spec is left and the updated replicas are available. The `Available` condition of the deployment is not enough on its own, since right after an upgrade it still describes the pods of the previous release.

Until the rollout completes, the component reports `WaitingForDeployment`, so `kubectl wait --for=condition=Ready` after a change to the resource of the component waits for the pods of the new release.

When `SessionManager` installs `node-ca-injector`, it also waits for the controller deployment and the daemon set of that release to roll out, the daemon set running a pod on every node. Until they do, `NodeCATrustDeployed` is `False` with reason `WaitingForRollout`, and `Ready` is `False` with reason `WaitingForExtras` and phase `Installing`.

A node that is `Ready` but cannot run the `node-ca-injector` pod therefore keeps `SessionManager` from reporting `Ready`. A node that is not `Ready` does not, since no new session can be scheduled there, except during an upgrade of the release, when it keeps the daemon set from rolling out, as it does for Envoy. The `remote-access` release runs no pods, so there is nothing to wait for.

Note that after an upgrade of the operator alone, which leaves the resource unchanged, the `Ready` condition the previous operator set stays in place until the new operator reconciles the resource, and `kubectl wait` can return on it.

Every runtime release also takes its images from `status.imageRegistry`, which mirrors `spec.imageRegistry` in Managed mode and `spec.inline.imageRegistry` in Inline mode. With a prefix, the `development.imageRegistry` value of the chart is set so that its Educates images, the image inventory of the session manager included, keep their upstream repository paths under the prefix, as the cluster service images do. The host is the prefix up to its first slash, and the namespace is the rest of the prefix followed by the `educates.dev/image-registry-namespace` annotation of the chart.

The pull secrets are named in the `imagePullSecrets` of the chart, which refer to the copies the `EducatesClusterConfig` reconciler keeps in `educates`. The `SecretCopier` and `SecretInjector` rules of the `session-manager` chart pass them on to the training portal, workshop environment and workshop session namespaces, and to the service accounts there, every service account of a workshop session namespace included.

The chart also gives the session manager their names in its runtime configuration, as `imagePullSecrets`. The session manager names them on every service account it creates, and on the `default` service account of every namespace it creates. This is because a pod takes the pull secrets of its service account only when it is created, which can be before the `SecretInjector` reaches a new service account.

Each runtime subchart also carries the custom resource definitions of its component. These are the `secrets.educates.dev` kinds for `secrets-manager`, such as `SecretCopier`, the `lookup.educates.dev` kinds for `lookup-service` and the `training.educates.dev` kinds for `session-manager`, such as `Workshop` and `TrainingPortal`. Helm applies the custom resource definitions of a chart only when it first installs a release, so the reconciler applies them itself before every install or upgrade of the release, and has Helm skip them, which makes the operator their only writer.

After an operator upgrade the custom resource definitions carry the schemas of the new release, and a field a new release adds to one of them is kept on the resources you write. The `session-manager` and `lookup-service` releases create `SecretCopier` resources themselves, so after an operator upgrade their reconcilers wait until `SecretsManager` reports the `secrets-manager` chart version the new operator bundles. It does so once its release has converged and its custom resource definitions are current.

Until then `SessionManager` and `LookupService` report `WaitingForSecretsManager`. Deleting a component, or Educates as a whole, leaves these custom resource definitions in place, together with every resource of their kinds.

To see the releases and the values the operator computed for one of them, you can run:

```
helm -n educates list                              # one release per component
helm -n educates get values session-manager       # the merged values the operator computed
```

(failed-helm-releases)=
Releases which fail to install
------------------------------

When the Helm release of a cluster service or a runtime component fails to install or upgrade, the operator reports the failure on the resource which owns the release, rather than reporting `Ready` off a partial install. The condition of the release is `False` with the reason `ReleaseFailed` and the error Helm reported, and the phase of the resource becomes `Degraded`.

The operator recovers on its own once the cause is resolved, such as by applying an updated operator image or chart. A failed first install is uninstalled and installed again, and a failed release with an earlier working revision is upgraded in place. A release left part way through an operation is rolled back to its last working revision, reported with the reason `RepairingRelease`, and then upgraded.

Note that a failed release whose chart and values have not changed since it failed is left as it is, since installing it again would fail the same way.

Configuring the runtime
-----------------------

In the last stage, the `session-manager` chart serialises its values into the `educates-config` secret, under the key `educates-operator-config.yaml`, along with the workshop security rules under `kyverno-policies.yaml` and `kyverno-object-policies.yaml`. This is what the Educates runtime reads when creating training portals and workshop sessions, and is the last stop of the pipeline.

To see the runtime configuration, run:

```
kubectl -n educates get secret educates-config \
  -o jsonpath='{.data.educates-operator-config\.yaml}' | base64 -d
```

Following one field through the pipeline
----------------------------------------

As an example, the setting `domain: workshops.example.com` in an `EducatesGKEConfig` file passes through every stage.

In the configuration file it is validated by the `EducatesGKEConfig` schema. The translator emits it as `EducatesClusterConfig.spec.ingress.domain`, and the invariants of the kind fill in Contour, ACME with CloudDNS and external-dns around it.

The `EducatesClusterConfig` reconciler then uses it in several places. The Envoy service is annotated `external-dns.kubernetes.io/hostname: *.workshops.example.com.`, with the same value under the older `external-dns.alpha.kubernetes.io/hostname` key, the wildcard certificate requests `*.workshops.example.com` and external-dns gets `domainFilters: [workshops.example.com]`. Once the certificate is issued, `status.ingress.domain: workshops.example.com` is published together with the reference to the wildcard certificate secret.

The `SessionManager` reconciler reads the domain from the status, and sets `clusterIngress.domain` in the values of the `session-manager` chart. The `LookupService` reconciler composes `lookup.workshops.example.com` from it.

Lastly, the chart writes `clusterIngress.domain` into the `educates-config` secret, and from there the URL of every training portal and workshop session is formed under `*.workshops.example.com`.

Where to enter the pipeline
---------------------------

Where you enter the pipeline decides what you maintain.

For the quickest path, on a laptop or in the cloud, you enter at the first stage with a CLI configuration kind, and maintain one small YAML file.

For GitOps with ArgoCD or Flux, you enter at the second stage with the chart and the four custom resources, which you can render once from a configuration kind, and maintain the chart version and the four manifests.

To run the runtime with plain Helm and no operator, you use the `educates-training-platform` umbrella chart, and maintain the full chart values, with the cluster services entirely yours.

Whichever entry point you choose, the later stages are the same, which also gives a way of debugging an installation. When something looks wrong, you can check each stage in order, being the output of `render`, the status conditions of the custom resources, the `helm get values` of the suspect release and the `educates-config` secret, and find the first which does not match what you intended.
