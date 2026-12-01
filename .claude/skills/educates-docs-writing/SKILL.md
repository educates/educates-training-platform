---
name: educates-docs-writing
description: >
  Writes and reviews Educates documentation text in the project's house style:
  user docs pages and release notes under project-docs/, developer docs under
  developer-docs/, and READMEs. Use for any change to those files: a new or
  edited page, a release-notes entry, a README, a docs review or rewrite, or
  the docs a code change needs. Not for code, code comments or CLI help text.
  Workshop content is for the educates-workshop-authoring skill.
---

# Educates Docs Writing

Every change to Educates documentation text goes through this skill, so that
the docs read as one manual in one voice. Pick the mode for the task, route
each file to its type, and finish with the checker.

## The reference

The style is the one the Educates docs were written in up to 2025, read from
the `support/3.7.x` branch at commit `98fe1681`. Almost all of that text was
written by a core maintainer, and it is the one large body of Educates text
that reads consistently: second person, plain conditionals, two heading
levels, no emphasis, release-notes entries of two short sentences. Matching it
makes new text read like the bulk of the manual, which is why the docs say
"web site" and keep each paragraph of a page on one line. Text written from
2026 on is not part of the reference, so a pattern found only there sets no
precedent. Each `EXAMPLES.md` quotes the reference as `<commit>:<path>:<lines>`,
which `git show <commit>:<path>` reads. The commit is `98fe1681`, or an earlier
commit on the same branch where a 2026 rewrite replaced the text.

## Routing a file to its type

Match the file's path from the repository root against these rows in order.
The first row that matches gives its type, and the folder beside this file
that holds the type's `STYLE.md` and `EXAMPLES.md`.

| Path | Type | Folder |
|---|---|---|
| `project-docs/release-notes/*.md` | Release notes | `release-notes/` |
| `project-docs/**/*.md`, `project-docs/**/*.rst` | User docs pages | `project-docs/` |
| `developer-docs/adr/README.md` | READMEs | `readmes/` |
| `developer-docs/adr/*` | ADRs, not covered | |
| `developer-docs/**/*.md` | Developer docs | `developer-docs/` |
| `README.md`, at any depth | READMEs | `readmes/` |

Any other file, such as `AGENTS.md` or workshop content, has no type and this
skill does not cover it. The checker routes with the same table.

## Voice rules for every type

A type's `STYLE.md` adds to these rules and never overrides them.

* Address the reader as "you" and the person taking a workshop as "the
  workshop user". Write "we" only for the project team's own requests in
  developer docs and READMEs, and never write "I".
* Give an instruction as a goal and a setting, "To <goal>, set `x`." or "If
  you want to <goal>, you can set `x`.", rather than a bare command. Describe
  what the system does in the present tense or with "will".
* Put a caveat in a sentence that opens "Note that", "Be aware that" or "Care
  should be taken", and give the reason, often as "This is because ...".
* Keep paragraphs to one to three sentences of prose. Use a list only for an
  enumeration.
* Punctuate with commas and full stops. Write a list of three without a comma
  before the "and" or "or": "tenants, clusters and clients".
* Use a colon only at the end of a sentence, to introduce the block or list
  that follows. Where two clauses meet, write two sentences or join them with
  a conjunction: "Octant is no longer available as the web console. A
  workshop which asks for it is given the Kubernetes dashboard instead."
* Let the wording carry the weight. Text is never bold or italic, and a caveat
  is a sentence, never an admonition box or a "Note:" label.
* Write platform concepts in lower case (training portal, workshop session,
  workshop environment, workshop definition) and resource kinds as literals
  (`TrainingPortal`), in the literal style of the type.
* "Note that", "ensure", "In order to" and "such as" are everyday words in the
  reference. Use them freely.

The reference never uses the following, and the checker reports each as an
error:

* Characters: em dashes, en dashes, a double hyphen standing in for a dash,
  semicolons, exclamation marks, and question marks, since the reference asks
  no questions.
* Words and phrases: `seamless`, `robust`, `powerful`, `leverage`,
  `comprehensive`, `crucial`, `effortless`, `utilize`, `key decision`,
  `key concept`, `key consideration`, `the goal is to help`.
* Sentence openers: `This page`, `This guide`, `This section`.
* Section headings: `Overview`, `Introduction`, `Summary`, `Conclusion`,
  `Next steps`, `Key concepts`. A page ends on its last topic.
* Spellings, written the reference's way: `behaviour` (not `behavior`),
  `artefact` (not `artifact`), `favour` (not `favor`), `web site` (not
  `website`), `side car` (not `sidecar`), `front end` (not `frontend` or
  `front-end`), `builtin` (not `built-in`), `command line` (not
  `command-line`), `for example` (not `e.g.`), `that is` (not `i.e.`).
  Terms owned elsewhere keep their spelling, such as the OCI
  specification's `OCI artifact` and `OCI image artifact`, and the product
  names `Artifact Registry`, `Artifactory` and the `artifact cache` of
  Azure Container Registry.

The checker also warns on what looks like an Oxford comma. Judge each one: a
list of three or more loses the comma, a comma that closes a clause stays. It
skips a literal between two commas that renames what precedes it, as in "the
operator namespace, `educates-installer`, and".

## Write mode

For any docs change, including the docs a code change needs.

1. Name what the change touched: each option, command, flag, custom resource
   field, value or behaviour, by the identifier a reader would search for.
   The step is done when every identifier the change adds, alters or removes
   is named.
2. Find every file that names each identifier, or should. Search all four
   types, with the identifier's synonyms and former names:

   ```
   git grep -n -i -e '<identifier>' -e '<synonym>' -- project-docs developer-docs '*README.md'
   ```

   The step is done when every hit is accounted for, either to be updated or
   still true as it stands, and every page that should name the change but
   does not is on the list.
3. Route each file to its type and read that type's `STYLE.md` and
   `EXAMPLES.md`. The step is done when every file on the list is routed, and
   you have read both files of each type among them.
4. Write or update the text. The step is done when every file on the list
   states what holds now for each identifier, and none still describes what
   the change replaced.
5. When the change is user-facing, add or update its entry in the release
   notes of the version under development, following
   `release-notes/STYLE.md`. A purely internal change, such as a refactor, CI,
   tests or developer docs, needs no entry.
6. Run the checker on every file you changed, fix every error and judge every
   warning. The step is done when the checker exits 0 and each warning left
   is one you chose to keep.

## Review mode

For auditing or rewriting existing text.

1. Run the checker with `--all` on the files under review.
2. Rewrite what breaks a rule, keeping its technical meaning. Leave a line
   that already meets the rules as it is, and leave alone any text the caller
   marks as out of bounds, such as reference text.
3. Verify against the code each claim your rewrite touches. Fix a claim the
   code shows is wrong, and list each claim you could not verify in your
   report to the caller.
4. Run the checker with `--all` again. The review is done when it reports no
   errors on the lines under review.

## The checker

`scripts/check_docs_style.py` checks the measurable rules and never changes a
file. It needs only `python3`, 3.9 or later. Run it from the repository root:

```
python3 -I .claude/skills/educates-docs-writing/scripts/check_docs_style.py PATH...
```

By default it checks only the lines added or modified since the merge-base of
HEAD and `develop`, uncommitted and untracked changes included, so text a
change did not touch never fails it. A page then keeps the literal style it
has at the merge-base, and a file the merge-base lacks is a new page. `--base
REF` measures from the merge-base of HEAD and another ref, and `--all` checks
every line, taking the style from the page as it stands. It prints one
`path:line:rule:message` line per finding, starts a warning's message with
`warning:`, skips a path with no type, and exits 1 when any finding is an
error.

Passing the checker is necessary, not sufficient. It cannot read the voice:
conditional instructions, caveats with their reasons and a page's anatomy are
yours to get right.

## Changing a rule

A rule is stated in its type's `STYLE.md` or in the voice rules above,
enforced by the checker when it is measurable, and pinned by a fixture under
`scripts/testdata/`. The checker holds each word list, the routing table and
each type's rules in one place, matching what these files state, so a change
to a rule changes them together. The tests run with:

```
python3 -m unittest discover -s .claude/skills/educates-docs-writing/scripts
```
