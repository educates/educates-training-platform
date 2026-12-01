# Developer Docs: Examples

Short verbatim passages of the reference for developer docs, each cited as
`<commit>:<path>:<lines>` on the `support/3.7.x` branch. Imitate how they are
built and how they read, not their subjects. Long lines are as written: each
paragraph and list item is a single line. Typos are as written too, and are
not style.

## A document opening

The title, one paragraph telling the contributor what to do first, with "our"
and "us" for the project team, then the first section, which states its
prerequisite with the recommendation and its reason.

`98fe1681:developer-docs/build-instructions.md:1-9`

~~~markdown
Build Instructions
==================

If you are hoping to contribute to Educates, before you attempt to build a local version of Educates and start modifying any code, read our [contribution guidelines](../CONTRIBUTING.md) and reach out to us to discuss any changes you are considering.

Local Kubernetes environment
----------------------------

To do development on the core Educates platform you will need access to a Kubernetes cluster. For this we recommend you use a local Kubernetes cluster created using [Kind](https://kind.sigs.k8s.io/). Rather than you create this Kind cluster yourself, you can create it using the `educates` CLI. This will ensure that the Kind cluster is setup properly for how the Educates code is structured for doing local development.
~~~

## A procedure

"To ..., you can run:", the command alone in an untagged fence, then "This will
..." saying what it does. Sibling make targets share one fence, `...` standing
for the rest, and the Makefile is linked by its relative path.

`06b85672:developer-docs/build-instructions.md:100-117`

~~~markdown
To build the container images for the Educates training platform you can run:

```
make push-core-images
```

This will trigger the building of the container images and push the resulting images to the local docker image registry.

Targets for make are also available for building and pushing to the local docker image registry individual container images.

```
make push-session-manager
make push-secrets-manager
make push-training-portal
...
```

See the [Makefile](../Makefile) for more details of the make targets that are available.
~~~

## A sentence carried on after a fence

The commands are the objects of one sentence, which carries on in lower case
after each fence and ends on what the contributor then has to do.

`98fe1681:developer-docs/build-instructions.md:44-56`

~~~markdown
If you need to delete the local docker image registry and redeloy it, you can run:

```
educates local registry delete
```

to delete it, and:

```
educates local registry deploy
```

to recreate it. You will however need to push any previously built images to the local docker image registry again if this is done.
~~~

## A caveat

Two "Note that" paragraphs on what a command costs and what it leaves undone,
the second ending on the limitation stated plainly.

`98fe1681:developer-docs/build-instructions.md:215-217`

~~~markdown
Note that this will run `docker system prune` rather than `docker image prune`, which will also result in unused docker networks and volumes being cleaned up.

Also note that this doesn't reclaim space used by the image cache of `containerd` on the Kubernetes cluster nodes. If you are doing a lot of work on Educates, especially changes to the workshop base images and you deploy workshops using many successive versions of the images, eventually you can run out of storage space due to the `containerd` image cache. In this case there isn't really anything simple you do can except for deleting the Kubernetes cluster and starting over.
~~~

## Maintainer obligations

What a maintainer has to do, stated with "should", the enumeration as `*`
bullets, and repository directories and files linked by relative path.

`e4cffaa0:developer-docs/release-procedures.md:6-15`

~~~markdown
Updates to the Documentation
----------------------------

Before any release is performed, documentation should first be updated for any changes being made in the release. Documentation updates should consist of:

* Additions or updates to core documentation related to any new features or changes.
* Addition of release notes for the release. This should be added to the [project-docs/release-notes](../project-docs/release-notes) directory.
* Link the release notes into the documentation table of contents. This should be added to [project-docs/index.rst](../project-docs/index.rst).

Where changes are non trivial or need further explanation, the release notes should include a cross reference to other parts of the documentation describing the feature.
~~~

## An index

A list of term and description joined by a spaced hyphen, then a paragraph of
one sentence for each document, its link text the document's title in lower
case.

`e4cffaa0:developer-docs/README.md:1-19`

~~~markdown
Developer Documentation
=======================

The Educates project consists of the following Git repositories:

* Educates Training Platform - https://github.com/educates/educates-training-platform
* Educates GitHub Actions - https://github.com/educates/educates-github-actions

The Educates Training Platform repository (this repository), holds all source code for building and making releases of the core platform, as well as documentation.

The Educates GitHub Actions repository holds GitHub actions to assist in publishing workshops to GitHub container registry.

If wanting to contribute to Educates, you can build and deploy a local copy of Educates by following the [build instructions](build-instructions.md).

For details on the design of Educates and how it works check out notes on it's [platform architecture](platform-architecture.md).

If you want to learn about future directions the Educates project may take, check out the [project roadmap](project-roadmap.md).

For maintainers, steps required to create a release of Educates are detailed in the [release procedures](release-procedures.md).
~~~
