# Developer Docs

The rules for developer docs: the Markdown files under `developer-docs/`,
ADRs excepted. They add to the voice rules in `../SKILL.md`. `EXAMPLES.md`
beside this file quotes the reference following them.

Developer docs talk to a contributor building Educates from source, or a
maintainer cutting a release, about the repository itself: make targets, the
local registry, GitHub workflows, branches and tags. They are plain GitHub
Markdown, read on GitHub, so they carry no MyST labels or directives.

## Document anatomy

* Title the file in Title Case, then open with one paragraph that puts the
  contributor in context or tells them what to do first, as "If you are hoping
  to contribute to Educates, ..." does. The first section follows it.
* Open the first paragraph on the contributor or the task rather than on the
  document. The checker reports the sentence opener `This document covers` in
  developer docs, as it does the openers the voice rules ban in every type.
* Order the sections as the contributor works through them, and end the
  document on its last topic, often a limitation or a constraint.
* In an index such as `developer-docs/README.md`, give each linked document a
  paragraph of one sentence, its link text the target's title in lower case:
  "by following the [build instructions](build-instructions.md)".
* In release procedures, state what a maintainer has to do with "should".
* In the roadmap, describe plans with "would" and "the idea is to", and say
  that a listed idea is not a commitment.

## Voice

* Address the contributor as "you". Write "we", "our" or "us" where the
  project team makes a request or a recommendation of its own: "read our
  contribution guidelines and reach out to us", "For this we recommend you
  use".
* Give an instruction as a condition and what you can do: "If you need to
  ..., you can run:". The reference's gerund conditions, "If needing to test
  ...", "Where deploying to ...", are its own and fit here.
* Say plainly when something is a limitation, a workaround or a leftover of
  history, as "Until a better system is created, ..." does.

## Headings

* Use setext headings: the title underlined with `=`, each section with `-`,
  the underline exactly as long as the text. A document has two levels, its
  title and its sections. A topic that needs a third level becomes a section
  of its own or paragraphs of its section.
* Keep one case style for the sections of a file. A new file writes them in
  sentence case, often as a gerund: "Building the Educates CLI program",
  "Local docker image registry".

## Paragraphs and lists

* Write each paragraph, and each list item, on one line, however long it runs.
* Make one point in each paragraph, within the one to three sentences the
  voice rules allow.
* State a prerequisite in prose at the top of the section that needs it, with
  the recommendation and its reason.
* Give each caveat or cost a paragraph of its own opening "Note that".
* Start every bullet with `*`, for a short enumeration. Write a list of a term
  and its description with a spaced hyphen: "* Educates GitHub Actions -
  https://github.com/educates/educates-github-actions".
* Keep a numbered list for a strict ordered procedure, where a step done out
  of turn breaks the result. The checker warns on each numbered item, so that
  you judge whether the order is that strict.
* Keep to prose, `*` bullets and code blocks. Developer docs carry no tables,
  so write what a table would hold as prose or a list, such as one bullet for
  each row, its term and description joined by a spaced hyphen.

## Literals and links

* Put every literal in single backticks: commands (`educates create-cluster`),
  make invocations (`make build-all-images`), branches (`develop`), platforms
  (`linux/amd64`), addresses (`localhost:5001`), secret names
  (`TARGET_PLATFORMS`) and version patterns (`X.Y.Z-rc.N`).
* Link a repository file by its relative path with the extension, leaving the
  folder with `../`: `[Makefile](../Makefile)`,
  `[contribution guidelines](../CONTRIBUTING.md)`. Link an external tool or
  service by its URL.
* Name the user docs in prose, as "the main Educates documentation quick start
  guide", rather than linking docs.educates.dev.

## Commands and procedures

* Write a procedure as a sentence ending in a colon, usually "you can run:",
  "by running:" or "the command:", then the command in its own fence, then a
  sentence saying what it does, opening "This will ...".
* When the command is the object of the sentence, carry the sentence on after
  the fence in lower case: "to delete it, and:", then the next fence, then "to
  recreate it."
* Leave every fence untagged, YAML included, with no `$ ` prompt and no
  comment lines. Put YAML sequence items flush with their key.
* Group sibling make targets in one fence, ending it with `...` when more
  exist, and point to the `[Makefile](../Makefile)` for the rest.
* Show a file to create as its bare path alone in a fence, then carry the
  sentence on: "within the Educates source code directory."
