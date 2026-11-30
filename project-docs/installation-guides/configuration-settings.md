(configuration-settings)=
Configuration Settings
======================

Educates installations driven by the CLI are described by a single YAML configuration file using one of the ``cli.educates.dev/v1alpha1`` kinds. Each kind targets a scenario. The narrow kinds, ``EducatesLocalConfig``, ``EducatesGKEConfig``, ``EducatesEKSConfig`` and ``EducatesInlineConfig``, expose only the choices that scenario actually has, while ``EducatesConfig`` is the escape hatch giving full control over the underlying custom resources.

Every kind has a published JSON schema at ``https://schemas.educates.dev/cli/v1alpha1/<Kind>.json``. To get completion and validation in any editor with a YAML language server, add a modeline at the top of your file:

```yaml
# yaml-language-server: $schema=https://schemas.educates.dev/cli/v1alpha1/EducatesGKEConfig.json
```

Files created by ``educates local config init``, and by the CLI's first-run migration of a version 3 ``values.yaml``, include the modeline automatically.

You can also describe the fields of a kind from the command line, without a cluster or a configuration file, using ``educates local config explain``. It reads the same embedded schema and prints a field's type, default and description in the style of ``kubectl explain``:

```
educates local config explain ingress.insecure
educates local config explain gcp.project --kind gke
```

The argument is a dotted field path, and with no argument the top-level fields are listed. The kind defaults to ``EducatesLocalConfig`` and is chosen with ``--kind``, which accepts a kind name or one of the short aliases ``local``, ``gke``, ``eks``, ``inline`` and ``escape``. The descriptions are the same ones the schema gives editors on hover, so a field documented here is documented in your editor too.

(educates-local-config)=
EducatesLocalConfig
-------------------

The ``EducatesLocalConfig`` kind describes the laptop scenario, a local Kind cluster with operator-managed cluster services and a self-signed CA. It is the only kind that lives at a fixed location, and is managed with the ``educates local config`` commands rather than edited as a project file. See [local environment](local-environment).

The configuration of the default local cluster is ``<data-home>/config.yaml``, and that of a named local cluster is ``<data-home>/clusters/<name>/config.yaml``, where ``<data-home>`` is ``$XDG_DATA_HOME/educates``, which ``EDUCATES_CLI_DATA_HOME`` overrides.

A local cluster has no host address of its own. Every local cluster is served through one router on the router address, kept in ``router.yaml`` in the data home, as described in [router address](local-router-address).

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesLocalConfig
ingress:
  domain: workshops.educates.test    # empty = nip.io name of the router address
lookupService: true                  # default true
clusterAdmin: false                  # default false
imagePrePuller:
  enabled: true                      # default true
operator:
  logLevel: info
```

All fields are optional, so a stub of ``apiVersion`` and ``kind``, which ``educates local config init`` writes, is a configuration a local cluster can use. The main fields are:

* ``ingress.domain`` - The wildcard ingress domain.
* ``ingress.insecure`` - Serves the cluster over plain HTTP, with no CA or certificate.
* ``ingress.externalTLSTermination`` - Ends TLS for the cluster's ingress domain at the router, which forwards plain HTTP to the cluster.
* ``cluster.*`` - The shape of the Kind cluster, such as API server overrides, pod and service subnets and host volume mounts.
* ``resolver.*`` - Settings of the local DNS resolver, which resolves names such as ``*.educates.test`` on macOS.
* ``lookupService`` - Whether the lookup service is installed, ``true`` by default.
* ``clusterAdmin`` - Whether the session manager's service account is bound to the ``cluster-admin`` cluster role, ``false`` by default.
* ``imagePrePuller`` - The image pre-puller, which pulls the training portal and workshop base environment images, and any further images you list, onto every node ahead of time. It is on by default, as in the ``EducatesGKEConfig``, ``EducatesEKSConfig`` and ``EducatesInlineConfig`` kinds, which take the same block. See [pre-pulling workshop images](pre-pulling-workshop-images).
* ``imageRegistry.pullSecrets`` - Image pull secrets for registries that need credentials, such as one holding private workshop images or a mirror of the platform images.
* ``imageVersions`` - Overrides of the reference of each image.
* ``operator.image.*`` and ``operator.imagePullSecrets`` - Settings of the operator deployment. The image repository and tag default from the CLI binary's own version, so they normally stay unset.
* ``operator.logLevel`` - The log level of the operator and of the platform components, ``debug``, ``info``, ``warn`` or ``error``, ``info`` by default.

If ``ingress.domain`` is empty in the configuration of a local cluster, the CLI falls back to the ``nip.io`` name of the router address for the default local cluster, such as ``10-10-10-1.nip.io``. For a named local cluster it falls back to the name of the cluster under it, such as ``test2.10-10-10-1.nip.io``. The CLI sets ``ingress.insecure`` for a ``nip.io`` domain it falls back to, unless ``ingress.externalTLSTermination`` is set.

With ``ingress.externalTLSTermination``, the router ends TLS as a load balancer does in front of a cloud cluster with the ``externalTLSTermination`` of the other kinds. The cluster gets the ``None`` certificates provider with ``ingress.protocol: https``, and trusts the CA that verifies the router's certificate through ``none.caCertificateSecretRef``. It cannot be combined with ``ingress.insecure``, as [TLS ended at the router](local-router-tls-termination) explains.

Registry pull-through mirrors are not declared in the ``cluster`` block but once for every local cluster, in ``mirrors.yaml`` in the CLI data home, as [declaring mirrors for every cluster](local-mirrors-file) describes. The command ``educates local mirror deploy`` records a mirror there, and ``educates local mirror delete`` removes it.

If a configuration in the data home still has ``cluster.registryMirrors``, its mirrors are moved there the first time a command reads it, and the previous configuration is kept as a backup beside it. A configuration elsewhere with the field fails to load, showing the ``educates local mirror deploy`` commands that record its mirrors, as [mirrors in a cluster's configuration](local-mirrors-move) describes.

The ``cluster.listenAddress`` field is not accepted. A local cluster has no host address of its own, since the router publishes ports 80 and 443 for every local cluster on the router address in ``router.yaml``, which ``educates local router update --address <ip>`` sets.

If a configuration in the data home, of the default local cluster or a named one, still has ``cluster.listenAddress``, the field is removed the first time a command reads it, and the previous configuration is kept as a backup beside it. A configuration elsewhere with the field, or an ``EducatesConfig`` with ``target.cluster.listenAddress``, fails to load with an error naming ``router.yaml`` and the command that sets the router address, and is left as it is.

When ``router.yaml`` is missing, the default local cluster's address becomes the router address, provided it is a specific IP address, neither ``0.0.0.0`` nor a loopback address. A command that needs the router address while ``router.yaml`` is missing moves the default local cluster's address first, whichever local cluster it acts on, so a named cluster's configuration without ``ingress.domain`` takes its ``nip.io`` name from that address.

The session manager creates a workshop's objects as itself, and can only create what it may create and grant what it holds. Setting ``clusterAdmin`` to ``true`` is therefore an escape hatch for workshops whose objects need more than the permissions Educates grants it. Leaving it off keeps a local cluster's session manager to the permissions it has on any other Educates install, so a workshop that needs more fails on the laptop first.

Each name in ``imageRegistry.pullSecrets`` is a secret of the local secrets cache, cached with ``educates local secrets add docker-registry <name>``, which a deploy copies into the operator namespace, ``educates-installer``. The operator pod pulls its own image with them, and the operator passes them on to every pod it installs. The session manager passes them on to the training portal, workshop environment and workshop session namespaces, where workshop users can read them.

A name that is not a cached registry credential fails the deploy before anything reaches the cluster. If a configuration in the data home still has ``secretPropagation.imagePullSecretNames``, it is moved to ``imageRegistry.pullSecrets`` the first time a command reads it, and the previous configuration is kept as a backup beside it. A configuration elsewhere with it fails to load, saying what to change.

The operator takes ``operator.logLevel`` from the ``logLevel`` value of the ``educates-installer`` chart, and each component from the ``spec.logLevel`` of its resource. Note that the components and the operator log through logr, which has no warning level, so ``warn`` logs only errors. The Helm SDK, which the operator installs charts with, logs at the same level, so its detail, such as why an uninstall failed, shows at ``debug``.

Settings outside the laptop scenario, such as DNS providers, ACME, image registry prefixes and alternative ingress, are deliberately rejected by the schema of this kind. If you need them, use ``EducatesConfig`` instead.

EducatesGKEConfig
-----------------

The ``EducatesGKEConfig`` kind describes the production scenario on GKE. With it, the operator installs Contour with a ``LoadBalancer`` service, cert-manager issuing a wildcard certificate through ACME with the CloudDNS DNS01 solver, external-dns managing the DNS records and Kyverno for policy enforcement. Authentication to Google Cloud uses Workload Identity.

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesGKEConfig
gcp:
  project: my-gcp-project
  # certManagerServiceAccount / externalDNSServiceAccount default to
  # cert-manager@{project}.iam.gserviceaccount.com / external-dns@...
domain: workshops.example.com
acme:
  email: admin@example.com
  # server defaults to the Let's Encrypt production endpoint
```

The fields ``gcp.project``, ``domain`` and ``acme.email`` are required, except that ``acme`` is not when ``externalTLSTermination`` is set. The scenario's other architecture choices are locked, so to deviate from them, use ``EducatesConfig``.

The settings of ``EducatesLocalConfig`` that are not about the local cluster are available here too. These are the ``lookupService`` and ``clusterAdmin`` component toggles, the ``imagePrePuller`` block, which turns the image pre-puller on by default (see [pre-pulling workshop images](pre-pulling-workshop-images)), ``websiteStyling``, ``imageRegistry.pullSecrets``, ``imageVersions`` and the ``operator`` block.

Here ``imageRegistry.pullSecrets`` names ``kubernetes.io/dockerconfigjson`` secrets you create in the operator namespace, ``educates-installer``, before deploying. The command ``educates admin platform deploy`` checks that each one is there before it installs anything, and ``educates admin platform render`` names them in a comment above its output.

If TLS for the ingress domain is terminated outside the cluster, by a cloud load balancer or a proxy forwarding plain HTTP inward, set ``externalTLSTermination: true`` so generated portal and workshop URLs use ``https``, as [secure HTTP connections](secure-http-connections) explains.

See [infrastructure providers](infrastructure-providers) for the Google Cloud IAM and DNS zone prerequisites.

EducatesEKSConfig
-----------------

The ``EducatesEKSConfig`` kind is the equivalent for EKS. With it, the operator installs the same managed stack, with ACME using the Route53 DNS01 solver and IAM Roles for Service Accounts (IRSA) for authentication.

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesEKSConfig
aws:
  accountId: "123456789012"
  region: us-east-1
  route53HostedZoneId: Z0123456789ABCDEF
  # certManagerRoleARN / externalDNSRoleARN default to
  # arn:aws:iam::{accountId}:role/educates-cert-manager / educates-external-dns
domain: workshops.example.com
acme:
  email: admin@example.com
```

The fields ``aws.accountId``, ``aws.region``, ``aws.route53HostedZoneId``, ``domain`` and ``acme.email`` are required, except that ``acme`` is not when ``externalTLSTermination`` is set. As with the GKE kind, the settings of ``EducatesLocalConfig`` that are not about the local cluster are available here too, the ``imagePrePuller`` block among them (see [pre-pulling workshop images](pre-pulling-workshop-images)), and ``externalTLSTermination: true`` asserts ``https`` URLs when TLS is terminated at an external load balancer.

(defining-configuration-for-ingress)=
EducatesInlineConfig
--------------------

The ``EducatesInlineConfig`` kind describes the bring your own scenario, where the cluster already has an ingress controller, a wildcard TLS certificate and optionally a policy engine. Educates integrates with them instead of installing anything at cluster scope. This is the path for OpenShift and for shared or centrally managed clusters.

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesInlineConfig
domain: workshops.example.com
ingressClassName: contour                      # or e.g. openshift-default
wildcardCertificateSecret: wildcard-tls        # kubernetes.io/tls Secret for *.{domain}
caCertificateSecret: corporate-ca              # optional, for non-public CAs
policyEnforcement:
  clusterEngine: Kyverno                       # Kyverno | PodSecurityStandards | OpenShiftSCC | None
  workshopEngine: Kyverno                      # Kyverno | None
imageRegistry:
  prefix: registry.internal/educates           # optional mirror prefix
  pullSecrets:                                 # optional, kubernetes.io/dockerconfigjson Secrets
  - registry-credentials                       # in the operator namespace
externalTLSTermination: false                  # true when a proxy/LB terminates TLS in front of the cluster
```

The fields ``domain``, ``ingressClassName`` and ``wildcardCertificateSecret`` are required, except that ``wildcardCertificateSecret`` is not when ``externalTLSTermination`` is set. The referenced secrets must exist in the operator's namespace before deployment, the image pull secrets of ``imageRegistry.pullSecrets`` included, which the operator pod pulls its own image with too, as for the GKE kind. Educates components never receive the ``caCertificateSecret`` itself, only a copy of its ``ca.crt``.

To keep the secrets in another namespace, use the ``EducatesConfig`` escape hatch, whose ``inline.ingress.wildcardCertificateSecretRef`` and ``inline.ingress.caCertificateSecretRef`` take an optional ``namespace``. See [secure HTTP connections](secure-http-connections) for the certificate options across all scenarios.

As with the GKE kind, the settings of ``EducatesLocalConfig`` that are not about the local cluster are available here too. These are the ``lookupService`` and ``clusterAdmin`` component toggles, the ``imagePrePuller`` block, which turns the image pre-puller on by default (see [pre-pulling workshop images](pre-pulling-workshop-images)), ``websiteStyling``, ``imageRegistry.pullSecrets``, ``imageVersions`` and the ``operator`` block. As for the GKE kind, ``imageRegistry.pullSecrets`` names secrets you create in the operator namespace.

Note that with ``workshopEngine: None`` there is no workshop-level security policy enforcement, so you should read [cluster requirements](cluster-requirements) before serving untrusted users. When either engine is ``Kyverno``, the operator checks that the Kyverno you installed serves the policy kinds Educates creates, and the installation does not become ready until it does.

EducatesConfig (escape hatch)
-----------------------------

The ``EducatesConfig`` kind carries the four custom resource specs verbatim, with no CLI defaulting and no locked invariants, so every field of the CRDs is reachable. It is for when a narrow kind almost fits but you need to deviate, or for scenarios with no dedicated kind.

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesConfig
target:
  provider: kind            # optional; controls CLI side effects (local cluster bootstrap)
educatesClusterConfig:
  # verbatim EducatesClusterConfig.spec
  mode: Managed
  ingress:
    domain: workshops.example.com
    ingressClassName: contour
    controller:
      provider: BundledContour
    certificates:
      provider: BundledCertManager
      bundledCertManager:
        issuerType: CustomCA
        customCA:
          caKeyPairSecretRef:
            name: educates-custom-ca   # a CA key pair Secret you create, see below
  policyEnforcement:        # required in Managed mode, see below
    clusterPolicy:
      engine: Kyverno
    workshopPolicy:
      engine: Kyverno
    kyverno:
      provider: Bundled
secretsManager: {}
lookupService:              # omit the block entirely to not deploy the component
  ingress:
    prefix: lookup          # required: the host is lookup.workshops.example.com
sessionManager: {}
```

The ``target`` block only drives side effects of the CLI, and ``kind`` is its only ``provider``. With ``provider: kind``, ``educates local cluster create --config <file>`` creates the local Kind cluster from ``target.cluster``, which takes the same fields as the ``cluster`` block of ``EducatesLocalConfig``, and then deploys the custom resources as the file declares them. The cluster gets the registry mirrors ``mirrors.yaml`` in the CLI data home declares, as every local cluster does, so ``target.cluster`` takes no ``registryMirrors``.

None of the defaults of ``EducatesLocalConfig`` apply to the custom resources. The ingress domain is not derived from the router address and no certificate is chosen from the local secrets cache. The lookup service is deployed only when the ``lookupService`` block is present, which must then set ``ingress.prefix``, as the other kinds do with ``lookup``.

The loopback service that ``educates serve-workshop`` relies on resolves under the ingress domain of the ``educatesClusterConfig`` block. The ``target.resolver`` block takes the same fields as the ``resolver`` block of ``EducatesLocalConfig``, and ``educates local resolver deploy --config <file>`` sets up the local DNS resolver for that same ingress domain.

The CLI copies no secrets from its local secrets cache into the cluster for an ``EducatesConfig``, so you create any secret the custom resources reference, such as a CA key pair or a wildcard certificate, in the cluster yourself. To create them before Educates is deployed, first run ``educates local cluster create --cluster-only --config <file>``. Once you have created the secrets, run ``educates admin platform deploy --config <file>``.

For example, the ``StaticCertificate`` certificates provider, which serves a wildcard certificate you already have and installs no cert-manager, is selected through this kind:

```yaml
educatesClusterConfig:
  mode: Managed
  ingress:
    domain: workshops.example.com
    ingressClassName: contour
    controller:
      provider: BundledContour
    certificates:
      provider: StaticCertificate
      staticCertificate:
        tlsSecretRef:               # tls.crt and tls.key, SANs including *.{domain}
          name: wildcard-tls        # in the operator namespace unless a namespace is given
        caCertificateSecretRef:     # optional, ca.crt of a CA that is not publicly trusted
          name: wildcard-ca
```

See [secure HTTP connections](secure-http-connections) for how the operator checks and serves the certificate.

If a load balancer or proxy in front of the cluster terminates TLS and forwards plain HTTP inward, the ``None`` certificates provider with ``ingress.protocol: https`` describes it, as the ``externalTLSTermination`` of the GKE and EKS kinds does. If the certificate it presents was issued by a CA that is not publicly trusted, name a CA trust secret holding that CA's certificate under ``ca.crt`` in ``none.caCertificateSecretRef``, which the GKE and EKS kinds do not offer, so Educates components and the cluster nodes trust it. Note that the ``none`` block is accepted only with the ``None`` provider.

```yaml
educatesClusterConfig:
  mode: Managed
  ingress:
    domain: workshops.example.com
    ingressClassName: contour
    protocol: https
    controller:
      provider: BundledContour
    certificates:
      provider: None
      none:
        caCertificateSecretRef:     # optional, ca.crt of the CA that issued the proxy's certificate
          name: proxy-ca            # in the operator namespace unless a namespace is given
```

In ``Managed`` mode, ``educatesClusterConfig.policyEnforcement`` is required. Workshop security is enforced by Kyverno, and both the ``clusterPolicy`` and the ``workshopPolicy`` engines default to ``Kyverno``, so whenever either engine is ``Kyverno`` the ``kyverno`` block must say how Kyverno is provided. With ``Bundled`` the operator installs it, and with ``External`` it uses a Kyverno already installed in the cluster.

Setting both engines to ``None`` runs Educates without workshop security, which is only acceptable for trusted users (see [cluster requirements](cluster-requirements)). A spec that leaves out either block fails validation before any cluster service is installed, with the ``ValidationSucceeded`` condition of the ``EducatesClusterConfig`` naming the missing field.

```yaml
educatesClusterConfig:
  mode: Managed
  policyEnforcement:
    clusterPolicy:
      engine: Kyverno         # Kyverno | None
    workshopPolicy:
      engine: Kyverno         # Kyverno | None
    kyverno:
      provider: External      # Bundled | External
```

Whichever provider supplies Kyverno, the operator checks that the cluster serves the Kyverno policy kinds Educates creates. Until it does, the ``PolicyEnforcementReady`` condition of the ``EducatesClusterConfig`` is ``False`` with reason ``KyvernoNotFound``, and the installation does not become ready.

The ``workshopPolicyOverride`` of the ``sessionManager`` block replaces the cluster's workshop engine for the session manager. When it selects ``Kyverno``, the session manager is installed only once Kyverno is served, as its ``KyvernoAvailable`` condition reports. To read the condition, run:

```
kubectl get sessionmanager cluster \
  -o jsonpath='{.status.conditions[?(@.type=="KyvernoAvailable")].message}'
```

The spec blocks are validated by the cluster's CRD schemas at apply time, not by the CLI. The ``EducatesConfig`` JSON schema is generated from the CRDs, so editors still get full completion. For the custom resource spec reference, see the sample scenarios in [installer/samples](https://github.com/educates/educates-training-platform/tree/develop/installer/samples) and ``kubectl explain educatesclusterconfig.spec`` against an installed cluster.

(delivery-of-extension-packages)=
Delivery of extension packages
------------------------------

An extension package declared as an image reaches a workshop session in one of two ways. It is either mounted into the session read only, which needs support from the cluster, or its contents are fetched, which works anywhere. Workshop authors write the same workshop definition either way.

Which one is used is controlled by ``packageDelivery.imageMount`` on the ``EducatesClusterConfig`` custom resource, reachable via the ``educatesClusterConfig`` block of ``EducatesConfig``:

```yaml
educatesClusterConfig:
  packageDelivery:
    imageMount: Auto        # Auto | Enabled | Disabled
```

``Auto`` is the default and mounts only where the cluster supports it. The operator checks that the Kubernetes API server is version 1.36 or newer, and that every Linux node reports a kubelet of version 1.35 or newer together with ``containerd`` 2.1 or newer or ``CRI-O`` 1.31 or newer. Where any of these is not met, package contents are fetched instead.

``Enabled`` mounts whatever the check finds. Use it on a cluster which supports mounting but which the operator cannot recognise, such as one reporting an unfamiliar container runtime. ``Disabled`` always fetches.

The value in effect is published on the custom resource as ``status.packageDelivery.imageMount``, and the ``PackageImageMountAvailable`` condition explains the outcome, naming the API server version or the specific nodes which fall short:

```
kubectl get educatesclusterconfig cluster \
  -o jsonpath='{.status.conditions[?(@.type=="PackageImageMountAvailable")].message}'
```

This condition is reported separately from the readiness of the installation, because fetching package contents is a normal way to run Educates rather than a fault. The setting is re-evaluated whenever a node joins the cluster, leaves it or is upgraded, so a cluster which grows support for mounting starts using it without the operator being restarted.

Delivery is settled for a workshop environment when that environment is created, and every session of it follows that choice. Changing this setting therefore affects only workshop environments created afterwards.

This setting applies to workshops deployed to a cluster. A workshop deployed locally with ``educates docker workshop deploy`` makes the same choice against the local Docker daemon instead, and has its own option for overriding it. See [running a workshop on Docker](running-a-workshop-on-docker) and [declaring an extension package as an image](declaring-an-extension-package-as-an-image).

(overriding-container-runtime-class)=
(restricting-session-manager-permissions)=
(restricting-network-access)=
(image-registry-pull-through-cache)=
(tracking-using-google-analytics)=
(tracking-using-microsoft-clarity)=
(tracking-using-amplitude)=
(overriding-styling-of-the-workshop)=
(allowing-sites-to-embed-workshops)=
(overriding-session-cookie-domain)=
(session-manager-settings)=
Session manager settings
------------------------

Runtime behaviour settings live in the spec of the ``SessionManager`` custom resource, which you can reach through the ``sessionManager`` block of ``EducatesConfig``, or directly when applying the resources yourself. The settings are:

* ``ingressOverrides`` - Overrides of the cluster's ingress TLS secret and CA, and of the scheme of the URLs Educates generates.
* ``tracking`` - Analytics integrations, for Google Analytics, Amplitude, Microsoft Clarity and webhooks.
* ``sessionCookieDomain`` - The domain of the authentication cookie, so that it can be shared across subdomains.
* ``allowedEmbeddingHosts`` - The sites permitted to embed workshop sessions, as CSP frame ancestors.
* ``storage`` - The storage class, and the user and group used to fix up permissions on NFS style storage.
* ``network`` - The packet size (MTU) and the blocked CIDR ranges for workshop sessions.
* ``images`` - Overrides of the images the session manager runs, by name.
* ``themes`` and ``defaultTheme`` - Workshop themes sourced from secrets.
* ``imagePrePuller`` - The image pre-puller, which pulls the training portal and workshop base environment images, and any further images you list, onto every node ahead of time. It is off unless ``enabled`` is ``true``. See [pre-pulling workshop images](pre-pulling-workshop-images).
* ``clusterAdmin`` - Binds the session manager's service account to the ``cluster-admin`` cluster role when ``true``, as an escape hatch for workshops whose objects need permissions beyond those of the ``educates:session-manager`` cluster role and the cluster roles aggregated into it with the ``rbac.educates.dev/extends-workshop-permissions`` label. It is ``false`` unless set.
* ``imagePullSecretPropagation.sessionNamespaces`` - Whether workshop session namespaces get copies of the cluster configuration's image pull secrets, ``true`` unless set.
* ``nodeCATrust`` - Installation of the node CA injector, which makes the cluster nodes trust the ingress CA.
* ``remoteAccess`` - Installation of remote access, for access from the CLI across clusters.

The ``tlsSecretRef`` of ``ingressOverrides`` names a TLS secret in the namespace of the cluster's wildcard certificate. Its ``caCertificateSecretRef`` names a secret holding ``ca.crt``, with an optional ``namespace`` that defaults to the operator namespace, and the session manager receives only its ``ca.crt``, through the operator-owned ``educates-session-manager-ingress-ca``. Its ``protocol`` asserts ``https`` URLs when TLS is terminated outside the cluster, although the ``externalTLSTermination`` of the configuration kinds sets the ``ingress.protocol`` of the ``EducatesClusterConfig`` instead.

Workshop users can read the image pull secrets in their session namespaces, so setting ``imagePullSecretPropagation.sessionNamespaces`` to ``false`` keeps the credentials from them, although the namespace of a session's vcluster gets them either way. See [air-gapped installation](airgapped-installation) for what then pulls images there.

With ``nodeCATrust.mode`` at its default, ``Auto``, the node CA injector is installed whenever the cluster publishes a CA, and also whenever ``ingressOverrides.caCertificateSecretRef`` is set. The cluster publishes a CA for every Managed mode install with a custom CA, for every ``StaticCertificate`` or ``None`` provider install that names a CA trust secret and for every Inline mode install that names a CA secret.

Nodes trust the CA the session manager uses, which is the override's ``educates-session-manager-ingress-ca`` when one is set, and otherwise the cluster's ``educates-ingress-ca``. With ``Enabled``, the ``SessionManager`` reports ``Ready`` as ``False`` only when neither the cluster nor an override provides a CA. To keep the privileged node CA injector daemon set off, set the mode to ``Disabled``.

With ``remoteAccess.mode`` at its default, ``Auto``, remote access is installed whenever a ``LookupService`` exists. The lookup service monitors the cluster it runs on through remote access, so with ``Disabled`` it still starts but does not monitor that cluster, as [Cluster Monitoring](../lookup-service/cluster-monitoring) describes.

For the full schema, run ``kubectl explain sessionmanager.spec``. The spec blocks ``defaultAccessCredentials`` and ``registryMirrors``, and themes sourced from a config map or a URL, are reserved in the CRD but rejected as not yet supported.

(pre-pulling-workshop-images)=
Pre-pulling workshop images
---------------------------

The first workshop session to start on a node waits for that node to pull the images the session runs, and workshop environment images are large. The image pre-puller removes that wait by pulling images onto every node ahead of time. It runs as the ``image-puller`` daemon set in the ``educates`` namespace, installed together with the session manager.

By default it pulls two images at the version installed, the training portal and the workshop base environment. You can add further images, by name or by full reference, and drop the default ones.

The daemon set sets no tolerations, so it skips nodes that carry a taint, such as control plane nodes or a tainted workshop node pool. It pulls with the image pull secrets listed in the ``pullSecrets`` of the cluster configuration's image registry, which the operator copies into the ``educates`` namespace. If an image is from a registry that requires credentials those secrets do not hold, it is pulled only on nodes that hold credentials for that registry themselves.

Turning the pre-puller on and off
---------------------------------

Whether the pre-puller runs by default depends on how Educates is installed:

* The ``EducatesLocalConfig``, ``EducatesGKEConfig``, ``EducatesEKSConfig`` and ``EducatesInlineConfig`` configuration kinds turn it on, by defaulting ``imagePrePuller.enabled`` to ``true``.
* A ``SessionManager`` custom resource you apply yourself leaves it off unless ``spec.imagePrePuller.enabled`` is ``true``. The ``EducatesConfig`` kind passes the custom resource on as written, so it also leaves the pre-puller off unless its ``sessionManager`` block sets ``imagePrePuller.enabled`` to ``true``.
* The runtime chart installed without the operator, as [Helm-based installation](helm-based-installation) describes, leaves it off unless ``session-manager.imagePrePuller.enabled`` is ``true``.

To turn the pre-puller off in one of the four configuration kinds, set ``enabled`` to ``false``:

```yaml
imagePrePuller:
  enabled: false
```

For the local configuration, the same change is a single command:

```
educates local config set imagePrePuller.enabled false
```

In ``EducatesConfig``, the pre-puller is turned on in the ``sessionManager`` block:

```yaml
sessionManager:
  imagePrePuller:
    enabled: true
```

The ``enabled`` field is the only switch. While it is ``false`` nothing is pulled, whatever the other fields say, so a list of images can stay in place for when you turn the pre-puller on again.

In the configuration kinds, ``imagePrePuller`` is an object. If a file gives it as a boolean, such as ``imagePrePuller: false``, the file fails to load with an error that names the field to set instead:

```
imagePrePuller: takes an object, not a boolean; set imagePrePuller.enabled instead, writing "imagePrePuller: {enabled: false}" in place of "imagePrePuller: false"
```

A change takes effect when the configuration is applied again, by re-running ``educates admin platform deploy`` with ``--config`` and the changed file, or with ``--local-config`` for the local configuration, or by re-applying the ``SessionManager`` custom resource. Turning the pre-puller off removes the daemon set, but the images it pulled stay on the nodes until the kubelet's image garbage collection removes them.

To see whether the pre-puller is running, and on how many nodes, run:

```
kubectl get daemonset image-puller -n educates
```

The ``SessionManager`` reports the pre-puller's progress on its ``ImagesPrePulled`` condition, with one of the reasons:

* ``Pulled`` - The condition is ``True``, as every image is pulled on every node the daemon set runs on.
* ``Pulling`` - The condition is ``False`` while any of those nodes has not pulled every image of the current list. This is the case before the daemon set exists and while a node is still pulling, including after a change to the list or an upgrade of Educates. It is also the case while a node is not ready, since the daemon set still counts that node.
* ``NoEligibleNodes`` - The condition is ``False``, as every node carries a taint the daemon set does not tolerate.
* ``PrePullerDisabled`` - The condition is ``False`` while the pre-puller is off.
* ``DaemonSetUnreadable`` - The condition is ``Unknown``, as the operator cannot read the daemon set.

To read the condition, run:

```
kubectl get sessionmanager cluster \
  -o jsonpath='{.status.conditions[?(@.type=="ImagesPrePulled")]}'
```

The condition is informational. The session manager's ``Ready`` condition does not wait for it, and neither does ``educates admin platform deploy``, since a workshop session starts without pre-pulled images, only more slowly.

(choosing-the-images-to-pre-pull)=
Choosing the images to pre-pull
-------------------------------

The ``images`` field lists further images to pull. Each entry gives exactly one of ``name``, an image's short name in the session manager's image inventory, and ``image``, a full image reference:

```yaml
imagePrePuller:
  images:
  - name: jdk21-environment
  - image: registry.example.com/workshops/custom-base:1.0
```

This is the block of the four configuration kinds. In a ``SessionManager`` custom resource it is ``spec.imagePrePuller``, in ``EducatesConfig`` it is ``sessionManager.imagePrePuller``, and in the runtime chart installed without the operator it is ``session-manager.imagePrePuller``. The fields, and what they mean, are the same in each.

A ``name`` resolves to the same image reference the installation itself runs for that name, so the installation's image overrides and registry prefix apply to it, and it follows the installed version when you upgrade Educates. The inventory holds the training portal (``training-portal``), the workshop base environment (``base-environment``), the JDK and conda workshop environments (``jdk8-environment``, ``jdk11-environment``, ``jdk17-environment``, ``jdk21-environment`` and ``conda-environment``) and the images the vcluster workshop application uses, such as ``loftsh-vcluster``, a ``loftsh-kubernetes-v1.<minor>`` image for each Kubernetes version it supports, ``vcluster-internal-contour`` and ``vcluster-internal-envoy``.

An image override changes what the installation runs and what the pre-puller pulls together, the default images included. Overrides are the ``imageVersions`` entries of the configuration kinds, the ``spec.images.overrides`` entries of a ``SessionManager`` (``sessionManager.images.overrides`` in ``EducatesConfig``) and the ``session-manager.imageVersions`` value of the runtime chart. For example, to use a custom workshop base environment image, and so pre-pull it in place of the default one, set:

```yaml
imageVersions:
- name: base-environment
  image: registry.example.com/workshops/custom-base-environment:1.0
```

If the inventory does not hold the name of an override, the override adds that name to it, so the name can then be pre-pulled.

The names of some of the platform's own component images are the exception. An override with one of them sets that component's image instead, and the name is not added to the inventory. Which names those are depends on where the override is given:

* In the ``imageVersions`` of the configuration kinds, they are ``secrets-manager`` and ``lookup-service``, which the CLI sets on the ``SecretsManager`` and ``LookupService`` custom resources, and ``session-manager``, ``image-puller`` and ``node-ca-injector``.
* In the ``spec.images.overrides`` of a ``SessionManager``, and so in ``sessionManager.images.overrides`` in ``EducatesConfig``, they are ``session-manager``, ``image-puller`` and ``node-ca-injector``. The images of the secrets manager and the lookup service are set by the ``spec.image`` of their own custom resources.
* In the ``session-manager.imageVersions`` value of the runtime chart installed without the operator, there are none. Every entry is added to the inventory, and each component's image is a chart value of its own, such as ``session-manager.imagePrePuller.image`` for the pre-puller's helper.

An ``image`` is used exactly as written. No override or registry prefix applies to it, and it stays the same when you upgrade Educates. It is for an image the inventory does not hold, such as a custom workshop image, and on an air-gapped or mirrored installation it should be a reference that already points at your mirror.

The pre-puller pulls the default images first, then each entry in the order listed, and an image already in the list, such as an entry that names a default image, is pulled once. Pulling the base environment first means the JDK and conda environments, which are built on it, then download only their own layers.

To pull only the images you list, set ``includeDefaultImages``, which is ``true`` by default, to ``false``:

```yaml
imagePrePuller:
  includeDefaultImages: false
  images:
  - name: jdk21-environment
```

Each image's pull policy follows from its tag. If an image has no tag, which pulls ``latest``, or is tagged ``latest``, ``main``, ``master`` or ``develop``, it is pulled with ``Always``, so the registry is checked for a newer image each time the pre-puller's pod starts on a node. If an image has any other tag, or is pinned by digest, it is pulled with ``IfNotPresent``, so a node that already holds it does not pull it again.

Mistakes in the pre-puller's image list
---------------------------------------

Two mistakes are rejected before anything is installed. If an entry gives both ``name`` and ``image``, or neither, it is rejected with:

```
each imagePrePuller.images entry must set exactly one of name and image
```

If a pre-puller with ``enabled`` set to ``true`` and ``includeDefaultImages`` set to ``false`` lists no ``images``, and so would pull nothing, it is rejected with:

```
imagePrePuller with enabled true and includeDefaultImages false must list at least one entry in images
```

These are the messages of the ``SessionManager`` custom resource, reported when the resource is applied. The CLI reports the same mistakes when it loads one of the four configuration kinds, before it deploys anything, with lines such as:

```
imagePrePuller.images.0: must set exactly one of name and image
imagePrePuller: with enabled true, its default, and includeDefaultImages false, images must list at least one entry
```

For ``EducatesConfig``, which the CLI does not check this way, they are reported when the ``SessionManager`` is applied. The values schema of the runtime chart rejects them when the chart is installed or upgraded.

A ``name`` the inventory does not hold is found when the session manager is installed, and only while the pre-puller is enabled. The session manager's installation stays as it was, and the ``SessionManager`` reports ``Ready`` as ``False``, with reason ``InstallFailed`` and a message that includes the error of the session manager's chart naming the entry, for example:

```
imagePrePuller.images[0]: the image inventory holds no image named "jdk22-environment"; give a name the inventory holds, or a full reference as image
```

To read the message, run:

```
kubectl get sessionmanager cluster \
  -o jsonpath='{.status.conditions[?(@.type=="Ready")].message}'
```

With the runtime chart installed without the operator, the same message fails the ``helm install`` or ``helm upgrade``.

If an image cannot be pulled, such as a tag that does not exist or an image from a registry a node holds no credentials for, it stops that node's ``image-puller`` pod at the image's init container, and the images after it in the list are not pulled on that node. The ``ImagesPrePulled`` condition then stays ``False`` with reason ``Pulling``. The pod's events name the image, and to see them, run:

```
kubectl describe pod -n educates -l app=image-puller
```

(pre-puller-helper-image)=
The pre-puller's own image
--------------------------

The pre-puller runs nothing from the images it pulls. Its pod runs a small helper of its own, ``image-puller``.

A first init container copies the helper into a volume the pod shares. Every pulled image is then an init container that runs the helper from that volume and exits, and the helper keeps the pod running once every image has been pulled. An image without a shell or ``/bin/true``, such as a distroless or ``scratch`` image, is therefore pre-pulled like any other.

The helper's image, ``educates-image-puller``, is pulled on every node the pre-puller runs on, in addition to the images it pre-pulls. It is in the image list published with every release for air-gapped installations, together with every image of the session manager's image inventory. See [air-gapped installation](airgapped-installation) for mirroring them.

To use another helper image, for example a copy in your own registry, add an image override named ``image-puller``, as an ``imageVersions`` entry in the configuration kinds or a ``spec.images.overrides`` entry in a ``SessionManager``. It takes a ``repository:tag`` reference, not a digest:

```yaml
imageVersions:
- name: image-puller
  image: registry.example.com/educates/educates-image-puller:X.Y.Z
```

In the runtime chart installed without the operator, the helper's image is the ``session-manager.imagePrePuller.image`` value, with ``repository``, ``tag`` and ``pullPolicy`` fields.

(updating-settings)=
Updating settings
-----------------

Configuration is applied by re-running ``educates admin platform deploy`` with the changed file, or by re-applying the custom resources in a GitOps flow. The operator reconciles differences in place. Configuration changes will not necessarily affect training portals or workshop environments which already exist.

The mode of the ``EducatesClusterConfig`` (``Managed`` or ``Inline``) and how each of its cluster services is provided are immutable once set. These are the certificates provider (``ingress.certificates.provider``), the ingress controller provider (``ingress.controller.provider``), the DNS provider (``dns.provider``) and the policy enforcement engines and Kyverno provider (``policyEnforcement``). Switching any of them requires deleting and re-creating the installation, for example with ``educates admin platform delete`` followed by a new deploy.

Removing ``ingress``, ``policyEnforcement`` or its ``kyverno`` block once set is rejected too, as is adding or removing a ``dns`` whose provider is not ``None``. Settings within a bundled cluster service, such as the Route53 options of the bundled external-dns, can still be changed in place. When a deploy would make a change the API server rejects, ``educates admin platform deploy`` fails with a message naming the setting that cannot change.

Note that on the local configuration, switching between plain HTTP and HTTPS, by setting or clearing ``ingress.insecure`` or by setting a custom ``ingress.domain`` in place of the ``nip.io`` default, changes the certificates provider.

To see what a redeploy would change before running it, add ``--diff``:

```
educates admin platform deploy --config config.yaml --diff
```

It changes nothing, in the cluster or in the local secrets cache, and exits with status 0 whether or not anything would change. It lists the cached secrets a local configuration would sync into the operator namespace, ``educates-installer``, by name and never with their values. It also lists the CRDs, and the operator release with its chart version and a diff of its values.

For each platform custom resource it shows a diff against the resource as the API server would leave it after the deploy, defaults included, which it gets from a server-side dry run of the apply. A change the API server would refuse, such as one to how a cluster service is provided, shows as refused, with the reason.

To see the full diffs of the CRDs and of the other objects of the operator release, add ``--verbose``. Note that what the operator then changes in the components and cluster services it installs is not shown.

To see the configuration a cluster runs, export it:

```
educates admin platform export > educates.yaml
```

The command writes an ``EducatesConfig`` with the spec of each platform custom resource as the cluster holds it, including the defaults the API server added and any change another tool such as ``kubectl edit`` made, and with the values of the operator release as its ``operator`` block. Deployed with ``educates admin platform deploy --config educates.yaml``, it reproduces that configuration, so ``--diff`` against the same cluster shows nothing would change, and it can be deployed to another cluster.

The file holds no secret. A comment at the top names each secret the custom resources reference, which a cluster needs before the file is deployed there. It has no ``target`` block, as the settings of a local cluster's Kind cluster and DNS resolver are not stored in the cluster.

If the operator release has chart values the ``operator`` block cannot express, such as ones a ``helm install`` of the chart set, they are named in a comment and a warning.

Every ``educates admin platform deploy``, and the deploy ``educates local cluster create`` makes, records a revision in the deploy history of the cluster, the config map ``educates-deploy-history`` in the ``educates-installer`` namespace, which a deploy with ``--diff`` leaves alone. A revision holds when the deploy ran, whether it installed Educates or updated it, the CLI version, the config file as given and the ``EducatesConfig`` the deploy applied.

The history keeps revision 1, which is the original, together with the latest 10. To list it, and to see what a revision applied or the config it was given, run:

```
educates admin platform history
educates admin platform export --revision original
educates admin platform export --revision original --source
```

The ``--revision`` option takes ``latest``, ``original`` or a revision number. On a cluster deployed before the command line tool recorded deploys, revision 1 is the first deploy recorded, and the history says that it updated Educates. The ``educates admin platform delete`` command keeps the history, unless run with ``--purge``, which deletes the ``educates-installer`` namespace and the history with it.

To see how a cluster has drifted from a revision, such as through changes made with ``kubectl edit`` or by another tool, run:

```
educates admin platform drift
educates admin platform drift --revision original
```

It changes nothing. With the default ``--revision latest`` it shows what changed since the last deploy, and with ``--revision original`` everything that changed since the first deploy the history keeps, redeploys included.

For the operator release it compares the chart version and values the revision recorded with the release's. For each platform custom resource it shows a diff of what a redeploy of the revision would leave against the resource in the cluster, from a server-side dry run, so the defaults the API server adds do not show as drift.

If another tool added a field, the field stays through a redeploy and shows in no diff. The command therefore also lists the spec fields each field manager other than the command line tool owns, with when it wrote them. A resource the revision applied that the cluster no longer has, or one it has that the revision did not apply, is reported as such.
