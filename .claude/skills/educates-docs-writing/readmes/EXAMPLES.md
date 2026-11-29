# READMEs: Examples

Short verbatim passages of the reference for READMEs, each cited as
`<commit>:<path>:<lines>` on the `support/3.7.x` branch. Imitate how they are
built and how they read, not their subjects. Lines are as written, wrapped at
80 columns, and typos are as written too. The reference has no contributor
README: for that kind, imitate the developer docs examples in
`../developer-docs/EXAMPLES.md`, wrapped as these are.

## The front page

The title, one paragraph saying what Educates is and what it is for, then
three sentence-case sections, each one or two sentences ending in a link. The
wrap falls inside link text where it has to.

`0f2a5533:README.md:1-31`

~~~markdown
Educates Training Platform
==========================

The Educates project provides a system for hosting interactive workshop
environments in Kubernetes, or on top of a local container runtime. It can be
used for self paced or supervised workshops. It can also be useful where you
need to package up demos of applications hosted in Kubernetes or a local
container runtime.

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
documenation](developer-docs/README.md).
~~~

## A component stub

The title and one paragraph opening "This directory holds the source code for
...", with one sentence on what the component does.

`98fe1681:lookup-service/README.md:1-6`

~~~markdown
Lookup Service
==============

This directory holds the source code for the Educates lookup service. It
provides a high level REST API for accessing workshops, where workshops may
be spread across one or more training portals, including across clusters.
~~~

The shortest stub names the directory and stops.

`98fe1681:training-portal/README.md:1-4`

~~~markdown
Training Portal
===============

This directory holds the source code for the Educates training portal.
~~~

A directory that exists only to receive files at run time has no title, and
says why it must exist and what breaks without it.

`98fe1681:workshop-images/base-environment/opt/assets/README.md:1-5`

~~~markdown
This is a place holder directory for where workshop files are initially
downloaded before being moved into their final locations. This directory needs
to exist in the workshop image from the outset so it has correct permissions.
If it doesn't, and files are added under it via volume mounts, the directory
may not be created with any write access to the workshop user.
~~~

## A workshop image README

The stub's sentence, the paragraph the image READMEs share on the two ways to
use the image, then straight after it an untagged `Workshop` definition, which
ends the README.

`98fe1681:workshop-images/jdk8-environment/README.md:1-21`

~~~markdown
JDK8 Environment
================

This directory holds the source code for the workshop JDK8 environment image.

It can be used as a base image for constructing a custom workshop image which
includes workshop content, or can be used as the workshop image declared in the
workshop YAML definition, with workshop files pulled down from a GitHub
repository when the workshop session is created.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-java-workshop
spec:
  title: Java Testing
  description: Test of JDK8 environment.
  workshop:
    image: jdk8-environment:*
```
~~~
