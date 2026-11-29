Project Overview
================

Educates is a platform for hosting hands-on, interactive workshop environments. Each workshop user gets their own isolated session with step-by-step instructions, integrated terminals, an embedded VS Code editor and access to whatever runtime environment the workshop requires, from a simple container through to a full virtual machine.

Educates can be deployed to a Kubernetes cluster to host workshops at scale, or a single workshop can be run locally using a container runtime such as Docker. Whether you are running a supervised workshop at a conference, providing self-paced training through a public learning portal or packaging up a product demo, Educates gives every workshop user a real, live environment to work in.

Although Educates was originally created to support a team of developer advocates who needed to train users in Kubernetes and showcase developer tools, it can be used to teach any topic, such as web applications, databases, programming languages, DevOps tooling or anything else that benefits from a hands-on environment.

Source code repositories
------------------------

The source code repository for the Educates training platform can be found at:

* [https://github.com/educates/educates-training-platform](https://github.com/educates/educates-training-platform)

Latest project release
----------------------

To determine what is the most recent released version of Educates, see:

* [https://github.com/educates/educates-training-platform/releases/latest](https://github.com/educates/educates-training-platform/releases/latest)

Getting help with Educates
--------------------------

If you have questions about using Educates, use the `#educates` channel under
the [Kubernetes community Slack](https://kubernetes.slack.com/).

If you have found a bug in Educates or want to request a feature, you can use
our [GitHub issue
tracker](https://github.com/educates/educates-training-platform/issues).

Use case scenarios
------------------

Educates has been designed to support a range of training and demo scenarios.

A supervised workshop is run at a conference, at a customer site or online. The workshop has a set time period and a known maximum number of workshop users, and once the training has completed, the Kubernetes cluster created for the workshop can be destroyed.

A temporary learning portal makes short workshops available as hands-on demos at a conference vendor booth. Workshop users select a topic and work through the workshop on demand, and their workshop session is destroyed when they finish to free up resources. The cluster is torn down when the event ends.

A permanent learning portal is similar to a temporary learning portal, but is run on an ongoing basis as a public web site where anyone can come and learn at any time.

For personal training or demos, an individual runs a workshop on their own Kubernetes cluster to learn a topic, or uses a workshop packaged as a product demo to present to a customer. For quick local use, a single workshop can also be run directly using a container runtime such as Docker, without needing a full Kubernetes cluster.

Workshop environment options
----------------------------

Each workshop session can be configured with the level of infrastructure access that the topic requires.

In the simplest case, the workshop user works inside a single container only. This is suitable for workshops on programming languages, CLI tools or applications that don't need Kubernetes.

With a Kubernetes namespace, the workshop user gets a dedicated namespace in a shared Kubernetes cluster, with resource quotas and role based access control (RBAC) applied. This is suitable for workshops that involve deploying workloads to Kubernetes without needing cluster-level access.

With a virtual Kubernetes cluster for each workshop session, created using [vcluster](https://www.vcluster.com/), the workshop user has full cluster-level access, including cluster admin privileges, without the cost of provisioning a separate physical cluster.

A local virtual machine running on the Kubernetes nodes can be provisioned using [KubeVirt](https://kubevirt.io/), giving the workshop user a complete Linux environment with administrator access.

A remote virtual machine on an external infrastructure provider can be provisioned from a workshop session, through an integration with an infrastructure management operator such as [Crossplane](https://www.crossplane.io/).

These options can be combined, so a single workshop can give the workshop user access to a container, a Kubernetes namespace and a virtual machine at the same time if the training material calls for it.

Workshop content and the user experience
----------------------------------------

Workshop instructions are written as Markdown files. Content can be distributed from a hosted Git repository, an OCI-compatible image registry or a plain web server. The instructions are rendered using Hugo and displayed alongside the live environment of the workshop user in an integrated dashboard.

The workshop dashboard provides a number of features for working through the instructions.

Commands in the instructions can be annotated as clickable, so that when the workshop user clicks on a command it is automatically executed in the correct terminal, avoiding mistakes from manual entry.

Text snippets can be marked as copyable, so that clicking them copies the text to the browser clipboard, ready for pasting into a terminal or other application.

One or more integrated terminals are available directly in the dashboard.

An embedded editor, an IDE based on VS Code, can be enabled for the workshop user to edit files during the workshop.

A Kubernetes web console for interacting with the Kubernetes cluster can be enabled for Kubernetes-focused workshops.

A slide deck can be included alongside the instructions to support instructor-led workshops. HTML-based presentation tools such as ``reveal.js`` or ``impress.js`` can be used, or a PDF can be embedded.

Additional web-based applications specific to the topic of the workshop can be integrated into the dashboard as custom dashboard tabs.

For more details on how the platform is structured, including content distribution, the workshop dashboard, deployment to Kubernetes and local deployment, see the [Platform Architecture](platform-architecture) page.
