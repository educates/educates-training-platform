Session Acceptance Harness
==========================

This directory holds a harness that drives real workshop sessions on a local
cluster the way a workshop user would, and reports what it saw. You can run it
to check a build of Educates on a local cluster of its own, as [running a
harness on a cluster of its
own](../README.md#running-a-harness-on-a-cluster-of-its-own) describes.

Its test training portal takes a web site theme from a Secret in another
namespace, as [the web site theme](#the-web-site-theme) describes. With
`--authenticated-mirror`, its sessions pull the workshop image from a registry
that refuses anonymous pulls, as [the authenticated
mirror](#the-authenticated-mirror) describes.

What it does for each fixture
-----------------------------

For each fixture workshop, the harness takes these steps in order:

* It requests a session from a test training portal of its own, as the portal's
  robot client, checks that the portal serves the web site theme and activates
  the session at once in Chrome.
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
  terminals show and reports each that looks like an error, records the result
  each action shows when the walk leaves its page, and checks that the workshop
  dashboard serves the web site theme.
* When the fixture asks for it, it sends HTTP probes from this host or from a
  page of the session after an instruction page or at the end of the walk, as
  [the probes](#the-probes) describes, and checks that the terminals showed the
  lines it expects.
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
theme, and its walk reached the last instruction page with every action clicked
and no terminal errors. Depending on the fixture, it also has to meet these
conditions:

* For the SSH fixture, the tunnel connected.
* For a fixture with probes, every probe's last answer had the status it
  expects, with its marker in the body when it names one.
* For a fixture with expected terminal lines, each matched at least one line
  the terminals showed during the walk.
* For a fixture with expected action results, each action it names showed the
  result it expects when the walk left its page.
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
  [harnesses README](../README.md) describes.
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
* The router, which `educates local cluster create` makes, running and sending
  the cluster's domain to the cluster, as `educates local router status` shows.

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
once, the quick profile takes about 25 minutes on a laptop, and the full profile
takes longer, since each of the six fixtures with the console holds it for 14
more minutes.

To repeat only what a fix touches, name the fixtures with `--fixtures`, and
shorten or lengthen the hold with `--hold`.

Options
-------

The harness takes these options:

* `--local-cluster <name>` - The named local cluster to drive. An empty value,
  as in `--local-cluster=`, selects the default local cluster.
* `--cli <path>` - The `educates` CLI of the build under test.
* `--profile quick|full` - The [profile](#profiles) of the run.
* `--fixtures <a,b,...>` - Run only these fixtures.
* `--list-fixtures` - Print the fixtures and exit.
* `--hold <duration>` - Hold each console this long instead, as `90s` or `5m`.
* `--parallel <n>` - The number of sessions driven at once, 3 by default.
* `--out <dir>` - Where the report goes, by default `results/<time>-<cluster>`
  in this directory.
* `--portal <name>` - The test portal's name, `session-acceptance` by default.
* `--authenticated-mirror` - Pull the workshop image from [the authenticated
  mirror](#the-authenticated-mirror).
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

Sessions are requested through the portal's REST API as its robot client. The
robot credentials come from the Secret the status of the `TrainingPortal` names
under `status.educates.credentialSecrets.robot`, in the portal's namespace, with
the keys `username`, `password`, `client-id` and `client-secret`. The report
names the Secret.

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

Changing `spec.themes` upgrades the session-manager chart, which the operator
does in a few seconds while the session manager keeps running. At the end the
harness takes the theme out of `spec.themes`, which removes the chart's
`SecretCopier` and with it the copy in `educates`, and deletes the theme's
namespace. A theme an interrupted run left is replaced by the next run's.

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
  output, which a command an action types is not, so that a learner's own
  `curl` counts only when it shows the page.
* `expectActionResults` - The result actions have to show when the walk leaves
  their page, `success` or `failure`, keyed by the page's slug and then by the
  action's title as the page shows it, prefix included. For example,
  `lab-examiner-actions` expects `"Examiner: Verify test fails"` on
  `01-basic-test` to show `failure`. An action still running shows `pending`,
  and one that never ran, `not run`, and neither passes.
* `packages` - Directories of the fixture's workshop files, each holding the
  source of an extension package that the harness publishes before it deploys
  the fixture, as [the extension packages](#the-extension-packages) describes.
* `probes` - HTTP requests sent from this host or from a page of the session,
  each with the answer it expects, as [the probes](#the-probes) describes.
* `since` - The platform version the fixture needs, as a string such as `"4.0"`.
  The harness checks its form and keeps it with the fixture, and runs the
  fixture whatever version it names.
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
to the local registry with `educates workshop publish`, tagged with the
cluster's name, and deploys the workshop.

A fixture with neither a `sample` nor `files` uses files already published, as
`lab-k8s-fundamentals` does. The fixtures are:

* `lab-k8s-fundamentals` - `lab-k8s-fundamentals` 9.0 from its published files
  image, with kubectl under the default `admin` role and the console. A probe at
  the end of the walk expects the blog, which the workshop exposes on
  `blog-<session>.<domain>` through an Ingress, to answer HTTP 200 with its
  title over `http://`. Two probes from the session expect its slides, on
  reveal.js 4.x, to answer with their title slide, and the reveal.js 4.x script
  they load, `dist/reveal.js`, to be served.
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
  reveal.js 3.x and a page whose action opens the Slides tab. After that page, a
  probe from the session expects the slides to answer HTTP 200 with their title
  slide. Note that the base image bundles no reveal.js 3.x, so the slides' own
  page is served but the reveal.js files it loads are not.
* `terminal-vcluster` - The terminal actions sample with a virtual cluster,
  where kubectl and the console use the virtual cluster.
* `ssh-tunnel` - The SSH remote access sample, which connects back over the
  tunnel from inside the session, and from this host with the CLI under test.
* `terminal-copy-paste` - The terminal actions sample under the default `admin`
  role, with the terminal copy and paste step.
* `gateway-websockets` - The editor actions sample, with the websocket step. Its
  own files add a websocket echo server behind the `session.ingresses` entries
  `ws-session`, with the `session` authentication type, and `ws-open`, with
  `none`.
* `lab-command-vcluster` - The `lab-command-vcluster` sample, where the workshop
  user creates a virtual cluster in the session namespace with the vcluster CLI
  and exposes a deployment in it through an Ingress with no class, which the
  virtual cluster syncs to the host cluster. A probe after its instruction page
  expects the deployment to answer HTTP 200 with its title on
  `hello-<session>.<domain>` over `http://`. The probe also holds the walk until
  the deployment answers, so that the terminals show the CLI's version and a
  line of the page the workshop's `curl` fetched, which the fixture expects.
* `lab-command-nested-vcluster` - The `lab-command-nested-vcluster` sample,
  where the workshop user creates a virtual cluster with the vcluster CLI inside
  the session's own virtual cluster and deploys an application in it. The
  terminals have to show the CLI's version and that the virtual cluster was
  created.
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

Most samples turn the session token off, and each fixture built from one turns
it on, so its session has a service account token, as most workshops do.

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
`educates package publish <directory> --image-tag <cluster name>` with the CLI
under test. This will publish the package to `localhost:5001` under the name its
manifest gives, tagged with the cluster's name as the workshop files are. The
fixture's definition names it under `$(image_repository)`, with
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

The probes
----------

A fixture whose `fixture.json` lists `probes` has each sent as an HTTP `GET`, by
default from this host to the router address, naming the URL's host in the TLS
server name and the `Host` header. For example, the probe of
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
  in the first megabyte of the body.
* `after` - The slug of the instruction page after which the probe is sent,
  once the walk has clicked the page's actions. Without it, the probe is sent at
  the end of the walk.
* `from` - Where the probe is sent from, `host` for this host, the default, or
  `session` for a page of the session in Chrome, with the session's login.

A probe never follows a redirect, so a `301` where a `200` was expected fails
it, and the report shows the `Location` it pointed to. The probe is sent every 5
seconds until an answer passes, for up to 3 minutes, and judged on its last
answer. This is because an Ingress can take a moment to be served after the
workshop creates it. Each request waits 15 seconds for an answer.

Note that a probe over HTTPS doesn't verify the server's certificate, as the
harness's Chrome accepts it. The report gives each probe's URL, and with it the
protocol the probe used.

A probe naming a page the walk never finished is not sent and fails, so that
every probe a fixture lists shows in the report.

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
mapping of the cluster's names to the router address in Chrome, hold only for
that domain.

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
  to the router address, naming the entry's hostname. An entry with the `none`
  authentication type has to connect and echo, and one with the `session` type
  has to refuse the upgrade with HTTP 401.

The step then sends the upgrade request without a login to the editor, when the
workshop has it, and to the terminal endpoint, `/terminal/server` on the
session's hostname. Both have to refuse it with HTTP 401.

Note that the requests without a login are sent from this host because a browser
hides the status of a refused upgrade.

The report
----------

The results directory holds the following:

* `report.md` - The run's cluster, CLI, profile, robot credentials source, web
  site theme and mirror, and a summary table. For each fixture it shows the
  workshop image and pull secrets with the mirror, whether the portal and the
  dashboard served the theme, its walk and each expected terminal line with
  the line that matched it, each kubectl check with the first lines of its
  output, the console's probes, process and settings, the tunnel, the copy and
  paste cases, each websocket of the websocket step, its HTTP probes and any
  problems.
* `report.json` - The same, as data.
* A directory per fixture - Its `result.json`, which holds every line the
  terminals showed during the walk, `log.jsonl`, the event log of the session,
  and screenshots of each instruction page and console probe, and of the
  terminal after each platform's copy and paste cases.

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

They cover reading a fixture's `fixture.json` and refusing a malformed one, the
HTTP probes from their URL templates to their judgement and retries, with the
probes from the session and the redirects Chrome hides from their pages, and the
terminal lines the walk keeps and matches against a fixture's expected lines.

They also cover judging the results the walk's actions showed against a
fixture's expected results, and publishing a fixture's extension packages before
its workshop files and its deploy, with a fixture left undeployed when one fails
to publish.

To run them, with the tests of the modules in [`lib/`](../lib/) that the harness
shares with the other harnesses, run:

```
cd hack/harnesses/session-acceptance && npm test
```
