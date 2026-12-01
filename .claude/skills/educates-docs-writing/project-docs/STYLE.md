# User Docs Pages

The rules for user docs pages: the MyST Markdown pages under `project-docs/`,
release notes excepted, and its two reStructuredText index pages. They add to
the voice rules in `../SKILL.md`. `EXAMPLES.md` beside this file quotes the
reference following them.

## Page anatomy

* Open with a Title Case title and one to three paragraphs that say what the
  subject is or why you would use it. The first section heading follows them.
* Order the sections as a reader meets the topics, and end the page on its
  last topic.
* Open a custom resource page, under `project-docs/custom-resources/`, with
  two paragraphs of fixed form and the command the second one introduces:
  "The ``X`` custom resource ..." saying what it defines or does, then "The
  raw custom resource definition for the ``X`` custom resource can be viewed
  by running:" and an untagged fence holding
  `kubectl get crd/<plural>.<group> -o yaml`.
* Describe how the product works now. What changed between versions belongs
  in the release notes.
* Mark a deprecated feature with a sentence that says what to use instead, or
  with a "(deprecated)" suffix on its heading.

## Headings

* Use setext headings: the title underlined with `=`, each section with `-`,
  the underline exactly as long as the text. A page has two levels, its title
  and its sections. A topic that needs a third level becomes a page of its own
  or paragraphs of its section.
* Write the title in Title Case ("Workshop Definition") and sections in
  sentence case ("Enabling the local Git server"), as a gerund or a noun
  phrase ("Overriding the ingress domain", "Resource budget for namespaces").
* Put a MyST label `(slug)=` on the line directly above a heading only when
  something links to it. On a page whose labels share a prefix, the slug takes
  that prefix and the heading's main words, as `secret-copier-keys` does for
  "Selecting the keys copied" on the `SecretCopier` page. On a page without
  one, the slug is the heading text in lower case with hyphens. Link to it as
  `[Heading text](slug)`, as in "see [Workshop
  definition](workshop-definition)", and link sparingly.

## Paragraphs and lists

* Write each paragraph, and each list item, on one line, however long it runs.
  When a paragraph runs past three sentences, which the checker warns on,
  split it where its topic turns. Keep a list item to three sentences too,
  which the checker also warns on, and make an item that needs more a
  paragraph of its own.
* Start every bullet with `*`, and keep a list tight, with no blank line
  between its items. Write steps as prose, or as `*` bullets when they are an
  enumeration, never as a numbered list. Cases that each need a few sentences
  of their own, such as what happens when two rules overlap, read better as
  paragraphs.
* Write a list of fields, variables or values, such as the reasons a status
  condition can give, as "* ``name`` - Description.", with a spaced hyphen
  after the literal.

## Sentences

* Open a sentence with its condition, "If ..." or "When ...", and keep its
  subject a plain noun phrase: "If the source secret drops a label, the label
  is removed from the copies."
* Call each thing by one name throughout a page, with any participle before
  its noun: "the exported secret", "the selected service accounts".

## Literals

* Keep the literal style the page was written in: double backticks (``x``) in
  most pages, single (`x`) in the pages begun with them. A new page uses
  double backticks.
* Put in a literal each field path, value, command, file path, resource kind,
  data variable and environment variable. The concept stays a plain word in
  lower case: ``TrainingPortal`` is the resource, a training portal is the
  concept. A Kubernetes kind follows the same rule: a ``Warning`` event, a
  secret, a service account.
* Write a menu path in plain text, outside a literal, its items joined by
  `->` with no spaces, in parentheses after the setting or action it leads
  to: "Allow privileged port mapping (Settings->Advanced)."

## Code blocks

* Fence code with backticks. Tag every YAML block `yaml`. Leave a command
  block untagged (not `bash`, `console`, `sh`, `shell`, `shell-session` or
  `zsh`). Tag a script, a block whose first line is a `#!` shebang, `shell`
  or leave it untagged. Leave command output untagged or tag it `text`. In
  every fence, `text` fences included, give the command alone, with no `$ `
  prompt before it.
* Wrap an example that itself holds a fence, such as a clickable action, in a
  `~~~text` fence.
* Show the smallest YAML fragment that makes the point, usually rooted at
  `spec:`. Put sequence items flush with their key, and leave values unquoted
  where YAML allows.
* Introduce a block with a sentence ending in ":" or ".", and follow it with
  what the example does or a "Note that" caveat.
* Put a table in a `text` fence as aligned ASCII columns, each row between
  `|` bars and a row of hyphens under the header, as the resource budget
  tables of the workshop definition page are.
* A fence never wraps, and reads well up to 80 to 100 columns. A table whose
  rows would run past 100 columns in a `text` fence is too wide for one, and
  goes outside a fence as a Markdown pipe table in the same layout, which the
  docs render as a table that wraps its cells. Keep its cells plain text, with
  no bold, and write a range in a cell with "to", as in "$$$ to $$$$".

## Documenting a property, field or command

Give the goal, then the setting, then the smallest example, then what follows
from it:

* "To <goal>, set the ``x`` field." or "To <goal>, set ``x``.", then the YAML.
* "If you want to <goal>, you can set ``x``."
* "The ``x`` field should ..." or "The ``x`` field gives ...", describing
  fields one by one after a full example.
* "To <goal>, run:", then the untagged command block, then "This will ...".
