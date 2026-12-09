Workshop Samples
================

This directory holds sample workshops used to test Educates. Each one exercises
a feature of the platform, such as a kind of clickable action or the virtual
cluster of a workshop session, which also makes it an example of how a workshop
uses that feature. The samples are not intended for workshop users, and are
listed below by what they test.

The session acceptance harness runs many of the samples as fixtures, driving
real workshop sessions on a local cluster. Its
[README](../hack/harnesses/session-acceptance/README.md#fixtures) says which
sample each fixture uses and what the harness checks in it.

Deploying a sample
------------------

To deploy a sample you need the `educates` CLI and a cluster with Educates
installed, such as a local cluster created with `educates local cluster create`.
Run the commands below from the directory of the sample.

To publish the workshop files of the sample to the local image registry, run:

```
educates workshop publish
```

To deploy the workshop to the training portal `educates-cli`, creating the
training portal if it does not exist, run:

```
educates cluster workshop deploy
```

To open the training portal in your browser, where you can start a workshop
session of the sample, run:

```
educates cluster portal open
```

If the training portal asks for a password, `educates cluster portal password`
shows it.

Note that the `educates cluster` commands above act on the cluster of the
current kube context. To act on a named local cluster instead, add
`--local-cluster <name>` to each of them.

The `lab-extension-packages` sample uses an extension package of its own, which
has to be published to the local image registry before the workshop is deployed.
To publish it, from the directory of the sample run:

```
educates package publish packages/greeter
```

Clickable actions
-----------------

These samples test the clickable actions of workshop instructions, one sample
for each kind of action.

* [lab-dashboard-actions](lab-dashboard-actions/) - A test workshop for
  verifying every dashboard clickable action type, in both the current action
  formats and the deprecated legacy formats.
* [lab-editor-actions](lab-editor-actions/) - A test workshop for verifying
  every editor clickable action type, including opening, creating, copying,
  renaming, closing and deleting files, inserting, replacing and deleting lines
  and selected text, editing YAML and executing editor commands.
* [lab-examiner-actions](lab-examiner-actions/) - A test workshop for verifying
  every examiner clickable action type, including basic pass or fail tests,
  arguments, timeouts, retries, form inputs, autostart, cascade and cooldown.
* [lab-files-actions](lab-files-actions/) - A test workshop for verifying every
  files clickable action type, including file download, download with a custom
  name, download with a preview, copying a file to the clipboard, single file
  upload and multiple file upload.
* [lab-section-actions](lab-section-actions/) - A test workshop for verifying
  every section clickable action type, including section headings, collapsible
  sections, nested sections, hidden sections, sections open by default,
  autostart within sections and the closing of sections by a cascade.
* [lab-terminal-actions](lab-terminal-actions/) - A test workshop for verifying
  every terminal clickable action type, in both the current action formats and
  the deprecated legacy formats.

Workshop content
----------------

These samples test how workshop instructions are rendered and how files reach a
workshop session.

* [lab-markdown-basics](lab-markdown-basics/) - A test workshop for verifying
  the rendering of common Markdown formatting in workshop instructions,
  including headings, text styles, lists, links, code blocks, tables,
  blockquotes and admonition shortcodes.
* [lab-assets-server](lab-assets-server/) - A test workshop for the assets
  server of a workshop environment, which serves static files to workshop
  sessions and generates archives of directories on the fly.

Session features
----------------

These samples test what a workshop session provides besides the workshop
instructions and terminals.

* [lab-extension-packages](lab-extension-packages/) - A test workshop for
  verifying an extension package declared as an image, covering the delivery it
  arrives by, the package hooks, the read only rule and the `bin` directory on
  the `PATH`.
* [lab-session-namespace](lab-session-namespace/) - A test workshop for the
  session namespace of a workshop session, covering role based access control,
  policy enforcement and resource quotas in it. The workshop user deploys a blog
  to it and views the deployment in the Kubernetes web console.
* [lab-ssh-remote-access](lab-ssh-remote-access/) - A test workshop for SSH
  access to a workshop session over the websocket tunnelling proxy, with both
  the `educates tunnel connect` command and the Python reference client.

Virtual clusters
----------------

These samples test virtual clusters, both the builtin virtual cluster of a
workshop session and virtual clusters the workshop user creates with the
vcluster CLI.

* [lab-builtin-vcluster](lab-builtin-vcluster/) - A test workshop for the
  builtin virtual cluster of a workshop session, in which the workshop user is a
  cluster admin and installs nginx with a Helm chart.
* [lab-builtin-vcluster-all-features](lab-builtin-vcluster-all-features/) - A
  test workshop for the options of the builtin virtual cluster, which are an
  ingress controller inside it, the memory of its syncer, objects created in it
  when the session starts and services mapped between it and the host cluster.
* [lab-command-vcluster](lab-command-vcluster/) - A test workshop for a virtual
  cluster the workshop user creates in the session namespace with the vcluster
  CLI, which comes from the vcluster extension package.
* [lab-command-nested-vcluster](lab-command-nested-vcluster/) - A test workshop
  for a virtual cluster the workshop user creates with the vcluster CLI inside
  the builtin virtual cluster of the workshop session.

Routing
-------

These samples expose what they run through an ingress, and so also test how
requests reach a workshop session or its workshop environment. Each also appears
above, under the feature it mainly tests.

* [lab-assets-server](lab-assets-server/) - The assets server, through a public
  ingress with anonymous access.
* [lab-ssh-remote-access](lab-ssh-remote-access/) - SSH connections, through the
  websocket tunnelling proxy on the hostname of the workshop session.
* [lab-session-namespace](lab-session-namespace/) - A blog in the session
  namespace, through an Ingress with no ingress class on
  `blog-<session>.<domain>`.
* [lab-builtin-vcluster](lab-builtin-vcluster/) - The nginx server in the
  virtual cluster, through an Ingress with no ingress class on
  `nginx-<session>.<domain>`, which the virtual cluster syncs to the host
  cluster.
* [lab-builtin-vcluster-all-features](lab-builtin-vcluster-all-features/) - The
  nginx server in the virtual cluster, through the ingress controller inside it
  on `nginx.<session>.<domain>`.
* [lab-command-vcluster](lab-command-vcluster/) - An application in the virtual
  cluster, through an Ingress with no ingress class on
  `hello-<session>.<domain>`, which the virtual cluster syncs to the host
  cluster.
