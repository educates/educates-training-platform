# Release Notes: Examples

Short verbatim passages of the reference for release notes, each cited as
`98fe1681:<path>:<lines>` on the `support/3.7.x` branch. Imitate how they are
built and how they read, not their subjects. Lines are as written, wrapped at
80 columns with a two-space hanging indent, except in 2.0.0, which predates
the wrapping.

## A new feature

"Added ..." and what was added, in one line when that says it all.

`98fe1681:project-docs/release-notes/version-2.1.0.md:41`

~~~markdown
* Added `docker-compose` CLI extension for `docker` to the workshop base image.
~~~

"When using ..., it is now possible to ...", the limit the reader has to work
within, then the docs link.

`98fe1681:project-docs/release-notes/version-2.5.0.md:11-16`

~~~markdown
* When using `files:download-file` and `files:copy-file`, it is now possible to
  supply a `url` property giving an alternate backend from which the file should
  be downloaded. Because of cross domain restrictions, the hostname for the
  alternate backend service must fall within the same parent ingress domain used
  by Educates. For more details see [Clickable actions for file
  download](clickable-actions-for-file-download).
~~~

## A change

"The `x` ..." and what it is now, in a sentence.

`98fe1681:project-docs/release-notes/version-3.0.0.md:70-71`

~~~markdown
* The `educates admin config` group of commands is now accessible using
  `educates local config`.
~~~

## A bug fix

"When ...", what went wrong in the past tense and what it caused, then the fix
with "now".

`98fe1681:project-docs/release-notes/version-2.5.4.md:21-25`

~~~markdown
* When using EKS, the Kubernetes version returned by `kubectl` could have a
  suffix on the minor version string. This would cause problems when working
  out what version of the `kubectl` binary should be used in the workshop
  container, with a version mismatch being reported when `kubectl` was used.
  Any suffix on the `major.minor` version will now be stripped.
~~~

## A breaking change

Under Features Changed, with no label: what the reader must now use, what is
no longer supported, why they have to move regardless and the page that
explains it.

`98fe1681:project-docs/release-notes/version-2.4.0.md:47-51`

~~~markdown
* If using Google Analytics you must now be using Google Analytics 4. Use of the
  older Universal Analytics is no longer supported. Do note that Google is
  retiring Universal Analytics in July 2023, so you need to migrate to Google
  Analytics 4 regardless. For more details see [Tracking using Google
  Analytics](tracking-using-google-analytics).
~~~

## A removal with its alternative

What was removed, why it will not be missed and what still does the job. It
was written under Features Changed, before release notes had a Features
Removed section.

`98fe1681:project-docs/release-notes/version-2.6.10.md:43-46`

~~~markdown
* The `educates request-workshop` alias has been removed. This primarily existed
  for testing the training portal REST API and is not something that would be
  used regularly. You can still use the `educates cluster workshop request`
  function if you need this functionality.
~~~

## A deprecation with its replacement

What is deprecated and what to use instead, in one sentence. It was written as
a paragraph of a 2.0.0 subsection. As an entry it is a `*` bullet under
Features Deprecated, wrapped at 80.

`98fe1681:project-docs/release-notes/version-2.0.0.md:286`

~~~markdown
The `spec.content.image` property is now deprecated and `spec.workshop.image` should be used instead.
~~~

## A dependency bump

"Updated X version to N." in one line when the reader needs nothing more.

`98fe1681:project-docs/release-notes/version-2.2.0.md:141`

~~~markdown
* Updated Maven version to 3.9.1.
~~~

The same bump with the consequence the reader feels, the versions it now
creates and the versions it no longer supports.

`98fe1681:project-docs/release-notes/version-2.7.0.md:159-162`

~~~markdown
* Updated version of vcluster package used. Virtual clusters will now default to
  being created using Kubernetes 1.27. Kubernetes versions 1.22 through 1.24 are
  no longer supported and if selecting Kubernetes versions must be in range 1.25
  through to 1.28.
~~~

## A patch release's opening

One paragraph between the title and the first section, saying why the patch
exists when the reason is other than its fixes.

`98fe1681:project-docs/release-notes/version-2.5.4.md:5-12`

~~~markdown
Version 2.5.4
=============

This version was released in order to back port selected changes/fixes from
the development version of 2.6.0.

New Features
------------
~~~

## A major release's opening

A paragraph on the release as a whole, then the tight summary list of its main
changes, a short phrase each. The list continues to 20 items before the first
section. A major release written now wraps the paragraph at 80, and its
sections hold ordinary entries rather than the subsection per change 2.0.0
used.

`98fe1681:project-docs/release-notes/version-2.0.0.md:5-13`

~~~markdown
Version 2.0.0
=============

In version 2.0.0 of Educates many major notable changes have been made. A summary of the most significant new features are listed below. Check subsequent sections for more details on new features, changed features and bug fixes.

* Using Carvel packaging for installation in place of `kustomize`.
* An updated local Educates environment for authoring of workshop content.
* A new set of workshop templates, including GitHub actions for publishing workshops.
* Better security through support of Kyverno for enforcing security policies.
~~~
