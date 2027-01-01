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
  certificate from a custom CA, or from an ACME provider such as Let's Encrypt
  or ZeroSSL, using DNS01 challenges through Amazon Route53 or Google Cloud DNS.
  For more details see [Certificate providers](certificate-providers).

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

* It is now possible to set the credentials of a training portal from secrets,
  by naming them in `spec.portal.credentialSecrets.admin` and
  `spec.portal.credentialSecrets.robot` of its `TrainingPortal` resource. Their
  values are copied when the training portal is created, so later changes to the
  secrets do not reach it. For more details see [Overriding portal
  credentials](overriding-portal-credentials).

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

* Added the title of the workshop to the bar at the top of the workshop
  instructions, right of the home button. Once the heading of a page scrolls
  out of sight, the bar also shows the title of the page. For more details see
  [Titles in the bar of the
  instructions](titles-in-the-bar-of-the-instructions).

* Added a button at the start of the workshop dashboard tabs for collapsing the
  panel holding the workshop instructions out of the way, and for expanding it
  again. For more details see [Workshop instructions
  layout](workshop-instructions-layout).

* Added a copy icon to the banner of each clickable action executing a command
  in a terminal, which copies the command without executing it. The icon of a
  clickable action which responds to a click is now a button, whose tooltip
  says what a click does and whether the action has run. For more details see
  [Icons of clickable actions](icons-of-clickable-actions).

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

* It is now possible for a theme to set the colours and font size of the
  terminals of a workshop session, with `--educates-terminal-*` custom
  properties in its `workshop-dashboard.css`. A theme which sets none keeps
  terminals white text on black in light mode, and has Educates' slate blue
  terminals in dark mode if it offers one. For more details see [Terminal
  colours and font size](terminal-colours-and-font-size).

* It is now possible for a theme to offer light, dark and system modes, by
  declaring `--educates-color-modes: light dark` in its `workshop-dashboard.css`
  and `workshop-instructions.css`, and in its `training-portal.css` for the
  pages of the training portal. The workshop user chooses a mode from a menu in
  the bar of the workshop dashboard or of the training portal, and the choice
  holds in both and in their later workshop sessions. A token the theme sets on
  `:root` alone, a terminal colour included, holds in dark mode too, unless the
  theme gives a dark value under `[data-bs-theme="dark"]`. For more details see
  [Light and dark modes](workshop-theme-color-modes).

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

* Added the `WORKSHOP_ALIAS` environment variable and the `workshop_alias` data
  variable to workshop sessions. They give the alias a training portal offers
  the workshop under, or the name of the `Workshop` resource when it has none.
  For more details see [Interpolation of data
  variables](interpolation-of-data-variables).

* It is now possible to restyle the training portal, the workshop dashboard
  and the workshop instructions by setting theme tokens, such as
  `--educates-color-accent`, in the `training-portal.css`,
  `workshop-dashboard.css` and `workshop-instructions.css` files of a theme. A
  theme which styles the classes of the pages still applies. For more details
  see [Styling with theme tokens](workshop-theme-tokens).

* It is now possible for a theme to replace the Educates icon in the tab of the
  web browser, with a `favicon.ico`, `favicon.png` or `favicon.svg` file. A
  theme which links an icon of its own from its HTML files should name it so and
  drop the link, as a web browser could show either icon. For more details see
  [Setting the icon of the browser tab](workshop-theme-browser-tab-icon).

* Added the theme tuner, a tool which drafts a theme from a company's web site,
  checks a theme for mistakes and edits its theme tokens on the pages of
  Educates, in light and dark mode. It runs from a clone of the Educates
  repository. For more details see [Using the theme
  tuner](workshop-theme-tuner).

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
  profiles and the workshop security rules, are now `ValidatingPolicy`
  resources in place of `ClusterPolicy` resources, and one set of the workshop
  security rules serves every workshop environment. A workshop relying on the
  builtin rules needs no change, and a Kyverno you install yourself needs to
  be version 1.19.1 or later. For more details see [Installing the cluster
  services](installing-the-cluster-services).

* When Kyverno is the workshop policy engine, a workshop definition can no
  longer grant the `cluster-admin` cluster role, through its objects or
  `session.namespaces.role`, nor define a role with `*` in both the resources
  and the verbs of a rule. A workshop which needs to must list
  `restrict-binding-clusteradmin` or `restrict-wildcard-roles` in
  `session.namespaces.security.rules.exclude`, which Educates 3.x already
  accepts. For more details see [Relaxing the workshop security
  rules](relaxing-the-workshop-security-rules).

* When creating a resource listed in the `environment.objects`,
  `session.objects` or `request.objects` of a workshop definition fails, the
  status message of the `WorkshopEnvironment`, `WorkshopSession` or
  `WorkshopAllocation` resource now gives the reason Kubernetes gave, such as
  the workshop security rule which refused it.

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
  new one, run `educates local resolver delete` and then
  `educates local resolver deploy`. For more details see [Local DNS
  resolver](local-dns-resolver).

* The table of contents of the workshop instructions is now a panel which slides
  up from the navigation bar at the bottom of the instructions, in place of a
  pop-up dialog. A `workshop-instructions.css` file which styled it through the
  Bootstrap modal classes needs updating, as the panel keeps only the
  `table-of-contents` element ID and the `modules`, `page` and `toc-step`
  classes, and takes its highlight from the `--educates-color-accent` theme
  token, or else from `--bs-primary-rgb`.

* The workshop instructions now take the light colours of Bootstrap, which the
  theme tokens default to. Their text and code are darker, and the headers of
  clickable actions and the notes take the blues of Bootstrap. Code
  highlighted for its language takes the text colour of its highlighting
  style. Their page and admonitions have rounded corners. A theme can set a
  theme token to give an element another colour. For more details see [Styling
  with theme tokens](workshop-theme-tokens).

* Updated Bootstrap version to 5.3.8 in the training portal.

* Updated Bootstrap version to 5.3.8 in the workshop dashboard.

* The tooltips of the buttons in the bar of the workshop dashboard now also
  show when the `Tab` key brings keyboard focus to a button, as do those of
  the icons of clickable actions and of the menu choosing light or dark mode.
  Moving focus on, or pressing `Escape`, hides them. For more details see
  [Icons of clickable actions](icons-of-clickable-actions).

* The pages of the training portal now take their light colours from the
  theme tokens. Their bar is now the blue of the header in place of dark grey,
  the catalogue shows light grey cards on white in place of white cards on a
  light grey band, corners are rounder, the borders of cards and fields are
  lighter and alerts take the colours of Bootstrap 5.3. For more details see
  [Styling with theme tokens](workshop-theme-tokens).

* The bar at the top of the pages of the training portal now stays in place
  as a page scrolls, and the content of each page has space above and below
  it. A theme which sets the position of the bar, or the padding of the
  `jumbotron` element holding the content, keeps its own.

* The file field of the `files:upload-file` and `files:upload-files`
  clickable actions in the workshop instructions now has the look of the
  other fields of a form, with a button to choose the file.

* When the workshop user goes in or out of full screen in the workshop
  dashboard, the colours of the terminals now stay as they are, so colours
  which a program in a terminal sets survive it. A Shift click on the full
  screen button no longer gives the terminals light colours, which a theme now
  gives with its terminal tokens. For more details see [Terminal colours and
  font size](terminal-colours-and-font-size).

* The terminals of the workshop dashboard now darken or lighten text which has
  less than 4.5 to 1 contrast against the background of its cell, until it has
  4.5 to 1. Text a program draws on a coloured background, as `ls` does for a
  directory which other users can write to, now stays readable. For more
  details see [Terminal colours and font size](terminal-colours-and-font-size).

* Educates' default theme, which a training portal uses when neither it nor
  the install selects a theme, now offers light, dark and system modes, on the
  pages of the training portal and in the workshop dashboard. Its terminals are
  now dark text on ivory in light mode, which System gives a workshop user
  whose operating system is set to light, and slate blue in dark mode. For more
  details see [Educates' default theme](educates-default-theme).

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

* The workshop dashboard menu item which opens the instructions in a separate
  window is now named "Open Instructions", and the tab which holds them in the
  `tab` layout is now named "Instructions". Clickable actions accept either
  `Instructions` or `Workshop` for the tab, but instructions which name the old
  labels need updating. For more details see [Workshop instructions
  layout](workshop-instructions-layout).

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

* When a local configuration sets a custom ingress domain,
  `educates local cluster create` now stops before creating anything unless a
  root CA or a wildcard certificate for the domain is cached, and prints the
  commands that cache one. To serve the domain over plain HTTP instead, set
  `ingress.insecure` to `true`. For more details see [Custom ingress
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
  (Settings->Advanced) turned on, since Docker Desktop otherwise serves ports
  below 1024 on loopback addresses only. `educates local cluster create`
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

* The clickable actions of the workshop instructions are now elements with
  `clickable-action` classes, in place of the `magic-code-block` classes and
  `data-action-name` attributes they had before. A theme whose
  `workshop-instructions.css` or `workshop-instructions.js` file relies on the
  old markup needs updating to the new classes. For more details see [Styling
  the classes of the pages](styling-the-classes-of-the-pages).

* The buttons for moving between the pages of the workshop instructions, Back,
  Continue and the table of contents, are now in a bar at the bottom of each
  page, and the bar at the top keeps the home button, the titles and the print
  button of the last page. A theme written for version 3 which darkens the
  pages with rules of its own leaves the new bar white until it sets the theme
  tokens the bar follows. For more details see [Navigation in the bottom
  bar](migrating-theme-navigation).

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

* Updated Helm version to 4.3.3. Helm 4 is a new major release which introduces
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

* Updated Zot version to 2.1.24 for the shared OCI image cache of workshop
  environments. Images with Docker media types are now cached unchanged, with
  their upstream digests, rather than converted to OCI images, and the
  `preserveDigest` setting of a synchronization rule is ignored. For more
  details see [Shared OCI image cache](shared-oci-image-cache).

* Updated the version of the CNCF Distribution registry, deployed for the image
  registry of a workshop session and for the image mirror of a workshop
  environment, to 3.1.4. Workshop definitions need no change, but note that the
  registry no longer serves images in the legacy Docker schema 1 format. For
  more details see [Enabling session image
  registry](enabling-session-image-registry).

* Updated the versions of `kubectl` in the workshop base image, which now cover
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
  directory of a workshop session is never empty, a workshop which runs
  `gradle init` there needs to pass it the `--overwrite` option, or to create
  the project in a new empty directory.

* Updated Miniconda version to 26.7.1-1 in the `conda-environment` workshop base
  image, whose default conda environment is now based on Python 3.14 rather than
  3.13, with `notebook` 7.6.3 and `jupyterlab` 4.6.4. A workshop which installs
  further conda or pip packages into it should check that they support Python
  3.14.

* Updated vcluster version to 0.37.8 for the `vcluster` workshop application.
  Virtual clusters now default to Kubernetes 1.36, and the versions which can be
  selected are 1.34 to 1.36, so a workshop which sets `version` to 1.31, 1.32 or
  1.33 needs to select a supported version. When using a 4.0.0 alpha release, an
  `imagePrePuller.images` entry naming `loftsh-kubernetes-v1.33` should be
  removed, as the image inventory no longer holds it and the session manager
  would fail to install. For more details see [Provisioning a virtual
  cluster](provisioning-a-virtual-cluster).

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
  name the session namespace instead, as
  `kubectl get namespace $SESSION_NAMESPACE` does. For more details see
  [Overriding default RBAC rules](overriding-default-rbac-rules).

* Each training portal now gets admin and robot credentials of its own, in place
  of the ones every training portal shared, and keeps them in secrets in its
  namespace rather than in its status. To get the admin password, which
  `kubectl get trainingportals` no longer shows, run
  `educates cluster portal password --admin`, and change a script which read the
  credentials from the status to read the secrets. The version 3
  `trainingPortal.credentials` and `trainingPortal.clients` settings no longer
  exist. For more details see [Overriding portal
  credentials](overriding-portal-credentials).

* `kubectl get workshopsessions` no longer shows the `Username` and `Password`
  columns, which showed the login username and password of a workshop session
  created by hand with `session.username` and `session.password` to anyone
  permitted to read `WorkshopSession` resources. Those fields still set the
  workshop session's login credentials.

* The `educates` CLI now reads the credentials of a training portal from its
  secrets rather than its status, so commands which use them, such as
  `educates cluster portal password --admin`, `educates cluster session status`
  and `educates cluster workshop request`, need `get` access on secrets in the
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

* The local image registry and the local registry mirrors now run the
  `educates-docker-registry` image of the same version as the command line
  tool, in place of `registry:3` from Docker Hub, which carries vulnerabilities
  this image fixes. A registry or mirror created earlier keeps its old image
  until you delete it and deploy it again, which empties it. For more details
  see [Local image registry](local-image-registry).

* When a remote registry other than Docker Hub serves its tokens from another
  host, such as `registry.gitlab.com` or `docker.elastic.co`, a local registry
  mirror of it now caches nothing, and the nodes pull its images from the
  registry itself. A mirror of `reg.kyverno.io` caches its images when deployed
  with `--url ghcr.io`. For more details see [Deploying a local registry
  mirror](local-mirror-deploy).

* When Kyverno is the cluster security policy engine, the `baseline` and
  `restricted` security policies of a session namespace now admit and reject
  pods as Pod Security admission does at the same level. A pod is now rejected
  for an `Unconfined` AppArmor profile or a probe naming a host and, under
  `restricted`, for having no seccomp profile or a pod level `runAsNonRoot` of
  `false`, so a workshop whose pods have only run under Kyverno may need
  changes. For more details see [Cluster security
  enforcement](cluster-security-enforcement).

* When using OpenShift, the `educates-restricted` security context constraint
  now drops every capability of a container and lets it add back only
  `NET_BIND_SERVICE`, so a workshop whose containers need another capability
  now needs the `baseline` security policy. It also allows `csi` and
  `ephemeral` volumes, and `educates-baseline` now allows the capabilities and
  volume types of the `baseline` profile of the Pod Security Standards, but
  `MKNOD`. For more details see [Cluster security
  enforcement](cluster-security-enforcement).

* When a training portal offers a workshop under an alias, the analytics events
  and REST API responses of its workshop sessions, and the `workshop_name`
  analytics dimension, now name the workshop by the alias. A client keyed on the
  name of the `Workshop` resource can read it as `resource` from the catalog.
  For more details see [Collecting analytics on
  workshops](collecting-analytics-on-workshops).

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
  write them as `ValidatingPolicy` resources instead, each named in at most 48
  characters.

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

* When an `educates` command group was given an unknown command, such as the
  mistyped `educates admin platform deplyo` or a command this release removes,
  it printed the help of the group and exited with status 0, so a script running
  it reported success. It now fails with status 1, saying the command is unknown
  and suggesting the commands it is close to.

* When the help of an `educates` command was shown, its usage line ended in
  `[options]`, and below a command group it pointed at an `options` command for
  global options, which do not exist. Both are now gone, and the help of a
  command group names the group in full, as in
  `Use "educates cluster portal <command> --help"`.

* When a workshop was deleted with `educates docker workshop delete`, which the
  Docker Desktop extension also uses, the network and named volumes of its
  Compose project were left behind, until Docker ran out of address pools for
  new networks. The command now removes them, and deleting a workshop whose
  `workshop` volume is already gone succeeds.

* When `educates cluster workshop serve` was run without `--patch-workshop`,
  stopping it still applied the workshop definition from the local workshop
  files and printed `Restored workshop`, so local edits reached the cluster. The
  command now applies the definition again only to undo the patch
  `--patch-workshop` made. For more details see [Proxy to local workshop
  content](proxy-to-local-workshop-content).

* When `educates cluster workshop serve` failed to apply the workshop definition
  again as it stopped, it still printed `Restored workshop`, so a patched
  workshop could go on proxying to a local server which no longer ran. The
  command now reports the failure and says to run
  `educates cluster workshop update` with the same options. For more details see
  [Proxy to local workshop content](proxy-to-local-workshop-content).

* When `educates cluster workshop deploy --open-browser` found no URL for the
  training portal within 60 seconds, it waited five more minutes and then opened
  an empty URL. The command now fails once the 60 seconds pass, saying that the
  workshop is deployed and that `educates cluster portal open` opens the portal
  once it is ready.

* When registry mirrors were running, `educates local registry prune` could
  garbage collect a mirror in place of the local image registry. The command now
  prunes the local image registry by its exact name, and when the registry is
  missing or stopped it says so and names the command which creates or starts
  it. For more details see [Local image registry](local-image-registry).

* When `educates admin platform deploy` was run against a cluster already
  running Educates, it could report every component ready before the new build
  had rolled out, so a workshop session requested at once could reach the
  previous session manager. The command and the operator now wait for each
  component and cluster service to roll out before reporting it ready. For more
  details see [Deploying the platform](cli-based-installation-deploy).

* When something else changed the training portal while
  `educates cluster workshop deploy` was adding a workshop to it, such as the
  session manager or another deploy run at the same time, the command could fail
  with `the object has been modified`. The command now reads the training portal
  again and retries, keeping the other change.

* When a cluster had more than one training portal, the bundle written by
  `educates admin diagnostics collect` held the logs and workshop catalog of
  only one of them, in files named after the first. The bundle now holds a log
  file and a catalog file for every training portal.

* When a local image registry mirror was being deployed, the deploy could fail
  with `network sandbox for container ... not found` and then succeed when run
  again. A mirror's container now joins its networks before it starts, and the
  warning that Docker refused the mirror's fixed address appears only when it
  did, giving Docker's reason. For more details see [Deploying a local registry
  mirror](local-mirror-deploy).

* When Kyverno was the cluster security policy engine, workshop environment
  namespaces had no `pod-security.kubernetes.io/enforce` label, so a cluster
  default stricter than `privileged` rejected workshop session pods which need
  privileges, such as those with Docker enabled. The namespace is now labelled
  `privileged`, as with the `PodSecurityStandards` engine. For more details see
  [Cluster security enforcement](cluster-security-enforcement).

* When a cluster enforced a default Pod Security level stricter than
  `privileged`, as Talos does with `baseline`, the `node-ca-injector` pods and
  the Envoy pods of the bundled Contour which bind ports of the node were
  rejected. The operator now labels the `contour` and `educates` namespaces
  `privileged`. For more details see [Cluster security
  enforcement](cluster-security-enforcement).

* When no reserved workshop session was available for a user, the training
  portal reported the `Session/Started` analytics event twice, and for a
  workshop session requested via the REST API it reported the event before the
  user had activated the workshop session. The event is now reported once, when
  the workshop session is allocated to the user. For more details see
  [Collecting analytics on workshops](collecting-analytics-on-workshops).

* When a training portal offered a workshop under an alias, the workshop
  environment status REST API named it by its `Workshop` resource, and the
  catalog's `name` filter matched only that name. The status now gives the alias
  as `name` and the resource as `resource`, and the filter matches either. For
  more details see [Workshop environment
  status](workshop-environment-status).

* When using a 4.0.0 alpha release, `educates cluster workshop serve` previewed
  workshop instructions without the `workshop-instructions.css`,
  `workshop-instructions.js` and `workshop-instructions.html` files of the theme
  of the training portal. The command now downloads them from the workshop
  session, so the preview has the same styles, scripts and page head content.
  For more details see [Proxy to local workshop
  content](proxy-to-local-workshop-content).

* When page titles for a pathway were given in `workshop/config.yaml` as a
  top-level `modules` section, as the documentation and the commented example of
  the `hugo` workshop template showed, they were ignored. Both now show them
  under `pathways.modules`, and moving such a section there makes its titles
  apply. For more details see [Hugo renderer
  configuration](hugo-renderer-configuration).

* When workshop instructions were rendered with `educates workshop render`, the
  `params` and pathway settings in `workshop/config.yaml` were ignored, so the
  data variables they define rendered as empty strings and the title and
  description of the selected pathway were not used. The command now applies
  them as a workshop session does. For more details see [Hugo renderer
  configuration](hugo-renderer-configuration).

* When the `educates` binary of the `educates-cli` container image was run, such
  as when copied into another container image, its `educates workshop render`
  and `educates cluster workshop serve` commands could not find the `educates`
  Hugo theme. The binary in the image now embeds the theme as the binaries
  attached to the GitHub release do. For more details see [Downloading the
  CLI](downloading-the-cli).

* When the local secrets cache was created, its directory and files were
  readable by every account on the machine, cached private keys and registry
  credentials included. The cache is now readable only by its owner, and a
  directory an earlier release created is fixed the next time the CLI writes to
  the cache. For more details see [Local secrets cache](local-secrets-cache).

* When a CA was configured for the cluster ingress without a wildcard TLS
  secret, the secret holding the CA certificate was not copied into the
  namespace of each workshop environment, so workshop session pods, which mount
  it, could not start. It is now copied whenever a CA is configured. For more
  details see [Trusting the ingress CA](trusting-the-ingress-ca).

* When a `TrainingPortal` named its own TLS secret in
  `portal.ingress.tlsCertificateRef` without naming another namespace for it,
  and a CA was configured for the cluster ingress, the session manager failed
  to create the training portal and kept retrying. The secret holding the CA
  certificate is now copied into the training portal namespace in this case
  too. For more details see [Overriding the portal
  hostname](overiding-the-portal-hostname).

* When the `vcluster` application of a workshop session enabled ingress, the
  Contour and Envoy images inside the virtual cluster could not be relocated and
  were missing from the release image list, so vcluster ingress failed in
  air-gapped or mirrored installations. They are now the
  `vcluster-internal-contour` and `vcluster-internal-envoy` entries of the image
  inventory, which `imageVersions` can override. For more details see [Pointing
  the installation at the mirror](pointing-the-installation-at-the-mirror).

* When reserved workshop sessions were enabled along with a timeout for
  deleting orphaned workshop sessions, a workshop session which had sat in
  reserve for longer than the timeout could be deleted moments after being
  allocated to a user, as its time in reserve counted as idle time. Only the
  time since it was allocated to the user now counts. For more details see
  [Expiring of workshop sessions](expiring-of-workshop-sessions).

* When a `SecretImporter` set `sourceSecret`, which its custom resource
  definition declared and the documentation described, the property had no
  effect, since a `SecretImporter` accepts the secret it is named after. The
  property has now been removed, so remove it from your manifests. For more
  details see [Providing authorization to copy](secret-importer-authorization).

* Updated the Node.js packages bundled with the workshop gateway and editor
  helper of the workshop base environment image, to fix vulnerabilities
  reported against the earlier versions, including `axios` 1.20.0, `express`
  4.22.3, `http-proxy-middleware` 2.0.12, `js-yaml` 4.3.2, `morgan` 1.12.1,
  `multer` 2.5.0, `ws` 8.23.1 and `joi` 17.13.9.

* Updated the Python packages bundled with the session manager, training
  portal and tunnel manager, to fix vulnerabilities reported against the
  earlier versions, including `urllib3` 2.8.0 and `oauthlib` 4.0.1 in all three
  and `Django` 5.2.17 in the training portal.

* When an extension package listed under `spec.workshop.packages` declared no
  `files`, `educates docker workshop deploy` crashed. The command now leaves
  such a package out of the files it downloads, and a malformed `files` property
  gives an error naming the package.

* When the only downloads of a workshop were extension packages, with no
  `spec.workshop.files`, a package held in a registry requiring authentication
  could not be downloaded, as the secrets holding the registry credentials were
  not mounted where the packages were downloaded. They are now mounted whenever
  there is anything to download. For more details see [Adding extension
  packages](adding-extension-packages).

* When a custom workshop image given as `$(image_repository)/...` was deployed
  with `educates docker workshop deploy`, it could not be pulled from the local
  image registry, as it was expanded to a name the Docker daemon cannot resolve.
  It is now expanded to the address the Docker daemon reaches the local image
  registry by. For more details see [Container image for the
  workshop](container-image-for-the-workshop).

* When using a 4.0.0 alpha release, the default `educates` Hugo theme failed to
  generate the instructions of a workshop which provided no instructions pages,
  so the workshop setup scripts were reported as failed and every workshop
  session showed a warning dialog. The instructions are now generated, without
  the progress bar in the page header.

* When `session.applications.workshop.path` was set in a `Workshop` definition
  to serve static workshop instructions, the workshop gateway ignored it and
  always served the `public` subdirectory of the workshop files. The static
  HTML files are now served from the directory `path` gives. For more details
  see [Static workshop instructions](static-workshop-instructions).

* When using a 4.0.0 alpha release, the buttons of the navigation bar at the
  bottom of the workshop instructions were squashed, overlapped or had their
  labels wrapped when the instructions were made narrow in the workshop
  dashboard. As the instructions narrow, the navigation bar now shows the back
  and continue buttons as arrows, shortens "Finish Workshop" to "Finish" and
  hides the step indicator.

* When using a 4.0.0 alpha release, the default `educates` Hugo theme did not
  apply the `workshop-instructions.css`, `workshop-instructions.js` and
  `workshop-instructions.html` files of a theme configured for the training
  portal to the workshop instructions. Their styles, scripts and page head
  content are now applied.

* When Docker was restarted, the local image registry and registry mirrors could
  come back at other addresses on the `kind` network, so pulls from
  `registry.default.svc.cluster.local` inside the cluster could fail or reach a
  mirror. They now have fixed addresses, which an existing registry or mirror
  moves to the next time `educates local registry deploy` or
  `educates local mirror deploy` runs for it. For more details see [Local image
  registry](local-image-registry).

* When `educates admin platform deploy` was run with any configuration kind but
  `EducatesLocalConfig`, it failed unless a secret named `educates-custom-ca`
  existed in the `educates-installer` namespace, although nothing creates that
  secret and these kinds do not use it. The check has been removed, and the
  operator still reports a missing or invalid CA secret in the status of
  `EducatesClusterConfig`.

* When an `EducatesGKEConfig`, `EducatesEKSConfig` or `EducatesInlineConfig`
  left `operator.image` unset, `educates admin platform render` and
  `educates admin platform deploy` named no operator image, so a CLI built from
  source deployed the default image of its embedded chart rather than its own.
  The image now defaults from the CLI for these kinds too, as it does for
  `EducatesLocalConfig`. For more details see
  [EducatesLocalConfig](educates-local-config).

* When `educates admin platform render` wrote the operator chart values and the
  platform custom resources, it put no document separator between them, so the
  output had to be split by hand for `helm install -f` and `kubectl apply -f`.
  The chart values are now a document of their own, and the new `--values-file`
  and `--resources-file` options write each part to its own file. For more
  details see [Rendering from a CLI
  configuration](helm-based-installation-render).

* When an `EducatesClusterConfig` in `Managed` mode was deleted, as
  `educates admin platform delete` does, the operator uninstalled any Helm
  release named `cert-manager`, `contour`, `external-dns` or `kyverno` and
  deleted the namespace of the same name, even when the administrator had
  installed that service. Each cluster service is now removed only when Educates
  installed it. For more details see [Deleting the
  installation](deleting-the-installation).

* When a validation failure of an `EducatesClusterConfig` in `Managed` mode,
  such as a missing CA secret, had been corrected, its `ValidationSucceeded`
  condition stayed `False`, even once the resource became ready. It now returns
  to `True` once the spec and the secrets it references pass validation.

* When `spec.imageRegistry.prefix` was set in `Managed` mode, the Educates
  runtime components kept pulling from `ghcr.io`, and in either mode a prefix
  with a path replaced the `educates` namespace of the Educates images. Every
  Educates image now keeps its upstream repository path under the prefix. In
  `Inline` mode, a mirror laid out for the 4.0.0 alpha releases, at
  `<prefix>/educates-<name>`, is reached by removing a final `/educates` from
  the prefix. For more details see [Pointing the installation at the
  mirror](pointing-the-installation-at-the-mirror).

* When image pull secrets were named in the `EducatesClusterConfig`, no pod the
  operator installs could use them, since they stayed in the operator namespace,
  so the cluster services and Educates components could not pull from a mirror
  requiring authentication. The operator now copies the secrets into each
  namespace it installs into, and the session manager passes them on to the
  namespaces it creates, those of workshop sessions included unless
  `spec.imagePullSecretPropagation.sessionNamespaces` of the `SessionManager` is
  `false`. For more details see [Mirrors which require
  authentication](mirrors-which-require-authentication).

* When an image registry prefix was set, the CoreDNS and init container images a
  session's vcluster picks itself were still pulled from their upstream
  registries. They are now pulled from their upstream repository path under the
  prefix, and the release image list includes them. For more details see
  [Pointing the installation at the
  mirror](pointing-the-installation-at-the-mirror).

* When the `vcluster` application of a workshop session started on a busy node,
  the init container which copies the Kubernetes binaries of the virtual cluster
  could exceed its memory limit of `256Mi` and be killed, delaying the workshop
  session by minutes as it restarted. Its memory limit is now `1Gi`.

* When the values the operator gave a Helm release it manages became empty, such
  as those of Kyverno after `spec.imageRegistry.prefix` was removed in `Managed`
  mode, the release kept its previous values and was upgraded again on every
  reconcile. An upgrade now always replaces the values of the release with those
  the operator computes.

* When the operator installed or upgraded several Helm releases at once, such as
  after a change to both the `EducatesClusterConfig` and a platform resource, a
  release could fail with an error naming a resource under the wrong API group,
  leaving its resource `Degraded` with the reason `ReleaseFailed`. Several
  releases can now be changed at once. For more details see [Releases which fail
  to install](failed-helm-releases).

* When the workshop image already had a `workshop` directory in the home
  directory, the `setup.d` scripts of workshop files downloaded with
  `spec.workshop.files` were not made executable after the download, so a
  script which lost its execute permission when `vendir` unpacked an archive
  was skipped without any message. They are now made executable. For more
  details see [Hosting using a HTTP server](hosting-using-a-http-server).

* When the training portal, session manager and tunnel manager started, each
  logged nine `ERROR` messages over about a minute for requests to list custom
  resource definitions, which their service accounts may not read, followed by
  a warning about permissions. They no longer make the requests, and what they
  serve is unchanged.

* When the ingress of an installation was served over plain HTTP,
  `LookupService.status.url` still gave the URL of the lookup service with
  `https`, which could not be reached. It now takes the scheme of the ingress,
  so it is `http` on a plain HTTP installation. For more details see [Enabling
  the lookup service](enabling-the-lookup-service).

* When `spec.remoteAccess.mode` was set to `Disabled` on the `SessionManager`
  resource, the lookup service pod could not start. It now starts and monitors
  remote clusters, while a `ClusterConfig` for the local cluster, one without
  `spec.credentials`, is not connected. For more details see [Local cluster
  monitoring](lookup-service-local-cluster-monitoring).

* When the same workshop was offered on several clusters, the lookup service
  placed every new session on one of them, even once another had more room
  left. New sessions now alternate between clusters with the same room left,
  and otherwise go to the cluster with more room. For more details see [Session
  allocation](lookup-service-session-allocation).

* When a `ClusterConfig` was deleted, the lookup service could go on placing
  sessions on its cluster until it restarted, and it never picked up a change
  to the secret holding the kubeconfig of a cluster, as when its credentials
  were rotated. Both changes now take effect at once, without a restart. For
  more details see [Managing resources](lookup-service-managing-resources).

* When a cluster stopped answering after the lookup service had connected to
  it, as when the token of its kubeconfig was revoked, sessions went on being
  placed on its training portals by the counts last seen. A cluster which fails
  every check for about 30 seconds now contributes no training portals until
  its resources can be listed again. For more details see [Clusters which
  cannot be reached](lookup-service-clusters-which-cannot-be-reached).

* When `educates admin lookup kubeconfig` was run for a local cluster, the
  kubeconfig named a loopback port that a lookup service on another local
  cluster could not reach. It now names port 6443 of the router address, and the
  file `--output` writes, which holds the token, is now readable only by its
  owner. For more details see [Generating a
  kubeconfig](lookup-service-generating-a-kubeconfig).

* When `educates admin lookup kubeconfig` read the token through a kube context
  giving a `tls-server-name`, the kubeconfig it wrote left it out, so the lookup
  service could fail to verify the certificate of the API server. The kubeconfig
  now keeps it, and the new `--server`, `--tls-server-name`, `--proxy-url` and
  `--namespace` options name the address, server name and proxy of the API
  server, and the namespace remote access is installed in. For more details see
  [Generating a kubeconfig](lookup-service-generating-a-kubeconfig).

* When a workshop environment had a capacity of 0, the lookup service treated
  it as having no limit, sent session requests to it and preferred it to one
  which was full. Such a workshop environment now never receives sessions. For
  more details see [Session allocation](lookup-service-session-allocation).

* When a session request named a user who already had a session of the
  workshop, the lookup service returned it from any training portal, so tenants
  whose clients used the same user identifier could reach each other's
  sessions. It now looks only on the training portals the tenant can reach,
  among sessions awaiting activation or in use. For more details see [End user
  identification](end-user-identification).

* When a training portal did not answer, a session request could take up to
  five minutes and then fail with HTTP 500. A training portal which fails, or
  does not answer within 10 seconds, is now passed over for the next
  candidate, and a request is answered within 12 seconds, with HTTP 503 when no
  candidate gave a session. For more details see [Session
  allocation](lookup-service-session-allocation).

* When a session request had no `clientIndexUrl`, it was sent to every
  candidate training portal and failed with HTTP 503, and a login or session
  request whose body was not a JSON object, such as malformed JSON, failed with
  HTTP 500. Both now fail at once with HTTP 400. For more details see
  [Requesting a workshop session](requesting-a-workshop-session).

* When `spec.credentials.kubeconfig.context` of a `ClusterConfig` named a
  context the kubeconfig did not hold, the lookup service connected to the
  cluster of another context, and a kubeconfig was refused when any of its
  users, even one the context did not use, had an exec plugin or a client
  certificate. A missing context is now refused, and only the selected context
  is checked. For more details see [Remote cluster
  access](lookup-service-remote-cluster-access).

* When a `ClusterConfig` or a `TrainingPortal` had a label without a value,
  matching tenants against it failed, so a session request which needed it
  failed with HTTP 500. Such a label now matches as a label whose value is the
  empty string. For more details see
  [TenantConfig](lookup-service-tenantconfig).

* When the kubeconfig of a `ClusterConfig` gave its cluster a
  `tls-server-name`, the lookup service ignored it, so a cluster reached through
  a gateway that routes clusters by server name failed TLS verification. The
  lookup service now verifies the certificate of the API server against
  `tls-server-name`, as `kubectl` does. For more details see [Remote cluster
  access](lookup-service-remote-cluster-access).

* When the kubeconfig of a `ClusterConfig` gave its cluster a `proxy-url`, the
  lookup service ignored it, so a cluster reached only through a proxy could
  not be connected. The lookup service now sends its requests through that
  proxy, as `kubectl` does. For more details see [Remote cluster
  access](lookup-service-remote-cluster-access).

* When a `ClientConfig` was updated, for example to change its roles or
  tenants, the tokens its client had revoked by logging out became valid again.
  Revoked tokens now stay revoked. For more details see [Token
  revocation](lookup-service-token-revocation).

* When `spec.logLevel` was set on the `LookupService` resource, the level never
  reached the lookup service, which always logged at its default level. The
  lookup service now logs at the level set, so `debug` gives more detail, such
  as a line for every REST API request. For more details see [Managing
  resources](lookup-service-managing-resources).

* When the role of a workshop session did not allow creating and updating
  secrets in the session namespace, as with `session.namespaces.role` set to
  `view`, the Kubernetes console failed to start. The console now works under
  any role, without workshop users being able to create or update secrets. For
  more details see [Enabling the Kubernetes
  console](enabling-the-kubernetes-console).

* When a login shell was started with `kubectl exec` in a workshop session
  container, it printed an error and the usage message of `ps` on standard
  error. The shell profile no longer prints them.

* When a key was removed from a source secret, it stayed in the copies, which
  were then updated every minute without end. The data of a copy now always
  equals what its rule selects, and a label which the source secret or
  `targetSecret.labels` drops is removed from the copies too. For more details
  see [Selecting the keys copied](secret-copier-keys).

* When a copy was created, it got only the labels of `targetSecret.labels`, and
  those of its source secret only on its first update, although the
  documentation said they were never copied. A copy now carries both from the
  moment it is created, with `targetSecret.labels` winning where both give a
  label. For more details see [Adding labels to the target
  secret](secret-copier-labels).

* When a source secret was replaced by one of another `type`, its copies were
  never updated again, since Kubernetes does not let the type of a secret
  change. The copies are now deleted and created again with the new type,
  except a copy someone has marked `immutable: true`, which is kept and reported
  as a failure. For more details see [Changes to a copy](secret-copier-changes).

* When a copy could not be written in one namespace, the namespaces after it
  got no updates for as long as it failed. A failure in one namespace, or on one
  service account, now never stops the others, and is reported in the status of
  the resource and retried with an increasing delay. For more details see
  [Status of the secret copier](secret-copier-status).

* When a `SecretCopier` was deleted under the `Retain` reclaim policy, or no
  longer copied to a namespace, the copy it left blocked every other rule from
  managing it, without end. A copy which no rule of its resource targets any
  more is now taken over within seconds by another rule which targets it. For
  more details see [Overlapping rules for target
  secret](secret-copier-overlapping-rules).

* When two rules copied the same source secret under the same name into a
  namespace, all but the one which created the copy logged a warning every
  minute. The rules now agree, as the resource whose rule created the copy keeps
  it and the others count it as in sync. For more details see [Overlapping rules
  for target secret](secret-copier-overlapping-rules).

* When the secrets manager was not running, deleting a `SecretCopier`,
  `SecretExporter` or `SecretInjector` waited without end, and once it was
  uninstalled a namespace holding a `SecretExporter` stayed `Terminating`. The
  secrets manager now adds no finalizer to any of its resources, and Kubernetes
  deletes copies through their owner references alone. For more details see
  [Deletion of the secret copier](secret-copier-deletion).

* When a watch of the Kubernetes API stopped delivering events, the secrets
  manager could stop reacting to changes without anything noticing. Its watches
  are now started again whenever they end or fail, and each resource is checked
  again 5 minutes after its last check, which repairs a change that was missed.
  For more details see [Status of the secret copier](secret-copier-status).

* When a `SecretInjector` injected a `kubernetes.io/dockercfg` secret, it added
  it to the `secrets` of the service account, so the secret did not serve image
  pulls. Such a secret now goes into `imagePullSecrets`, a name is never added
  twice, and a namespace, service account or secret a rule comes to select is
  injected within seconds. For more details see [Specifying the source
  secrets](secret-injector-source-secrets).

* When the `targetNamespaces.nameSelector` of a rule gave an empty `matchNames`
  list, the rule targeted every namespace, `kube-system` included, while a rule
  without one left out the namespaces starting with `kube-`. An empty list now
  leaves them out too, and a `SecretExporter` rule selecting its namespaces with
  only an `ownerSelector` is now accepted. For more details see [Kubernetes
  reserved namespaces](secret-copier-reserved-namespaces).

* When the `reclaimPolicy` of a `SecretCopier` rule was changed, the copies the
  rule had already made kept the old policy. The owner reference which has
  Kubernetes delete a copy with its `SecretCopier` is now added to or removed
  from the existing copies when the policy changes. For more details see
  [Deletion of the secret copier](secret-copier-deletion).

* When a source secret was in a namespace which was being deleted, it went on
  being copied, so the deletion of the namespace raced against copies made from
  it. Such a source secret is no longer copied. For more details see
  [Specifying the source secret](secret-copier-source-secret).

* When a `SecretCopier` rule set no `reclaimPolicy`, its copies were deleted
  with the `SecretCopier`, while the documentation said the policy defaulted to
  `Retain`. The documentation of the secret resources now gives `Delete` as the
  default, names the UID of the `SecretExporter` rather than of the
  `SecretImporter` as the shared secret of a `SecretExporter` rule which gives
  none, and quotes the `"!kube-*"` entry, which YAML reads unquoted as a tag.

* When `operator.logLevel` was set in a CLI configuration, the operator ignored
  it and always logged at `debug`, since the `educates-installer` chart had no
  such value. The chart now has a `logLevel` value, which `operator.logLevel`
  sets, so the setting applies to the operator as well as to the platform
  components. For more details see [EducatesLocalConfig](educates-local-config).

* When `clusterAdmin` was set in a CLI configuration of the 4.0.0 alpha
  releases, nothing applied it, so the session manager was never bound to the
  `cluster-admin` cluster role. The `clusterAdmin` setting now sets the new
  `spec.clusterAdmin` of the `SessionManager` resource. For more details see
  [Session manager settings](session-manager-settings).

* When `secretPropagation.imagePullSecretNames` was set in a CLI configuration
  of the 4.0.0 alpha releases, nothing read it, so workshop sessions got no
  image pull secrets, and a local cluster could not pull from a registry needing
  credentials as version 3 could. Every configuration kind now takes
  `imageRegistry.pullSecrets` in its place, and a configuration in the CLI data
  home is moved to it the first time a command reads it. For more details see
  [EducatesLocalConfig](educates-local-config).

* When a local registry mirror was created, it ran whichever `registry:3` image
  Docker already held, which could be older than the image of the local image
  registry, and if Docker held none, creating the mirror failed. Creating a
  mirror now pulls its image first, as creating the local image registry does.

* When `update-workshop` was run in a workshop session, files which the workshop
  content had renamed or removed stayed behind, so a renamed page of the
  workshop instructions appeared under both its old and its new name. Such files
  are now removed, while files the workshop content did not deliver are left in
  place. For more details see [Live updates to the
  content](live-updates-to-the-content).

* When the browser page of a workshop dashboard was hidden as the workshop
  session neared its expiration time, the countdown timer could keep its usual
  colour for up to 15 seconds after the page was shown again. It now turns
  orange or red as soon as the page is shown. For more details see [Expiring of
  workshop sessions](expiring-of-workshop-sessions).

* When the workshop dashboard could not get the schedule of a workshop session
  from the training portal, such as while the training portal was unavailable,
  it asked for it again twice a second. It now asks every 15 seconds.

* When a workshop user extended a workshop session by clicking the countdown
  timer, the timer could go back to its earlier time and colour for up to 15
  seconds. It now keeps the extended time.

* When the menu of actions in the bar of the workshop dashboard was open,
  clicking one of its items or anywhere outside it left it open, and only a
  second click on its button or the Escape key closed it. Both clicks now close
  the menu.

* When the pointer rested on a button near the right end of the bar of the
  workshop dashboard, such as the button of the menu of actions, its tooltip
  could open to the left of the button and cover the button beside it. The
  tooltips of the bar's buttons now open below them.

* When a web browser could not load a font of the terminals of the workshop
  dashboard, or took longer than 3 seconds to load it, the workshop dashboard
  never started and kept showing "Loading environment...". It now starts, with
  its terminals in the fixed width font of the web browser.

* When a theme had a `training-portal.html` file, its HTML was missing from the
  login, registration and finished pages of the training portal. They now have
  it in their head, as the catalogue does. For more details see [Providing a
  theme](overriding-styling-of-the-workshop).

* When an `examiner:execute-test` clickable action set `retries`, it failed
  once its `timeout` had passed, or after 30 seconds without one, so a test
  with `retries` of `.INF` or `-1` stopped retrying. The `timeout` now bounds
  each run of the test alone. For more details see [Clickable actions for the
  examiner](clickable-actions-for-the-examiner).

* When `educates workshop render` rendered the workshop instructions as static
  HTML, each page linked `/static/theme/workshop-instructions.css` and
  `/static/theme/workshop-instructions.js`, which the output lacked, so a web
  browser reported both as missing. The output now holds both files, empty.

* When using a 4.0.0 alpha release, if a workshop definition set
  `session.namespaces.security.rules.action` to `audit`, requests which broke
  the workshop security rules were still rejected, as with `enforce`. Such
  requests are now allowed, and Kyverno only reports them. For more details see
  [Relaxing the workshop security rules](relaxing-the-workshop-security-rules).

* When Educates installed Kyverno, its reports controller could stay at its
  memory limit of `128Mi` and keep reading its own binary back from disk,
  loading the node with disk reads for as long as it ran. Its memory limit is
  now `256Mi`.

* When a workshop session reused the hostname of an earlier workshop session in
  the same web browser, the editor could open with the files the earlier
  workshop session had open, including files of another workshop. The editor
  now keeps its open files and layout with the workshop session. For more
  details see [Enabling the integrated editor](enabling-the-integrated-editor).

* When a workshop installed editor extensions with
  `code-server --install-extension`, they went into
  `$HOME/.local/share/code-server/extensions`, while the documentation gave
  `$HOME/.config/code-server/extensions`. It also said extensions could be put
  in a `workshop/code-server/extensions` directory, which the editor has not
  read since version 2.0.0. The documentation now gives the right directory,
  and says to install a `.vsix` file from a `workshop/setup.d` script. For more
  details see [Enabling the integrated editor](enabling-the-integrated-editor).

* When an ingress in `session.ingresses` had the `authentication.type` of
  `session`, a websocket connection through it was accepted without the
  workshop user having logged in, as were websocket connections to the editor
  and the console. Such a connection is now refused with HTTP status 401 unless
  the client has logged in on the hostname of the ingress. For more details see
  [Defining additional ingress points](defining-additional-ingress-points).

* When Kyverno was the cluster security policy engine, or the cluster was
  OpenShift, a pod in a `restricted` session namespace with an `image` volume
  was rejected, though the `restricted` profile of the Pod Security Standards
  allows that volume type. Such a pod is now admitted.

* The workshop security rule `disallow-container-sock-mounts` did not block a
  pod which mounted the socket of a container runtime by a path with a `.`
  segment, such as `/var/run/./docker.sock`. Such a pod is now blocked. For
  more details see [Relaxing the workshop security
  rules](relaxing-the-workshop-security-rules).

* When many workshop environments started at once, such as for a training
  portal with many workshops, Kyverno could fall behind and workshop
  environments failed. One set of the workshop security rules now serves every
  workshop environment.

* When `portal.index` of a `TrainingPortal` led back to the training portal
  itself, browsers were redirected endlessly and users could not see the list of
  workshops. A value which is not a full URL, or has the hostname of the
  training portal, is now ignored, and users see the training portal's own list
  of workshops. For more details see [Using an external list of
  workshops](using-an-external-list-of-workshops).

* When a workshop session was requested via the REST API without `index_url`,
  the request was rejected, while the documentation said `index_url` was
  optional when `portal.index` was set. The documentation now says it must be
  supplied. For more details see [Using an external list of
  workshops](using-an-external-list-of-workshops).
