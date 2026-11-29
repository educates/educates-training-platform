# Release Notes

The rules for release notes, one file for each version at
`project-docs/release-notes/version-X.Y.Z.md`. They add to the voice rules in
`../SKILL.md`. `EXAMPLES.md` beside this file quotes the reference following
them. The `educates-release-notes` skill creates a version's file and lists it
in the docs index at release time, and the entries it writes follow these
rules.

An entry tells a reader upgrading to the version what changed and what they
have to do about it. The docs page it links carries the detail.

## The file

* Title the file `Version X.Y.Z`, underlined with `=` exactly as long as the
  title, and underline each section with `-`. The file has these two levels
  only, so each change is an entry, never a subsection.
* Use the sections that have entries, in this order: New Features, Features
  Changed, Features Deprecated, Features Removed, Bugs Fixed. Known Issues and
  Upcoming Changes, when present, come before them, in that order.
* Write Upcoming Changes as one paragraph pointing at the roadmap: "For details
  on significant changes in future versions, including feature deprecations
  and removals which may necessitate updates to existing workshops, see
  [Upcoming changes](upcoming-changes)."
* Start a patch release on its first section, unless the release exists for a
  reason other than its fixes, such as a back port to a support line. Then one
  paragraph before the first section gives that reason.
* Open a major release with a paragraph saying what the release changes as a
  whole, then a list of its main changes, a short phrase each with no blank
  line between them, before the first section. Its sections then hold entries
  as in any other release.

## Entries

* Write each change as one `*` bullet, with a blank line between entries.
  Wrap at 80 columns, indenting each later line two spaces so that it sits
  under the text after `* `. A line holding only a URL may run past 80. An
  entry is prose, with no list inside it. A command the reader has to run can
  follow the prose in a fence indented two spaces, written as
  `../project-docs/STYLE.md` writes code blocks.
* Keep an entry to about 45 words in two sentences. Say what changed in the
  reader's terms and what the reader has to do, adding why when that matters.
  How the change was made, and any detail past that, belongs in the docs page
  the entry links, and goes there before it leaves the entry. The checker
  warns on an entry over 100 words. Keep one that long only when no docs page
  can hold its detail.
* Use a colon only at the end of a sentence, to introduce the summary list or
  the fence that follows. Where two clauses meet, write two sentences or join
  them with a conjunction: "Octant is no longer available as the web console.
  A workshop which asks for it is given the Kubernetes dashboard instead."
* Open a new feature with "Added ..." or "It is now possible to ...", or for a
  feature of something that already exists, "When using ..., it is now
  possible to ...".
* Open a change with "The `x` ..." or "When ...", and give the new behaviour
  with "now".
* Open a bug fix on what went wrong, with "When ..." or "If ..." and the
  failure in the past tense ("would fail", "was not being applied"). Then give
  the fix with "now" when the failure alone does not make it plain.
* End an entry with "For more details see [Heading](label)." when a docs page
  covers the change, giving the linked section's heading and the label above
  it.
* Put each command, option, field, value, file path, resource kind and
  environment variable in single backticks, `x`, in every entry.
* Name the change by what it does for the reader. Issue and pull request
  numbers, links to them and credits to contributors stay out of release
  notes.

## Changes the reader has to act on

* State a breaking change plainly under Features Changed: what is different
  now, what stops working and what the reader has to do. The sentence carries
  the weight, with no label.
* Write a deprecation under Features Deprecated, saying what replaces the
  deprecated thing and that it keeps working until a later version removes it.
* Write a removal under Features Removed, saying what to use instead. A
  removal that comes with another change, such as the versions an upgrade
  drops, stays in that change's entry.
* Write a dependency bump as one line, "Updated X version to N.", adding the
  consequence only when the reader feels it, such as a Kubernetes version that
  is no longer supported. The versions added and dropped share one entry.
