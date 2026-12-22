Session Acceptance Harness
==========================

This directory holds a harness that drives real workshop sessions on a local
cluster, or on the cluster of a kube context, the way a workshop user would, and
reports what it saw. You can run it to check a build of Educates on a local
cluster of its own, as [running a harness on a cluster of its
own](../README.md#running-a-harness-on-a-cluster-of-its-own) describes. You can
also run it against a cluster running an Educates 3.x release, to tell which
features worked in the last release, as [running against a 3.x
release](#running-against-a-3x-release) describes.

Its test training portal takes a web site theme from a Secret in another
namespace, as [the web site theme](#the-web-site-theme) describes. With
`--authenticated-mirror`, its sessions pull the workshop image from a registry
that refuses anonymous pulls, as [the authenticated
mirror](#the-authenticated-mirror) describes.

What it does for each fixture
-----------------------------

For each fixture workshop, the harness takes these steps in order:

* It requests a session from a test training portal of its own, as the portal's
  robot client, checks that the portal serves the web site theme and that, on
  version 4, its catalogue follows the theme's tokens, and activates the session
  at once in Chrome.
* It runs `kubectl get ns <session namespace>`, `kubectl get ns` and
  `kubectl get pods` inside the workshop container. It reports each as allowed,
  forbidden, not found or an error, along with the namespace of the container's
  kube context.
* It walks every instruction page and clicks every action, skipping
  `dashboard:open-url`, which opens a browser window that stalls a headless
  page, and `section:end`, which the page never shows, since only a cascade
  from the action before it triggers it. An action that takes its input from a
  form, such as an examiner test with `inputs`, ignores a click, so the walk
  submits its form with the values the form shows. It keeps every line the
  terminals show, as [the terminal lines](#the-terminal-lines) describes, and
  reports each that looks like an error. It records the result each action
  shows when the walk leaves its page, and checks that the workshop dashboard
  serves the web site theme, and that the dashboard and the instructions
  follow the theme's tokens, as [the web site theme](#the-web-site-theme)
  describes.
* When the fixture asks for it, it loads instruction pages again and uses the
  icons in the banners of their actions, as [the action
  icons](#the-action-icons) describes.
* When the fixture asks for it, it loads instruction pages again and scrolls
  them past their heading, reading the titles in the bar of the instructions,
  as [the bar titles](#the-bar-titles) describes.
* On version 4, it checks that the dashboard's terminals draw with the terminal
  colours and font size of the web site theme, then takes the dashboard through
  full screen and back and checks them again, as [the web site
  theme](#the-web-site-theme) describes.
* When the fixture asks for it, it chooses each colour mode from the dashboard's
  menu, and opens another session of the workshop in the same browser. It then
  chooses colour modes from the portal's navbar, and carries them to the
  dashboard and back, as [the colour modes](#the-colour-modes) describes.
* When the fixture asks for it, it sends HTTP probes from this host or from a
  page of the session after an instruction page or at the end of the walk, as
  [the probes](#the-probes) describes, and checks that the terminals showed the
  lines it expects. It waits after an instruction page for the lines it expects
  there, as [the expected terminal lines](#the-expected-terminal-lines)
  describes.
* When the fixture asks for it, it connects websockets through the session's
  ingresses with and without the session's login, as [the websocket
  step](#the-websocket-step) describes.
* When the workshop has the console, it opens the Console tab and holds it open,
  probing it periodically from inside its frame. It reports whether the console
  answered, how often its dashboard process started, whether it panicked, the
  namespace it was started on, what its selector shows and what its namespace
  list and settings returned.
* When the workshop has SSH access over the tunnel, it connects to the session
  from this host with `ssh`, using `educates tunnel connect` from the CLI under
  test as the proxy command.
* When the fixture asks for it, it presses the terminal copy and paste shortcuts
  under Windows, Linux and macOS, as [the terminal copy and paste
  step](#the-terminal-copy-and-paste-step) describes.
* It terminates the session.

At the end the harness deletes its test portal, which deletes the portal's
environments, and its fixture workshops, and waits for their namespaces to go.
It then removes the web site theme and the mirror, and puts back what it changed
in the platform's custom resources for them.

A fixture passes when the portal and the workshop dashboard served the web site
theme, the portal's catalogue, the dashboard and the instructions followed its
tokens, and its walk reached the last instruction page with every action
clicked and no terminal errors. On version 4, the dashboard's terminals also
have to draw with the theme's terminal colours and font size, before and after
full screen. Depending on the fixture, it also has to meet these conditions:

* For the SSH fixture, the tunnel connected.
* For a fixture with probes, every probe's last answer had the status it
  expects, with its marker in the body when it names one.
* For a fixture with expected terminal lines, each matched at least one line
  the terminals showed during the walk, or, for one naming a page, on that page
  or while the walk waited after it.
* For a fixture with expected action results, each action it names showed the
  result it expects when the walk left its page.
* For a fixture with action icons, each icon it names showed and did what [the
  action icons](#the-action-icons) says.
* For a fixture with bar titles, the bar of each page it names showed the
  titles it names when [the bar titles](#the-bar-titles) says.
* For a fixture with colour modes, the menu, the pages and the terminals
  followed each mode, the next session showed the choice, and the portal's menu
  switched the catalogue and shared the choice with the dashboard both ways, as
  [the colour modes](#the-colour-modes) says.
* For a fixture with extension packages, each was published, as [the extension
  packages](#the-extension-packages) describes.
* For a fixture with the copy and paste step, every shortcut behaved as the key
  behaviour table says under every platform.
* For a fixture with the websocket step, every websocket connected or was
  refused as the step expects.
* With `--authenticated-mirror`, its workshop container ran the mirror's image.

Note that the kubectl checks and the console are reported as observed, not
judged. They describe the build's current behaviour, which a change may set out
to alter, so read them against what the change intends.

Requirements
------------

Before you run the harness, you need the following:

* A running local cluster with Educates installed, the default one or a named
  one. [local-cluster.sh](../local-cluster.sh) creates a named one from a local
  build, served over HTTPS or over plain HTTP with `--insecure`, as the
  [harnesses README](../README.md) describes. A cluster running a 3.x release
  is selected by its kube context instead, as [running against a 3.x
  release](#running-against-a-3x-release) describes.
* The `educates` CLI of the build under test. It defaults to this checkout's
  `client-programs/bin/educates-<os>-<arch>`, which `make local-build` writes,
  since the `educates` on your `PATH` may be another build.
* `kubectl` and `ssh` on the `PATH`, and Google Chrome. Chrome is found at its
  usual place on macOS, at `/usr/bin/google-chrome` elsewhere or where
  `--chrome` or `CHROME_PATH` say.
* For `--authenticated-mirror`, `htpasswd` on the `PATH`, which macOS ships and
  Debian and Ubuntu package as `apache2-utils`. The cluster must also have been
  deployed by the CLI of a local build, whose `SessionManager` names the
  `base-environment` image under `spec.images.overrides`.
* Node 22.12 or later. `package.json` pins the version for Volta, and `run.sh`
  installs the dependencies from `package-lock.json` on first use.
* For the SSH fixture, the cluster's names must resolve on this host, as they do
  for a cluster under `educates.test` with the local DNS resolver running, or on
  its `nip.io` name. Over HTTPS its CA must also be trusted, as
  `educates local secrets add ca` arranges. Chrome needs neither, since the
  harness maps the cluster's names to the router address in Chrome itself and
  accepts its certificate.
* For a local cluster, the router, which `educates local cluster create` makes,
  running and sending the cluster's domain to the cluster, as
  `educates local router status` shows.
* For the `jdk21-environment` and `conda-environment` fixtures, the workshop
  image of the build of the same name, which `make local-build` doesn't build,
  named in the cluster's config, as [workshop language
  images](#workshop-language-images) describes.

Running the harness
-------------------

To run the harness against a local cluster, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster <name>
```

This will drive a session of every fixture on the cluster, write the report and
print its summary table. The harness never prompts, and it takes the options
listed under [options](#options).

The cluster is selected as the CLI selects it, by `--local-cluster <name>`, else
`EDUCATES_LOCAL_CLUSTER`, else the default local cluster. The harness reaches
the cluster only through its own kube context, `kind-educates` or
`kind-educates-<name>`, whatever the current context is, and runs every
`educates` command with the cluster selected.

The harness reads the cluster's state from `educates local cluster list`, its
ingress domain and protocol from the cluster's `EducatesClusterConfig` status
and the router address from `educates local router status`, so it works the same
over HTTPS and plain HTTP. Every local cluster is served through the router on
that one address, which sends each request to the cluster that owns its name, so
Chrome reaches the cluster at the router address.

Note that the harness refuses to start when the router does not run, or does not
send the cluster's domain to the cluster.

The harness tells the platform a cluster runs by its CRDs. A cluster with the
`EducatesClusterConfig` CRD runs version 4, and one with the `TrainingPortal`
CRD but not the `EducatesClusterConfig` CRD runs 3.x. A local cluster has to run
version 4, and a 3.x cluster is selected with `--context` and
`--ingress-address`, as [running against a 3.x
release](#running-against-a-3x-release) describes.

On version 4 the harness reads the version of the install from the
`SessionManager` status, `status.installedVersion`. On 3.x it takes the version
of the 3.x CLI driving it, since a 3.x install records none. It skips a fixture
whose `since` names a later version, as [fixtures](#fixtures) describes.

To reach a cluster served over plain HTTP, the harness's Chrome runs with its
`HttpsFirstBalancedModeAutoEnable` feature turned off. Chrome turns its
HTTPS-First balanced mode on by itself, and with it on, headless Chrome refuses
a page served over plain HTTP with `net::ERR_BLOCKED_BY_CLIENT`.

Note that this makes the harness's Chrome looser than a user's, so a run over
plain HTTP doesn't show what a user's Chrome does with that cluster.

The harness exits with status 0 when every fixture passed, 1 when one failed and
2 when it could not start, as for an unknown option or a cluster that is not
running.

Profiles
--------

A profile sets how long the harness holds each console and how often it probes
it:

* `quick` - The default. It holds each console for 1 minute and probes it every
  30 seconds, for a kind check after each change or fix.
* `full` - It holds each console for 15 minutes and probes it every minute, for
  an acceptance run, where a console that hangs after a few minutes shows.

Both profiles walk every fixture in full. With the default of three sessions at
once, the quick profile takes about 41 minutes for every fixture on an Apple
silicon laptop, and the full profile takes longer, since each fixture with the
console holds it for 14 more minutes. The longest fixture is
`gateway-websockets`, whose session lasts about 16 minutes.

To repeat only what a fix touches, name the fixtures with `--fixtures`, and
shorten or lengthen the hold with `--hold`.

Note that the `jdk21-environment` and `conda-environment` fixtures check the
build under test only after you build their images and name them in the
cluster's config, as [workshop language images](#workshop-language-images)
describes. Without that, a run checks the published images instead.

Options
-------

The harness takes these options:

* `--local-cluster <name>` - The named local cluster to drive. An empty value,
  as in `--local-cluster=`, selects the default local cluster.
* `--context <name>` - Drive the cluster of this kube context instead, from
  `~/.kube/config`, running version 4 or 3.x. It needs `--ingress-address`.
* `--ingress-address <ip>` - With `--context`, the IP address the cluster's
  ingress answers on from this host.
* `--cli <path>` - The `educates` CLI of the build under test, or on a 3.x
  install the 3.x CLI of its release.
* `--profile quick|full` - The [profile](#profiles) of the run.
* `--fixtures <a,b,...>` - Run only these fixtures.
* `--list-fixtures` - Print the fixtures and exit.
* `--hold <duration>` - Hold each console this long instead, as `90s` or `5m`.
* `--parallel <n>` - The number of sessions driven at once, 3 by default.
* `--out <dir>` - Where the report goes, by default `results/<time>-<cluster>`
  in this directory.
* `--portal <name>` - The test portal's name, `session-acceptance` by default.
* `--authenticated-mirror` - Pull the workshop image from [the authenticated
  mirror](#the-authenticated-mirror). Version 4 only.
* `--withhold-pull-secret` - With `--authenticated-mirror`, name no pull secret
  for the mirror, so that sessions can't pull the workshop image, as a negative
  control.
* `--keep` - Leave the test portal, its workshops, the web site theme and the
  mirror in place for inspection.
* `--clean` - Remove what an earlier run left in place, such as with `--keep`,
  and exit.
* `--chrome <path>` - The Chrome to drive.
* `--headful` - Show Chrome's windows instead of running it headless.
* `-h`, `--help` - Print the options and exit.

Interrupting a run
------------------

A run interrupted with Ctrl+C, ended with `SIGTERM` or whose terminal is closed
with `SIGHUP` first closes the Chrome processes it launched and removes what it
changed, as a run that ends by itself does. That is the test portal, the web
site theme in the `SessionManager` and the mirror, with the `base-environment`
image and the pull secret it changed.

This holds at any point of the run, with Chrome running or not. The run writes
no report and exits with the signal's status, 130, 143 or 129. With `--keep` it
leaves what it changed in place.

Note that a second signal ends the run at once, Chrome included. To remove what
such a run left in place, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster <name> --clean
```

This will remove the test portal, its workshops, the web site theme and the
mirror, put back what the run changed in the platform's custom resources, and
exit.

Examples
--------

To run the quick profile on the named cluster `rbac-02`, with the CLI its build
produced, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster rbac-02 --cli client-programs/bin/educates-darwin-arm64
```

To run the full profile with four sessions at once, and write the report to a
directory of your choice, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster rbac-sessions --profile full --parallel 4 --out /path/to/results
```

To run only the fixtures under narrow roles, holding their consoles for 5
minutes, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster rbac-14 --fixtures terminal-view,terminal-custom-strict --hold 5m
```

To check websocket connections through the workshop gateway alone, run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster mycheck --fixtures gateway-websockets
```

To run the quick profile with the workshop image from the authenticated mirror,
run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster mycheck --authenticated-mirror
```

To run the negative control, the same with the mirror's pull secret withheld,
run:

```
hack/harnesses/session-acceptance/run.sh --local-cluster mycheck --authenticated-mirror --withhold-pull-secret --fixtures terminal-view
```

This will fail every fixture it runs, since their sessions can't pull the
workshop image.

Running against a 3.x release
-----------------------------

The harness can drive a cluster running an Educates 3.x release, so that a run
there shows which features worked in the last release, for a comparison with a
run against a build of `develop`. It tells a 3.x install by the absence of the
`EducatesClusterConfig` CRD.

A 3.x local cluster can't run beside the version 4 local clusters. Its kind
cluster is always named `educates`, as the version 4 default local cluster is.
It publishes ports 80 and 443, which the router holds, and its DNS resolver
container has the name of the version 4 resolver's.

The commands below therefore remove the version 4 default cluster, the router
and the resolver first, and put them back at the end. They keep the local
registry, `educates-registry`, and the registry mirrors, which the 3.x CLI uses
by the same names.

Note that the contents of the version 4 default cluster are lost. The named
local clusters keep running, but can't be reached until the router is back.

To remove the version 4 default cluster, the router and the resolver, run:

```
educates local cluster delete
docker rm -f educates-router
educates local resolver delete
```

This will delete the default local cluster, keeping its config in the data
home, and the router and the resolver containers.

To install the 3.8.0 CLI, and run it with a data home of its own so that the
version 4 data home, with its configs, CA root and secrets cache, stays as it
is, run:

```
educatesenv install 3.8.0
educates3() { XDG_DATA_HOME=/tmp/educates-3.8.0 ~/.educatesenv/bin/educates-3.8.0 "$@"; }
```

The 3.x cluster is served over HTTPS on `v38.educates.test`, with a wildcard
certificate signed by the CA root of the version 4 secrets cache, which this
host already trusts. Only the certificate and the CA's public certificate go
into the 3.x secrets cache and the cluster. To sign the certificate with the CA
root `educates-ca`, as `educates local secrets add ca educates-ca` created it,
and cache it for the 3.x CLI, run:

```
mkdir -p /tmp/educates-3.8.0/certs && cd /tmp/educates-3.8.0/certs
root=$(educates local secrets view educates-ca-root-key-pair | sed -n 's/^Location: *//p')
{ printf 'apiVersion: v1\nkind: Secret\n'; cat "$root"; } | kubectl label --local -f - x=y -o jsonpath='{.data.tls\.crt}' | base64 -d > ca.crt
{ printf 'apiVersion: v1\nkind: Secret\n'; cat "$root"; } | kubectl label --local -f - x=y -o jsonpath='{.data.tls\.key}' 2>/dev/null | base64 -d > ca.key
openssl req -new -newkey rsa:2048 -nodes -keyout tls.key -subj '/CN=*.v38.educates.test' -out tls.csr
printf 'subjectAltName=DNS:*.v38.educates.test\nextendedKeyUsage=serverAuth\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n' > tls.ext
openssl x509 -req -in tls.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 30 -extfile tls.ext -out tls.crt
rm ca.key
educates3 local secrets add tls v38.educates.test-tls --cert tls.crt --key tls.key --domain v38.educates.test
educates3 local secrets add ca v38.educates.test-ca --cert ca.crt --domain v38.educates.test
```

This will read the CA root's certificate and key from its file in the version 4
secrets cache, which `educates local secrets view` names, sign the certificate
for 30 days and delete the copy of the key. The file holds the Secret without
its `apiVersion` and `kind`, which `kubectl` needs to read it, so the commands
add them as they read it.

Note that the key's command discards what `kubectl` reports on an error. This is
because that would print the file, key included.

The certificate's extensions include an authority key identifier, without which
Python 3.13 and later refuse the certificate.

The 3.x install copies each Secret its install configuration names under
`websiteStyling.themeDataRefs` into its `educates` namespace, where the training
portals take their themes from. The harness's web site theme reaches a 3.x
install this way, so the install configuration has to name it. Write the
install configuration, `/tmp/educates-3.8.0/config.yaml`, as follows:

```
clusterInfrastructure:
  provider: kind
clusterIngress:
  domain: v38.educates.test
  tlsCertificateRef:
    namespace: educates-secrets
    name: v38.educates.test-tls
  caCertificateRef:
    namespace: educates-secrets
    name: v38.educates.test-ca
localKindCluster:
  registryMirrors:
  - mirror: ghcr.io
  - mirror: docker.io
    url: registry-1.docker.io
  - mirror: reg.kyverno.io
    url: ghcr.io
  - mirror: registry.k8s.io
websiteStyling:
  themeDataRefs:
  - name: session-acceptance-theme
    namespace: session-acceptance-theme
```

The `clusterIngress` entries name the certificate and the CA cached above,
which `local cluster create` copies into the `educates-secrets` namespace. The
3.x CLI would also find them in its secrets cache by their domain, so the
entries only make the install configuration say what it serves.

The `registryMirrors` entries are the registry mirrors of the version 4 local
clusters, as `mirrors.yaml` in the version 4 data home lists them. The 3.x CLI
finds each mirror's container by its name, `educates-registry-mirror-<mirror>`,
leaves it as it is and has the cluster's node pull through it. Without the
entries the 3.x cluster pulls from the registries themselves.

The `themeDataRefs` entry names the Secret of the test portal's theme,
`<portal>-theme` in a namespace of the same name, so a run with another
`--portal` needs an entry of its own. The harness refuses to start when the
install configuration doesn't name the theme.

To create the 3.x local cluster and its DNS resolver, run:

```
educates3 local cluster create --config /tmp/educates-3.8.0/config.yaml
educates3 local resolver deploy --config /tmp/educates-3.8.0/config.yaml
```

This will create the kind cluster `educates`, with the kube context
`kind-educates`, install Educates 3.8.0 on it with the cached certificate and
start the 3.x resolver, which answers the cluster's names with this host's
address.

To run every fixture against it, run:

```
hack/harnesses/session-acceptance/run.sh --context kind-educates --ingress-address 127.0.0.1 --cli ~/.educatesenv/bin/educates-3.8.0
```

Note that on 3.8.0 such a run loses most of its workshop environments. This is
because the harness deploys every fixture to the test portal at once and the 3.x
session manager creates a Kyverno policy for each workshop environment. Under
that many at once, Kyverno's webhook times out.

The session manager gives up on a workshop environment it could not set up
within 5 minutes, and each fixture whose environment failed fails after waiting
10 minutes for it. To avoid this, run the fixtures alone or two at a time, by
naming them with `--fixtures`.

A run against a 3.x install takes these options:

* `--context` - The kube context of the 3.x cluster, `kind-educates`. The
  harness runs every `educates` command with `--kubeconfig` and `--context` in
  place of `--local-cluster`.
* `--ingress-address` - The address the cluster's ingress answers on from this
  host, where Chrome, the probes and the websocket step send their requests.
  The 3.x kind cluster publishes ports 80 and 443 on every address of this
  host, so `127.0.0.1` reaches it.
* `--cli` - The 3.x CLI of the release. The harness reads its version with
  `educates version`, since the 3.x CLI has no `--full`, and takes it as the
  install's version. It refuses a CLI that doesn't report a 3.x version.

A 3.x run differs from a version 4 run in these ways:

* The ingress domain and protocol come from the session manager's install
  configuration, the key `educates-operator-config.yaml` of the Secret the
  `session-manager` Deployment in `educates` mounts as its config. The domain is
  `clusterIngress.domain`. The protocol is `clusterIngress.protocol` when set,
  else `https` when `clusterIngress` names a TLS certificate, else `http`, as
  the 3.x session manager takes it.
* The robot credentials come from the `TrainingPortal` status itself, under
  `status.educates.credentials.robot` and `status.educates.clients.robot`.
* The harness creates and removes the theme's Secret as on version 4, but
  changes no `SessionManager`, which 3.x has not.
* `--authenticated-mirror` is refused with exit status 2. This is because a 3.x
  install takes its image pull secrets when it is deployed.
* Fixture images are tagged `v3-kind-educates`, so a 3.x run never overwrites
  the images of a version 4 run in the shared local registry.
* A fixture whose `since` names version 4 is skipped, and reported as not
  applicable.

To remove the 3.x local cluster and its resolver, run:

```
educates3 local cluster delete
educates3 local resolver delete
```

Note that `local cluster delete` is run without `--all`, which would also
delete the local registry and the registry mirrors the version 4 local clusters
share.

To put back the version 4 default cluster, the router and the resolver, run
with the `educates` CLI of your version 4 install:

```
educates local cluster create
educates local resolver deploy
```

This will create the default local cluster from the config it kept, and the
router with it, which serves every local cluster again.

The test portal
---------------

The harness creates a `TrainingPortal` of its own, `session-acceptance`, with
anonymous registration, room for 20 sessions, no reserved or initial sessions
and the run's web site theme. A portal left by an interrupted run is deleted
first.

Each fixture is deployed to the portal with `educates cluster workshop deploy`,
as a `Workshop` named `session-acceptance-<fixture>`, with `orphaned` and
`expires` at 120 minutes. This is because the harness holds sessions outside the
portal's page, which is what reports their activity, so a shorter `orphaned`
time lets the portal delete a session in the middle of a console hold.

Sessions are requested through the portal's REST API as its robot client.

The robot credentials come from the Secret the status of the `TrainingPortal`
names under `status.educates.credentialSecrets.robot`, in the portal's
namespace, with the keys `username`, `password`, `client-id` and
`client-secret`. When the status names no Secret, as on 3.x, they come from the
status itself, under `status.educates.credentials.robot` and
`status.educates.clients.robot`. The report says where they came from.

Session requests are spaced 10 seconds apart, and one that fails with a server
error is retried twice, with a note in the report. This is because the portal
has failed one of several requests made in the same second with
`database is locked`.

The web site theme
------------------

The test portal takes a web site theme from a Secret in a namespace of its own.
Every run thereby has the secrets manager copy a theme from outside the session
manager's namespace, through the `SecretCopier` of the session-manager chart,
which a portal with the default theme doesn't use.

The theme then goes on through the session manager's `SecretCopier` resources
for the portal and for each workshop environment, and the harness checks it by
what the portal and the dashboard serve. The theme takes these steps in order:

* The harness creates the Secret `session-acceptance-theme` in the namespace
  `session-acceptance-theme`, holding the files of a theme, and names it in the
  `spec.themes` of the `SessionManager`. The session-manager chart then renders
  a `SecretCopier` that copies it into the session manager's namespace,
  `educates`, where training portals take their themes from. The harness waits
  for that copy.
* The test portal selects the theme with `portal.theme.name`, and the session
  manager has it copied into the portal's namespace, where the portal serves it.
* The portal names the theme for each workshop environment, and the session
  manager has it copied into the environment's namespace as `workshop-theme`,
  where the workshop dashboard serves it.

The theme's style sheets for the portal and the dashboard set the CSS custom
property `--session-acceptance-theme` to a marker unique to the run, so that a
copy an earlier run left can't pass. For each fixture the harness fetches
`/static/workshops/theme/training-portal.css` in the portal's page and
`/static/theme/workshop-dashboard.css` in the dashboard's page. It checks that
each holds the marker and that the page applied it, by the property's value on
its root element.

The theme also sets the tokens through which a theme styles the dashboard and
the instructions, and styles Educates' own classes, as a theme written for
those classes does. After the walk, the harness reads the computed colour of an
element in the dashboard and in its instructions' frame for each, and checks
it is the one the theme gives:

* The role token `--educates-color-accent`, set in both style sheets, colours
  the confirm button of the dialog for terminating the session and the step of
  the current page in the table of contents.
* The component token `--educates-page-background`, set in
  `workshop-instructions.css`, colours the instructions' page. The steps of the
  other pages in the table of contents, which take the surface role token the
  page's token defaults to, keep their own colour.
* A rule on `div#terminate-session-dialog` in `workshop-dashboard.css`, and one
  on `.header.page-navbar.bg-primary` with `!important` in
  `workshop-instructions.css`, colour the dialog's backdrop and the
  instructions' bar, which would otherwise take the accent.
* Rules on classes of the theme's own, in both style sheets, colour an element
  with the role tokens `--educates-color-ink` and `--educates-color-line`,
  which the theme leaves unset. The harness adds an element with each class to
  the dashboard and to the instructions, and checks it shows the value Educates
  gives the token, `#212529` or `#dee2e6`.

The theme's style sheet for the portal sets the role token
`--educates-color-accent` too, styles the portal's bar with a rule on
`.navbar.bg-dark` with `!important`, and has the same rules on classes of its
own reading `--educates-color-ink` and `--educates-color-line`. Once the portal
lists the fixture's environment, the harness opens the portal's catalogue in a
browser context of its own, where the test portal's anonymous registration signs
a new user in, and checks the same way that:

* The button starting a workshop takes the accent.
* The bar takes the colour of the theme's rule, which would otherwise take the
  header role token.
* An element with each of the theme's classes shows the value Educates gives
  the token, the same as in the dashboard and the instructions.

A 3.x install's style sheets read no token, so the harness checks the tokens
only on version 4.

The dashboard's style sheet also sets some of the `--educates-terminal-*` custom
properties, the terminal colours and font size of a theme, and leaves the
others unset. On version 4, after the walk, the harness reads the xterm.js
theme and font size of each terminal the dashboard's script holds, and the
background each terminal it has drawn shows. Each has to have exactly the
colours and font size the properties set, with no other colour.

It then clicks the dashboard's full screen button, waits for the page to enter
full screen, clicks it again, waits for the page to leave full screen and reads
the terminals again. Leaving full screen has to give them the same colours and
font size. Headless Chrome allows full screen, and the dashboard hides the
button where the browser does not, which fails the check. A 3.x dashboard takes
no terminal properties, so the harness checks its terminals no further.

The dashboard's and the instructions' style sheets also declare light and dark
modes, with `--educates-color-modes: light dark`, so that the dashboard offers
its colour mode menu, and give dark values for some of the tokens they set, as
[the colour modes](#the-colour-modes) describes. The portal's style sheet
declares them too, so that the portal offers the same menu in its navbar.
Every page the harness opens has its system prefer light, whatever this host
prefers, so that a dashboard in System, as every session starts, shows the
light colours the checks above read.

Changing `spec.themes` upgrades the session-manager chart, which the operator
does in a few seconds while the session manager keeps running. At the end the
harness takes the theme out of `spec.themes`, which removes the chart's
`SecretCopier` and with it the copy in `educates`, and deletes the theme's
namespace. A theme an interrupted run left is replaced by the next run's.

On 3.x the install configuration names the theme's Secret under
`websiteStyling.themeDataRefs` instead of `spec.themes`, and a `SecretCopier`
of the install copies it into `educates`, as [running against a 3.x
release](#running-against-a-3x-release) describes. The harness then changes no
custom resource for the theme. It creates the Secret, waits for the copy and
at the end deletes the theme's namespace.

The authenticated mirror
------------------------

With `--authenticated-mirror`, sessions pull the workshop image from a registry
that refuses a pull without credentials. They can then pull it only with the
pull secret the secrets manager copies into their namespaces and names on their
service accounts. The harness sets this up in order:

* It runs the mirror, a `registry:3` with `htpasswd` authentication and a
  password made for the run, as a pull-through proxy of the registry the cluster
  takes the workshop image from. The mirror runs in the namespace
  `session-acceptance-mirror`, published on a node port. Nodes pull from it as
  `localhost:<node port>`, which containerd reaches over plain HTTP, so nothing
  changes on the host or in the nodes' containerd configuration.
* It checks, from inside the mirror's pod, that the mirror refuses the workshop
  image's manifest without credentials and serves it with them.
* It creates the pull Secret `session-acceptance-mirror` holding the credentials
  in the operator's namespace, and names it in the image pull secrets of the
  `EducatesClusterConfig`, `spec.imageRegistry.pullSecrets`, or
  `spec.inline.imageRegistry.pullSecrets` in Inline mode. The operator copies it
  into `educates` and gives it to the session-manager chart, whose
  `SecretCopier` copies it into the portal, environment and session namespaces,
  and whose `SecretInjector` names it on their service accounts.
* It points the `base-environment` image under `spec.images.overrides` of the
  `SessionManager` at the mirror, and waits for the session manager to run with
  both changes.

For each fixture the report shows the workshop container's image and the pull
secrets its pod and service account name. It also shows the copy of the pull
Secret in the environment's namespace, with the secrets manager's annotations on
it. A fixture whose workshop container doesn't run the mirror's image fails.

Note that naming the pull Secret in the `EducatesClusterConfig` makes the
operator copy it into the namespaces of the cluster services it installs and
upgrade their charts with it. Their pods then restart, once when the run starts
and again when it ends.

At the end the harness puts back the `base-environment` image it found, which it
records in a `ConfigMap` in the mirror's namespace, and takes the pull Secret
out of the `EducatesClusterConfig`. It waits for the session manager to run
without them, then deletes the pull Secret and the mirror's namespace. A run
that finds a mirror an interrupted run left removes it first, the same way.

With `--withhold-pull-secret` as well, the harness runs the mirror and points
the workshop image at it, but creates and names no pull Secret, so that nothing
copies or injects one. The kubelet then fails to pull the workshop image with
`no basic auth credentials`, and each fixture fails with the kubelet's message
once its session's pod has failed to pull for 45 seconds.

The harness watches the pod from the moment it requests the session, since the
portal's session page deletes a session that has not started within two minutes.
This holds in every run, so a fixture whose session can't pull an image fails
with the kubelet's message.

Note that a node holding the image from a run with the pull secret doesn't let
it through. This is because the kubelet of the local cluster's Kubernetes 1.36
checks a pod's credentials before it lets the pod use an image an earlier pod
pulled with credentials.

Fixtures
--------

Each fixture is a directory under `fixtures/` holding the `Workshop` definition,
`workshop.yaml`, and `fixture.json`, which can set these keys:

* `summary` - What the fixture is, for the report.
* `sample` - The directory of `workshop-samples/` the fixture's instructions
  come from.
* `ignoreTerminalLines` - Regular expressions for lines the workshop prints as
  expected output, which the walk would otherwise report as errors. For example,
  `lab-k8s-fundamentals` ignores the `Error Log File` line of the server it
  deploys, and `gateway-websockets` the `ls` line showing that deleted files are
  gone.
* `expectTerminalLines` - Regular expressions for lines the terminals have to
  show during the walk. Each has to match at least one line of the workshop's
  output, which a command an action types is not, so that the workshop user's
  own `curl` counts only when it shows the page. An entry can also name a page
  after which the walk waits for its line, as [the expected terminal
  lines](#the-expected-terminal-lines) describes.
* `expectActionResults` - The result actions have to show when the walk leaves
  their page, `success` or `failure`, keyed by the page's slug and then by the
  action's title as the page shows it, prefix included. For example,
  `lab-examiner-actions` expects `"Examiner: Verify test fails"` on
  `01-basic-test` to show `failure`. An action still running shows `pending`,
  and one that never ran, `not run`, and neither passes.
* `actionIcons` - The icons of the actions on the pages it names, checked after
  the walk, keyed by the page's slug, as [the action icons](#the-action-icons)
  describes.
* `headerTitles` - The titles the bar of the instructions shows on the pages it
  names, checked after the walk, keyed by the page's slug, as [the bar
  titles](#the-bar-titles) describes.
* `colorModes` - The slug of an instruction page with clickable actions, on
  which the dashboard's colour modes are checked after the walk, as [the colour
  modes](#the-colour-modes) describes.
* `actionsMenu` - When `true`, checks the menu of actions in the dashboard's
  bar after the walk, as [the actions menu](#the-actions-menu) describes.
* `barTooltips` - When `true`, checks the tooltips of the buttons of the
  dashboard's bar after the walk, as [the bar tooltips](#the-bar-tooltips)
  describes.
* `packages` - Directories of the fixture's workshop files, each holding the
  source of an extension package that the harness publishes before it deploys
  the fixture, as [the extension packages](#the-extension-packages) describes.
* `probes` - HTTP requests sent from this host or from a page of the session,
  each with the answer it expects, as [the probes](#the-probes) describes.
* `since` - The platform version the fixture needs, as a string such as `"4.0"`.
  The harness skips the fixture on an install of an earlier version, and
  reports it as not applicable. A pre-release counts as the version it leads
  to, so a `since` of `"4.0"` applies to `4.0.0-alpha.1`.
* `terminalCopyPaste` - When `true`, runs [the terminal copy and paste
  step](#the-terminal-copy-and-paste-step) in the session.
* `websockets` - When `true`, runs [the websocket step](#the-websocket-step) in
  the session.

The harness refuses to start when it can't read a fixture's `fixture.json`, or
when a key holds what it can't take, such as a regular expression that doesn't
compile or a probe with no expected status. Its message names the fixture and
the key.

A fixture can also hold a `files` directory of workshop files of its own. The
harness copies the sample, then puts the fixture's own files over it and the
fixture's definition in place of the sample's. It publishes the workshop files
to the local registry with `educates workshop publish` and deploys the workshop.

The files are tagged with the name of the local cluster, or `default` for the
default local cluster. For a cluster selected with `--context` they are tagged
with the platform and the context, as `v3-kind-educates`.

A fixture can also hold a `publish` directory of further workshop definitions,
so that its `workshop.files` can take files from more than one image. Each
names another image in `publish.image`, and which of the workshop files it holds
in `publish.files`, where a relative `directory.path` is taken from the
workshop files the harness assembled. The harness publishes each after the
fixture's own image, in the order of their file names, with
`educates workshop publish --workshop-file`.

When the workshop files or a further image fail to publish, the harness doesn't
deploy the fixture. The fixture fails with the CLI's message and without a
session, and the run goes on with the other fixtures.

A fixture with neither a `sample` nor `files` uses files already published, as
`lab-k8s-fundamentals` and `lab-container-basics` do. The fixtures are:

* `lab-k8s-fundamentals` - `lab-k8s-fundamentals` 9.0 from its published files
  image, with kubectl under the default `admin` role and the console. A probe at
  the end of the walk expects the blog, which the workshop exposes on
  `blog-<session>.<domain>` through an Ingress, to answer HTTP 200 with its
  title over `http://`. Two probes from the session expect its slides, on
  reveal.js 4.x, the oldest version the base image bundles, to answer with their
  title slide, and the reveal.js 4.x script they load, `dist/reveal.js`, to be
  served. Note that the blog's image is
  `ghcr.io/educates/lab-k8s-fundamentals-frontend:3.0`, a tag rebuilt on every
  push to the lab's main branch, whose image can change under the fixture.
* `lab-container-basics` - `lab-container-basics` 1.2 from its published files
  image, with docker and the session registry. The workshop user builds an
  image, pushes it to the session registry through the registry's ingress and
  pulls it back. After the page that pushes and pulls the image, the walk waits
  for the digest the push ended with and the pull's status for the image in the
  session registry. This is because the image is still building when the walk
  reaches that page. Note that the workshop pulls `busybox:latest` and
  `alpine:3.25` from Docker Hub, tags whose images can change under the fixture.
* `terminal-view` - The terminal actions sample under `role: view`, with the
  console.
* `terminal-custom-edit` - The terminal actions sample under `role: custom`,
  binding the builtin `edit` ClusterRole in the session namespace, with the
  console.
* `terminal-custom-strict` - The terminal actions sample under `role: custom`,
  with a Role in the session namespace on `pods`, `pods/log`, `services` and
  `deployments` and nothing on namespaces, with the console.
* `dashboard-console` - The dashboard actions sample, with the console.
* `dashboard-slides` - The dashboard actions sample, with slides of its own on
  reveal.js 6.x, the newest version the base image bundles, and a page whose
  action opens the Slides tab. After that page, two probes from the session
  expect the slides to answer HTTP 200 with their title slide, and the reveal.js
  script they load, `dist/reveal.js`, to be served as version 6.0.1.
* `terminal-vcluster` - The terminal actions sample with a virtual cluster,
  where kubectl and the console use the virtual cluster.
* `ssh-tunnel` - The SSH remote access sample, which connects back over the
  tunnel from inside the session, and from this host with the CLI under test.
* `terminal-copy-paste` - The terminal actions sample under the default `admin`
  role, with the terminal copy and paste step.
* `gateway-websockets` - The editor actions sample, with the websocket step. Its
  own files add a websocket echo server behind the `session.ingresses` entries
  `ws-session`, with the `session` authentication type, and `ws-open`, with
  `none`. Two probes at the end of the walk expect `ws-open` to answer a plain
  request with HTTP 200 and the server's page, under both hostname forms of a
  session ingress, `ws-open-<session>.<domain>` and
  `<session>-ws-open.<domain>`, which is deprecated but still served.
* `jdk21-environment` - The terminal actions sample on the workshop image
  `jdk21-environment:*`, with a page of its own whose actions run
  `java -version` and `mvn -v` and show a file. The terminals have to show the
  JDK's version as 21, Maven's version and the file's line. The file comes from
  a second `workshop.files` source, an image of the fixture's own files that its
  `publish` directory names, placed in `exercises`.
* `lab-builtin-vcluster` - The `lab-builtin-vcluster` sample, with kubectl as
  cluster admin and the console in the builtin virtual cluster. The sample
  installs nginx inside the virtual cluster with a Helm chart, whose Ingress
  with no class for `nginx-<session>.<domain>` the virtual cluster syncs to the
  host. A probe at the end of the walk expects that Ingress to answer HTTP 200
  with the nginx welcome page over `http://`, and the terminals have to show
  the page's heading from the sample's own `curl`.
* `lab-builtin-vcluster-all-features` - The `lab-builtin-vcluster-all-features`
  sample, with a Kubernetes version of the virtual cluster's own through
  `vcluster.version`, its own ingress controller through
  `vcluster.ingress.enabled` and `subdomains`, the syncer's memory, `objects`
  and services mapped both ways. The terminals have to show the virtual
  cluster's API server at the version the sample asks for. A probe and an
  expected line as for `lab-builtin-vcluster` check the nginx the sample serves
  on `nginx.<session>.<domain>`, a name under the session's own, through the
  virtual cluster's ingress controller.
* `lab-command-vcluster` - The `lab-command-vcluster` sample, where the workshop
  user creates a virtual cluster in the session namespace with the vcluster CLI
  and exposes a deployment in it through an Ingress with no class, which the
  virtual cluster syncs to the host cluster. A probe after its instruction page
  expects the deployment to answer HTTP 200 with its title on
  `hello-<session>.<domain>` over `http://`. The probe also holds the walk until
  the deployment answers, so that the terminals show the CLI's version and a
  line of the page the workshop's `curl` fetched, which the fixture expects.
  That `curl` retries for about a minute while the Ingress is not yet served,
  printing a `curl: (22)` line for each 404 or 503 answer, which the fixture
  ignores, so that a `curl` that never gets the page fails the fixture by the
  line it expects. The sample takes the CLI from the `vcluster` extension
  package declared as an image, which a 3.x install refuses, so the fixture
  needs version 4.0.
* `lab-command-nested-vcluster` - The `lab-command-nested-vcluster` sample,
  where the workshop user creates a virtual cluster with the vcluster CLI inside
  the session's own virtual cluster and deploys an application in it. The
  terminals have to show the CLI's version and that the virtual cluster was
  created. Like `lab-command-vcluster`, the fixture needs version 4.0.
* `lab-session-namespace` - The `lab-session-namespace` sample, with kubectl
  under the default `admin` role in the session namespace and the console. The
  sample deploys a blog to the session namespace with `ytt` and `kapp`, with an
  Ingress with no class for `blog-<session>.<domain>`. A probe after the page
  that deploys it expects the blog to answer HTTP 200 with its title over
  `http://`. The probe also holds the walk until the blog answers, so that the
  terminals show the blog's heading from the sample's own `curl` on the next
  page, which the fixture expects. The fixture ignores the refusal of the
  sample's `kubectl` request in the `default` namespace, which the sample
  expects.
* `lab-examiner-actions` - The examiner actions sample. Each examiner test has
  to show the result the sample says it ends in, a failure for those made to
  fail, such as a test killed by its timeout, and a success for the others.
  The walk submits the tests that take their input from a form, and clicks the
  action that creates the file a test retrying without end waits for.
* `lab-extension-packages` - The `lab-extension-packages` sample, with its
  `greeter` extension package declared as an image, which the harness
  publishes first. The terminals have to show the greeting of the package's
  program, which runs by name from the package's `bin` directory on the `PATH`
  with the configuration the package's setup script wrote, and the program's
  path under `/opt/packages/greeter`. The fixture needs version 4.0, since a 3.x
  install refuses a package given as an image.
* `session-services` - The markdown basics sample, with pages of its own on
  what a session reaches besides its own container. A probe from the session at
  the end of the walk expects the session ingress `echo`, whose `host` names a
  Service that `environment.objects` creates in the environment's namespace, to
  answer HTTP 200 with the Service's text. One page pushes a commit to the
  session's Git server, and the terminals have to show the branch the push
  created. Another runs `kubectl` in a secondary namespace, `<session>-extra`,
  from a terminal dashboard of its own, and the terminals have to show the
  ConfigMap it created there.
* `extension-package-image-cache` - The `educates` 3.3.2 package of the Educates
  extension packages, pinned by its digest and pulled through the workshop
  environment's image cache, which fronts ghcr.io for it, as [the image
  cache](#the-image-cache) describes. Its own files hold its instructions. The
  terminals have to show that vendir downloaded the package from the image
  cache at that digest, and the path and version of the package's program. It
  declares the package with the `files` form, which a 3.x install accepts too,
  so a run against a 3.x release takes it as well.
* `conda-environment` - The terminal actions sample on the `conda-environment`
  workshop image, with JupyterLab turned on and served through the session
  ingress `jupyterlab`, as the image's README shows. A page of its own runs
  `conda --version`, whose answer the terminals have to show. A probe from the
  session expects JupyterLab to answer HTTP 200 with its login page on
  `<session>-jupyterlab.<domain>`, the hostname form with the ingress name
  after the session's, which is deprecated but which the workshop gateway still
  accepts.
* `dashboard-styling` - Pages of its own, from no sample, with clickable
  actions of every kind, such as terminal commands with and without a
  description, `terminal:input`, an editor action, `workshop:copy`, a section
  and the original `execute` and `copy` annotations. The terminal and copy
  actions have to succeed when the walk clicks their banners, and their icons
  have to show and do what [the action icons](#the-action-icons) says. A
  pathway lists its pages and gives its long page a title of its own, which
  the bar has to show once the page scrolls past its heading, as [the bar
  titles](#the-bar-titles) says. The dashboard's colour modes are checked on
  its first page, and the portal's after them, as [the colour
  modes](#the-colour-modes) says, then the menu of actions and the tooltips of
  the dashboard's bar, as [the actions menu](#the-actions-menu) and [the bar
  tooltips](#the-bar-tooltips) say. The fixture needs version 4.0.

Most samples turn the session token off, and each fixture built from one turns
it on, so its session has a service account token, as most workshops do.
`lab-container-basics` turns it on too, although its release turns it off.
This is because the harness waits for the kubeconfig the token gives the
workshop container before it walks the instructions.

Note that the session manager refuses a Role in `session.objects` that grants
more than it holds itself. This is why `terminal-custom-strict` lists its verbs
and gives each API group a rule of its own.

To add a fixture, add a directory with its `workshop.yaml` and `fixture.json`,
which the harness picks up by its directory name. A fixture that publishes files
names its image after itself under `$(image_repository)` and tags it
`$(workshop_version)`, as the existing ones do.

The extension packages
----------------------

A fixture whose `fixture.json` lists `packages` has each published to the local
registry before the harness publishes the fixture's workshop files and deploys
it. Each entry names a directory of the fixture's workshop files, the sample's
with the fixture's own files over them, holding the source of an extension
package. For example, `lab-extension-packages` lists the `greeter` package of
its sample:

```
"packages": ["packages/greeter"]
```

For each entry the harness runs
`educates package publish <directory> --image-tag <tag>` with the CLI under
test, where the tag is the one the workshop files take, as [fixtures](#fixtures)
describes. That is the name of the local cluster, `default` for the default
local cluster, or for a cluster selected with `--context` the platform and the
context, as `v3-kind-educates`.

This will publish the package to `localhost:5001` under the name its manifest
gives. The fixture's definition names it under `$(image_repository)`, with
`$(workshop_version)` as its tag:

```
workshop:
  packages:
  - name: greeter
    image: "$(image_repository)/greeter:$(workshop_version)"
```

When a package fails to publish, the harness doesn't deploy the fixture. The
fixture fails with the CLI's message and without a session, and the run goes on
with the other fixtures.

The image cache
---------------

The `extension-package-image-cache` fixture pulls an extension package through
the workshop environment's image cache, which fronts ghcr.io for it. The
package is the `educates` 3.3.2 package of the Educates extension packages,
pinned by its digest:

```
workshop:
  packages:
  - name: educates
    files:
    - path: .
      image:
        url: "$(oci_image_cache)/educates@sha256:57483034b94baa2d57a4656b5ff8aa1de67b39fd758835c68e537040e603bf29"
environment:
  images:
    registries:
    - urls:
      - https://ghcr.io
      onDemand: true
      content:
      - prefix: /educates/educates-extension-packages/educates
        destination: /educates
        stripPrefix: true
```

The image cache pulls the package from ghcr.io when the session's vendir asks
for it. The fixture's instructions show the image vendir downloaded it from,
which its lock file `/opt/packages/vendir.lock.yaml` records by digest, and the
catalog of the image cache.

The image cache can front the local registry the harness publishes `greeter` to.
Pods reach the local registry over plain HTTP as
`registry.default.svc.cluster.local`, and the image cache pulls from an
`http://` URL without TLS.

It still can't deliver `greeter`, so the fixture takes a package from ghcr.io
instead. This is because a workshop names the image cache with
`$(oci_image_cache)` only in a package declared with `files`, since the platform
refuses the variable in a package's `image`. vendir downloads such a package,
and refuses an image index, which is what `educates package publish` publishes.

Workshop language images
------------------------

The `jdk21-environment` and `conda-environment` fixtures run on the workshop
images of the same names, which `make local-build` doesn't build. A cluster
deployed by the CLI of a local build resolves `jdk21-environment:*` and
`conda-environment:*` to the published image of the version the session-manager
chart carries, such as `ghcr.io/educates/educates-jdk21-environment:3.7.1`,
unless the cluster's config names the image under `imageVersions`. The fixtures
would then not run the images of the build under test.

To build the images under the tag of the local build and push them to the local
registry, run:

```
make image-jdk21-environment PACKAGE_VERSION=<tag>
make image-conda-environment PACKAGE_VERSION=<tag>
```

Note that the build of `jdk21-environment` can fail in the image's `gradle init`
step on the `educates-multiarch-builder` buildx builder, since Gradle's client
can't connect to its daemon there. With `PUSH_IMAGES=false`, the build uses the
current Docker context's own builder instead, `desktop-linux` on Docker Desktop
and `default` on Linux, and loads the image into the Docker daemon. To build the
image that way on the base environment image already pushed, and push it, run:

```
make -o image-base-environment image-jdk21-environment PACKAGE_VERSION=<tag> PUSH_IMAGES=false
docker push localhost:5001/educates-jdk21-environment:<tag>
```

This will build the `jdk21-environment` image alone, from the base environment
image in the registry. Without `-o image-base-environment`, the target first
rebuilds the base environment image on that builder, which takes about 20 GB of
the Docker VM's disk.

Then name the images in the cluster's config, which
`educates local config edit --local-cluster <name>` opens:

```
imageVersions:
- name: jdk21-environment
  image: localhost:5001/educates-jdk21-environment:<tag>
- name: conda-environment
  image: localhost:5001/educates-conda-environment:<tag>
```

The CLI still adds the core images of the local build, since it adds each one
the config doesn't name. To deploy the change to a cluster that is already
running, run:

```
educates admin platform deploy --local-config --local-cluster <name>
```

This will upgrade the session-manager chart with the images, so that sessions
started from then on run them.

The terminal lines
------------------

The walk looks at the terminals after each action it clicks and at the end of
each page. It reads the whole lines of each terminal's xterm buffer, the lines
that scrolled out of view included, from the terminals the workshop dashboard's
script exposes as `window.educates.terminals`.

A line wider than the terminal wraps onto several rows, which the walk joins
back into the one line, so that an anchored regular expression matches it whole.
For example, `extension-package-image-cache` expects the image reference of its
package, which runs past the terminal's width.

The walk keeps a line once for as long as its terminal shows it, with the page
it first showed on, so that an error is reported once however often the walk
looks. A line a terminal shows again later, such as a second push of the same
image, is kept again, with the page it showed on. So is a line a terminal
shows again after it was cleared.

When the dashboard doesn't expose its terminals, the walk reads instead the
rows xterm renders into the page, as a line each. Note that these are only the
rows in view, so a line that wraps is split, and a line that scrolls out of
view between two looks is never seen. The report says, for each fixture, which
of the two the walk read.

The expected terminal lines
---------------------------

A fixture whose `fixture.json` lists `expectTerminalLines` has each matched
against the lines the terminals showed during the walk. An entry given as a
regular expression has to match a line of the workshop's output shown at any
point of the walk. For example, `lab-builtin-vcluster` expects the heading of
the page its sample's own `curl` fetches:

```
"expectTerminalLines": ["^<h1>Welcome to nginx!</h1>$"]
```

An entry can instead be an object naming an instruction page, for a line from a
command that runs longer than the walk stays on its page. Once the walk has
clicked the page's actions, it waits after the page until a line matches,
looking at the terminals every 5 seconds, and then goes on. For example,
`lab-container-basics` waits after the page that pushes its image to the session
registry, since the image is still building when the walk reaches the page:

```
{
  "line": "^latest: digest: sha256:[0-9a-f]{64} size: \\d+$",
  "after": "02-creating-images/08-sharing-images",
  "timeoutSeconds": 600
}
```

Each object takes these keys:

* `line` - The regular expression.
* `after` - The slug of the instruction page after which the walk waits for the
  line.
* `timeoutSeconds` - The most the walk waits for the line, counted from the end
  of the page, 300 seconds by default.

The walk waits for the lines expected after the same page together, until each
has shown or its time has run out.

Only a line first shown on that page, or while the walk waits after it, counts,
so a line from an earlier page never ends the wait. A line an earlier page
showed counts when a terminal shows it again from that page on, since the walk
keeps it again, as [the terminal lines](#the-terminal-lines) describes.

A line that doesn't show in time fails the fixture, and the walk goes on. The
report gives, for each expected line, the page it showed on and, for one naming
a page, how long the walk waited after it. A line naming a page the walk never
finished is not looked for, and fails.

When a page has both, the walk waits for the lines expected after it before it
sends the probes due after it.

The probes
----------

A fixture whose `fixture.json` lists `probes` has each sent as an HTTP `GET`, by
default from this host to the router address, or to the ingress address of a
cluster selected with `--context`, naming the URL's host in the TLS server name
and the `Host` header. For example, the probe of
`lab-k8s-fundamentals` on its blog is:

```
{
  "url": "http://blog-$(session_namespace).$(ingress_domain)/",
  "status": 200,
  "marker": "<title>Educates Blog</title>"
}
```

Each probe takes these keys:

* `url` - The URL, as a template. The harness replaces `$(session_name)`,
  `$(session_namespace)`, `$(ingress_domain)` and `$(ingress_protocol)` with the
  session's values. It refuses a template that names any other variable, or
  that doesn't make an `http` or `https` URL.
* `status` - The HTTP status the probe expects.
* `marker` - Text the body has to contain, when given. The harness looks for it
  in the first megabyte of the body. For a probe without one, it reads none of
  the body, so that a body which never ends, such as an event stream, doesn't
  hold up the answer.
* `after` - The slug of the instruction page after which the probe is sent,
  once the walk has clicked the page's actions. Without it, the probe is sent at
  the end of the walk.
* `from` - Where the probe is sent from, `host` for this host, the default, or
  `session` for a page of the session in Chrome, with the session's login.

A probe never follows a redirect, so a `301` where a `200` was expected fails
it, and the report shows the `Location` it pointed to.

The probe is sent every 5 seconds until an answer passes, for up to 3 minutes,
and judged on its last answer. This is because an Ingress can take a moment to
be served after the workshop creates it. Each request waits 15 seconds for an
answer.

Note that a probe over HTTPS doesn't verify the server's certificate, as the
harness's Chrome accepts it. The report gives each probe's URL, and with it the
protocol the probe used.

A probe naming a page the walk never finished is not sent and fails. The same
goes for every probe a fixture had not sent when it failed, so that every probe
a fixture lists shows in the report. For a fixture that failed before its
session was requested, each probe's URL keeps the variables of the session, as
`$(session_name)`.

A probe with `"from": "session"` reaches what answers a request without the
session's login with a redirect or HTTP 401, such as the slides and a session
ingress with the `session` authentication type. For example, the probe of
`lab-k8s-fundamentals` on its slides is:

```
{
  "url": "$(ingress_protocol)://$(session_name).$(ingress_domain)/slides/",
  "from": "session",
  "status": 200,
  "marker": "<h2>Kubernetes Fundamentals</h2>"
}
```

The harness loads the probe's URL in a new page of the fixture's Chrome, which
logs in through the training portal as the dashboard's own frames do, as the
pages of [the websocket step](#the-websocket-step) do. The page is on the
probe's own host, the session's hostname or another, such as that of a session
ingress. From that page the harness sends the `GET` with `fetch`, following no
redirect, and judges and reports the answer as for a probe from this host.

Note that Chrome hides a redirect's status and `Location` from the page. The
harness takes them from what Chrome's network reports for the request, through
the DevTools protocol.

A probe from the session gets no answer when its page lands on another host,
such as the training portal's login page, or when Chrome loads no page for the
URL, as for an answer with HTTP 204. The report then says where the page landed
or why it didn't load. Each attempt loads the page again, waiting up to a minute
for it, and the request from it waits 15 seconds for an answer.

The harness refuses a probe from the session whose URL names a host outside
`$(ingress_domain)`. This is because the session's login, and the harness's
mapping of the cluster's names to its router or ingress address in Chrome, hold
only for that domain.

The terminal copy and paste step
--------------------------------

A fixture whose `fixture.json` sets `"terminalCopyPaste": true` has the copy and
paste shortcuts of its session's terminals pressed after the walk, the console
hold and the tunnel. The fixture runs in a Chrome of its own, since the
clipboard belongs to the browser and other fixtures' walks click copy actions.

The step loads the training portal's page for the session, which shows the
dashboard in its iframe, once for each of Windows, Linux and macOS. Before the
page loads, it sets the platform the browser reports through the DevTools
protocol, which reaches every frame of the page. Then `navigator.platform` reads
`Win32`, `Linux x86_64` or `MacIntel`, and the user agent names the same
operating system.

The step reads `navigator.platform` back in the dashboard's frame, and runs
nothing under a platform the frame doesn't report.

In terminal 1 the step then runs six cases. For each it types a command that
runs a small probe the step writes into the workshop container, as
`/tmp/session-acceptance-keys`, and presses the shortcut while the probe runs.
The cases are:

* Ctrl+C, text selected, then again - The probe shows a word, which the step
  double-clicks to select, and prints every byte the terminal delivers until
  three seconds pass without one, with the terminal raw so that `^C` and `^V`
  arrive as bytes. It then does so once more, for Ctrl+C pressed a second time
  with nothing else between.
* Ctrl+C, nothing selected, sleep running - The probe sleeps ten seconds and
  prints whether an interrupt ended the sleep.
* Ctrl+V - The probe prints the bytes delivered, with known text put on the
  clipboard first from the portal's own page.
* Ctrl+Shift+C, text selected - The probe shows a word, which the step
  double-clicks to select, and prints the bytes delivered.
* Ctrl+Shift+C, nothing selected - The probe prints the bytes delivered, with
  nothing selected.
* Ctrl+Shift+V - As for Ctrl+V.

The step observes what a workshop user would:

* What the page's `copy` event put on the clipboard, read from the event since
  the clipboard can't be read over plain HTTP.
* Whether the page's `paste` event carried the clipboard's text.
* What reached the shell, whether the pasted text, `^C`, `^V` or nothing, and
  for a second press of Ctrl+C, what reached the shell then.
* Whether the selection was kept or cleared.
* Whether the sleep was interrupted.
* Whether the page cancelled the key's default action.

The step judges each case against the key behaviour table, which
`src/copypaste.mjs` holds and which says what each shortcut does under each
platform:

* Windows - Ctrl+C copies a selection and clears it, with nothing reaching the
  shell, so that a second press sends `^C`, and interrupts with no selection.
  Ctrl+V pastes. Ctrl+Shift+C is cancelled, copies a selection and keeps it, and
  does nothing with no selection. Ctrl+Shift+V pastes.
* Linux - Ctrl+C sends `^C`, on a second press too, which interrupts with no
  selection. Ctrl+V sends `^V`. Ctrl+Shift+C behaves as on Windows. Ctrl+Shift+V
  pastes.
* macOS - Ctrl+C sends `^C`, on a second press too, which interrupts with no
  selection. Ctrl+V sends `^V`. Ctrl+Shift+C is left to the browser, and copies
  nothing and sends nothing. Ctrl+Shift+V sends nothing.

The fixture passes only when all eighteen cases match.

Chrome's own copy and paste key bindings follow the operating system Chrome runs
on, not the platform it reports. Chrome on Windows and Linux runs its copy,
paste and paste-as-plain-text commands for Ctrl+C, Ctrl+V and Ctrl+Shift+V when
the page leaves the key alone, while Chrome on macOS runs none of them.

Before each platform, the step presses those keys in a textarea of a page of its
own, reporting that platform, and watches for the `copy` or `paste` event. Where
this host's Chrome runs the command itself, the step presses the key as it is,
and the report says the browser's own action ran natively.

Where it doesn't, as on a macOS host, the step sends the key with the command
attached through the DevTools protocol. Chrome runs the command only when the
page leaves the key's default action alone, as it does its own binding, and the
report says the action was simulated.

On Windows and Linux, Ctrl+Shift+C opens Chrome's inspector, a browser action no
page can observe and the step doesn't run. The step judges it by whether the
page cancelled the key, and the report says the inspector was not run.

Note that the step's full pass is established on a macOS host, whose Chrome
binds none of these keys. On another host, such as Linux, the host Chrome's own
bindings act under every platform the step fakes. Under macOS, Ctrl+Shift+V then
pastes as plain text, which fails its case, and the report names the host's
command as the browser's own action.

Note that with `--headful`, Ctrl+Shift+C under macOS, which the page leaves to
the browser, opens the host Chrome's real inspector.

The websocket step
------------------

A fixture whose `fixture.json` sets `"websockets": true` has websockets
connected through its session's ingresses after the walk. The step takes each
entry of the workshop's `session.ingresses` to front a websocket echo server
that answers on any path, as the entries of `gateway-websockets` do.

That fixture's files add the server, `workshop/websocket-echo.py`, and the
supervisor configuration that runs it in the workshop container on
`127.0.0.1:8080`. The configuration names the server through
`%(ENV_WORKSHOP_DIR)s`, since the workshop container moves the `workshop`
directory of the workshop files to `/opt/workshop`.

For each entry the step connects twice:

* With the session's login, in Chrome. It loads a page of the entry's hostname,
  which logs in through the training portal as the dashboard's own frames do.
  From that page it opens a websocket to the same hostname and path, sends a
  message and waits for it to come back. Every entry has to connect and echo.
* Without a login, from this host. It sends the upgrade request with no cookie
  to the router address, or to the ingress address of a cluster selected with
  `--context`, naming the entry's hostname. An entry with the `none`
  authentication type has to connect and echo, and one with the `session` type
  has to refuse the upgrade with HTTP 401.

The step then sends the upgrade request without a login to the editor, when the
workshop has it, and to the terminal endpoint, `/terminal/server` on the
session's hostname. Both have to refuse it with HTTP 401.

Note that the requests without a login are sent from this host because a browser
hides the status of a refused upgrade.

The action icons
----------------

A fixture whose `fixture.json` sets `actionIcons` has the icons in the banners
of the actions on the pages it names checked after the walk. The harness loads
each page again in the dashboard's instructions, with the state the
instructions keep for the browser tab cleared, so that no action shows a
result. It then uses the icons with the pointer, as a workshop user would.
`actionIcons` maps each page's slug to these keys, which name each action by
its title as the page shows it, prefix included:

* `copy` - The title of each action that has the copy icon, and the command the
  icon copies. No other action on the page may have one.
* `tooltips` - The title of an action, and the tooltip its icon shows before
  the action runs.
* `sections` - The titles of collapsed sections whose chevron is clicked.
* `run` - The titles of actions whose icon is clicked to run them.

Every icon has to be a button whose label for screen readers is the text of its
tooltip. A copy icon has to say "Copy to the clipboard" and put its command on
the clipboard, leaving its action not run. It then has to say "Copied" and show
a check, and a moment later say "Copy to the clipboard" again.

A section's chevron has to say "Show the section" with `aria-expanded` of
`false`. Once clicked it has to show the section and say "Hide the section"
with `aria-expanded` of `true`.

A run icon has to say "Run the action", run its action to success and then say
"Action executed". It has to say so again once the harness loads the page once
more and the instructions restore the result.

The harness also brings keyboard focus to each icon under `tooltips`, and to
each copy icon before its copy, with the Tab key, as [the bar
tooltips](#the-bar-tooltips) describes for the dashboard's bar. The icon has to
show its tooltip, and hide it once focus leaves it and on Escape.

The harness reads what a copy icon puts on the clipboard as the instructions
write it, since the clipboard can't be read over plain HTTP. An observer in the
instructions' frame notes each text they hand `navigator.clipboard.writeText`,
with whether the browser took it, and each copy event, for when the
instructions fall back to `document.execCommand`.

The bar titles
--------------

A fixture whose `fixture.json` sets `headerTitles` has the titles in the bar of
the instructions checked on the pages it names after the walk. The harness
loads each page again in the dashboard's instructions, with the state the
instructions keep for the browser tab cleared, so that the page opens at its
top. `headerTitles` maps each page's slug to these keys:

* `workshop` - The title of the workshop, which the bar has to show right of
  the home button, in the colour of the home icon.
* `page` - The title of the page, which has to be the name the table of
  contents gives the page.

The harness reads the bar with the page at its top, then scrolls the
instructions so that only the last few pixels of the page's heading show,
then so that none of it shows, and back again. The bar has to show the title
of the page only while none of the heading shows. Resting the pointer on the
titles has to show no tooltip.

The page has to be long enough to scroll its heading out of sight. The report
says how many lines the heading took, since a heading that wraps has to be
wholly out of sight too.

The colour modes
----------------

A fixture whose `fixture.json` sets `colorModes` has the colour modes of the
dashboard checked after the walk, on the walk's dashboard, with its instructions
on the page the key names. The web site theme declares light and dark modes, and
the page's system prefers light, so the dashboard starts in System, and light.
The harness then takes these steps in order:

* It reads the menu. It has to be closed and show between the refresh and full
  screen buttons, its button with the label "Light or dark mode" and the half
  filled circle of System, offering Light, Dark and System with the check by
  System. Resting the pointer on the button has to show the tooltip "Light or
  dark mode". The dashboard and the instructions have to be light.
* It chooses Dark from the menu, as the workshop user does. While the menu is
  open, with the pointer resting on its button past the tooltip's delay, the
  button's tooltip must not show over the menu. Once Dark is chosen, the menu
  has to close, the dashboard and the instructions have to be dark, the button
  has to show the moon and the check has to be by Dark, as it has to be by
  each mode chosen later. The choice has to be stored in the cookie
  `educates-color-mode` on the ingress domain, `SameSite=None` and `Secure`
  over HTTPS and `SameSite=Lax` over plain HTTP.
* In dark mode, the dashboard's page, a dialog and the menu, and the
  instructions' page and a clickable action's header and body, have to have a
  dark background, and those with text a light text colour. The dashboard's page
  has to take Educates' dark background, which the theme leaves unset, and the
  instructions' page the theme's own dark value of `--educates-page-background`.
  The accent the theme sets on `:root` alone has to keep its light value.
* Each terminal has to take the theme's dark terminal tokens, the light value of
  each terminal token the theme sets on `:root` alone, and a dark value from
  Educates for every other colour.
* It requests another session of the fixture's environment, as the portal's
  robot client, and opens its dashboard in the same browser context, whose
  cookies hold the choice. It then opens the session's instructions and its
  first terminal each in a page of its own, as the dashboard's menu of actions
  does. Each page has to be dark, with its mode set before its body began, so
  before its first paint, and the menu has to check Dark. The terminal has to
  take the theme's dark colours. The harness then ends that session.
* Back on the fixture's dashboard, it chooses System and has the system prefer
  dark and then light again. The dashboard, the instructions and the terminals
  have to follow each.
* It chooses Light. The dashboard and the instructions have to be light, and the
  terminals have to have exactly the theme's light colours.
* It chooses System again, and leaves it chosen.

It then checks the portal's colour modes, from the menu in the portal's navbar,
in a page of the fixture's browser context, whose cookies hold the session's
login and the choice of System:

* It opens the portal's catalogue and reads the menu. It has to be closed and
  show at the right of the navbar, after the portal's title, with the same
  label, tooltip, icon, items and check as the dashboard's at the start, and
  the portal has to draw the icon of its button and of each item. The Tab key
  has to bring up the button's tooltip below it, as [the bar
  tooltips](#the-bar-tooltips) describes. The catalogue has to be light.
* It chooses Dark from the portal's menu. The tooltip must not show over the
  open menu, the menu has to close and check Dark, and the catalogue has to be
  dark. Its page, the band behind the workshops, a workshop's card and the menu
  have to have a dark background, and the page and the card a light text
  colour. The page has to take Educates' dark background, which the theme
  leaves unset. The choice has to be stored in the cookie on the ingress
  domain, as the dashboard stores it.
* It loads the fixture's dashboard again, on the walk's page. The dashboard has
  to be dark, with its mode set before its first paint, and its menu has to
  check Dark, so that a mode chosen in the portal holds in the dashboard.
* It chooses Light from the dashboard's menu, and loads the catalogue again. The
  catalogue has to be light from its first paint, with its menu checking Light,
  so that a mode chosen in the dashboard holds back in the portal.
* It chooses System from the portal's menu and has the system prefer dark and
  then light again. The catalogue has to follow each. It leaves System chosen.

Each fixture runs in a browser context of its own, which shares no cookies with
another fixture's, and fixtures run at once. The next session is therefore one
the harness requests in the fixture's own context, not the session of the next
fixture.

The actions menu
----------------

A fixture whose `fixture.json` sets `actionsMenu` to `true` has the menu of
actions in the dashboard's bar, behind the button with the bars icon, checked
after the walk, on the walk's dashboard. The button has to have the label "More
actions", and resting the pointer on it has to show the tooltip "More actions".

The harness then opens the menu with a click on its button three times. It
closes it the first time by pressing Escape, the second by clicking the
dashboard's page outside the menu, and the third by clicking the first item of
the menu that opens a window, such as Open Instructions. The menu has to open
each time, and close each time within three seconds. While the menu is open,
with the pointer resting on its button past the tooltip's delay, the button's
tooltip must not show over the menu.

The page's `window.open` records the address the item gives it in place of
opening a window, and the item has to give one.

The bar tooltips
----------------

A fixture whose `fixture.json` sets `barTooltips` to `true` has the tooltips of
the buttons of the dashboard's bar checked after the walk, on the walk's
dashboard. For each button that shows, the toggle of the instructions' panel
and the buttons at the bar's right, the colour mode menu's and the menu of
actions' among them, resting the pointer on it has to show its tooltip below
it, over no other button of the bar.

The harness then focuses the button, moves focus back with Shift+Tab and
forward again with Tab, as a workshop user does with the keyboard. The button
has to have focus and show the same tooltip, below it, at once. Its tooltip has
to hide once Shift+Tab moves focus away again, and once Escape is pressed with
focus brought back by Tab. For a button opening a dropdown menu, the tooltip is
that of the span laid over the button.

Last, the harness clicks the refresh button and moves the pointer away. The
button keeps focus, and its tooltip must not stay up.

The report
----------

The results directory holds the following:

* `report.md` - The run's cluster, platform and version, where the ingress
  domain and protocol came from, CLI, profile, robot credentials source, web
  site theme and mirror, the fixtures not applicable to the install and a
  summary table. For each fixture it shows the workshop image and pull secrets
  with the mirror, whether the portal and the dashboard served the theme,
  whether the terminals drew with it, its walk with where it read the terminal
  lines, each expected terminal line with
  the line that matched it, each kubectl check with the first lines of its
  output, the console's probes, process and settings, the tunnel, the copy and
  paste cases, each websocket of the websocket step, each action icon checked,
  the titles in the bar of each page checked, the colour modes of the
  dashboard and of the portal, the actions menu, the bar's tooltips, its HTTP
  probes and any problems.
* `report.json` - The same, as data.
* A directory per fixture - Its `result.json`, which holds every line the
  terminals showed during the walk, `log.jsonl`, the event log of the session,
  and screenshots of each instruction page and console probe, and of the
  terminal after each platform's copy and paste cases.

A fixture not applicable to the install has a row of its own in the summary
table, marked `N/A`.

For a fixture with HTTP probes, the summary table counts the probes that passed.
The fixture's section shows a table of its probes, each with its URL, where it
was sent from, the page after which it was sent, what it expected, the status
and `Location` of its last answer, whether the marker was found, how many
requests were sent and whether it passed or failed.

For a fixture with the copy and paste step, the summary table counts the cases
that matched the key behaviour table. A second table shows each case per fixture
and platform, whether it matched, what was observed of what the table judges
and, in brackets, the browser's own action and whether it ran natively or was
simulated.

The fixture's section shows, per platform, the platform its dashboard's frame
reported and what this host's Chrome does for each key unaided. It then shows
each case with what the table says, what was observed, whether they match and
the browser's own action.

The summary table is also printed at the end of the run. Results are gitignored.

Tests
-----

The harness's unit tests need no cluster. They cover finding the cluster in the
CLI's list of local clusters and the router address it is reached on in the
CLI's router status, and the patches that add the theme, the pull secret and the
mirrored image to the platform's custom resources and take them out again.

They also cover the mirrored image and its pull secret, telling a session's pod
that can't pull its image, and the websocket step's probes, its judgement of
them and the websocket frames it sends and reads.

They cover reading a fixture's `fixture.json` and refusing a malformed one, and
the further images of a fixture's workshop files published before it is
deployed. They also cover the HTTP probes from their URL templates to their
judgement and retries, with the probes from the session and the redirects Chrome
hides from their pages, and the terminal lines the walk keeps and matches
against a fixture's expected lines. Those take the rows a long line wraps onto
as one line, and keep a line a terminal shows again as a line of its own.

They cover telling version 4 from 3.x by the cluster's CRDs, and reading the
ingress domain, protocol and web site themes from a 3.x install configuration,
which has to name the run's web site theme. They also cover the install's
version, skipping the fixtures whose `since` names a later one, and reading
robot credentials from a Secret or from the portal's status.

They also cover the terminal colours and font size the web site theme sets,
and judging what the terminals showed of them before and after full screen.
They cover the light and dark modes the theme declares, and judging what the
colour mode menu, the pages and the terminals showed in each mode and in the
next session, what the portal's menu and catalogue showed and whether the
choice carried between the portal and the dashboard, and what the menu of
actions did when opened and closed each way.

They also cover judging the results the walk's actions showed against a
fixture's expected results, what the action icons showed and did against what
a fixture expects of them, and what the bar of the instructions showed against
the titles a fixture expects. They cover publishing a fixture's extension
packages before its workshop files, its further images and its deploy, with a
fixture left undeployed when any of them fails to publish.

To run them, with the tests of the modules in [`lib/`](../lib/) that the harness
shares with the other harnesses, run:

```
cd hack/harnesses/session-acceptance && npm test
```
