(migrating-from-v3)=
Migrating from Educates v3
==========================

Version 4 of Educates replaces the mechanism by which it is installed. Version 3 installed the platform as Carvel packages, driven by the ``educates`` CLI or by a ``kapp-controller`` installed beforehand. Version 4 installs a Helm chart holding a Kubernetes operator, which four custom resources then drive, as described in [installation instructions](installation-instructions).

Two facts shape the migration.

The first is that your workshops carry over. The ``training.educates.dev`` custom resources keep their API version, so workshop definitions, workshop content, published workshop OCI artifacts and training portal configurations carry over as they are, apart from the features version 4 removes, which its release notes list. One of those is the classic renderer for workshop instructions, and a workshop still using it needs converting, as described in [Converting a classic workshop to Hugo](converting-a-classic-workshop).

The second is that there is no migration in place. A version 3 and a version 4 installation cannot coexist on one cluster, and version 4 does not upgrade a version 3 installation. You need to delete the version 3 installation and then install version 4.

Migrating a cluster installation
--------------------------------

The first step is to export your workshop resources. Deleting the version 3 installation removes the ``training.educates.dev`` custom resource definitions, and with them every ``Workshop`` and ``TrainingPortal`` resource. To save them first, run:

```
kubectl get workshops -o yaml > workshops-backup.yaml
kubectl get trainingportals -o yaml > trainingportals-backup.yaml
```

If your definitions are already kept in files or in a Git repository, as is recommended, you can skip this step.

The next step is to delete the version 3 installation, using whichever mechanism installed it. This is ``educates delete-platform`` with the version 3 CLI, or deleting the ``App`` and ``PackageInstall`` resources of ``kapp-controller`` if you installed it with GitOps. Before going further, check that the Educates namespaces and custom resource definitions are gone.

You can then write a version 4 configuration file for your scenario, as described in the translation tables below and in [configuration settings](configuration-settings), and install version 4 as described in [CLI based installation](cli-based-installation) or [Helm based installation](helm-based-installation).

The last step is to apply your workshop resources again. Before applying the exported resources, remove from them ``status``, ``metadata.uid``, ``metadata.resourceVersion`` and similar fields set by the server, which is not needed when applying them from your own files. Training portals will create their workshop environments again from scratch, and any workshop sessions in progress on the version 3 installation are not preserved.

(migrating-from-v3-configuration)=
Translating your version 3 configuration
----------------------------------------

The ``clusterInfrastructure.provider`` value of version 3 decides the version 4 configuration kind to use:

```text
| v3 provider           | v4 configuration kind                                    |
|-----------------------|----------------------------------------------------------|
| kind                  | EducatesLocalConfig (migrated automatically, see below)  |
| gke                   | EducatesGKEConfig                                        |
| eks                   | EducatesEKSConfig                                        |
| openshift             | EducatesInlineConfig                                     |
| generic               | EducatesInlineConfig                                     |
| minikube, vcluster    | EducatesConfig (escape hatch)                            |
| custom                | EducatesConfig (escape hatch)                            |
```

Common version 3 values map to version 4 fields as follows:

```text
| v3 values.yaml                          | v4 equivalent                                              |
|-----------------------------------------|------------------------------------------------------------|
| clusterIngress.domain                   | domain (GKE/EKS/Inline kinds) / ingress.domain (Local)     |
| clusterIngress.tlsCertificateRef        | wildcardCertificateSecret (Inline), a Secret in the        |
|                                         | operator namespace / local secrets add tls (Local)         |
| clusterIngress.caCertificateRef         | caCertificateSecret (Inline) / local secrets add ca (Local)|
| clusterIngress.protocol                 | ingress.insecure: true (Local, plain HTTP) /               |
|                                         | externalTLSTermination: true (GKE/EKS/Inline kinds)        |
| aws.region / aws.irsaRoles.*            | aws.region / aws.certManagerRoleARN /                      |
|                                         | aws.externalDNSRoleARN (EKS kind)                          |
| gcp.project / gcp.workloadIdentity.*    | gcp.project / gcp.certManagerServiceAccount /              |
|                                         | gcp.externalDNSServiceAccount (GKE kind)                   |
| clusterSecurity / policy engines        | policyEnforcement.clusterEngine / workshopEngine (Inline)  |
| imageRegistry (mirror)                  | imageRegistry.prefix (Inline / EducatesClusterConfig)      |
| clusterSecrets.pullSecretRefs           | imageRegistry.pullSecrets, Secrets in the                  |
|                                         | operator namespace / local secrets cache (Local)           |
| imageVersions                           | imageVersions (same shape)                                 |
| imagePuller.enabled                     | imagePrePuller.enabled                                     |
| imagePuller.prePullImages               | imagePrePuller.images and includeDefaultImages, see below  |
| lookupService.enabled                   | lookupService (boolean toggle)                             |
| localKindCluster                        | cluster (Local), apart from listenAddress and              |
|                                         | registryMirrors, see below                                 |
| localDNSResolver                        | resolver (Local), apart from targetAddress, see below      |
```

Version 3 pre-pulled the training portal image and then each name in ``imagePuller.prePullImages``, which defaulted to ``base-environment``. Version 4 pre-pulls its default images, the training portal and the workshop base environment, and then each entry of ``imagePrePuller.images``, which is either the short ``name`` of an image or its full ``image`` reference. To pre-pull the same images as before:

* If ``prePullImages`` includes ``base-environment``, or is not set, you should keep the default images and add each of its other names as a ``name`` entry.
* Otherwise, an empty list included, you should set ``includeDefaultImages`` to ``false`` and list ``training-portal`` followed by its names as ``name`` entries.

The version 4 image inventory does not hold the names ``loftsh-kubernetes-v1.31``, ``loftsh-kubernetes-v1.32``, ``loftsh-kubernetes-v1.33``, ``session-manager``, ``secrets-manager``, ``lookup-service``, ``node-ca-injector`` and ``pause-container``. A ``name`` entry the inventory does not hold fails the installation of the session manager, so you should leave these names out, or give the full reference of the image as an ``image`` entry. A ``loftsh-kubernetes-v1.31``, ``loftsh-kubernetes-v1.32`` or ``loftsh-kubernetes-v1.33`` name that your ``imageVersions`` defines still resolves, since an image override adds its name to the inventory.

You should also drop an ``imageVersions`` entry named ``pause-container``. This is because the pre-puller no longer runs a pause container, and its own helper image is overridden by the name ``image-puller``. For the ``imagePrePuller`` fields see [pre-pulling workshop images](pre-pulling-workshop-images).

In version 3, ``imageRegistry`` replaced the registry host and namespace of the Educates images, which it pulled from ``<host>/<namespace>/educates-<name>``. In version 4, ``imageRegistry.prefix`` instead keeps the upstream repository path of each image under the prefix, as it does for the cluster services, so ``ghcr.io/educates/educates-session-manager`` is pulled from ``<prefix>/educates/educates-session-manager``.

A version 3 mirror whose namespace ends in ``educates`` is reached with the host and the rest of the namespace as the prefix. This is the host alone for the namespace ``educates``, and ``registry.internal/mirror`` for the namespace ``mirror/educates`` on ``registry.internal``. Any other mirror needs the images copied into the layout the [air-gapped installation](airgapped-installation) guide describes.

In Managed mode the prefix also moves the cluster services the operator installs, such as cert-manager to ``<prefix>/jetstack/cert-manager-controller``, so their images need copying under the same prefix too.

The version 3 ``trainingPortal.credentials`` and ``trainingPortal.clients`` settings, which set the credentials every training portal shared, have no version 4 equivalent. Each training portal gets credentials of its own, which you can set by referencing secrets from its ``TrainingPortal`` resource, as described in [overriding portal credentials](overriding-portal-credentials).

Anything a scenario kind cannot express can be set through ``EducatesConfig``, which carries the four custom resource specs as they are. While declaring your configuration again, it helps to keep your version 3 ``values.yaml`` open beside the [configuration settings](configuration-settings) reference. The JSON schemas give completion and validation in your editor as you go.

(migrating-from-v3-themes)=
Migrating a theme
-----------------

A theme carries over as the secret holding its files. The version 3 ``websiteStyling.themeDataRefs`` and ``websiteStyling.defaultTheme`` settings keep their names in the scenario kinds, and in ``EducatesConfig`` become ``themes`` and ``defaultTheme`` of the ``SessionManager``, as [Providing a theme](overriding-styling-of-the-workshop) describes. The laptop migration carries both settings over.

The inline styling of version 3, under ``websiteStyling.workshopDashboard``, ``workshopInstructions``, ``workshopStarted``, ``workshopFinished`` and ``trainingPortal``, has no equivalent in a configuration of the CLI or in the ``SessionManager`` custom resource. To keep it, put its content in the files of a theme secret and make that theme the default.

Note that a theme written for version 3 can need updating, since the markup of the workshop instructions has changed. Its rules and scripts for the clickable actions stop matching, and it leaves the new bar at the bottom of the instructions unstyled. To update it, see [Migrating a theme from version 3](migrating-a-theme-from-v3), and for writing a theme to the theme tokens and the light and dark modes of version 4, see [Creating a workshop theme](creating-a-workshop-theme).

(laptop-installs-migrate-automatically)=
Laptop installs migrate automatically
-------------------------------------

If you used a local Kind cluster, the version 4 CLI migrates your configuration the first time you use it. When a version 4 command needs the local configuration, such as ``educates local cluster create`` or ``educates admin platform deploy --local-config``, and finds a version 3 ``values.yaml`` in the CLI data home with ``clusterInfrastructure.provider`` empty or set to ``kind``, the following happens:

* The file is translated to a version 4 ``config.yaml``, of kind ``EducatesLocalConfig``, which starts with the schema modeline that ``educates local config init`` writes. It carries over the ingress domain, the Kind cluster settings for the API server, subnets and volume mounts, the extra domains of the local DNS resolver, image version overrides, image pre-puller settings, web site styling references, the image pull secrets of ``clusterSecrets.pullSecretRefs`` that version 3 synced from the local secrets cache, the ``clusterAdmin`` switch of the session manager and the lookup service switch.
* The router address, from ``localKindCluster.listenAddress``, is written to ``router.yaml``, of kind ``EducatesLocalRouter``, beside it, unless that file already exists.
* The registry mirrors of ``localKindCluster.registryMirrors`` are written to ``mirrors.yaml``, of kind ``EducatesLocalMirrors``, beside it, unless that file already exists.
* The original file is renamed to ``values.yaml.v3-backup``.
* A notice is printed naming both files, followed by a line for each setting carried over in a changed form or dropped, saying where the version 4 equivalent of a dropped setting lives.

There is no prompt and no flag, so you run the same command you would have run with version 3.

The notice names every setting the migration drops. These are each top level setting it does not carry over, such as ``clusterPackages``, ``workshopAnalytics`` or ``dockerDaemon``, and each setting it drops from a block it carries over in part, such as ``clusterIngress.tlsCertificate`` or ``websiteStyling.frameAncestors``. A setting which holds no value drops nothing, and is not named.

Some dropped settings are expressed by the ``EducatesLocalConfig`` kind itself, which always installs Contour and Kyverno, and enforces cluster and workshop policy with Kyverno. Certificates go in the local secrets cache, with ``educates local secrets add tls`` and ``educates local secrets add ca``.

Others, such as analytics tracking IDs, the session cookie domain, storage settings and the network MTU of the Docker daemon, need the ``EducatesConfig`` escape hatch, and the notice names the field of the custom resource to set.

If the version 3 file sets ``sessionManager.clusterAdmin``, it is carried over to ``clusterAdmin``, and a value of ``true`` binds the service account of the session manager to the ``cluster-admin`` cluster role, as the notice says. Version 3 bound the session manager to ``cluster-admin`` by default, but a local cluster does not, so a version 3 file that does not set it gets a session manager with only the permissions Educates grants it. If the objects of a workshop need more permissions, you can set ``clusterAdmin: true``.

If a ``clusterSecrets.pullSecretRefs`` entry is in the ``educates-secrets`` namespace, where version 3 copied the local secrets cache, it names a secret of the cache, which version 4 keeps, and is carried over to ``imageRegistry.pullSecrets``. Version 4 instead copies the cache into the operator namespace, ``educates-installer``, and pulls the image of the operator itself with these secrets too. An entry in any other namespace is named in the notice as dropped, with the command that caches the credentials.

If the version 3 file sets ``lookupService.enabled``, it is carried over to ``lookupService``. Version 3 left the lookup service off by default, but a local cluster runs it by default, so a version 3 file that does not set it gets the lookup service. A local cluster serves the lookup service under the prefix ``lookup``, where version 3 used ``educates-api`` or ``lookupService.ingressPrefix``, and the notice says so.

The image pre-puller settings are carried over as the mapping above describes, so the pre-puller keeps its switch and its list of names. The migration drops the eight version 3 names listed above that the version 4 image inventory does not hold, keeping a ``loftsh-kubernetes-v1.31``, ``loftsh-kubernetes-v1.32`` or ``loftsh-kubernetes-v1.33`` name only when your ``imageVersions`` defines it. It also drops an ``imageVersions`` entry named ``pause-container``.

Version 3 also pulled a name its inventory did not hold, as ``<registry>/educates-<name>:<version>``. The migration carries such a name over as a ``name`` entry, and since the version 4 inventory does not hold it either, the first deployment fails, with the ``SessionManager`` reporting ``InstallFailed`` and a message naming the entry. To fix this, replace that entry with the full reference of the image as an ``image`` entry, or remove it.

A version 3 file without ``imagePuller`` leaves ``imagePrePuller`` unset, so the pre-puller is on with its default images.

Version 3 left a missing ``localKindCluster.listenAddress`` to Kind, which published the ports 80 and 443 of the cluster on every host address, as ``0.0.0.0`` does. Every local cluster is now served through one router, which publishes them on the router address, a specific IP address of the host kept in ``router.yaml`` in the data home, as described in [router address](local-router-address). The configuration of a cluster has no address of its own.

The migration writes a specific listen address to ``router.yaml`` as the router address. A missing or ``0.0.0.0`` listen address, or a loopback one such as ``127.0.0.1``, at which pods would reach themselves instead of the host, becomes the IP address of your host instead, and a line of the notice says so.

An alias added to a network interface, such as ``10.10.10.1``, survives network changes, where the IP address of the host may not, so you may want to make one the router address instead, with ``educates local router update --address 10.10.10.1``.

If the IP address of the host cannot be detected, the migration writes no ``router.yaml``, and the notice says to set the router address. If ``router.yaml`` already exists, the migration leaves it as it is, and for a specific listen address the notice shows the command that makes it the router address.

A local cluster serves an ingress domain it is given over HTTPS, which needs a root CA or a wildcard certificate for the domain in the local secrets cache. With no ``ingress.domain`` it takes the ``nip.io`` name of the router address, with dashes, served over plain HTTP.

If ``clusterIngress.domain`` is the ``nip.io`` name of an IPv4 address, such as ``10.10.10.1.nip.io`` or ``10-10-10-1.nip.io``, and version 3 served the domain over plain HTTP, the migration leaves ``ingress.domain`` unset. The migration takes the domain to have been served over plain HTTP when no unexpired wildcard certificate for it is cached, and the file sets none of ``clusterIngress.tlsCertificate``, ``clusterIngress.tlsCertificateRef``, ``clusterInfrastructure.caCertificateRef`` and ``clusterIngress.protocol``. A line of the notice says so, and the host names of the cluster then follow the router address.

To keep the version 3 domain, set ``ingress.domain`` to it and ``ingress.insecure`` to ``true``.

The migration also drops ``localDNSResolver.targetAddress``. The names of a local cluster now resolve to the router address, where the router serves every local cluster. To keep resolving the cluster at the old target address, make it the router address with ``educates local router update --address <address>``, as described in [router address](local-router-address).

Names that resolve elsewhere go in files of your own in the ``dnsmasq.d`` folder of the data home, as described in [names of your own](local-dns-resolver-own-names).

Version 4 declares registry mirrors once for every local cluster, in ``mirrors.yaml`` in the data home, rather than in the configuration of a cluster, as described in [declaring mirrors for every cluster](local-mirrors-file). The migration writes the entries of ``localKindCluster.registryMirrors`` there as they are, credentials included, so it writes the file readable only by you. For a version 3 file with these mirrors:

```yaml
localKindCluster:
  registryMirrors:
  - mirror: docker.io
    url: registry-1.docker.io
    username: my-dockerhub-user
    password: my-dockerhub-token
  - mirror: ghcr.io
```

the migration writes this ``mirrors.yaml``:

```yaml
# yaml-language-server: $schema=https://schemas.educates.dev/cli/v1alpha1/EducatesLocalMirrors.json
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesLocalMirrors
registryMirrors:
- mirror: docker.io
  url: registry-1.docker.io
  username: my-dockerhub-user
  password: my-dockerhub-token
- mirror: ghcr.io
```

The ``port`` and ``bindIP`` of a version 3 mirror never had any effect, since the container of a mirror is published on a port Docker picks on ``127.0.0.1``. The migration therefore drops them, and its notice says so for each mirror that set them.

When ``mirrors.yaml`` already exists, the migration leaves it as it is, and the notice names the version 3 mirrors to add to it from ``values.yaml.v3-backup``, by hand or with ``educates local mirror deploy``, which records a mirror in the file. From then on, ``educates local mirror deploy`` and ``educates local mirror delete`` keep the file up to date.

If a ``config.yaml`` from a pre-release of version 4 still has ``cluster.registryMirrors``, it is moved once, the first time a command reads it. Its mirrors go to ``mirrors.yaml``, the previous configuration is kept as ``config.yaml.bak`` and ``cluster.registryMirrors`` is removed from it, as described in [mirrors in a cluster's configuration](local-mirrors-move).

One that still has ``cluster.listenAddress`` is moved the same way. The specific address of the default local cluster becomes the router address in ``router.yaml`` when that file is missing, the address of a named local cluster is dropped and the field is removed, with the previous configuration kept as a backup beside it, as the [configuration settings](configuration-settings) describe.

The notice says what was carried over and what was dropped, with lines such as:

```
wrote /Users/me/Library/Application Support/educates/router.yaml with this host's IP address 192.168.1.20 as the router address: localKindCluster.listenAddress was not set, so the cluster published its ports 80 and 443 on every host address, and every local cluster is now served on the router address, a specific IP address of the host. An alias such as 10.10.10.1, added to a network interface, survives network changes, where the host's IP address may not
dropped localDNSResolver.targetAddress 192.168.1.10: a local cluster's names now resolve to the router address; set it with 'educates local router update --address 192.168.1.10' to keep resolving the cluster there, or for other names add address=/<name>/192.168.1.10 to a *.conf file in the dnsmasq.d folder of the data home
moved localKindCluster.registryMirrors to /Users/me/Library/Application Support/educates/mirrors.yaml, where the registry mirrors every local cluster needs are declared: docker.io, ghcr.io
dropped imageVersions entry pause-container: the image pre-puller now runs its own image-puller helper, which a pause container image cannot replace
carried imagePuller over to imagePrePuller: enabled: true, images: jdk17-environment
dropped imagePuller.prePullImages names the v4 image inventory does not hold: session-manager; to pull one, add its full reference to imagePrePuller.images as an image entry
carried lookupService.enabled over to lookupService: true; a local cluster serves it under the prefix lookup, where version 3 used educates-api
dropped clusterIngress.tlsCertificate: cache the wildcard certificate with 'educates local secrets add tls <name> --cert FILE --key FILE', which deploys serve for the domains of its wildcard DNS names
dropped workshopAnalytics: set sessionManager.tracking, its googleAnalytics, clarity, amplitude and webhook, in an EducatesConfig
```

If the provider of the version 3 file is anything other than ``kind`` or empty, the CLI instead refuses, with instructions. This is because configurations for the cloud, or for cluster services you provide yourself, carry intent the CLI cannot infer, such as DNS, ACME and identity wiring, so they must be declared again against a version 4 kind, as described above. The ``values.yaml`` is left untouched for reference.

Care should be taken with the local secrets cache. Version 3 cached its local CA as an ``Opaque`` secret holding only the CA certificate as ``ca.crt``, which version 4 uses unchanged as a CA trust secret.

If the cache also holds the wildcard certificate for your ingress domain, as the version 3 ``mkcert`` setup left it, version 4 deploys serve that certificate with the ``StaticCertificate`` certificates provider and trust the cached CA certificate its chain verifies against. No cert-manager is then installed, and nothing needs to be registered again. The migration prints a note about this.

The domain annotation version 3 put on both secrets is ignored, since a wildcard certificate serves the domains of its ``*.<domain>`` DNS names.

Without a cached wildcard certificate, the version 3 CA certificate alone cannot sign, since version 4 mints a CA for the ingress domain from a root CA whose key is cached on your machine. To generate a root CA, run:

```
educates local secrets add ca <name>
```

To register instead the root CA you used with version 3, together with its key, add the ``--cert`` and ``--key`` options.

(migrating-from-v3-command-changes)=
Command changes
---------------

The commands for creating local clusters and deploying the platform have moved under grouped names. The version 3 names still work, as aliases of the new commands.

```text
| v3 command                  | v4 command                       |
|-----------------------------|----------------------------------|
| educates create-cluster     | educates local cluster create    |
| educates delete-cluster     | educates local cluster delete    |
| educates deploy-platform    | educates admin platform deploy   |
| educates delete-platform    | educates admin platform delete   |
```

Some version 3 commands and options were removed, as the version 4 install path has no use for them or offers another way to do the same:

* ``educates admin platform config`` and ``educates admin platform values`` - The ``educates admin platform render`` command writes the operator chart values and the custom resources a deploy of a configuration would apply, without a cluster. In place of ``--from-cluster``, ``educates admin platform export`` writes the configuration deployed to a cluster, and with ``--revision`` the configuration a recorded deploy applied. The local configuration is shown by ``educates local config view``.
* ``educates local config reset`` - The ``educates local config init --force`` command writes a new minimal configuration in place of the existing one.
* ``--dry-run`` of ``educates admin platform deploy`` - The ``educates admin platform render`` command writes what a deploy would apply, and ``educates admin platform deploy --diff`` compares it with the cluster, changing nothing.
* ``--show-changes`` of ``educates admin platform deploy`` - This printed the changes and applied them. The ``--diff`` option prints them without applying them, and a deploy without it applies them.
* ``--domain`` of ``educates admin platform deploy`` and ``educates local config view`` - The ingress domain is set in the configuration, for the local configuration with ``educates local config set ingress.domain <domain>``.
* ``--version`` and ``--package-repository`` of ``educates admin platform deploy`` and ``educates local cluster create`` - The command line tool installs the operator chart it embeds, and so the version of Educates it belongs to. To install another version, use the command line tool of that version. The ``operator.image`` and ``imageVersions`` settings of the local configuration point the operator and the platform components at other images, such as ones built locally.
* ``--skip-image-resolution`` of the same commands - Version 4 does not resolve image references at install time, so there is nothing to skip.
* ``--config`` of ``educates local config view`` - The command shows the configuration of the default local cluster, or with ``--local-cluster`` of a named one. The ``educates admin platform render --config <file>`` command shows what a file would deploy.
* ``--domain`` of ``educates local secrets add ca`` and ``educates local secrets add tls`` - A wildcard certificate serves the domains of its ``*.<domain>`` DNS names, and a root CA serves every ingress domain, as a deploy mints a CA for the domain from it.

A removed command fails as an unknown command, and a removed option as an unknown flag.

The workshop tooling, such as ``educates publish-workshop``, ``deploy-workshop`` and ``browse-workshops``, keeps its commands and options, but publishing a workshop changed in ways which can need action:

* ``spec.publish.files`` in a workshop definition accepts only ``directory`` entries. The remote source types, such as ``git``, ``http`` and ``image``, were removed, so files fetched from a remote source need to be placed in the workshop directory before publishing. See [publishing of workshop content](publishing-of-workshop-content).
* In the patterns of ``spec.publish.files``, ``[!x]`` now negates a character class and ``dir/**`` also matches a file named ``dir``.
* The ``IMGPKG_*`` environment variables, such as ``IMGPKG_USERNAME`` and ``IMGPKG_ENABLE_IAAS_AUTH``, are no longer read by ``educates publish-workshop`` or ``educates package publish``, and nothing is printed when one is set. Registry credentials come from the ``--registry-*`` options, or from the Docker configuration that ``docker login`` writes and the credential helpers it names, such as ``ecr-login`` for Amazon ECR or ``gcloud`` for Google Artifact Registry.
* Workshop images are published as OCI images, so the first publish gives a different image digest from a version 3 publish of the same content. The files ``.DS_Store`` and ``._*`` are left out, and a symbolic link or a hard-linked file in the published files fails the publish.

Removed in version 4
--------------------

* The installation path through Carvel and ``kapp-controller``, and the ``educates-installer`` Carvel bundle it installed from. GitOps installs now point at the published Helm chart, as described in [Helm based installation](helm-based-installation).
* The provider configurations for ``minikube`` and ``vcluster``. Equivalent installs are possible with ``EducatesConfig`` or ``EducatesInlineConfig``.

Note that installs without certificates, over plain HTTP, are still supported. A version 3 install with ``clusterIngress.protocol: http`` maps to ``ingress.insecure: true`` on ``EducatesLocalConfig``, which the laptop migration applies automatically. On other kinds, ``externalTLSTermination`` now installs no certificate in the cluster, and in the ``EducatesClusterConfig`` the ``None`` certificates provider serves the same role.

For more details see [secure HTTP connections](secure-http-connections).
