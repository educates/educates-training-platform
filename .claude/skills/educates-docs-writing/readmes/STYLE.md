# READMEs

The rules for every `README.md` in the repository, at any depth, the front
page and `developer-docs/adr/README.md` among them. They add to the voice rules
in `../SKILL.md`. `EXAMPLES.md` beside this file quotes the reference
following them.

A README is read on GitHub beside the code it describes, as plain GitHub
Markdown. It says what its directory holds. How to use and configure Educates
is for the user docs, apart from the front page's quick start, and how to build
and release it is for the developer docs.

## Every README

* Hard-wrap prose at 80 columns, filling each line as far as it goes and
  breaking inside link text where the wrap falls. Keep each literal on one
  line, moving it whole to the next line where the wrap would split it, so
  that a line never ends inside a literal. Code lines keep their length, and a
  line of one word, such as a long URL, can run past the column.
* Title the README with the name of its directory or component in Title Case,
  underlined with `=` exactly as long as the text: "Lookup Service", "JDK8
  Environment". A kind that has sections underlines each with `-`, in sentence
  case, so a README has two levels.
* Write about the code in the third person: "This directory holds ...", "It
  provides ...". Address the reader as "you" on the front page and in a
  contributor README, where the project team's requests can say "our", as in
  "check out our contribution guidelines".
* Put literals in single backticks. Leave every fence untagged, YAML included,
  with no `$ ` prompt, and put YAML sequence items flush with their key.
* Keep to prose, `*` bullets and code blocks: a README carries no tables,
  badges or emoji. Keep a numbered list for a strict ordered procedure, as the
  developer docs do. The checker warns on each numbered item.

## Choosing the kind

A README is one of four kinds, chosen by its directory and by what a reader
there needs:

* The front page: the repository's root `README.md`.
* A component stub: the source directory of a component or service, such as
  `session-manager/`, `image-cache/` or `workshop-images/base-environment/`.
* A workshop image or sample README: a directory under `workshop-images/` for
  an image a workshop definition names, or a sample under `workshop-samples/`.
* A contributor README: a directory whose README has to tell a contributor how
  to build, test or run what it holds, such as a harness under
  `hack/harnesses/`, a kit under `hack/kits/`, the operator project in
  `installer/operator/` or the ADR index in `developer-docs/adr/`. A component
  whose directory needs those instructions has a contributor README in place
  of its stub.

## The front page

* Follow the title with one paragraph of two or three sentences saying what
  Educates is and what it is used for. A screenshot of the workshop dashboard
  can follow it, its alt text wrapped like link text.
* Follow it with a "Key capabilities" section and a "Quick start" section.
  Key capabilities says in a few short paragraphs, and a `*` list of the kinds
  of environment a workshop session can have, what Educates offers a workshop
  author and a workshop user. Quick start gives the commands that create a
  local environment and deploy a sample workshop, each block introduced by a
  "To ..., run:" sentence, with the commands the quick start guide uses, and
  ends by pointing to the user docs for the rest.
* Then come sentence-case sections named for what they point to, "Educates
  documentation", "Getting help with Educates" and "Contributing to Educates",
  each one or two sentences ending in a link: the user docs at
  https://docs.educates.dev/, the `#educates` channel of the Kubernetes
  community Slack, the GitHub issue tracker, `CONTRIBUTING.md` and
  `developer-docs/README.md`.
* The front page is the one README that links to docs.educates.dev, and the
  one that says how to use Educates. It keeps that to its key capabilities and
  quick start, and leaves everything else to the docs.

## A component stub

* Follow the title with one paragraph of one or two sentences, 14 to 38 words
  with the title. It opens "This directory holds the source code for ...",
  naming the kind of thing, as "an operator" or "a customized version of a
  docker registry", and adds where needed one sentence on what it does.
* The stub names the directory and stops there, with no links, commands,
  sections or configuration.
* A directory that exists only so that files can be placed in it at run time,
  such as `workshop-images/base-environment/opt/assets/`, has a README of one
  paragraph and no title, saying why the directory must exist and what breaks
  without it.

## A workshop image or sample README

* Follow the title with the stub's sentence, "This directory holds the source
  code for ...", naming the image or what the sample workshop tests.
* Follow it with a short paragraph on how to use it. The image READMEs share
  one, on using the image as the base of a custom workshop image or as the
  image a workshop definition names. Add a sentence of its own only for what
  the image or sample needs, as the conda README does for enabling JupyterLab.
* End the README on one untagged fence holding a `Workshop` definition that
  uses the image, or the part of the definition the sample exercises. It
  follows the paragraph before it, which ends in a full stop rather than a
  colon. Write it with the fields the current `Workshop` resource uses, since
  readers copy it.

## A contributor README

The reference has no contributor README, so this kind follows the developer
docs, `../developer-docs/STYLE.md` and its examples, with README wrapping.

* Open with the stub's sentence, "This directory holds ...", then say what a
  contributor does here and what they need first.
* Write in the developer docs voice: "you" for the contributor, instructions as
  conditions, "To ..., run:", the untagged fence, then "This will ...", each
  caveat as its own "Note that" paragraph, repository files linked by relative
  path and the user docs named in prose.
* Hard-wrap at 80 columns like every README, which is where it differs from
  the developer docs.
* Keep the README in the directory it describes, next to the code, however
  long it runs. The developer docs link to it by its relative path rather than
  repeat it.
