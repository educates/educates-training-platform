---
name: educates-release-notes
description: Create release notes for an Educates version. Invoke when asked to "create release notes", "prepare for a release", "generate release notes", or "document changes for version X.Y.Z". Creates a versioned markdown file in project-docs/release-notes/ and updates project-docs/index.rst.
argument-hint: "<version> (e.g. 4.1.0)"
allowed-tools: "Read, Glob, Bash"
---

# Educates Release Notes Creation

Create release notes for version `$ARGUMENTS` of the educates-training-platform.

If no version is specified in `$ARGUMENTS`, check `project-docs/release-notes/` for the latest `version-*.md` file and increment the patch version.

## Step 1: Determine the Version

Use the version from `$ARGUMENTS` (e.g. `4.1.0`). If not provided:

```bash
ls project-docs/release-notes/version-*.md | sort -V | tail -1
```

Increment the patch version (or minor/major as appropriate).

## Step 2: Find the Previous Release

```bash
ls project-docs/release-notes/version-*.md | sort -V
```

Identify the version immediately before the target version. Then find its git tag or the commit where it was merged. Educates release tags are plain `X.Y.Z` (and `X.Y.Z-alpha.N`/`-beta.N`/`-rc.N` pre-releases) with **no `v` prefix**:

```bash
git tag --sort=-version:refname | grep -E '^[0-9]' | head
git log --oneline --grep="version-<previous>" -- project-docs/release-notes/
```

## Step 3: Analyze Git Changes

Get all commits since the previous release:

```bash
git log --oneline <previous-tag-or-commit>..HEAD
```

Get changed files:

```bash
git diff --name-only <previous-tag-or-commit>..HEAD
git diff --stat <previous-tag-or-commit>..HEAD
```

Get commit messages formatted for analysis:

```bash
git log --pretty=format:"%s" <previous-tag-or-commit>..HEAD
```

Check for merge commits (feature branches):

```bash
git log --merges <previous-tag-or-commit>..HEAD
```

## Step 4: Categorize Changes

Map each user-facing change to a section by scanning commits and file diffs.
The sections, in the order the file holds them:

| Section | What to look for |
|---|---|
| **Known Issues** | A limitation the release ships with, from the issue tracker or the person releasing. Added by hand. |
| **Upcoming Changes** | Deprecations and removals planned for a later version, on the roadmap page `project-docs/project-details/project-roadmap.md`. Added by hand. |
| **New Features** | New commands, options, fields or behaviour; commit keywords: "add", "new", "feature", "support for" |
| **Features Changed** | Existing behaviour that now works differently, version bumps, config changes; keywords: "update", "change", "modify", "improve" |
| **Features Deprecated** | Something that still works but is on the way out; keywords: "deprecate", "deprecated" |
| **Features Removed** | A feature, property, binary or bundled version that is gone in this release; keywords: "remove", "drop", "no longer included". When a removal comes with another change, such as versions dropped by an upgrade, the entry stays with that change. |
| **Bugs Fixed** | Behaviour that was wrong and is now right; keywords: "fix", "bug", "error", "correct" |

A purely internal change, such as a refactor, CI, tests or developer docs, gets
no entry.

A user-facing change is only "done" when it has a release-notes entry. This is
a project norm (see `AGENTS.md`), so the running `version-*.md` may already
carry many entries. Treat your job as filling gaps and tidying, not writing from
scratch.

Common patterns:
- `go.mod`/`go.sum` changes → dependency updates (Features Changed)
- `Dockerfile` changes → base image or tool version updates (Features Changed)
- A tool dropped from a `Dockerfile`, or a property dropped from a CRD → Features Removed
- New files in `project-docs/` → documentation (New Features or Features Changed)
- kubectl version blocks in `workshop-images/base-environment/Dockerfile` → Kubernetes version support change

## Step 5: Create the Release Notes File

Create `project-docs/release-notes/version-X.Y.Z.md` from this skeleton, with
the version in the title and the underline as long as the title:

```markdown
Version X.Y.Z
=============

Known Issues
------------

* A limitation the release ships with.

Upcoming Changes
----------------

For details on significant changes in future versions, including feature
deprecations and removals which may necessitate updates to existing workshops,
see [Upcoming changes](upcoming-changes).

New Features
------------

* A new feature.

Features Changed
----------------

* A changed feature.

Features Deprecated
-------------------

* A deprecated feature and what replaces it.

Features Removed
----------------

* A removed feature and what to use instead.

Bugs Fixed
----------

* A fixed bug.
```

Keep only the sections that apply, in this order. Load the
`educates-docs-writing` skill before writing any entry or opening paragraph:
its `release-notes/STYLE.md` sets how the file is laid out, how each kind of
change is worded and how entries are wrapped, and its
`release-notes/EXAMPLES.md` quotes entries of each kind.

## Step 6: Update `project-docs/index.rst`

Read `project-docs/index.rst` and find the `Release Notes:` toctree section. Add the new entry at the **top** of the list (newest first):

```rst
.. toctree::
  :maxdepth: 2
  :caption: Release Notes:

  release-notes/version-X.Y.Z
  release-notes/version-{previous}
  ...
```

Maintain 2-space indentation and keep entries sorted newest first.

## Step 7: Review

- Verify version number is correct and consistent in filename and heading
- Confirm all major changes from git log are covered
- Run the `educates-docs-writing` checker on the file as that skill says, fix every error and judge every warning
- Verify the `index.rst` entry was added correctly and the file renders as valid RST
