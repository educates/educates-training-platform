Workshop Configuration
======================

There are two main components to a workshop. The first is the workshop definition, which defines the setup requirements for deploying the workshop and how to configure the Educates environment for that workshop. The second is the workshop files, consisting of the workshop instructions, setup files for the workshop, and any exercise files required for the workshop.

Workshop setup requirements
---------------------------

Workshop images can be deployed directly to a container runtime. To manage deployments into a Kubernetes cluster, the Educates operator is provided. Configuration for the Educates operator is defined by a ``Workshop`` custom resource definition. When using the workshop template to create the initial files for a workshop, this definition is found in the ``resources/workshop.yaml`` file.

```yaml
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-markdown-sample
spec:
  title: Markdown Sample
  description: A sample workshop using Markdown
  workshop:
    files:
    - git:
        url: https://github.com/educates/lab-markdown-sample
        ref: origin/main
      includePaths:
      - /workshop/**
      - /exercises/**
      - /README.md
  session:
    namespaces:
      budget: small
    applications:
      console:
        enabled: true
      editor:
        enabled: true
```

In this sample workshop files are downloaded from a Git repository hosted on GitHub. This is specified in the ``workshop.files`` section of the workshop definition. The workshop files will be overlaid on top of the standard workshop base image.

As well as the standard workshop base image, Educates also provides workshop base images for working with Java and Python. To select the workshop base image with Java JDK 17 support you would use:

```yaml
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-markdown-sample
spec:
  title: Markdown Sample
  description: A sample workshop using Markdown
  workshop:
    image: jdk17-environment:*
    files:
    - git:
        url: https://github.com/educates/lab-markdown-sample
        ref: origin/main
      includePaths:
      - /workshop/**
      - /exercises/**
      - /README.md
  session:
    namespaces:
      budget: small
    applications:
      console:
        enabled: true
      editor:
        enabled: true
```

In this case the alternate workshop image was specified by setting the ``workshop.image`` property.

As well as selecting one of the alternate workshop base images provided by Educates, you could also nominate a custom workshop image of your own:

```yaml
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-markdown-sample
spec:
  title: Markdown Sample
  description: A sample workshop using Markdown
  workshop:
    image: ghcr.io/educates/lab-markdown-sample:latest
  session:
    namespaces:
      budget: small
    applications:
      console:
        enabled: true
      editor:
        enabled: true
```

When using a custom workshop image it can include the workshop files, or you can still download them separately and overlay them on top.

As well as being used to specify the workshop base image to use and the source of any workshop files, the ``Workshop`` definition is used to configure the workshop environment and workshop session. This includes details such as whether the embedded editor or Kubernetes web console is enabled, but also details such as additional resources to deploy with a workshop environment or session, what memory and storage requirements a workshop session has, or what quota is available when deploying workloads into the Kubernetes cluster.

For more details see the separate documentation on the [Workshop definition](workshop-definition).

(instructions-rendering)=
Instructions rendering
----------------------

Workshop instructions are rendered with Hugo, which generates them as static HTML files using custom layouts provided by Educates. Hugo only supports the use of Markdown. The pages making up the workshop instructions are placed in the ``workshop/content`` directory.

The custom layouts are those of the ``educates`` Hugo theme, which renders the instructions of every workshop. A workshop cannot select another theme, and a ``WORKSHOP_RENDERER_THEME`` environment variable set in its definition is ignored.

If the instructions of a workshop were written for the classic renderer, which Educates no longer supports, the workshop session shows a page saying so in place of the instructions. Such a workshop needs to be converted as described in [converting a classic workshop to Hugo](converting-a-classic-workshop).

(hugo-renderer-configuration)=
Hugo renderer configuration
---------------------------

Specifying the navigation path through the workshop instructions explicitly, in a separate configuration file, is optional.

By default all pages will be included within the navigation path of the workshop instructions. The order in which pages are included will be calculated based on the pathname of the pages within the ``workshop/content`` directory.

If you would prefer instead to use Hugo's default page ordering mechanism, you can add page weight fields in the metadata of each page to dictate ordering. In that case the ordering will be based on page weight followed by page title. To specify the title for a page, you can add a title field in the metadata of each page.

If you would prefer to specify the order of pages via a YAML file, only have certain pages included, or have the option of multiple pathways which can be selected, a ``workshop/config.yaml`` file can be provided which defines this information.

If you elect to use the ``workshop/config.yaml``, the structure it would contain where using it to define the navigation pathways would be as follows:

```yaml
pathways:
  default: workshop

  paths:
    workshop:
      title: "Workshop"

      steps:
      - 00-workshop-overview
      - 01-workshop-instructions
      - 99-workshop-summary

  modules:
    00-workshop-overview:
      title: Workshop Overview
    01-workshop-instructions:
      title: Workshop Instructions
    99-workshop-summary:
      title: Workshop Summary
```

The ``pathways.modules`` section is optional, even when specifying the navigation pathway. Its entries are keyed by the name of a page, and the ``title`` of an entry replaces the title from the front matter of the page in the page heading, in the table of contents and in the bar of the instructions. A page of the pathway without an entry in ``pathways.modules`` uses the title in its own front matter.

If you want multiple possible pathways, you can list the steps for each in separate sections under ``pathways.paths``. The ``pathways.default`` value should specify the default pathway. You can override the workshop title in the ``title`` field of a specific pathway.

A pathway can also give a ``description``, which in the same way replaces the description of the workshop.

To select which pathway is used when the workshop is started, you can set the ``PATHWAY_NAME`` environment variable in the workshop definition to the name of the pathway.

The ``educates workshop render`` command renders the workshop instructions as static HTML, for the same pathway a workshop session would use. To render the instructions for another pathway without editing the workshop definition, run:

```
educates workshop render . --pathway python --output-file python.zip
```

This will render the ``python`` pathway into the ZIP file ``python.zip``. If ``pathways.paths`` does not define the name given, or ``workshop/config.yaml`` defines no pathways, the command fails with an error listing the pathways which are defined.

The data variables listed under ``params``, at the top level and in the selected pathway, take the values a workshop session would give them, from ``value`` and from the entries of ``session.env`` in the workshop definition. An entry of ``session.env`` set through ``valueFrom``, or whose value references another variable as ``$(name)``, is ignored. The data variables only a running workshop session provides, such as ``session_namespace``, are not set.

Note that the static HTML does not include the ``workshop-instructions.css``, ``workshop-instructions.js`` and ``workshop-instructions.html`` files of a training portal theme. This is because the command renders the instructions without a workshop session to download them from.

At the bottom of each page but the last, a "Continue" button takes the workshop user to the next page. On the last page, a "Finish Workshop" button is shown when the ``RESTART_URL`` environment variable gives the workshop session somewhere to return the workshop user to.

The training portal sets ``RESTART_URL``, so that at the completion of a workshop the workshop user is directed back to the training portal. Note that the labels of these buttons cannot be changed.
