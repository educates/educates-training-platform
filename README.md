Educates Training Platform
==========================

Educates is a platform for hosting interactive workshop environments, in a
Kubernetes cluster to host workshops at scale, or on a local container runtime
such as Docker to run a single workshop. Each workshop user gets their own
workshop session, with the workshop instructions alongside terminals, an
embedded VS Code editor and whatever environment the workshop needs, from a
single container through to a virtual machine. It can be used for supervised or
self paced workshops on any topic, and for packaging up demos of a product as a
live environment rather than slides and screenshots.

![Workshop dashboard with
terminal](project-docs/project-details/dashboard-terminal.png)

Key capabilities
----------------

Workshop content is written as Markdown files and can be distributed from a Git
repository, an OCI image registry or a web server. The workshop instructions are
shown in a workshop dashboard beside the workshop user's live environment. They
can include clickable actions which run commands in a terminal, embedded slide
presentations and text snippets the workshop user can copy.

Each workshop session can be given the access to infrastructure that the topic
of the workshop needs:

* A single container, for workshops on programming languages, command line
  tools or applications which do not need Kubernetes.
* A namespace of its own in a shared Kubernetes cluster, with resource quotas
  and RBAC applied, for workshops which deploy workloads to Kubernetes.
* A virtual Kubernetes cluster for each workshop session, using
  [vcluster](https://www.vcluster.com/), giving access at cluster level without
  the cost of a separate cluster.
* A virtual machine running on the Kubernetes nodes, using
  [KubeVirt](https://kubevirt.io/), giving the workshop user a full Linux
  environment with administrator access.
* A virtual machine on an external infrastructure provider, provisioned from
  the workshop session through an operator such as
  [Crossplane](https://www.crossplane.io/).

These can be combined, so that one workshop can give the workshop user a
container, a Kubernetes namespace and a virtual machine at the same time.

When deployed to Kubernetes, Educates provides a training portal where workshop
users can browse the available workshops and start workshop sessions on demand.
A REST API lets you build a custom front end for the training portal, or
integrate it with an external identity provider.

Quick start
-----------

To create a local Educates environment, install the Educates CLI and run:

```
educates local cluster create
```

To deploy a sample workshop and open the training portal in your browser, run:

```
educates deploy-workshop -f https://github.com/educates/lab-k8s-fundamentals/releases/latest/download/workshop.yaml
educates browse-workshops
```

The quick start guide in the [Educates user
documentation](https://docs.educates.dev/) covers the host requirements and the
configuration options.

Educates documentation
----------------------

For detailed instructions on how to deploy and make use of Educates see the
[Educates user documentation](https://docs.educates.dev/).

Getting help with Educates
--------------------------

If you have questions about using Educates, use the `#educates` channel under
the [Kubernetes community Slack](https://kubernetes.slack.com/).

If you have found a bug in Educates or want to request a feature, you can use
our [GitHub issue
tracker](https://github.com/educates/educates-training-platform/issues).

Contributing to Educates
------------------------

If you would like to contribute to Educates, check out our [contribution
guidelines](CONTRIBUTING.md) and [developer
documentation](developer-docs/README.md).

Adopters of Educates
--------------------

If you are using Educates in your organization, you can let us know by adding it
to our [list of adopters](ADOPTERS.md).
