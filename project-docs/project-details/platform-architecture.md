Platform Architecture
=====================

The architecture of Educates can be looked at as three layers. The first is how workshop content is authored and distributed, the second is what a workshop user gets when they start a workshop session, and the third is how the platform is deployed and manages workshop sessions at scale.

Each layer is described in turn below, starting with a high level view before going into the internals of a deployment to Kubernetes.

![](platform-conceptual-overview.png)

Content authoring and distribution
----------------------------------

Workshop content is authored as a set of Markdown files that provide the step-by-step instructions a workshop user will follow. These are accompanied by configuration files that define the workshop metadata, the runtime environment required, any resources that should be pre-created and the access controls to apply.

Content is rendered into the workshop dashboard using Hugo, which generates static HTML from the Markdown source using custom layouts provided by Educates.

When a workshop session starts, the workshop content is downloaded from where it is hosted. The main ways of hosting workshop content are:

* A hosted Git repository, from which the workshop content is cloned using the URL specified in the workshop definition.
* An OCI-compatible image registry, from which an OCI image artefact holding the workshop content is pulled and its content extracted.
* A web server at any location reachable over HTTP, from which an archive of the workshop content is downloaded using the URL specified.

In addition to the content files, a workshop can use a custom container image that bundles the content along with any additional tools, language runtimes or CLI utilities that the workshop user will need during the workshop.

The workshop session
--------------------

When a workshop user starts a workshop, they are given their own isolated workshop session. The primary interface is the workshop dashboard, which is displayed in their web browser.

The dashboard is split into two halves, with the instructions panel on the left and a set of tabbed views on the right.

![](session-environment-overview.png)

The instructions panel renders the workshop Markdown as formatted instructions. Commands embedded in the instructions can be annotated as clickable, so that clicking them automatically executes the command in the correct terminal. Text snippets can be marked as copyable, so that clicking them copies the text to the browser clipboard.

Alongside the instructions, the dashboard provides:

* One or more terminal sessions, which connect to the workshop container and provide a shell where the workshop user can run commands.
* An embedded editor, an IDE based on VS Code, which can be enabled to give the workshop user a graphical editor for working with files during the workshop.
* A Kubernetes web console, using the Kubernetes dashboard, which can be enabled in Kubernetes-focused workshops for browsing and interacting with cluster resources.
* Slides displayed alongside the instructions for instructor-led workshops, made with HTML-based presentation tools such as ``reveal.js`` or ``impress.js``, or embedded as a PDF.
* Additional web-based applications specific to the workshop topic, integrated into the dashboard as extra tabs.

Workshop environment options
----------------------------

Behind the dashboard, each workshop session is connected to a runtime environment. The level of infrastructure access is configured for each workshop, depending on what the topic requires.

In the simplest case, the workshop user works inside a single container. This is the baseline for every workshop session, and is suitable for workshops on programming languages, CLI tools or applications that don't require Kubernetes.

A workshop session can be given a dedicated namespace in a shared Kubernetes cluster. Resource quotas and role based access control (RBAC) are applied to prevent workshop users from interfering with each other. This is suitable for workshops that involve deploying workloads to Kubernetes without needing cluster-level access.

If the workshop user needs full cluster-level access, including cluster admin privileges, each workshop session can be given its own virtual Kubernetes cluster using [vcluster](https://www.vcluster.com/), without provisioning a separate physical cluster.

A local virtual machine running on the Kubernetes nodes can be provisioned using [KubeVirt](https://kubevirt.io/), giving the workshop user a complete Linux environment with administrator access.

A remote virtual machine on an external infrastructure provider can be provisioned from a workshop session, through an integration with an infrastructure management operator such as [Crossplane](https://www.crossplane.io/).

These options can be combined. A single workshop can give the workshop user access to a container, a Kubernetes namespace and a virtual machine at the same time if the training material calls for it.

Deployment to Kubernetes
------------------------

The primary deployment model for Educates is to a Kubernetes cluster. In this mode, a Kubernetes operator manages the lifecycle of workshops and user sessions. The operator is controlled through a set of custom resource types specific to Educates.

In a typical deployment, an administrator loads one or more ``Workshop`` definitions into the cluster, specifying where the content is hosted and what environment each workshop requires. The administrator then creates a ``TrainingPortal`` resource, which triggers the deployment of a web-based training portal that can serve one or more workshops.

When a workshop user accesses the training portal and selects a workshop, the training portal creates a ``WorkshopSession``, or allocates one from a reserve pool, and the workshop user is redirected to their own isolated workshop session.

![](architectural-overview.png)

The custom resource types involved are:

* ``Workshop`` - Defines a workshop, including where the content is hosted, such as a Git repository, an OCI image or a web server, and any additional tools required. It also lists the resources to be pre-created for each workshop session or shared across all workshop sessions, and the resource quotas and access roles for the workshop.
* ``TrainingPortal`` - Triggers the deployment of a training portal instance. A training portal can provide access to one or more distinct workshops, and handles user registration and session management, as well as providing a REST API for programmatic access.
* ``WorkshopEnvironment`` - Created by the training portal to set up the environment for a particular workshop, including a namespace for shared resources and the infrastructure needed to run workshop sessions.
* ``WorkshopSession`` - Created by the training portal to provision an individual workshop session within a workshop environment. Workshop sessions can be pre-created in reserve for fast allocation, or created on demand.

Each workshop session is associated with one or more Kubernetes namespaces. RBAC applied to a unique Kubernetes service account for the session ensures that the user can only access the namespaces and resources that the workshop allows.

The training portal also exposes a REST API, allowing custom front ends to be created that integrate with external identity providers and provide an alternate way of browsing and launching workshops.

Local deployment
----------------

For quick local use, a single workshop can be run directly using a container runtime such as Docker (or any runtime with a compatible API), without needing a full Kubernetes cluster. This is useful for trying out a workshop, running a product demo on a laptop or where Kubernetes is not available.

In this mode the workshop runs in a single container, and no Kubernetes namespace, virtual cluster or virtual machine is created for the workshop session. If the workshop needs a Kubernetes cluster, ``educates docker workshop deploy`` can give it access to an existing Kind cluster, or to the cluster a kubeconfig file names.

For workshop content development, the Educates CLI can create a local Kubernetes cluster using Kind, deploy Educates into it and provide a fast iteration workflow backed by a local image registry. This gives content authors the full platform experience on their own machine, including Kubernetes namespaces and all the dashboard features.

The Educates CLI
----------------

The ``educates`` command line tool simplifies common operations across both local and hosted deployments.

For local development, ``educates create-cluster`` creates a Kind cluster with Educates installed. The ``educates deploy-workshop`` and ``educates delete-workshop`` commands manage workshops, and ``educates browse-workshops`` opens the training portal in a browser.

For content authoring, ``educates new-workshop`` generates a new workshop from a template, and ``educates publish-workshop`` builds and publishes workshop content to an image registry.

For hosted Kubernetes clusters, the CLI can perform opinionated installs of Educates to infrastructure providers such as Amazon EKS and Google GKE.

For production deployments, administrators will typically work directly with the Kubernetes custom resources for full control over the configuration.
