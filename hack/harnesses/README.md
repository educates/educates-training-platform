Harnesses
=========

This directory holds harnesses that check Educates by hand on local kind
clusters, or on the cluster of a kube context, driving them the way a user
would. They are not run in CI.

The harnesses cover what unit tests and render checks do not. The
session-manager's handlers, the training portal and tunnel-manager have almost
no tests, and the lookup-service's tests run it against a fake training portal.
Checks that only rendered resources or ran fixtures have also missed real
defects.

The harnesses are:

* [session-acceptance](session-acceptance/README.md) - Real workshop sessions,
  requested from a test portal and walked in Chrome. It checks instruction
  actions, kubectl inside the workshop container, the console, the SSH tunnel,
  the terminals' copy and paste shortcuts under each platform, websockets
  through the session's ingresses with and without the session's login, what
  an endpoint answers over HTTP, the lines the terminals have to show, a web
  site theme taken from a Secret in another namespace and, on request, a
  workshop image pulled from an authenticated registry mirror.
* [lookup-acceptance](lookup-acceptance/README.md) - The lookup service across
  two named local clusters it creates and deletes itself. It checks that new
  sessions alternate between two portals of equal capacity, and that a returning
  user gets their session back.
* [pod-security-parity](pod-security-parity/README.md) - The Kyverno cluster
  policies the session-manager chart bundles, against Pod Security Admission.
  It dry runs the same pods at the `baseline` and `restricted` levels under
  both, and checks that Kyverno admits and denies what Pod Security Admission
  does.

Running a harness on a cluster of its own
-----------------------------------------

A harness runs against a local cluster, the default one or a named one, selected
with `--local-cluster <name>` or `EDUCATES_LOCAL_CLUSTER`, as the `educates` CLI
selects it. `session-acceptance` can also run against the cluster of any kube
context, running version 4 or 3.x, selected with `--context <name>` and reached
on the address given with `--ingress-address`, as its
[options](session-acceptance/README.md#options) describe.

To check a build without touching the clusters you already run, you can build
it, give it a named cluster of its own with `local-cluster.sh`, run the harness
against that cluster and delete the cluster when you are done, by running:

```
make local-build PACKAGE_VERSION=mytag
hack/harnesses/local-cluster.sh create mycheck --tag mytag
hack/harnesses/session-acceptance/run.sh --local-cluster mycheck
hack/harnesses/local-cluster.sh delete mycheck
```

Every command runs to completion without prompting, so an agent or a
script can drive the whole sequence.

A harness that needs more than one cluster, as `lookup-acceptance` does,
creates its clusters itself with `local-cluster.sh` and deletes them at the
end, so it takes the build tag instead of a cluster:

```
make local-build PACKAGE_VERSION=mytag
hack/harnesses/lookup-acceptance/run.sh --tag mytag
```

Every local cluster is served through the router the CLI runs, on the one
router address, which sends each request to the cluster that owns the name
it asks for, so a cluster takes no host address of its own. A harness that
reaches a local cluster without the host's resolver, as a harness's Chrome or
its own requests do, sends them to the router address it reads from
`educates local router status`, as "Router address" in the local
environment guide describes. The cluster of a kube context is reached on the
address given with `--ingress-address` instead.

The cluster helper
------------------

`local-cluster.sh` brings up a named local cluster from a local build and
removes it again:

```
local-cluster.sh create <name> --tag <tag> [--domain <domain> | --insecure] [--cli <path>]
local-cluster.sh delete <name> [--cli <path>]
local-cluster.sh show <name>
```

`create` takes the cluster's name, the `PACKAGE_VERSION` of the build and the
CLI that build produced, which defaults to this checkout's
`client-programs/bin/educates-<os>-<arch>`. Before it changes anything it checks
that the CLI reports that version, that the local registry holds the build's
images under that tag and that the cluster has no config yet.

It then writes the cluster's config with `educates local config init`, records
that it created the cluster in the cluster's folder of the CLI data home and
runs `educates local cluster create`. A CLI built by `make local-build` deploys
the images of its own build, so the cluster runs exactly that build and the
shared `:latest` images stay as they are.

The cluster takes no host address of its own. The CLI serves every local cluster
through its router, on the router address, and sends each request to the cluster
that owns the name it asks for, as "Running several local clusters" in the local
environment guide describes. The only thing two local clusters can clash on is a
domain, and `educates local cluster create` refuses a domain another local
cluster claims, before it creates the kind cluster.

The domain defaults to `<name>.educates.test`. A domain under `educates.test` is
served over HTTPS with a certificate the CLI issues from the CA root in its
secrets cache, and resolves on the host through the local DNS resolver and
`/etc/resolver/educates.test`, as for the default cluster.

With `--insecure`, the cluster is served over plain HTTP instead, as the quick
start's default install is. You can use it for a check that needs plain HTTP,
such as of a session where the browser's clipboard API is undefined, as it is on
any page served over plain HTTP.

With `--insecure`, `create` writes the config without `ingress.domain`, so the
CLI serves the cluster on its name under the `nip.io` name of the router
address, such as `mycheck.10-10-10-1.nip.io` for the router address
`10.10.10.1`, and defaults `ingress.insecure` to true, as "The ingress domain",
under "Running several local clusters" in the local environment guide,
describes. The name resolves through public DNS, and the CLI mints no CA key
pair for the cluster.

Note that `--insecure` needs the router address to be an IPv4 address, since
`nip.io` names only those, and that it can't be given with `--domain`.

Kind makes the cluster it creates the current kube context. `create` puts back
the current context there was before, or none, so other terminals keep their
cluster, and you reach the new cluster through its own context,
`kind-educates-<name>`.

When `create` fails before the kind cluster exists, it removes the config it
wrote. When it fails later, it leaves the cluster for inspection and says how to
delete it.

`delete` runs `educates local cluster delete` and `educates local config delete`
for the named cluster, which leaves every other local cluster and the shared
registry, registry mirrors, DNS resolver and router as they were, and refreshes
the resolver and the router so they stop serving the cluster's domain. It
refuses a cluster `create` did not create, so it never removes a cluster someone
made by hand.

It also removes, with `educates local secrets remove`, the CA key pair the CLI
minted for the cluster's domain, `<domain>-ca-key-pair` in the CLI's secrets
cache, when `create` led to it being minted. `create` records the key pair in
its marker only when the cache had none for the domain before. A key pair that
was cached before `create`, the root CA, its CA certificate and every other
cluster's key pair stay as they are, and so does the key pair while another
local cluster still serves the domain.

`show` prints what `create` recorded, which is the build tag, the CLI, the
domain, whether the cluster is served over plain HTTP, the kube context and the
CA key pair `delete` removes, if any.

Adding a harness
----------------

To add a harness, give it a subdirectory of its own here, holding everything it
needs. That is its code, dependencies, fixtures and a README saying what it
checks, what it needs on the host and how to run it without prompts. Then add it
to the list of harnesses above.

A harness drives a local cluster selected the way the CLI selects one, or
creates the clusters it needs with `local-cluster.sh`, so it works with
`local-cluster.sh` and needs no change to another harness.

Code that more than one harness needs, such as the code that reads the output of
`educates local cluster list` and `educates local router status`, goes in `lib/`
instead, as a module each harness imports by its relative path. A module there
uses only Node's builtin modules, so it needs no `package.json` or dependencies
of its own. Its tests sit beside it, and the `npm test` of every harness that
imports it runs them.

A Node harness pins its Node version for Volta in its `package.json`, with
`volta pin node@<version>`, and pins its dependencies exactly with a
committed `package-lock.json`. Its results go in a gitignored directory of
its own, never in a tracked path.
