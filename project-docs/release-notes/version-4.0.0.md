Version 4.0.0
=============

In version 4.0.0 of Educates the mechanism by which the platform is installed
has been replaced, with a Helm chart installing a Kubernetes operator which
four custom resources drive. There is no upgrade in place, so a version 3
installation needs to be deleted before installing version 4, while workshops
carry over as they are, apart from the features this version removes. For more
details see [Installation Instructions](installation-instructions) and
[Migrating from Educates v3](migrating-from-v3). The most significant changes
are listed below.

* Installation using a Helm chart and a Kubernetes operator.
* Removal of the Carvel based installer used by version 3.
* CLI configuration kinds for each installation scenario.
* The lookup service and the secrets manager rewritten in Go.
* Several local clusters served at once through one router.
* Extension packages published and delivered as images.
* Removal of the classic renderer for workshop instructions.

New Features
------------

* Added a Kubernetes operator for installing Educates, which the new
  `educates-installer` Helm chart installs together with the definitions of four
  cluster scoped custom resources, `EducatesClusterConfig`, `SecretsManager`,
  `LookupService` and `SessionManager`. The chart can be installed with
  `helm install` or by a GitOps tool such as ArgoCD or Flux. For more details
  see [Installation Instructions](installation-instructions).

* Added two modes of `EducatesClusterConfig`, `Managed`, in which the operator
  installs cluster services such as cert-manager, Contour, external-dns and
  Kyverno from charts bundled with it, and `Inline`, in which you declare the
  ingress class, wildcard certificate and policy engine a cluster already has,
  such as on OpenShift. For more details see [Installation
  Instructions](installation-instructions).

* When the Helm release of a cluster service or a runtime component fails, the
  operator now reports it on the resource which owns the release, with the
  reason `ReleaseFailed` and the phase `Degraded`, rather than reporting
  `Ready`. It recovers on its own once the cause is fixed, such as by an updated
  operator image. For more details see [Releases which fail to
  install](failed-helm-releases).

* When using `Managed` mode, it is now possible to issue the wildcard
  certificate from a custom CA, or from an ACME provider such as Let's Encrypt,
  using DNS01 challenges through Amazon Route53 or Google Cloud DNS. For more
  details see [Certificate providers](certificate-providers).

* When using `Managed` mode, it is now possible to serve a wildcard certificate
  issued outside the cluster with the `StaticCertificate` certificates provider,
  which installs no cert-manager. The operator checks the certificate before
  serving it, and reports any problem with it on the `CertificatesReady`
  condition. For more details see [Serving an existing wildcard
  certificate](serving-an-existing-wildcard-certificate).

* Added the `educates-training-platform` Helm chart, which installs the Educates
  runtime components without the operator, for when you want to manage the
  cluster services and configuration yourself. For more details see [Installing
  the runtime chart without the
  operator](helm-based-installation-runtime-chart).

* Added configuration kinds for the CLI configuration file, under
  `cli.educates.dev/v1alpha1`. `EducatesLocalConfig` is for the local
  environment, `EducatesGKEConfig`, `EducatesEKSConfig` and
  `EducatesInlineConfig` are for GKE, EKS and clusters with their own cluster
  services, and `EducatesConfig` carries the custom resources as they are. For
  more details see [Configuration Settings](configuration-settings).

* Added the `educates admin platform deploy`, `render` and `delete` commands. A
  deploy installs the operator chart, applies the platform custom resources and
  waits until each is `Ready`, `render` writes what a deploy would apply, and
  `delete` uninstalls in reverse order. `educates local cluster create` creates
  the Kind cluster, the local image registry and the platform in one command.
  For more details see [Deploying the platform](cli-based-installation-deploy).

* The `educates local config` group of commands now has `init`, `get`, `set`,
  `view`, `edit` and `explain` commands, which validate the configuration
  against its schema. The `view` command prints the configuration with the
  defaults the CLI supplies filled in, and with `--raw` the file as written. For
  more details see [Custom configuration](custom-configuration).

* Added the `educates local config explain` command, which describes a field of
  a configuration kind from the schema embedded in the CLI, in the style of
  `kubectl explain`, with no cluster or configuration file needed. For more
  details see [Configuration Settings](configuration-settings).

* A local cluster with a custom ingress domain is now served with certificates
  from a CA limited to that domain, which a deploy mints from a root CA whose
  private key never leaves your machine. Run `educates local secrets add ca`
  once to create the root CA, or to register an existing one such as that of
  `mkcert`, and trust it in your browser. For more details see [Custom ingress
  domain](custom-ingress-domain).

* When using a local cluster, it is now possible to serve a wildcard certificate
  you already have, such as one created with `mkcert`, in place of cert-manager.
  Cache it with `educates local secrets add tls`, and a deploy serves it when it
  is the one cached certificate that has not expired for the ingress domain. For
  more details see [Custom ingress domain](custom-ingress-domain).

* Added the `educates local secrets view` command, which shows the details of a
  cached secret, such as the subject, validity and name constraints of each
  certificate it holds, and never prints key material. For more details see
  [Local secrets cache](local-secrets-cache).

* It is now possible to have TLS terminated by a load balancer or proxy in front
  of the cluster, by setting `externalTLSTermination` in a CLI configuration
  kind, or `ingressOverrides.protocol` in the `SessionManager` resource. For
  more details see [External proxies and CDNs](external-proxies-and-cdns).

* The Helm charts are now published as OCI artifacts to
  `ghcr.io/educates/charts` with each release, and the GitHub release lists
  every image the release can use, pinned by digest, for mirroring into an
  air-gapped registry. For more details see [What a release
  provides](airgapped-release-contents).

* The `imageVersions` entries of a CLI configuration now override every platform
  image, those of the secrets manager, lookup service, session manager, image
  puller and node CA injector included. A CLI built from source now deploys the
  core platform images from the registry it was built for, with no image
  configuration. For more details see [Choosing the images to
  pre-pull](choosing-the-images-to-pre-pull).

* It is now possible to install Educates with no TLS in the cluster, using the
  `None` certificates provider, which installs no cert-manager and serves plain
  HTTP. Setting `ingress.protocol` to `https` keeps the generated URLs on HTTPS
  behind a load balancer which terminates TLS, and a local configuration with no
  ingress domain now defaults to plain HTTP, unless it sets
  `ingress.externalTLSTermination`. For more details see [No TLS in the
  cluster](no-tls-in-the-cluster).

* When using the `None` certificates provider, it is now possible to name a CA
  trust secret in `ingress.certificates.none.caCertificateSecretRef`, so that
  Educates components and the cluster nodes trust a load balancer or proxy whose
  certificate a private CA issued. For more details see [External proxies and
  CDNs](external-proxies-and-cdns).

* When using a local cluster, it is now possible to have TLS ended at the router
  with `ingress.externalTLSTermination`, as a load balancer ends it in front of
  a cloud cluster. The router serves a wildcard certificate cached for the
  ingress domain, or one the CLI issues from the local root CA, and forwards
  plain HTTP to the cluster. For more details see [TLS ended at the
  router](local-router-tls-termination).

* Added the `educates local mirror list` command, which lists the local registry
  mirrors, and says in a `DECLARED` column whether `mirrors.yaml` declares each
  one. For more details see [Listing the local registry
  mirrors](local-mirror-list).

* The `educates local cluster`, `educates local mirror` and
  `educates local secrets` groups of commands can now also be given as
  `educates local clusters`, `educates local mirrors` and
  `educates local secret`, as other groups such as `educates cluster portal`
  already could. For more details see [Local Environment](local-environment).

* Added the `educates cluster portal export` command, also available as
  `educates export-portal`, which exports a training portal and the workshops it
  references as Kubernetes resources that can be applied to another cluster. For
  more details see [Exporting a training portal](exporting-a-training-portal).

* When using `educates local cluster create`, it is now possible to choose the
  Kubernetes version of the Kind cluster with `--kubernetes-version`, from
  `1.34`, `1.35`, `1.36` and `1.37`, with `1.36` the default. For more details
  see [Creating the cluster](local-cluster-create).

* It is now possible for the local Kind cluster to have several nodes, by
  declaring each node in the `cluster.nodes` list of the local configuration,
  with its role and any Kubernetes labels, and for a worker node any taints. For
  more details see [Clusters with several nodes](local-cluster-nodes).

* Added the `educates local router` group of commands, for the router every
  local cluster is served through. The `status` command shows the router and the
  names it sends to each cluster, and `update` renders its configuration again
  and reloads it, or with `--address` moves it to a new router address. For more
  details see [Checking and updating the router](local-router-commands).

* The `educates local cluster status` command now also says whether Educates is
  installed on the local cluster, and whether each of its platform components is
  ready. For more details see [Checking the cluster](local-cluster-status).

* It is now possible to run several local clusters at once.
  `educates local cluster create --local-cluster test2` creates a named cluster,
  which the router serves at its own domain with no host address of its own, and
  the local cluster and platform commands select a cluster with
  `--local-cluster` or the `EDUCATES_LOCAL_CLUSTER` environment variable. For
  more details see [Running several local clusters](multiple-local-clusters).

* It is now possible to declare an extension package listed under
  `spec.workshop.packages` as a published image, by setting `image` to a tagged
  image reference in place of `files`, with an optional `imagePullPolicy` and
  `pullSecretRef`. For more details see [Declaring an extension package as an
  image](declaring-an-extension-package-as-an-image).

* Added the `educates package publish` command, which builds an extension
  package from a package source directory and publishes it as an image for each
  platform, with no Docker daemon needed. Publishing the same source with the
  same version of the CLI gives the same digests. For more details see
  [Publishing a package](publishing-a-package).

* An extension package declared as an image is now mounted read only into a
  workshop session where the cluster supports it, and has its contents fetched
  where it does not. The `packageDelivery.imageMount` setting of
  `EducatesClusterConfig` defaults to `Auto`, which detects support from the
  versions of the API server and the nodes, while `Enabled` and `Disabled` force
  either delivery. For more details see [Delivery of extension
  packages](delivery-of-extension-packages).

* A `bin` directory in an extension package is now added to the `PATH` of the
  workshop session, so a program the package ships can be run by name, and the
  package no longer needs a `profile.d` script to add it. For more details see
  [What a package can provide](what-an-extension-package-can-provide).

* When a workshop session starts, each extension package declared as an image is
  now checked, and a package which did not arrive, such as an ordinary
  application image declared as a package, is reported with an error dialog
  rather than the session starting without it. For more details see [Declaring
  an extension package as an image](declaring-an-extension-package-as-an-image).

* When using `educates docker workshop deploy`, an extension package declared as
  an image is now delivered, mounted read only where the Docker daemon supports
  it and fetched where it does not. The new `--package-delivery` option forces
  either delivery. For more details see [Declaring an extension package as an
  image](declaring-an-extension-package-as-an-image).

* When using `educates docker workshop deploy`, the `imagePullPolicy` of an
  extension package which is mounted is now honoured, with `Always` pulling the
  image before deploying. Note that `pullSecretRef` is ignored with Docker, so
  an image in a registry requiring authentication needs `docker login` first.
  For more details see [Declaring an extension package as an
  image](declaring-an-extension-package-as-an-image).

* Added cluster roles for granting users or automation access to the Educates
  custom resources, an admin and a view role for each API group, such as
  `educates:rbac:admin:training` and `educates:rbac:view:training`. Their rules
  are also aggregated into the builtin `admin` and `view` cluster roles. For
  more details see [Access to Educates resources](access-to-educates-resources).

* When using `educates workshop render`, it is now possible to render a named
  pathway of the workshop with `--pathway`, as a workshop session started with
  `PATHWAY_NAME` set to it would, without editing the workshop definition. For
  more details see [Hugo renderer configuration](hugo-renderer-configuration).

* It is now possible for the image pre-puller to pull images beyond the training
  portal and workshop base environment images, listed in `imagePrePuller.images`
  of the `SessionManager` by their name in the Educates image inventory or by
  full reference, and `includeDefaultImages` set to `false` drops the default
  images. Its progress is reported on the `ImagesPrePulled` condition. For more
  details see [Pre-pulling workshop images](pre-pulling-workshop-images).

* Added a button at the start of the workshop dashboard tabs for collapsing the
  panel holding the workshop instructions out of the way, and for expanding it
  again. For more details see [Workshop instructions
  layout](workshop-instructions-layout).

* The backend of the Docker Desktop extension now logs its version, socket and
  image repository when it starts, each request to deploy or delete a workshop
  with its outcome, and any other request which fails. When a workshop fails to
  deploy from the extension, `docker logs` on the backend container of the
  extension now says why.

* When using `educates admin platform deploy`, it is now possible to see what a
  deploy would change in the cluster with `--diff`, which changes nothing. It
  replaces the `--show-changes` option of version 3, which printed the changes
  and applied them. For more details see [Updating settings](updating-settings).

* Added the `educates admin platform export` command, which writes the
  configuration of Educates deployed to a cluster as an `EducatesConfig` that
  `educates admin platform deploy --config` can deploy again, on the same
  cluster or another one. It replaces the `--from-cluster` option of
  `educates admin platform config` and `values` in version 3. For more details
  see [Updating settings](updating-settings).

* Added a deploy history to each cluster, recording every deploy by
  `educates admin platform deploy` or `educates local cluster create`, which
  `educates admin platform history` lists, and
  `educates admin platform export --revision` shows what a recorded deploy
  applied. For more details see [Updating settings](updating-settings).

* Added the `educates admin platform drift` command, which shows how a cluster
  has drifted from a revision of its deploy history, the latest by default,
  including the fields another field manager changed, such as with
  `kubectl edit`. It changes nothing. For more details see [Updating
  settings](updating-settings).

* The terminals of the workshop dashboard now have the copy and paste keyboard
  shortcuts of the platform the browser runs on, such as `Ctrl+C` and `Ctrl+V`
  on Windows and `Ctrl+Shift+C` and `Ctrl+Shift+V` on Linux, over HTTP as well
  as HTTPS. For more details see [Copying and pasting in
  terminals](copying-and-pasting-in-terminals).

* It is now possible to set annotations on the copies a `SecretCopier` or
  `SecretExporter` makes, with `targetSecret.annotations` in its rules, such as
  to mark the copies for Argo CD or a backup tool. For more details see [Adding
  annotations to the target secret](secret-copier-annotations).

* It is now possible to copy only some keys of a source secret, by listing them
  in `sourceSecret.keys` of a `SecretCopier` or `SecretExporter` rule. A listed
  key the source secret lacks is reported with the reason `SourceKeysMissing`.
  For more details see [Selecting the keys copied](secret-copier-keys).

* It is now possible for `SecretInjector` rules to select their source secrets
  as `SecretCopier` rules do, with glob expressions and exclusions in
  `sourceSecrets.nameSelector.matchNames` and with `ownerSelector` and
  `uidSelector`, and their target namespaces with `ownerSelector`. For more
  details see [Specifying the source secrets](secret-injector-source-secrets).

* The `SecretCopier`, `SecretExporter`, `SecretImporter` and `SecretInjector`
  resources now report their status, with a `Ready` condition whose reason names
  any problem, which `kubectl get` shows along with how many targets of a
  copier, exporter or injector are in sync. For more details see [Status of the
  secret copier](secret-copier-status).

* The secrets manager now records events for the `SecretCopier`,
  `SecretExporter`, `SecretImporter` and `SecretInjector` resources, a `Warning`
  with the reason `NotReady` once a resource has not been `Ready` for a minute,
  and a `Normal` event when it recovers. For more details see [Events of the
  secret copier](secret-copier-events).

Features Changed
----------------

* The `educates admin diagnostics collect` command now also collects the
  `EducatesClusterConfig`, `SecretsManager`, `LookupService` and
  `SessionManager` resources, whose status conditions say which part of an
  install is not ready and why, and the logs of the Educates operator and of the
  lookup service. The bundle now holds no secrets, and the credentials a
  `TrainingPortal` resource sets are replaced in it with `REDACTED`.

* When using `educates docker workshop deploy`, a workshop image with the
  `:main`, `:master`, `:develop` or `:latest` tag, or no tag, is now pulled each
  time the workshop is deployed, as on a cluster, so that a newer image pushed
  under the same tag is used. For more details see [Container image for the
  workshop](container-image-for-the-workshop).

* An extension package declared as an image whose contents are fetched, rather
  than mounted, is now fetched by a purpose built package fetcher in place of
  `vendir`. It selects the image for the architecture of the node and keeps the
  file permissions the package was published with. For more details see
  [Declaring an extension package as an
  image](declaring-an-extension-package-as-an-image).

* The Kyverno security policies of Educates, for the Pod Security Standards
  profiles of the cluster and for the rules of each workshop environment, are
  now `ValidatingPolicy` resources in place of `ClusterPolicy` resources. A
  workshop relying on the builtin rules needs no change, and a Kyverno you
  install yourself needs to serve `ValidatingPolicy`. For more details see
  [Installing the cluster services](installing-the-cluster-services).

* The training portal is now more resilient when many workshop sessions are
  requested at once, or when the Kubernetes REST API is slow to respond or is
  throttling requests. Updates it makes to Kubernetes no longer block other
  session activity, so fewer session requests fail or time out, which could show
  as a `database is locked` error.

* When a command of the `educates` CLI which takes a positional argument, such
  as `educates local secrets add`, is given a missing, extra or invalid
  argument, it now names the argument and points at `--help`, in place of a
  generic error. The `--help` output of each command now also includes examples
  of its use.

* The `educates local secrets list` command now shows a table of the cached
  secrets, with the type of each as a deploy decides it, the domains it is valid
  for and when it expires, where it printed only their names. A secret a deploy
  cannot use is shown as `invalid`. For more details see [Managing cached
  secrets](local-secrets-cache-managing).

* Updated the bundled external-dns version to 0.22.0. It no longer reads
  annotations with the `external-dns.alpha.kubernetes.io/` prefix, so a
  `Service` or `Ingress` resource you annotate for it to act on, such as when
  its `sources` include `ingress`, needs the `external-dns.kubernetes.io/`
  prefix instead, or external-dns removes the DNS records it created for it. For
  more details see [Installing the cluster
  services](installing-the-cluster-services).

* Updated the `dnsmasq` version used by the local DNS resolver to 2.93. A
  resolver created by an earlier release keeps its image, so to move it to the
  new one, run `educates local resolver delete` and then `educates local
  resolver deploy`. For more details see [Local DNS
  resolver](local-dns-resolver).

* The table of contents of the workshop instructions is now a panel which slides
  up from the navigation bar at the bottom of the instructions, in place of a
  pop-up dialog. A `workshop-instructions.css` file which styled it through the
  Bootstrap modal classes needs updating, as the panel keeps only the
  `table-of-contents` element ID and the `modules`, `page` and `toc-step`
  classes, and takes its highlight from `--bs-primary-rgb`.

* The body of the `editor:replace-matching-text` clickable action now shows the
  `match` and `replacement` values as two blocks of preformatted text in place
  of one line joining them with an arrow, and holding down shift while clicking
  on the action copies only the replacement text. A `workshop-instructions.css`
  file can style the blocks through the `clickable-action__section`,
  `clickable-action__label` and `clickable-action__text` classes. For more
  details see [Clickable actions for the
  editor](clickable-actions-for-the-editor).

* Expanding the collapsed panel holding the workshop instructions now restores
  the width it had before it was collapsed, rather than the default width. For
  more details see [Workshop instructions layout](workshop-instructions-layout).

* The cluster roles Educates creates are now named with an `educates:` prefix,
  and those bound to the service account of a workshop session are now
  `educates:session:admin`, `educates:session:edit` and `educates:session:view`.
  A workshop definition which names the old `educates-admin-session-role`,
  `educates-edit-session-role` or `educates-view-session-role`, such as in a
  binding in `session.objects`, needs to use the new names. For more details see
  [Overriding default RBAC rules](overriding-default-rbac-rules).

* The `session-manager` and `training-portal` containers no longer run an init
  container as `root` to install a private CA into the operating system trust
  store. They now add the CA to a copy of the system CA bundle when they start,
  and environment variables such as `SSL_CERT_FILE` point at it, so tools run in
  them with `kubectl exec` trust the CA too. For more details see [Trusting the
  ingress CA](trusting-the-ingress-ca).

* The pods which mount the CA trust secret of the cluster ingress, those of the
  session manager, lookup service, node CA injector, training portals and
  workshop sessions, now mount only its `ca.crt` key, so a private key the
  secret also holds never reaches their containers. For more details see
  [Installing the runtime chart without the
  operator](helm-based-installation-runtime-chart).

* The images of the session manager, training portal and tunnel manager are now
  based on Debian in place of Fedora, and the image of the OCI image cache on a
  distroless image, which makes them smaller and keeps them on a base with
  longer security support. The workshop base environment image, and the images
  built from it, are still based on Fedora.

* How each cluster service of an `EducatesClusterConfig` is provided, being the
  certificates provider, the ingress controller provider, the DNS provider, the
  policy enforcement engines and the Kyverno provider, can no longer be changed
  once the resource exists, as for `spec.mode`. To change one, delete the
  installation with `educates admin platform delete` and deploy it again, or
  install into a new cluster. For more details see [Updating
  settings](updating-settings).

* The CA key pair of a custom CA is now named by `customCA.caKeyPairSecretRef`,
  which replaces the `caCertificateRef` of the 4.0.0 alpha releases, and the
  operator checks it before cert-manager uses it. The new optional
  `customCA.caCertificateSecretRef` names the CA trust secret Educates
  components trust, such as the root of an intermediate CA. For more details see
  [Certificates from a custom CA](certificates-from-a-custom-ca).

* Whenever a CA is configured, Educates components now receive its certificate
  through a secret named `educates-ingress-ca`, which the operator derives in
  its own namespace and which holds only `ca.crt`, so a private key held by the
  secret you name never reaches them. A CA trust secret which is missing or
  holds no valid `ca.crt` sets `CertificatesReady` to `False`. For more details
  see [Trusting the ingress CA](trusting-the-ingress-ca).

* In `Inline` mode, the wildcard certificate named by
  `inline.ingress.wildcardCertificateSecretRef` can now be kept outside the
  operator namespace, by giving its optional `namespace`, and is now checked as
  a `StaticCertificate` is. A certificate which does not cover `*.<domain>`, has
  expired or was not issued by the CA named in
  `inline.ingress.caCertificateSecretRef` now leaves the `EducatesClusterConfig`
  not ready. For more details see [Certificates in Inline
  mode](certificates-in-inline-mode).

* The `ingressOverrides.caCertificateSecretRef` field of the `SessionManager`
  resource now looks for its secret in the operator namespace, or in the one its
  new optional `namespace` names, in place of the namespace of the wildcard
  certificate. The session manager now receives only the `ca.crt` of the secret,
  through a copy named `educates-session-manager-ingress-ca`. For more details
  see [Trusting the ingress CA](trusting-the-ingress-ca).

* With `nodeCATrust.mode` left at `Auto` on the `SessionManager` resource, the
  node CA injector is now installed whenever the cluster publishes a CA, as a
  local cluster with certificates from the local root CA does, or
  `ingressOverrides.caCertificateSecretRef` is set, so the cluster nodes trust
  registries served through the cluster ingress. Set the mode to `Disabled` to
  keep the privileged daemon set off. For more details see [Session manager
  settings](session-manager-settings).

* Workshop images published by `educates workshop publish` are now OCI images,
  with one layer holding the workshop files, in place of the Docker media types
  used before. Publishing unchanged content again with the same version of the
  CLI gives the same digest, but the first publish with this version gives a
  different digest from a 3.x publish. For more details see [Publishing of
  workshop content](publishing-of-workshop-content).

* The `educates workshop publish` command now leaves `.DS_Store` and `._*`
  AppleDouble files out of the workshop image, and fails on a symbolic link or a
  hard-linked file among the workshop files, naming every one it found. For more
  details see [Publishing of workshop content](publishing-of-workshop-content).

* The `educates workshop publish` command now pushes the workshop image under
  the requested tag only, and no longer also writes a `sha256-<hex>.imgpkg` tag
  to the image repository.

* In the `includePaths`, `excludePaths` and `legalPaths` patterns of
  `spec.publish.files`, a class written as `[!x]` now matches any character
  other than `x`, as `[^x]` does, and a pattern ending in `dir/**` now also
  matches a file named `dir`. Every other pattern matches the same files as
  before. For more details see [Publishing of workshop
  content](publishing-of-workshop-content).

* The local configuration of the CLI is now `config.yaml` in the CLI data home,
  of kind `EducatesLocalConfig`, in place of the version 3 `values.yaml`. The
  CLI migrates a version 3 `values.yaml` the first time it is used when its
  provider was `kind` or unset, while a configuration for any other provider
  needs declaring again with a version 4 kind. For more details see [Laptop
  installs migrate automatically](laptop-installs-migrate-automatically).

* When a local configuration sets a custom ingress domain, `educates local
  cluster create` now stops before creating anything unless a root CA or a
  wildcard certificate for the domain is cached, and prints the commands that
  cache one. To serve the domain over plain HTTP instead, set `ingress.insecure`
  to `true`. For more details see [Custom ingress
  domain](custom-ingress-domain).

* The `educates local secrets add ca` and `educates local secrets add tls`
  commands no longer take a `--domain` option, since a root CA serves every
  ingress domain and a TLS certificate serves the domains of its wildcard DNS
  names. The `add tls` command now requires both `--cert` and `--key`, and
  refuses a certificate it cannot serve. For more details see [Managing cached
  secrets](local-secrets-cache-managing).

* A CA cached by a 4.0.0 alpha release, a `kubernetes.io/tls` secret holding a
  CA certificate and its private key, is no longer used by a deploy. To keep it,
  register it as the root CA with `educates local secrets add ca`, remove the
  old entry, and create again any local cluster an alpha release created, as
  that cluster holds the CA's private key. For more details see [CAs cached by
  alpha releases](local-secrets-cache-alpha-cas).

* The `imagePuller` setting of version 3 is replaced by the `imagePrePuller`
  block, whose `images` list and `includeDefaultImages` field take the place of
  `imagePuller.prePullImages`. The migration of a version 3 local configuration
  carries the setting over, leaving out the names the version 4 image inventory
  does not hold, while any other configuration needs it written again. For more
  details see [Translating your version 3
  configuration](migrating-from-v3-configuration).

* The `localDNSResolver.targetAddress` setting of version 3 has been removed, as
  the names of every local cluster now resolve to the router address. To have
  them resolve to an alias added to a network interface, make the alias the
  router address with `educates local router update --address`, and put names of
  your own in `*.conf` files in the `dnsmasq.d` folder of the CLI data home. For
  more details see [Local DNS resolver](local-dns-resolver).

* Registry mirrors for local clusters are now declared once, for every local
  cluster, in `mirrors.yaml` in the CLI data home, in place of
  `localKindCluster.registryMirrors` of the version 3 `values.yaml`. The
  `educates local mirror deploy` and `educates local mirror delete` commands
  record and remove a mirror there, so a deployed mirror stays until it is
  deleted. For more details see [Declaring mirrors for every
  cluster](local-mirrors-file).

* Every local cluster is now served through one router, the `educates-router`
  container, which publishes ports 80 and 443 on the router address, an IP
  address of the host kept in `router.yaml` in the CLI data home in place of
  `localKindCluster.listenAddress`. A cluster created by an earlier release
  can't run beside the router, so delete it and create it again. For more
  details see [Router address](local-router-address).

* When using Docker Desktop 4.97 or later, creating the router for local
  clusters now needs "Allow privileged port forwarding to external machines"
  turned on under Settings->Advanced, since Docker Desktop otherwise serves
  ports below 1024 on loopback addresses only. `educates local cluster create`
  and `educates local cluster start` refuse to run while it is off. For more
  details see [Creating the router](local-router-create).

* The image pre-puller no longer runs anything from the images it pulls, so an
  image without `/bin/true`, such as a distroless or `scratch` image, no longer
  stops the images after it from being pulled. It now runs its own helper image,
  `educates-image-puller`, in place of the `educates-pause-container` image, so
  an image override named `pause-container` no longer has any effect. For more
  details see [The pre-puller's own image](pre-puller-helper-image).

* In the session-manager chart, `imagePrePuller.images` now takes entries giving
  a `name` from the image inventory or a full `image` reference, pulled after
  the default images, where in the 4.0.0 alpha releases it took image references
  that replaced the default images. To keep such a list, write each reference as
  an `image` entry and set `includeDefaultImages` to `false`. For more details
  see [Choosing the images to pre-pull](choosing-the-images-to-pre-pull).

* The browser JavaScript bundle for the workshop gateway application in the
  workshop base environment image is now generated using esbuild instead of
  browserify. This eliminates security alerts arising from the deprecated
  elliptic package which was an indirect dependency of browserify, but for which
  no fixed version is available.

* The `educates` Hugo theme, which renders the instructions of every workshop,
  has been replaced with a new implementation which no longer depends on code
  from the classic renderer. The original theme is not included, so a workshop
  cannot select it. For more details see [Instructions
  rendering](instructions-rendering).

* The `baseurl` shortcode of the Hugo renderer no longer expands with a trailing
  slash, so the documented `{{<baseurl>}}/path` now gives a URL with a single
  slash, which static HTML rendered by `educates workshop render` needs.
  Instructions which wrote `{{<baseurl>}}path`, with no slash after the
  shortcode, need to add one. For more details see [Embedding images and static
  assets](embedding-images-and-static-assets).

* When a user ends a workshop session, or returns to one, after their training
  portal login has expired, the training portal now shows the workshop session
  finished page rather than its login page. The login page was unwanted when a
  custom front end coordinates workshop sessions through the training portal
  REST API.

* Updated Helm version to 4.3.1. Helm 4 is a new major release which introduces
  breaking changes relative to Helm 3, so any workshops which use the `helm` CLI
  should be verified against it to ensure they still behave as expected.

* Updated Hugo version to 0.167.0.

* Updated Skaffold version to 2.25.0.

* Updated code-server version to 4.141.0, which provides VS Code 1.141.0 for the
  workshop editor.

* The Kubernetes dashboard used for the workshop console is now built from its
  2.7.0 sources with a current Go toolchain and patched dependencies, resolving
  the critical vulnerabilities reported against the released binary. Its version
  and behaviour are unchanged.

* Updated `vendir` version to 0.46.2, `k9s` version to 0.51.0 and `kustomize`
  version to 5.8.3. Each is now built from its release sources with patched
  dependencies, as the published binaries carry critical vulnerabilities which
  no newer release fixes.

* Updated Zot version to 2.1.22 for the shared OCI image cache of workshop
  environments. The synchronization rules given under
  `environment.images.registries` of a workshop definition take the same form as
  before. For more details see [Shared OCI image cache](shared-oci-image-cache).

* Updated the version of the CNCF Distribution registry, deployed for the image
  registry of a workshop session and for the image mirror of a workshop
  environment, to 3.1.2. Workshop definitions need no change, but note that the
  registry no longer serves images in the legacy Docker schema 1 format. For
  more details see [Enabling session image
  registry](enabling-session-image-registry).

* Updated the versions of `kubectl` in the workshop base image, which now covers
  Kubernetes 1.34 to 1.37, adding 1.35, 1.36 and 1.37 and dropping 1.31, 1.32
  and 1.33. A workshop session on a cluster older than 1.34 uses `kubectl` 1.34,
  so a workshop targeting Kubernetes 1.33 or older should be checked against a
  supported version.

* Updated the JDK versions of the `jdk8-environment`, `jdk11-environment`,
  `jdk17-environment` and `jdk21-environment` workshop base images to the
  Eclipse Temurin releases 8u504-b01, 11.0.32.1+1, 17.0.20.1+1 and 21.0.12.1+1.

* Updated Maven version to 3.9.16 in the JDK workshop base images.

* Updated Gradle version to 8.14.6 in the `jdk8-environment` and
  `jdk11-environment` workshop base images, the latest version able to run on
  those JDK versions, and to 9.8.1 in the `jdk17-environment` and
  `jdk21-environment` images. Gradle 9 is a new major release which introduces
  breaking changes relative to Gradle 8, so any workshops which use Gradle in
  those images should be verified against it.

* The `gradle init` command of the JDK workshop base images now aborts when the
  target directory already holds any files, hidden files included. As the home
  directory of a workshop session is never empty, a workshop which runs `gradle
  init` there needs to pass it the `--overwrite` option, or to create the
  project in a new empty directory.

* Updated Miniconda version to 26.7.1-1 in the `conda-environment` workshop base
  image, whose default conda environment is now based on Python 3.14 rather than
  3.13, with `notebook` 7.6.3 and `jupyterlab` 4.6.4. A workshop which installs
  further conda or pip packages into it should check that they support Python
  3.14.

* Updated vcluster version to 0.35.2 for the `vcluster` workshop application.
  Virtual clusters now default to Kubernetes 1.36, and the versions which can be
  selected are 1.33 to 1.36, so a workshop which sets `version` to 1.31 or 1.32
  needs to select a supported version. For more details see [Provisioning a
  virtual cluster](provisioning-a-virtual-cluster).

* The virtual cluster of the `vcluster` workshop application no longer syncs its
  service accounts to the host cluster, and every pod it runs on the host now
  runs under the service account `vc-workload-my-vcluster`, which names the
  image pull secrets of the installation. Only a host side policy or identity
  keyed on a synced service account is affected. For more details see
  [Provisioning a virtual cluster](provisioning-a-virtual-cluster).

* Updated the version of Kind embedded in the `educates` CLI to 0.33, so
  `educates local cluster create` now creates a Kubernetes 1.36 cluster by
  default, where it created 1.33 before. For more details see [Creating the
  cluster](local-cluster-create).

* The `educates version` command now takes a `--full` option, which also shows
  the git commit the CLI was built from and the date of that commit, with a
  `-dirty` suffix on a commit built from a modified working tree. Development
  builds, which all report `latest` or `develop` as their version, can then be
  told apart.

* Workshop users can no longer list the namespaces of the cluster, which showed
  every other workshop and tenant sharing it, so `kubectl get namespaces` in a
  workshop session is now forbidden. Instructions which list namespaces should
  name the session namespace instead, as `kubectl get namespace
  $SESSION_NAMESPACE` does. For more details see [Overriding default RBAC
  rules](overriding-default-rbac-rules).

* Each training portal now gets admin and robot credentials of its own, in place
  of the ones every training portal shared, and keeps them in secrets in its
  namespace rather than in its status. To get the admin password, which `kubectl
  get trainingportals` no longer shows, run `educates cluster portal password
  --admin`, and change a script which read the credentials from the status to
  read the secrets. The version 3 `trainingPortal.credentials` and
  `trainingPortal.clients` settings no longer exist. For more details see
  [Overriding portal credentials](overriding-portal-credentials).

* `kubectl get workshopsessions` no longer shows the `Username` and `Password`
  columns, which showed the login username and password of a workshop session
  created by hand with `session.username` and `session.password` to anyone
  permitted to read `WorkshopSession` resources. Those fields still set the
  workshop session's login credentials.

* It is now possible to set the credentials of a training portal from secrets,
  by naming them in `spec.portal.credentialSecrets.admin` and
  `spec.portal.credentialSecrets.robot` of its `TrainingPortal` resource. Their
  values are copied when the training portal is created, so later changes to the
  secrets do not reach it. For more details see [Overriding portal
  credentials](overriding-portal-credentials).

* The `educates` CLI now reads the credentials of a training portal from its
  secrets rather than its status, so commands which use them, such as `educates
  cluster portal password --admin`, `educates cluster session status` and
  `educates cluster workshop request`, need `get` access on secrets in the
  namespace of the training portal. The `educates cluster workshop serve`
  command needs the same access in the namespace of the workshop environment.
  For more details see [Overriding portal
  credentials](overriding-portal-credentials).

* The lookup service now reads the robot credentials of a training portal from
  the secret `training-portal-robot-credentials` in its namespace, rather than
  from its status. The `remote-access` service account is given access to it,
  but a kubeconfig which uses any other identity needs `get` on that secret in
  the namespace of each training portal. For more details see [Remote cluster
  access](lookup-service-remote-cluster-access).

* The `educates-config` namespace, where the lookup service reads its
  configuration, is now created when the lookup service is installed and kept
  when it or Educates is uninstalled, so the configuration resources and
  kubeconfig secrets in it survive a reinstall. The lookup service no longer
  puts a finalizer on them, and reads secrets only in that namespace. For more
  details see [Managing resources](lookup-service-managing-resources).

* The lookup service has been rewritten in Go, replacing its Python
  implementation in place. Its image name, custom resources and REST API are
  unchanged, so API clients and lookup service configurations need no change,
  but it now logs one JSON object per line.

* Access tokens of lookup service clients now stay valid when the lookup service
  restarts, and after a reinstall, so a restart no longer makes every API client
  log in again. Changing the `spec.client.password` of a `ClientConfig` now
  revokes every token issued to that client. For more details see [Token
  revocation](lookup-service-token-revocation).

* The secrets manager has been rewritten in Go, replacing its Python
  implementation in place. Its image name and the `secrets.educates.dev`
  resources are unchanged, so workshop definitions need no change, but it now
  acts on a change within seconds, where it used to pick up most changes on a
  pass every minute, and logs one JSON object per line.

* The secrets manager now elects a leader among its replicas with a `Lease` and
  is upgraded with a rolling update, so an upgrade leaves no gap in which
  secrets are not copied. The `secrets-manager.replicas` value of the runtime
  chart sets how many replicas run, while an install through the
  `SecretsManager` resource runs one. For more details see [Installing the
  runtime chart without the operator](helm-based-installation-runtime-chart).

* A `SecretCopier` or `SecretExporter` rule no longer overwrites a secret which
  the secrets manager did not create and which has the name of its copy. The
  secret is now left as it is and the rule reports `Conflict` for that
  namespace, so delete the secret if you want the rule to create its copy in its
  place. For more details see [Overlapping rules for target
  secret](secret-copier-overlapping-rules).

* The `educates:rbac:view:secrets` cluster role, and so the builtin `view`
  cluster role it is aggregated into, no longer grants read access to
  `SecretExporter` and `SecretImporter` resources, as it did in the 4.0.0 alpha
  releases. This is because the shared secret of an exporter authorizes an
  import, so a user who could read the exporter could obtain the secret it
  exports. For more details see [Access to Educates
  resources](access-to-educates-resources).

* The `SecretCopier` and `SecretExporter` resources now allow at most 100 rules
  each. As the session manager copies the secrets listed in the
  `environment.secrets` of a workshop with the rules of one `SecretCopier`, that
  list can now name at most 100 secrets. For more details see [Injecting
  workshop secrets](injecting-workshop-secrets).

* The `labelSelector` of a `SecretCopier`, `SecretExporter` or `SecretInjector`
  rule is now evaluated, and validated, as a Kubernetes label selector is. A
  rule whose label selector Kubernetes would not accept, such as one with an
  `In` or `NotIn` expression without values, now selects nothing and reports
  `InvalidSelector`, where it used to match every namespace the other selectors
  of the rule matched. For more details see [Limiting set of target
  namespaces](secret-copier-target-namespaces).

* An empty selector under the `sourceSecrets` of a `SecretInjector` rule, such
  as an empty `matchNames` list or a `labelSelector` with neither `matchLabels`
  nor `matchExpressions`, now counts as no selector at all. A rule whose source
  selectors are all empty now selects no secret and reports `InvalidSelector`,
  where it used to inject every secret in the namespaces it targeted. For more
  details see [Specifying the source secrets](secret-injector-source-secrets).

* A deploy of a local configuration, and `educates local secrets sync`, now copy
  the local secrets cache into the operator namespace, `educates-installer`,
  rather than into the `educates-secrets` namespace, which nothing in Educates
  uses any more. A workshop which copies a secret from `educates-secrets` with
  `spec.environment.secrets` needs to copy one of the image pull secrets of the
  cluster from the `educates` namespace instead. For more details see [Local
  secrets cache](local-secrets-cache).

* The operator now logs at `info` by default, where the 4.0.0 alpha releases
  logged at `debug`, and the output of the Helm SDK it installs charts with
  follows the same level. To see the detail Helm logs, such as why an uninstall
  failed, set `operator.logLevel` of the CLI configuration, or the `logLevel`
  value of the `educates-installer` chart, to `debug`. For more details see
  [EducatesLocalConfig](educates-local-config).

* The `clusterAdmin` setting of `EducatesLocalConfig` now defaults to `false`,
  as in the other configuration kinds, where version 3 bound the session manager
  of a local cluster to the `cluster-admin` cluster role by default. A workshop
  whose objects need more than the permissions Educates grants now fails on a
  local cluster, so set `clusterAdmin: true` for such a workshop. For more
  details see [EducatesLocalConfig](educates-local-config).

* The image pull secrets of an install are now named in
  `imageRegistry.pullSecrets` of the CLI configuration, in place of the version
  3 `clusterSecrets.pullSecretRefs`, and are used by the operator pod as well as
  by everything the operator installs. On a local cluster they are secrets of
  the local secrets cache, and otherwise secrets you create in the operator
  namespace, `educates-installer`, before deploying. For more details see
  [Configuration Settings](configuration-settings).

Features Deprecated
-------------------

* The `session.applications.console.vendor` property of the `Workshop` resource
  is deprecated, since the Kubernetes dashboard is now the only console, and
  will be removed in a future version. It is still accepted, so existing
  workshop definitions remain valid. For more details see [Enabling the
  Kubernetes console](enabling-the-kubernetes-console).

* Supplying Kyverno `ClusterPolicy` resources in the
  `workshopSecurity.additionalKyvernoPolicies` value of the session-manager
  chart is deprecated, since Kyverno deprecated `ClusterPolicy` in 1.18 and
  plans to remove it in 1.20. They are still scoped to each workshop
  environment, with a warning logged, until Kyverno removes `ClusterPolicy`, so
  write them as `ValidatingPolicy` resources instead.

* `profile.d` scripts are deprecated, whether supplied with workshop content or
  by an extension package, and will be removed in a future version. They are
  still sourced for now. Set environment variables from a `setup.d` script
  instead, by writing `NAME=VALUE` lines to the file named by the `WORKSHOP_ENV`
  environment variable. For more details see [Running steps on container
  start](running-steps-on-container-start).

* The `external-dns.alpha.kubernetes.io/hostname` annotation, which the operator
  sets on the Envoy service beside `external-dns.kubernetes.io/hostname` for
  `external-dns` releases before 0.22, is deprecated and will be removed in a
  future version. If you run your own `external-dns` against the cluster, update
  it to 0.22 or later. For more details see [Installing the cluster
  services](installing-the-cluster-services).

* The `--kubeconfig` and `--context` options of `educates local registry deploy`
  are deprecated and will be removed in a future version, since the command now
  configures every local cluster through its own kube context. Given either, the
  command still also configures the cluster they name, with a warning. For more
  details see [Local image registry](local-image-registry).

* Setting the credentials of a training portal inline, under
  `spec.portal.credentials` and `spec.portal.clients` of its `TrainingPortal`
  resource, is deprecated and will be removed in a future version, as anyone who
  can read the resource can read them. Put them in secrets instead and name
  those in `spec.portal.credentialSecrets`. For more details see [Overriding
  portal credentials](overriding-portal-credentials).

Features Removed
----------------

* The classic renderer for workshop instructions, deprecated since version
  3.0.0, has been removed, along with the `classic` workshop template, so Hugo
  is now the only renderer. A workshop still in the classic format shows a page
  saying so in place of its instructions, and needs converting. For more details
  see [Converting a Classic Workshop to Hugo](converting-a-classic-workshop).

* Octant is no longer available as the console of a workshop session, and the
  `session.applications.console.octant` property has been removed, as Octant was
  archived by its authors with vulnerabilities left unfixed. A workshop which
  asks for Octant, never the default, is given the Kubernetes dashboard instead,
  with a warning logged. For more details see [Enabling the Kubernetes
  console](enabling-the-kubernetes-console).

* The `content.files` property of the `Workshop` resource, deprecated since
  version 2.0.0 and without effect since 2.7.1, has been removed, so a workshop
  definition which still sets it is rejected when it is applied. Use
  `workshop.files` instead. For more details see [Downloading workshop
  content](downloading-workshop-content).

* The `bombardier`, `dive`, `kwt` and `kctrl` command line tools are no longer
  included in the workshop base image. Educates does not use them, and each
  carried vulnerabilities with no fixed release to update to, so a workshop
  which runs them needs to install them in a custom workshop image. For more
  details see [Building an Image](building-a-workshop-image).

* Version 3.9.2 of reveal.js is no longer included for workshop slides, and
  version 6.0.1 is now bundled alongside 4.6.1 and 5.2.1. A workshop which
  selects a `3.X` version needs to move to a later one, and to check its slides
  against the upgrade guidance of reveal.js. For more details see [Enabling
  presentation slides](enabling-presentation-slides).

* The `educates workshop publish` and `educates package publish` commands no
  longer read the `IMGPKG_*` environment variables, and say nothing when one is
  set. Give registry credentials with the `--registry-*` options instead, or
  through `docker login` and the credential helpers of the Docker configuration.
  For more details see [Command changes](migrating-from-v3-command-changes).

* The remote source types of `spec.publish.files` in a workshop definition have
  been removed, so `educates workshop publish` accepts only `directory` entries
  and fails on any other. Place files fetched from a remote source in a local
  directory before publishing. For more details see [Publishing of workshop
  content](publishing-of-workshop-content).

* The Carvel based installer of version 3 has been removed, and the
  `educates-installer` Carvel bundle is no longer published. There is no upgrade
  in place, so a version 3 installation needs to be deleted before installing
  version 4. For more details see [Migrating from Educates
  v3](migrating-from-v3).

* The commands and options of the CLI which served the version 3 installer have
  been removed, such as `educates admin platform config` and `values`,
  `educates local config reset` and the `--dry-run` and `--show-changes` options
  of `educates admin platform deploy`. The migration guide names what replaces
  each. For more details see [Command
  changes](migrating-from-v3-command-changes).

* The CLI binaries are no longer published as the `educates-client-programs`
  imgpkg bundle. Download them from the GitHub release instead, or use the
  `educates-cli` container image to embed the CLI in a container image. For more
  details see [Downloading the CLI](downloading-the-cli).

* The `kubectl-convert` plugin is no longer included in the workshop base image,
  as nothing in Educates uses it and its bundled copies carried vulnerabilities
  only a Kubernetes patch release can resolve. A workshop which runs it needs to
  install it in a custom workshop image. For more details see [Building an
  Image](building-a-workshop-image).

Bugs Fixed
----------

* An unknown command of an ``educates`` command group, such as the mistyped
  ``educates admin platform deplyo`` or a command removed in this release,
  printed the help of the group and exited with status 0, so a script
  running it reported success. It now fails with status 1, saying the
  command is unknown to the group and suggesting the commands of the group
  it is close to, as an unknown top-level command already did.

* The help of every ``educates`` command with options showed ``[options]``
  after ``[flags]`` in its usage line, and the help of every command below a
  command group ended by pointing at a command such as ``educates cluster
  portal options`` for a list of global command-line options. No such
  command exists, and the CLI has no global options. Both came from the
  kubectl help templates the CLI renders its help with, and both are gone
  from the help of every command. The help of a command group also ended
  by naming the group alone, as ``Use "portal <command> --help"`` for
  ``educates cluster portal``, and now names it in full, as ``Use
  "educates cluster portal <command> --help"``.

* ``educates docker workshop delete``, which the Docker Desktop extension
  also uses, removed the workshop's containers and its ``workshop`` volume
  but left behind the Compose project network and the named volumes of the
  workshop's Compose services, so every workshop deployed and deleted left
  a network, and eventually Docker ran out of address pools for new ones.
  When the ``workshop`` volume was already gone, the command failed before
  it removed the workshop's configuration from the CLI data home. The
  command now takes the workshop down as a Compose project, which removes
  its containers, network and named volumes, and counts a volume which is
  already gone as removed, so deleting a workshop again succeeds.

* ``educates cluster workshop serve`` applied the workshop definition from
  the local workshop files when it stopped even when ``--patch-workshop``
  was not given, and printed ``Restored workshop``, although it had patched
  nothing. Edits to the local workshop files so reached the cluster when the
  command stopped, without ``educates cluster workshop update``. The command
  now applies the definition again only to undo the patch of
  ``--patch-workshop``.

* When ``educates cluster workshop serve`` stops, it applies the workshop
  definition again, undoing the change ``--patch-workshop`` makes so that
  sessions proxy to the local server. When applying it failed, the command
  still printed ``Restored workshop``, and when it could not reach the
  cluster it printed nothing, so a patched workshop could go on proxying to
  a server which no longer ran. The command now reports the failure, and
  says to run ``educates cluster workshop update`` with the same options to
  apply the definition again.

* ``educates cluster workshop deploy --open-browser`` waited up to 60
  seconds for the training portal to report its URL, and when it did not, it
  went on with an empty URL, waited another five minutes for it to answer,
  and then asked the operating system to open an empty URL. The command now
  fails as soon as the 60 seconds pass, saying that the workshop is deployed
  and that ``educates cluster portal open`` opens the portal once it is
  ready.

* ``educates local registry prune`` looked the registry container up with a
  Docker name filter, which matches part of a name, and ran the garbage
  collection in the first running container it found. The names of the
  registry mirror containers start with that of the registry, as
  ``educates-registry-mirror-docker.io`` does, so with registry mirrors
  running the command could garbage collect a mirror and leave the local
  registry's storage as it was. When no registry was running, it failed with
  ``unable to create exec command``. The command now looks the registry up by
  its exact name, and when no local registry exists, or its container is not
  running, it says so and names the command which creates or starts it.

* Run against a cluster which already ran Educates, ``educates admin platform
  deploy`` could report every component ready before the build it deployed
  had rolled out, so a workshop session requested as soon as the command
  returned could reach the previous build's session manager, or one which
  was restarting. The command took the ``Ready`` condition a resource had
  before the command changed it for the outcome of the change, and applied
  the resources without waiting for the new Educates operator to replace the
  old one, while the operator reported a component ready as soon as its
  deployment was available, even when the available pod was the previous
  build's. The command now waits for the operator deployment to roll out
  before it applies the resources, and accepts a resource as ready only once
  the operator has reconciled the configuration the command applied. The
  operator reports ``SecretsManager``, ``LookupService`` and
  ``SessionManager`` ready only once the deployment of the component has
  rolled out, and ``SessionManager`` only once the ``node-ca-injector``
  deployment and daemon set have too, when it installs them. Likewise it
  reports each cluster service it installs, cert-manager, Contour,
  external-dns and Kyverno, ready only once its deployments, and the Envoy
  daemon set of Contour, have rolled out. So ``kubectl wait
  --for=condition=Ready`` after a change to the resource also waits for the
  new pods. For the ``node-ca-injector`` and Envoy daemon sets, a pod which
  is not available because its node is not ready, or no longer exists, does
  not count, so such a node does not keep the ``IngressReady`` condition of
  ``EducatesClusterConfig`` false, nor ``SessionManager`` from reporting
  ready. During an upgrade it does keep the daemon set from rolling out,
  since Kubernetes cannot replace that node's pod. A redeploy
  which leaves a resource unchanged, such as one with a newer release of the
  command and the same configuration, or an upgrade of the operator chart
  alone, still accepts the resource's existing ``Ready`` condition.

* ``educates cluster workshop deploy`` could fail with ``the object has been
  modified; please apply your changes to the latest version and try again``
  when something else changed the training portal between the command
  reading it and writing it back, such as the session manager adding its
  finalizer and status to a training portal created moments before, or
  another ``educates cluster workshop deploy`` adding its own workshop. When
  two of them ran at once for a training portal which did not exist yet, the
  one which did not create it failed, saying it already existed. The command
  now reads the training portal again and redoes its change when its write
  loses such a race, keeping the other change.

* On a cluster with more than one training portal, the bundle written by
  ``educates admin diagnostics collect`` held the logs and the workshop
  catalog of only one of them, in files named after the first. The logs of
  each training portal were written to the first one's
  ``training-portal-<namespace>.log`` file, replacing what was there, and
  likewise each catalog to the first one's
  ``training-portal-catalog-<portal>.json`` file. The bundle now has a log
  file and a catalog file for every training portal.

* Deploying a local image registry mirror could fail with ``network sandbox
  for container ... not found``, after a warning that Docker refused the
  mirror's fixed address, and then succeed when run again. The mirror's
  container was started before it joined its networks, and the registry,
  which contacts its upstream registry as it starts, could look up the
  upstream while joining a network made Docker switch the container to its
  embedded DNS resolver, which did not answer yet. The registry exited,
  Docker restarted it, and joining the cluster network during the restart
  failed. A mirror's container now joins its networks before it starts.
  The warning about a refused fixed address now appears only when Docker
  refused that address and the mirror joined the network at another one,
  and gives Docker's reason.

* With Kyverno as the cluster security policy engine, the namespace of a
  workshop environment, in which its workshop session pods run, was given no
  ``pod-security.kubernetes.io/enforce`` label, so the default level of the
  cluster's Pod Security admission applied to it. On a cluster whose default
  enforce level was stricter than ``privileged``, workshop session pods which
  needed more than that level allows were rejected, such as those with Docker
  enabled, whose Docker daemon runs as a privileged container. The namespace
  is now labelled ``pod-security.kubernetes.io/enforce: privileged`` with the
  Kyverno engine, as it already was with the ``PodSecurityStandards`` engine.
  The bundled Kyverno cluster policies do not apply to that namespace, so
  what Kyverno enforces is unchanged. The namespaces of training portals and
  workshop sessions are still not labelled with the Kyverno engine, so the
  cluster's default level applies to them.

* On a cluster whose Pod Security admission enforces a default level stricter
  than ``privileged`` on namespaces without their own label, as Talos does
  with ``baseline``, pods Educates installs which need more than ``baseline``
  allows were rejected. These were the Envoy pods of the bundled Contour when
  they bind the node's ports 80 and 443 through ``hostPort``, and the
  ``node-ca-injector`` pods, which run a privileged container that mounts a
  directory of the node. The operator now labels the ``contour`` and
  ``educates`` namespaces with ``pod-security.kubernetes.io/enforce``,
  ``pod-security.kubernetes.io/audit`` and ``pod-security.kubernetes.io/warn``
  set to ``privileged``, whatever the cluster security policy engine, and
  sets those labels again the next time it reconciles the installation if
  they have been removed or changed. The ``cert-manager``, ``kyverno`` and
  ``external-dns`` namespaces are left unlabelled, since the pods installed
  there meet the ``restricted`` level. The operator's own pod now sets the
  ``RuntimeDefault`` seccomp profile, so it also meets the ``restricted``
  level and its namespace needs no label.

* When no reserved workshop session was available and the training portal
  created a new one for a user, it reported the ``Session/Started`` analytics
  event twice. For a workshop session requested through the training portal
  web interface, the event was reported when the user requested it and again
  when it was deployed. For one requested via the REST API, the event was
  reported when it was deployed, before the user had activated it, and again
  on activation. Its ``WorkshopSession`` resource was also given the
  ``Allocated`` phase when deployed, where a reserved workshop session
  requested via the REST API has the ``Allocating`` phase until activated.
  The event is now reported once, after ``Session/Created`` for a workshop
  session requested through the web interface, and on activation for one
  requested via the REST API, which has the ``Allocating`` phase until then.

* When workshop instructions were previewed with ``educates cluster workshop
  serve``, the ``workshop-instructions.css``, ``workshop-instructions.js`` and
  ``workshop-instructions.html`` files of the custom theme configured for the
  training portal were not applied. The instructions requested the CSS and
  JavaScript files from the local Hugo server, which did not have them, so
  the browser reported 404 errors for both. The command now downloads the
  theme files from the workshop session it previews and mounts them into the
  Hugo site as a workshop session does, so the preview applies the same
  styles, scripts and additional page head content. The ``educates workshop
  render`` command is unchanged and does not include the theme files.

* The documentation for ``workshop/config.yaml``, and the commented example
  in the ``workshop/config.yaml`` file created by the ``hugo`` workshop
  template, showed the titles of the pages of a pathway as a top-level
  ``modules`` list. Hugo reads them from ``pathways.modules``, as a map keyed
  by the name of each page, so titles given as shown were ignored. Both now
  show the ``pathways.modules`` form. A workshop with a top-level ``modules``
  section keeps rendering with the titles from the front matter of its pages,
  and rewriting the section under ``pathways`` as now shown makes its titles
  apply.

* The ``educates workshop render`` command ignored the ``params`` and the
  pathway settings in ``workshop/config.yaml``, so the data variables they
  define rendered as empty strings, and the title and description of the
  selected pathway did not replace those of the workshop definition. The
  command now applies them as a workshop session does. It selects the pathway
  named by the ``PATHWAY_NAME`` environment variable in ``session.env`` of the
  workshop definition, or else ``pathways.default``, and sets the
  ``pathway_name`` data variable to it. The top-level ``params`` and those of
  the selected pathway take their ``value``, overridden by an entry of
  ``session.env`` matching their name or ``aliases``. An entry of
  ``session.env`` set through ``valueFrom``, or whose value references another
  variable as ``$(name)``, is ignored, as are the data variables only a
  running workshop session provides, such as ``session_namespace``.

* The ``educates`` binary in the ``educates-cli`` container image embedded the
  Hugo theme for workshop instructions at the wrong location, so the
  ``educates workshop render`` and ``educates cluster workshop serve`` commands
  run with that binary could not find the ``educates`` theme. This affected a
  binary copied from the image into another container image. The binary in the
  image now embeds the theme at the same location as the binaries attached to
  the GitHub release, which were not affected.

* The local secrets cache directory and the files in it were created
  readable by every account on the machine, so other local users could read
  cached private keys and registry credentials. The CLI now creates the
  ``secrets`` directory of its data home with mode ``0700`` and writes each
  cached file with mode ``0600``. A cache directory created with looser
  permissions by an earlier release is changed to ``0700`` the next time the
  CLI writes to the cache, for example with ``educates local secrets add``.

* When a CA secret was configured for the cluster ingress without a wildcard
  TLS secret, the session manager did not copy the CA secret into the
  namespace of each workshop environment, as the copy was only made together
  with the wildcard TLS secret. Workshop sessions still mounted the CA secret,
  so their pods could not start. The CA secret is now copied into the
  workshop environment namespace whenever a CA is configured.

* When a ``TrainingPortal`` named its own TLS secret using
  ``portal.ingress.tlsCertificateRef`` without giving a different namespace
  for it, and a CA secret was configured for the cluster ingress, the session
  manager failed with an error while creating the training portal and kept
  retrying. The CA secret is now copied into the training portal namespace in
  this case as well.

* The Contour ingress controller deployed inside a vcluster workshop session
  (when the ``vcluster`` application enables ingress) used hardcoded upstream
  Contour and Envoy image references that were not subject to image relocation
  and were absent from the published image list, so vcluster ingress could not
  work in air-gapped or registry-mirrored environments. These images are now
  first-class entries in the ``imageVersions`` inventory, so they are
  relocatable through the same per-name override mechanism as the other
  platform images and are included in the air-gap image list.

* When reserved workshop sessions were enabled for a workshop environment
  along with a timeout for deleting orphaned workshop sessions, a workshop
  session which had sat in reserve for longer than the orphaned timeout could
  be deleted moments after being allocated to a user. This was because the
  idle time reported by a workshop session is measured from when the workshop
  session was created, so the whole period a workshop session spent in
  reserve was counted as idle time. The reported idle time is now capped at
  the time which has elapsed since the workshop session was allocated to the
  user when checking whether a workshop session should be deleted due to
  being orphaned or inactive.

* The custom resource definition for the ``SecretImporter`` resource declared
  a ``sourceSecret`` property in its schema, and the documentation described
  it as a way of qualifying by name which source secret could be copied. This
  property was never consulted by the secrets manager, as the name of the
  secret a ``SecretImporter`` accepts is always determined from the name of
  the ``SecretImporter`` resource itself. The unused property has been
  removed from the custom resource definition and the documentation. If you
  had set ``sourceSecret`` in a ``SecretImporter`` resource it had no effect,
  and the field should be removed from your manifests.

* The Node.js packages bundled with the workshop gateway and editor helper in
  the workshop base environment image have been updated to their latest
  upstream releases, being ``axios`` 1.20.0, ``express`` 4.22.3, ``js-yaml``
  4.3.2, ``morgan`` 1.12.1, ``multer`` 2.4.0, ``joi`` 17.13.7 and
  ``fast-uri`` 3.1.8. These updates pick up fixes for vulnerabilities
  reported against the previously bundled versions. The behavior of the
  workshop dashboard is unchanged.

* The Python packages bundled with the session manager, training portal and
  tunnel manager have been updated to releases which fix vulnerabilities
  reported against the previously bundled versions, being ``urllib3`` 2.8.0
  and ``oauthlib`` 4.0.0 in all three components, and
  ``Django`` 5.2.17 in the training portal. The behavior of these components
  is unchanged.

* Deploying a workshop with ``educates docker workshop deploy`` crashed with a
  Go panic when an extension package listed under ``spec.workshop.packages``
  did not declare a ``files`` property. Such a package is now skipped, since
  there is nothing for ``vendir`` to download, and the remaining packages are
  still processed. A package declaring a malformed ``files`` property now
  reports an error naming the package instead of crashing.

* The workshop session init container which downloads content only ran when a
  workshop declared assets under ``spec.workshop.files``. A workshop whose only
  downloads were extension packages therefore downloaded them in the main
  workshop container instead, where the secrets holding any registry
  credentials are not mounted, so a package held in a registry requiring
  authentication could not be downloaded. The init container now runs whenever
  there is anything to download.

* A custom workshop image given as ``$(image_repository)/...`` could not be
  pulled when deploying a workshop with ``educates docker workshop deploy``
  against the local image registry. The reference was expanded to the name the
  local registry has on the ``educates`` Docker network, which only containers
  on that network can resolve and the Docker daemon pulling the image cannot.
  It is now expanded to the address the Docker daemon reaches the local
  registry by.

* When workshop instructions were rendered using the Hugo renderer with the
  default ``educates`` theme and the workshop provided no instructions pages,
  generation of the instructions failed with a division by zero error while
  rendering the progress bar in the page header. This caused the workshop
  setup scripts to be reported as having failed, and every workshop session
  displayed a dialog warning that workshop content may not be setup correctly.
  The progress bar is now omitted when there are no pages to show, so the
  instructions render successfully.

* When static workshop instructions were enabled by setting
  ``session.applications.workshop.path`` in the ``Workshop`` definition, the
  workshop gateway ignored the value and always served the static HTML files
  from the ``public`` subdirectory of the workshop files. This only worked for
  the documented example value of ``public``, and any other relative or
  absolute path resulted in the wrong content, or no content, being displayed
  for the workshop instructions. The gateway now serves the static HTML files
  from the directory given by ``path``, with a relative path being interpreted
  relative to the directory holding the workshop files, normally
  ``/opt/workshop``. Workshops using the value ``public`` are unaffected.

* When workshop instructions rendered using the default ``educates`` Hugo
  theme were made narrow in the workshop dashboard, by dragging the divider
  between the instructions and the terminals, the buttons in the navigation
  bar at the bottom of the instructions were squashed, overlapped each other,
  or had their labels wrapped onto a second line. As the instructions become
  narrower, the navigation bar now shows the back button as an arrow only,
  shortens the ``Finish Workshop`` button to ``Finish``, hides the step
  progress indicator, and at the narrowest widths shows the continue button
  as an arrow only.

* When workshop instructions were rendered using the Hugo renderer with the
  default ``educates`` theme, the ``workshop-instructions.css``,
  ``workshop-instructions.js`` and ``workshop-instructions.html`` files of a
  custom theme configured for the training portal were not applied. The
  theme files are mounted into the workshop session from a secret, where each
  file is a symbolic link, and Hugo skips symbolic links when copying files
  into the generated instructions. The theme files are now copied, with the
  symbolic links resolved, before the instructions are generated, so the
  custom styles, scripts and additional page head content are applied.

* After Docker was restarted, for example by restarting Docker Desktop, the
  local image registry and the registry mirrors could come back with
  different addresses on the ``kind`` Docker network, as Docker handed out
  addresses in whatever order the containers started. The ``registry``
  service in the ``default`` namespace of the local Kubernetes cluster kept
  the old address of the local image registry, so access to
  ``registry.default.svc.cluster.local`` from inside the cluster, such as
  downloading workshop content published to the local image registry, could
  fail or reach a registry mirror instead. The local image registry and the
  registry mirrors are now given fixed addresses at the top of the subnet of
  the ``kind`` network, which Docker keeps across restarts, and the
  ``registry`` service is updated in place rather than being deleted and
  created again. An existing local image registry or registry mirror is moved
  to its fixed address, keeping its content, the next time
  ``educates local registry deploy`` or ``educates local mirror deploy`` is
  run for it. Docker Engine 29.0.0 to 29.0.3 refuse fixed addresses on the
  ``kind`` network, as do older versions until Docker is restarted for the
  first time after the network is created, in which case Docker picks the
  address as before and a warning is shown.

* When ``educates admin platform deploy`` was run with an
  ``EducatesGKEConfig``, ``EducatesEKSConfig``, ``EducatesInlineConfig`` or
  ``EducatesConfig`` configuration, it checked for a secret named
  ``educates-custom-ca`` in the ``educates-installer`` namespace once the
  ``EducatesClusterConfig`` resource was ready, and stopped with an error when
  the secret did not exist. Nothing creates this secret and these
  configurations do not use it, so a deploy could fail even though the
  cluster configuration was valid. The check has been removed, and the deploy
  now proceeds directly to installing the secrets manager. The operator still
  validates any CA secret named in the ``EducatesClusterConfig`` resource,
  and reports a missing or invalid secret in the status of that resource.

* ``educates admin platform render`` and ``educates admin platform deploy``
  gave the operator chart no image for an ``EducatesGKEConfig``,
  ``EducatesEKSConfig`` or ``EducatesInlineConfig`` configuration that left
  ``operator.image`` unset. The operator image then came from the chart
  embedded in the CLI, not from the CLI itself as the help of ``render``
  said and as it does for an ``EducatesLocalConfig`` configuration. A
  released CLI deployed the same operator image either way, but a CLI built
  from source deployed the default operator image of the chart in place of
  the one built with it. Both commands now default
  ``operator.image.repository`` and ``operator.image.tag`` from the image
  registry and version of the CLI for these kinds too, so the rendered chart
  values name the operator image. An ``EducatesConfig`` configuration is
  still used as declared.

* ``educates admin platform render`` wrote the operator chart values and the
  platform custom resources as one YAML stream with no document separator
  between them, so the chart values, such as ``logLevel``, parsed as fields
  of the ``EducatesClusterConfig`` resource, and the output had to be split
  by hand before ``helm install -f`` or ``kubectl apply -f`` could use it.
  The chart values are now a YAML document of their own. The new
  ``--values-file`` and ``--resources-file`` options write the chart values
  and the custom resources to files of their own in place of standard
  output, for ``helm install -f`` and ``kubectl apply -f``, and standard
  output keeps the part not written to a file, so either part can also be
  piped to its command, as it is when an option names the file ``-``. Helm
  reads every document of a values file, so the stream holding both parts is
  not a values file. The command refuses a file that is the configuration
  file it renders, or that both options name, and a file it cannot write
  leaves the other file as it was.

* Deleting an ``EducatesClusterConfig`` in ``Managed`` mode, which
  ``educates admin platform delete`` does, uninstalled the Helm releases named
  ``cert-manager``, ``contour``, ``external-dns`` and ``kyverno`` and deleted
  the namespaces of the same names, whatever the resource said about how each
  service was provided. A cert-manager, Contour, external-dns or Kyverno the
  administrator had installed under those names was removed along with
  Educates. Each cleanup now runs only when Educates installed that service:
  cert-manager, whose cleanup also deletes the wildcard ``Certificate`` and the
  ``ClusterIssuer``, with the ``BundledCertManager`` certificates provider;
  Contour with the ``BundledContour`` ingress controller provider;
  external-dns with the ``BundledExternalDNS`` DNS provider; and Kyverno with
  the ``Bundled`` Kyverno provider and at least one policy engine set to
  ``Kyverno``.

* In ``Managed`` mode, the ``ValidationSucceeded`` condition of the
  ``EducatesClusterConfig`` stayed ``False`` after a validation failure, such
  as a missing CA secret, had been corrected, even once the resource became
  ready. It now returns to ``True`` once the spec and the secrets it
  references pass validation.

* In ``Managed`` mode, ``spec.imageRegistry.prefix`` of the
  ``EducatesClusterConfig`` moved the images of the cluster services but not
  those of the Educates runtime components, which take the prefix from
  ``status.imageRegistry``, a field the operator published only in ``Inline``
  mode. The secrets manager, lookup service, session manager and node CA
  injector, and the training portals and workshop sessions the session
  manager creates, kept pulling from ``ghcr.io``. ``Managed`` mode now
  publishes the field too. In both modes, a prefix with a path also replaced
  the ``educates`` namespace of the Educates images rather than keeping it:
  with ``registry.internal/educates`` the session manager was pulled from
  ``registry.internal/educates/educates-session-manager``, while a mirror of
  the release image list holds it at
  ``registry.internal/educates/educates/educates-session-manager``. Every
  Educates image now keeps its upstream repository path under the prefix, as
  the cluster-service images do, and the ``$(image_repository)`` data
  variable of workshop definitions resolves by default to
  ``<prefix>/educates``. In ``Inline`` mode, a mirror laid out for the old
  behavior, with the images at ``<prefix>/educates-<name>``, is still
  reached when the prefix ends in ``/educates``, by removing that last
  segment from the prefix. Any other such mirror needs the images copied
  into the layout the air-gapped installation guide describes.

* The image pull secrets named in ``spec.imageRegistry.pullSecrets`` of the
  ``EducatesClusterConfig`` in ``Managed`` mode, and in
  ``spec.inline.imageRegistry.pullSecrets`` in ``Inline`` mode, reached no
  pod the operator installs. A pod can use a pull secret only from its own
  namespace, and the secrets stayed in the operator namespace, so against a
  mirror that requires authentication the cluster services and the Educates
  runtime components could not pull their images unless the nodes held
  credentials for the mirror. The operator now copies each secret, under the
  same name, into the ``educates`` namespace in both modes and, in
  ``Managed`` mode, into the namespace of each cluster service it installs,
  whose chart it now gives the secrets for all of its pods, Helm hooks
  included. The copies follow their source secrets, are deleted when a name
  is dropped from the list, and are removed with the
  ``EducatesClusterConfig``. The session manager's rules that pass the
  secrets on to training portal and workshop environment namespaces now have
  them to pass on, and cover workshop session namespaces as well, adding the
  secrets to every service account there. Since a pod takes its service
  account's pull secrets only when it is created, the session manager also
  names them itself on every service account it creates, and on the
  ``default`` service account of every namespace it creates, before anything
  runs there, so that a pod created together with its service account, such
  as a session's vcluster, cannot start without them. A pod that names pull
  secrets of its own takes none of its service account's, so a workshop
  session pod that names the pull secrets of its packages also names the
  installation's. Workshop users can read the secrets in their session
  namespaces, so setting ``spec.imagePullSecretPropagation.sessionNamespaces``
  of the ``SessionManager`` to ``false`` keeps them out of those namespaces,
  except the namespace of a session's vcluster, which the session user
  cannot reach. A listed secret must exist in the operator namespace and have
  the type ``kubernetes.io/dockerconfigjson``; until it does, the
  ``EducatesClusterConfig`` reports ``Ready`` as ``False`` with a message
  naming it. Since the copies go with the
  ``EducatesClusterConfig``, deleting it in ``Inline`` mode now waits while
  any platform resource exists, as it already did in ``Managed`` mode,
  reporting ``Ready`` as ``False`` with the reason ``PlatformCRsPresent``.

* With an image registry prefix, the images a session's vcluster picks
  itself, which the session manager's image inventory does not pin, were
  still pulled from their upstream registries: the CoreDNS of the virtual
  cluster, such as ``docker.io/coredns/coredns:1.14.2``, and the init
  container that rewrites the hosts of stateful set pods,
  ``mirror.gcr.io/library/alpine:3.20``. The session manager now makes the
  prefix vcluster's default image registry, so they are pulled from their
  upstream repository path under it, such as
  ``<prefix>/coredns/coredns:1.14.2``, and the release image list includes
  them.

* When the values the operator computes for a Helm release it manages
  became empty, the release kept its previous values, because Helm reuses
  them on an upgrade given none. Removing ``spec.imageRegistry.prefix`` in
  ``Managed`` mode therefore left Kyverno pulling from the removed prefix,
  and the operator upgraded the Kyverno release on every reconcile, adding a
  revision each time. An upgrade now always replaces the release's values
  with the ones the operator computes.

* Helm releases the operator installed or upgraded at the same time could
  fail with an error naming a resource under the wrong API group, such as
  ``customresourcedefinitions.rbac.authorization.k8s.io ... is forbidden``,
  which left the release failed and its custom resource ``Degraded`` with
  the reason ``ReleaseFailed``. This could happen whenever several releases
  changed together, such as a change to the ``EducatesClusterConfig`` and to
  a platform resource made at once. The Helm clients the operator creates
  shared one Kubernetes client configuration, which Helm modifies for each
  resource kind it handles; each Helm operation now works on a copy of its
  own. A release already left failed this way is retried once its values or
  chart version change.

* When the workshop image already had a ``workshop`` directory in the home
  directory, workshop content downloaded using ``spec.workshop.files`` was
  copied into the home directory rather than into ``/opt/workshop``, but only
  the ``setup.d`` scripts under ``/opt/workshop`` were made executable after
  the download. A script under ``$HOME/workshop/setup.d`` which lost its
  execute permission when ``vendir`` unpacked an archive was skipped without
  any message. Scripts under ``$HOME/workshop/setup.d`` are now made
  executable as well.

* For about a minute after starting, the training portal, session manager
  and tunnel manager each logged nine ``ERROR`` messages for
  failed requests to list ``customresourcedefinitions.apiextensions.k8s.io``,
  followed by the warning ``Not enough permissions to watch for resources``.
  The kopf operator framework they run on watches custom resource
  definitions to notice ones created or changed while it runs, and their
  service accounts are not permitted to read them, so kopf fell back to
  serving the custom resources it found at startup.
  They now tell kopf to work that way from the start, so it no longer makes
  the requests or logs the errors and the warning, and what they serve is
  unchanged. An upgrade of Educates restarts them, which picks up any changed
  Educates custom resource definitions. The ``educates:remote-access``
  cluster role no longer has a rule for ``customresourcedefinitions`` in the
  core API group, which granted nothing, since custom resource definitions
  belong to the ``apiextensions.k8s.io`` API group.

* ``LookupService.status.url`` always gave the lookup service's URL with
  ``https``, also on an installation whose ingress is served over plain HTTP,
  where that URL could not be reached. It now takes the scheme of the
  installation's ingress, as ``EducatesClusterConfig.status.ingress.protocol``
  publishes it, so it is ``http`` on a plain HTTP installation.

* With ``spec.remoteAccess.mode`` set to ``Disabled`` on the
  ``SessionManager`` resource, the lookup service pod could not start. It
  mounted the secret ``remote-access-token``, the token of the
  ``remote-access`` service account, which exists only while remote access is
  installed, and Kubernetes does not start a pod while a secret it mounts is
  missing. The secret is now mounted as optional, so the pod starts without
  it. The lookup service uses that token only to monitor the cluster it runs
  on, so without remote access a ``ClusterConfig`` for the local cluster, one
  without ``spec.credentials``, is not connected and the local cluster's
  training portals are not offered, while remote clusters are monitored as
  before.

* With the same workshop offered by training portals on several clusters,
  the lookup service placed every new session on one of them: with equal
  capacity on the cluster configured first, and with unequal capacity on the
  larger one, even once the other had more room left. It counted as taken
  only the sessions in use, while a session requested through its REST API
  awaits activation by its user until it is in use, so the counts it ordered
  candidates by did not move as sessions were requested, and candidates
  which ranked equally were always tried in the order the clusters were
  configured. It now counts as taken the sessions awaiting activation, in
  use or stopping, as well as the session requests it has sent whose
  sessions it has not yet seen, and orders candidates which rank equally at
  random for each request. A request which a training portal did not answer
  in time counts for up to a minute too, since the training portal may have
  created its session all the same. New sessions therefore alternate between clusters
  of equal capacity, and with unequal capacity the cluster with more room
  takes new sessions until both have the same room left. The ``allocated``
  counts the admin endpoints of the REST API give for training portals and
  workshop environments include sessions awaiting activation and stopping
  too.

* Deleting a ``ClusterConfig`` could leave the lookup service placing
  sessions on that cluster until the lookup service restarted, and a change
  to the secret holding a cluster's kubeconfig, as when the credentials of
  the cluster are rotated, was never picked up. The lookup service now stops
  placing sessions on a cluster as soon as its ``ClusterConfig`` is deleted,
  and connects to a cluster again whenever its ``ClusterConfig`` or
  kubeconfig secret changes.

* A cluster which stopped answering after the lookup service had connected
  to it, as when the cluster was decommissioned or the token of its
  kubeconfig was revoked, kept its training portals in the lookup service,
  which went on placing sessions on them by the counts it had last seen. The
  lookup service now checks every 10 seconds that each cluster still answers
  and still lets it list training portals. A cluster which has failed every
  check for about 30 seconds contributes no training portals, and gets no
  session, until the lookup service has listed its resources again, and the
  lookup service logs why. A cluster which stays down is logged at ``error``
  level when it goes down and once every 10 minutes after that, and at
  ``info`` level when it is back. The attempts in between are logged at
  ``debug`` level.

* ``educates admin lookup kubeconfig`` wrote the API server address of the
  kube context it read the token through, which for a local cluster is a
  port on the loopback address of the host that a lookup service on another
  local cluster cannot reach, so the kubeconfig did not work until that
  address was edited. For a local cluster it now writes port 6443 of the
  router address, such as ``https://10.10.10.1:6443``, with the name of the
  cluster's control plane container as ``tls-server-name``,
  ``educates-control-plane`` for the default local cluster and
  ``educates-<name>-control-plane`` for a named one, which the host and the
  pods of every local cluster reach through the router. When the router
  does not serve the cluster, it writes the cluster's control plane
  container on Docker's ``kind`` network, such as
  ``https://educates-control-plane:6443``, which only the pods of the other
  local clusters reach, and says so. The new ``--server`` option names
  the address for any cluster, as when a lookup service reaches its API
  server at an address other than the kube context's. The command also read
  the ``remote-access-token`` secret from the ``educates`` namespace only.
  The new ``--namespace`` option names another, for the runtime chart
  installed without the operator, and a missing secret now gives an error
  saying that remote access is not installed and how to install it. The
  file ``--output`` writes is now readable by its owner only, since the
  kubeconfig holds the token.

* ``educates admin lookup kubeconfig`` left out the ``tls-server-name`` of
  the kube context it read the token through, so a kubeconfig for an API
  server whose certificate does not name the address of the kube context,
  as behind a gateway that routes several clusters by server name, failed
  TLS verification. When the kubeconfig names the kube context's own
  server, without ``--server``, it now gives the kube context's
  ``tls-server-name``, and the new ``--tls-server-name`` option names it for
  any server. The new
  ``--proxy-url`` option names an ``http``, ``https`` or ``socks5`` proxy
  the lookup service reaches the API server through. The proxy of the kube
  context is never copied, since a lookup service seldom reaches it, and
  the command says so when it leaves one out.

* A workshop environment with a capacity of 0 no longer receives sessions.
  The lookup service treated a capacity of 0 as no limit, so it sent session
  requests to such a workshop environment, and preferred it to one which was
  full.

* A session request for a user who already had a session of the workshop,
  named by ``clientUserId`` or by ``spec.user`` of the client's
  ``ClientConfig``, got that session back from whichever training portal
  held it, on any cluster and in any state. Two tenants whose clients used
  the same user identifier could therefore reach each other's sessions, also
  on training portals outside their reach, and a user could be handed a
  session which was already stopping. The lookup service now looks for the
  user's session only on the training portals the requesting tenant can
  reach, and only among sessions awaiting activation or in use.

* A session request could take up to five minutes and then fail with HTTP
  500 when a training portal did not answer, since a timeout, or any error
  other than a refused connection, while logging in to a training portal
  ended the request instead of moving on to the next candidate. Every call
  to a training portal now times out after 10 seconds, and a training portal
  which refuses the request, answers with an error, cannot be reached or
  times out is passed over for the next candidate. A training portal which
  cannot be reached or times out is not contacted again for the same
  request, and a session request is answered within 12 seconds, however
  many training portals it contacts. The request fails, with HTTP 503 and
  the message ``Workshop not available``, once no candidate gave a session
  or its 12 seconds ran out, and the lookup service logs why each candidate
  failed, naming the cluster, training portal and workshop environment, and
  when a request ran out of time. The lookup service also closes a
  connection whose request takes more than 10 seconds to arrive, and one
  left idle for two minutes, so a client which stops sending cannot hold a
  connection open.

* A session request without ``clientIndexUrl`` was sent to every candidate
  training portal, each of which refused it, and then failed with HTTP 503
  and the message ``Workshop not available``. It now fails at once with HTTP
  400 and the message ``Missing clientIndexUrl``, before any training portal
  is contacted. A request to log in, or to request a session, whose body was
  malformed JSON, or JSON other than an object, failed with HTTP 500. It now
  fails with HTTP 400, as the documentation said.

* A ``ClusterConfig`` whose ``spec.credentials.kubeconfig.context`` named a
  context the kubeconfig did not hold silently connected to the cluster of
  another context. Such a ``ClusterConfig`` is now refused: the cluster is
  not connected, and the lookup service logs the reason. A kubeconfig was
  also refused when any of its users authenticated with an exec plugin or a
  client certificate, even when the selected context used a token, so a
  kubeconfig holding other contexts could not be used. Only the selected
  context is now checked: its user must authenticate with a token, and its
  cluster must give its CA certificate data. A kubeconfig which passes those
  checks and still cannot be used, such as one whose CA certificate data is
  not a certificate, is refused the same way. A label without a value on a
  ``ClusterConfig`` or a ``TrainingPortal`` broke matching tenants against
  that cluster or training portal, so a request which needed it failed with
  HTTP 500. Such a label now matches as a label whose value is the empty
  string.

* The lookup service ignored the ``tls-server-name`` of the cluster in a
  ``ClusterConfig``'s kubeconfig, and verified the certificate of the API
  server against the host of ``server`` instead. A kubeconfig which reaches
  the API server at an address its certificate does not name, as through a
  gateway that routes several clusters by server name, therefore failed TLS
  verification, and nothing said the field was ignored. The lookup service
  now sends ``tls-server-name`` as the TLS server name and verifies the
  certificate against it, as ``kubectl`` does, and the kubeconfig the REST
  API gives an admin for the cluster keeps it. A ``tls-server-name`` which
  is not a string is refused: the cluster is not connected, and the lookup
  service logs the reason.

* The lookup service ignored the ``proxy-url`` of the cluster in a
  ``ClusterConfig``'s kubeconfig, and connected to the API server directly,
  or through the proxy its environment named, so a cluster reached only
  through a proxy could not be connected, and nothing said the field was
  ignored. The lookup service now sends its requests to the API server
  through the ``proxy-url``, as ``kubectl`` does, and the kubeconfig the
  REST API gives an admin for the cluster keeps it. A ``proxy-url`` which is
  not an ``http``, ``https`` or ``socks5`` URL with a host is refused: the
  cluster is not connected, and the lookup service logs the reason.

* Updating a ``ClientConfig``, for example to change its roles or tenants,
  made the tokens which its client had revoked by logging out valid again.
  An update which keeps the password now leaves revoked tokens revoked, and
  one which changes the password revokes every token of the client.

* The ``spec.logLevel`` of the ``LookupService`` resource never reached the
  lookup service, which always logged at its default level. The operator now
  passes it to the lookup service, so setting it to ``debug`` makes the
  lookup service log more detail, such as a line for every REST API request.

* The Kubernetes console of a workshop session failed to start, and could
  not be opened, when the session's role did not allow reading, creating and
  updating secrets in the session namespace, as with
  ``session.namespaces.role`` set to ``view``, or a ``custom`` role which
  does not grant them. The console keeps a CSRF key and an encryption key in
  secrets in the session namespace, and wrote them itself as it started.
  These secrets are now created with their keys when the workshop session is
  created, and the session's service account can always get them, and the
  console's settings, by name. The console only reads them, so it now works
  under any role, without workshop users being able to create or update
  secrets.

* A login shell started with ``kubectl exec`` in a workshop session container
  printed an error and the usage message of ``ps`` on standard error. The
  shell profile checks whether the shell was started by ``sshd`` by looking
  up its parent process, and a process started by ``kubectl exec`` has no
  parent process in the container. The profile now skips that check when
  there is no parent process, so nothing is printed.

* A key removed from a source secret never left its copies, and every copy of
  it was then updated every minute, without end. The same held for a label
  dropped from ``targetSecret.labels`` of a rule, and for a label someone else
  added to a copy. The data of a copy now always equals what its rule selects
  from the source secret, so a key which the source secret drops, or which
  someone else adds to a copy, is removed. A label which the source secret or
  ``targetSecret.labels`` drops is removed from the copies, labels and
  annotations which other tools add to a copy are left alone, and a copy is
  written only when what it should hold changes. This fixes
  [#50](https://github.com/educates/educates-training-platform/issues/50).

* A copy was created with only the labels of the ``targetSecret.labels`` of
  its rule, and got the labels of its source secret when it was first updated,
  while the documentation said the labels of a source secret were never
  copied. A copy now carries the labels of its source secret together with
  ``targetSecret.labels`` from the moment it is created, the value from
  ``targetSecret.labels`` winning where both give a label, and the
  documentation says so.

* When a source secret was replaced by one of another ``type``, its copies
  were never updated again, since Kubernetes does not let the type of a secret
  change, and updating them failed on every pass. The copies are now deleted
  and created again with the new type. A copy which someone else has marked
  ``immutable: true`` is never deleted, and is reported as a failure for its
  namespace instead, with a ``CopyNotUpdated`` Warning Event for each change
  of its source secret it cannot follow.

* Any unexpected error from the Kubernetes API, such as a copy which could not
  be updated, or a conflict when two updates of the same copy raced, stopped
  the rest of a pass over the namespaces of a rule, so the namespaces which
  sorted after a failing one got no updates for as long as it failed. A copier
  failure on a secret change also kept that change from reaching the
  ``SecretInjector`` rules. A failure in one namespace, or on one service
  account, now never stops the others: it is reported in the status of the
  resource and retried with an increasing delay, at most 5 minutes apart. A
  write which conflicts with another is retried shortly, and is not reported
  as a failure. This fixes
  [#392](https://github.com/educates/educates-training-platform/issues/392),
  and what
  [#323](https://github.com/educates/educates-training-platform/issues/323)
  left open: one namespace which fails no longer holds up the others.

* A copy kept after its ``SecretCopier`` was deleted, under the ``Retain``
  reclaim policy, blocked every other ``SecretCopier`` from managing it,
  without end, and so did a copy whose ``SecretCopier`` no longer copied to
  it, such as one in a namespace its rule no longer selected. A copy whose
  ``SecretCopier`` or ``SecretExporter`` no longer exists, or none of whose
  rules targets the copy any more, is now taken over within seconds by a rule
  which targets it, and updated from the source secret of that rule.

* Two rules which copied the same source secret under the same name into a
  namespace, as the copiers of the session manager, lookup service and node CA
  injector charts do with the ingress secrets in the ``educates`` namespace,
  had all but the first warn every minute. They now agree: the resource whose
  rule created the copy keeps it, the other rules count it as in sync, and
  nothing is logged. When the resource which created the copy is deleted, or
  none of its rules targets the copy any more, another rule recreates or takes
  over the copy within seconds.

* The secrets manager put a finalizer on every ``SecretCopier``,
  ``SecretExporter`` and ``SecretInjector``, so deleting one waited, without
  end, whenever the secrets manager was not running, and after the secrets
  manager was uninstalled a namespace holding a ``SecretExporter`` stayed
  ``Terminating``. The secrets manager now adds no finalizer to any of the
  four resources, and copies are removed only through their owner references,
  which Kubernetes acts on by itself. This fixes
  [#208](https://github.com/educates/educates-training-platform/issues/208)
  and
  [#291](https://github.com/educates/educates-training-platform/issues/291).

* A watch of the Kubernetes API which stopped delivering events could go
  unnoticed, leaving the secrets manager no longer reacting to the changes it
  watched, and its liveness probe did not check its watches. Its watches now
  come from the Kubernetes client's informers, which start a watch again
  whenever it ends or fails, and each resource is checked again 5 minutes
  after its last check, which repairs a change that was missed. This fixes
  [#202](https://github.com/educates/educates-training-platform/issues/202).

* A ``SecretInjector`` added every secret but one of type
  ``kubernetes.io/dockerconfigjson`` to the ``secrets`` of a service account,
  a ``kubernetes.io/dockercfg`` secret included, so a secret of the legacy
  image pull secret type did not serve image pulls. It could add a name a
  second time, when the entry already there carried more fields than its name,
  and a namespace relabelled so that a rule selected it was injected only on
  the next pass, up to a minute later. A ``kubernetes.io/dockercfg`` secret
  now goes into ``imagePullSecrets``. Entries are compared by name, so a name
  is never added twice, a service account is updated at most once for each
  change, with every name it lacks, and a namespace, service account or secret
  which is created, or relabelled so that a rule selects it, is injected
  within seconds. The injector still never removes a name.

* An explicit empty ``matchNames`` in ``targetNamespaces.nameSelector``
  targeted every namespace, ``kube-system`` included, while a rule without one
  excluded the namespaces whose names start with ``kube-``. An empty list now
  excludes them too. A ``SecretExporter`` rule which selected its target
  namespaces only with an ``ownerSelector``, as the documentation showed, was
  rejected when the ``SecretExporter`` was created, and is now accepted.

* Changing the ``reclaimPolicy`` of a ``SecretCopier`` rule had no effect on
  the copies it had already made. The owner reference which has Kubernetes
  delete a copy with its ``SecretCopier`` is now added to the existing copies
  of the rule, or removed from them, when the policy changes.

* A source secret in a namespace which was being deleted went on being copied,
  so the teardown of a namespace raced against copies being made from it. Such
  a source secret is no longer copied, and no copy is created or updated from
  it.

* The documentation of the ``SecretCopier`` resource said that
  ``reclaimPolicy`` defaults to ``Retain``, while it defaults to ``Delete``,
  so the copies of a rule which sets no policy are deleted with their
  ``SecretCopier``. The documentation of the ``SecretExporter`` and
  ``SecretImporter`` resources named the UID of the ``SecretImporter`` as the
  shared secret to use when a ``SecretExporter`` rule gives none, while it is
  the UID of the ``SecretExporter``. Examples gave the entry excluding the
  Kubernetes reserved namespaces unquoted, as ``- !kube-*``, which YAML reads
  as a tag rather than a name, and an example of a ``SecretCopier`` lacked a
  colon. The documentation of the four resources has been corrected.

* ``operator.logLevel`` in a CLI configuration was written into the values of
  the ``educates-installer`` chart, which had no such value, so the operator
  always logged at ``debug``, whatever the configuration said, while the
  platform components took the level from their resources. The chart now has
  a ``logLevel`` value, ``info`` by default, which the operator takes as its
  new ``--log-level`` option, so ``operator.logLevel`` sets the log level of
  the operator as well as of the components. As with the components, ``warn``
  logs only errors.

* ``clusterAdmin`` in a CLI configuration of any kind was accepted, shown by
  ``educates local config view`` and documented, but no translation wrote it
  anywhere, since the ``SessionManager`` resource had no field for it, so the
  session manager was never bound to the ``cluster-admin`` ClusterRole. The
  ``SessionManager`` resource now has ``spec.clusterAdmin``, which binds the
  session manager's service account to ``cluster-admin`` when ``true``, and
  every configuration kind sets it from ``clusterAdmin``. The schemas
  described ``clusterAdmin`` as granting workshop sessions cluster-admin
  access, and now say what it does.

* ``secretPropagation.imagePullSecretNames`` in a CLI configuration of any kind
  was accepted and documented as making image pull secrets available to
  workshop sessions, but nothing read it, and a local cluster had no way to
  pull from a registry that needs credentials, as version 3 laptops could
  through ``clusterSecrets.pullSecretRefs``. Every configuration kind now takes
  ``imageRegistry.pullSecrets``, as ``EducatesInlineConfig`` already did, and
  names its secrets both in the operator chart's ``imagePullSecrets``, so the
  operator pod pulls its own image with them, and in the
  ``EducatesClusterConfig``, so everything the operator installs and every
  workshop does. In an ``EducatesLocalConfig`` they are secrets of the local
  secrets cache, cached with ``educates local secrets add docker-registry``,
  which a deploy copies into the operator namespace, and a name that is not a
  cached registry credential fails the deploy, the render and
  ``educates local secrets sync`` before anything reaches the cluster. In the
  other kinds they are secrets you create in the operator namespace, which
  ``educates admin platform deploy`` checks for before it installs anything,
  ``--diff`` reports, and ``educates admin platform render`` names in a
  comment.
