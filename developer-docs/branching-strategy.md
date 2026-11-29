Branching Strategy
==================

This project uses a branching strategy modelled on Gitflow, with some adaptations of its own. The arrangement below is described through a worked example in which `develop` is the integration line for the 4.x series while an earlier released line (3.x) is being patched.

The version numbers in the example only show how the branches relate. They are not the current versions, and this document is not kept in step with them as development moves on, so read `4.x` as the line under development and `3.x` as an older released line, and apply the same patterns to whichever versions are current.

How maintainers cut releases and tag versions, and how they open and patch support lines, is described in the [release procedures](release-procedures.md).

Branch Overview
---------------

The branches, what each is for and what it is branched from, are:

* `main` - Production ready code. Only final release tags are made on this branch.
* `develop` - The integration line for the line under development, 4.x in this example, branched from `main`. Alpha and beta tags are made on this branch.
* `support/<major>.<minor>.x` - An optional maintenance line for a released line which needs patching, branched from `main` at that line's latest release tag, and created only when a need to patch the line arises. Several can exist at once, for example `support/3.6.x` and `support/3.7.x`.
* `feature/4.0/*` - An individual feature for the line under development, branched from `develop`.
* `release/<major>.<minor>.<patch>` - The stabilization of an imminent release, for example `release/4.0.0`. It is branched from `develop`, or from a `support/<major>.<minor>.x` branch for a stabilized patch release of a maintained line, and release candidate (rc) tags are made on it.
* `bugfix/<desc>` - A fix which is not new functionality, branched from `develop` for the line under development, or from the `release/*` branch being stabilized for a release found broken during stabilization.
* `hotfix/<major>.<minor>.<patch>` - A single fix for a maintained line, branched from the matching `support/<major>.<minor>.x` branch.

GitHub Repository and Forks
---------------------------

The canonical repository on GitHub is the source of truth. All the shared long lived branches, which are `main`, `develop` and any `release/*` and `support/*` branches, live there. They are the team's coordination points and are not recreated for each contributor.

Members of the team with write access work directly in the canonical repository. They push their own `feature/*` and `bugfix/*` branches to it and open pull requests within it, so there is no fork and no juggling of `upstream` and `origin` remotes, and everyone fetches from and pushes to the one repository.

In place of a fork boundary, the GitHub rulesets on the shared branches require a reviewed pull request for every merge into `main`, `develop` and `support/*` branches, and stop any of the shared branches being force pushed. The exception is work which is truly speculative and should be kept out of the canonical repository, which can live in a personal fork until it is worth proposing.

Contributors without write access always work from a fork. They push their branch to their fork and open a pull request from the fork back to the canonical repository, targeting the correct base branch, which is `develop`, or a `release/*` branch for a stabilization fix.

Note that a fork is a snapshot taken when it was created, so branches created on the canonical repository afterwards, including a new `release/*` branch, do not appear in the fork. To work against such a branch, add the canonical repository as the `upstream` remote, run `git fetch upstream` and create your branch from `upstream/<branch>`.

The `release/*` and `support/*` branches are shared infrastructure, created on the canonical repository by whoever runs releases and never in a contributor's fork. To contribute a stabilization fix without write access, create a `bugfix/*` branch from `upstream/release/<version>`, push it to your fork and open a pull request targeting the release branch on the canonical repository.

GitHub Ruleset Constraints
--------------------------

The canonical repository is protected by GitHub rulesets, which impose constraints the branching model works within.

Merges into `main`, `develop` and `support/*` branches have to go through pull requests. A direct push to these branches is rejected, so every merge back and every release merge is a pull request, which is why local commands that finish a branch by merging and pushing it do not work against them.

Published version tags are immutable. The tag ruleset blocks updating or deleting any tag matching the version pattern, so a release tag cannot be moved or removed once pushed. Creating tags is left open, so the routine tagging of alpha, beta and rc versions is unaffected.

GitHub cannot enforce that rc tags are made only on `release/*` branches, and alpha and beta tags only on `develop`. A tag names a commit, not a branch, so no ruleset can tie a tag pattern to a branch. The rule is a convention upheld by process, and if desired by a check in the CI workflow which inspects the tagged commit.

Tooling
-------

The branching model does not depend on any particular tool. The recommended way to drive it is plain `git`, with GitHub for pull requests, and the recipes below and in the [release procedures](release-procedures.md) cover every branch, merge and tag step that way.

This is deliberate. Because merges into the shared branches have to go through pull requests, the steps which matter most are actions on GitHub that a local helper tool cannot perform anyway, so a helper gains relatively little here.

A helper tool remains optional. If you want to use one, we recommend [git-flow-next](https://git-flow.sh/), since the classic `git-flow` (nvie) and `git-flow-avh` editions are both discontinued and the Homebrew `git-flow` formula is deprecated and scheduled to be disabled, whereas git-flow-next is the maintained successor and stays compatible with the same `feature`, `release`, `hotfix` and `support` branch types.

Note that its value is limited in this setup, since its finish commands merge and push locally, which the rulesets requiring pull requests reject. It helps mainly with the mechanics which are not gated, such as creating correctly named branches and merging a `bugfix/*` branch into a `release/*` branch locally, and it cannot open or merge a pull request for you.

The state of these tools changes over time, so check the current documentation of a helper before relying on it.

Claude Code Skill
-----------------

The repository also carries a Claude Code skill, `educates-git-workflow`, under [.claude/skills/educates-git-workflow](../.claude/skills/educates-git-workflow/). Anyone using Claude Code in a clone of this repository gets it automatically.

When you ask Claude Code for any of the operations described here or in the [release procedures](release-procedures.md), such as starting a feature or bugfix branch, cutting or finishing a release, tagging, patching a support line or porting a fix across lines, the skill will drive the operation through this workflow rather than improvise it with raw `git`. In doing so it:

* Checks before proposing anything that the working tree is clean, that no operation is in progress, that the base branch is up to date and that the clone really is the canonical repository. In a fork it is restricted to operations on topic branches.
* Follows the naming conventions, and enforces where tags are placed, rc tags only on `release/*` branches and alpha and beta tags only on `develop`.
* Checks that release notes exist before a release or patch release can be finished.
* States the exact commands, with concrete version numbers and branch names, and waits for explicit confirmation before anything consequential, which is any push to a shared branch, any tag push, any branch deletion and any pull request creation. A flow of several steps confirms each stage separately.
* Creates pull requests but never merges them, and does not bypass the rulesets.
* Leaves the judgement calls to you, asking about feature freeze, version numbers, whether to open a support line and which lines to back-port to, rather than deciding them.

This document and the release procedures remain the source of truth, and the skill implements the flow they describe. A change to the strategy or the procedures should be accompanied by a matching update to the skill, so that the two do not drift.

Features and Fixes for the Line Under Development
-------------------------------------------------

All work for the line under development happens on `develop`, as in standard Gitflow. A feature is developed and reviewed on a `feature/4.0/<short-description>` branch created from `develop`, then merged back into `develop`.

The description is in kebab case, short and descriptive, for example `feature/4.0/new-export-api`.

A fix to the line under development which isn't new functionality can use a `bugfix/<desc>` branch created from `develop` instead of a `feature/*` branch, the workflow being otherwise the same. The same `bugfix/` prefix is also used for fixes found while stabilizing a release, told apart by the branch they are created from.

Documentation changes follow this same workflow, landing on `develop` through a normal `feature/*` or `bugfix/*` branch and pull request, the same as code. There is no separate process for documentation updates between releases, since the published documentation has a `latest` version built from `develop`, which makes documentation changes publicly visible without waiting for a release, as the [release procedures](release-procedures.md) describe.

Fixes During Release Stabilization
----------------------------------

Once a `release/*` branch exists, how a change reaches it depends on where the change originates. When and how a release branch is cut is described in the [release procedures](release-procedures.md).

A fix found during stabilization, which is the normal case, is made on the `release/*` branch. A small fix can be committed directly to the branch, while anything which warrants its own review or CI run is made on a `bugfix/<desc>` branch created from the release branch and merged back. Either way the fix reaches `develop` later, through the standard merge back when the release is finished.

A change which already exists on `develop`, such as a fix made there first, is brought in by cherry-picking its commits onto the `release/*` branch.

Note that `develop` should never be merged into the `release/*` branch to pull in a change, since that drags all of the work in progress on `develop` into the release and defeats the freeze. The individual commits should be cherry-picked instead.

Maintenance of Released Lines
-----------------------------

A released line which needs patching after the fact gets a `support/<major>.<minor>.x` branch on demand, created from `main` at that line's latest release tag. Most patches are a single fix made on a `hotfix/*` branch created from the support branch, with the patch release tagged on the support branch.

When a patch needs release candidate builds, or bundles several changes, often back-ports, which should stabilize together, a `release/<major>.<minor>.<patch>` branch is instead created from the support branch, stabilized there with rc tags and merged back into the support branch before the final tag. This is the same release branch machinery as for the primary line, but based on the support branch rather than on `develop` and `main`, and with no merge back into `develop`.

A fix which affects more than one maintained line, a security fix in particular, has to land on every affected line which is still maintained, including `develop`.

The mechanics of opening support lines, applying hotfixes, tagging patch releases and propagating fixes across lines are maintainer operations, described in the [release procedures](release-procedures.md).

Naming Conventions
------------------

Branch names follow these conventions:

* Lower case kebab case descriptions, for example `feature/4.0/add-search-bar`.
* Descriptions kept short but meaningful, a tracking issue number being optional.
* The prefixes separated by `/` exactly as listed in the branch overview above.

Common Operations
-----------------

The recipes below are for the operations a contributor performs. Each step uses `git`, and where a pull request is needed, a `gh` command is shown, for which the GitHub web UI is an alternative.

Note that a pull request is only created this way, never merged from the command line, since review and merge happen after approval, as the rulesets require. The `gh` command is the optional GitHub CLI, which you can install with `brew install gh` and set up with `gh auth login`.

If you have write access, the recipes are run in a direct clone of the canonical repository, where `origin` is the canonical repository. If you are working from a fork, create your branch from the canonical repository's state through the `upstream` remote, then push the branch to your fork and open the pull request back to the canonical repository.

To start a feature, or a fix for the line under development, create its branch from an up to date `develop` by running:

```
git switch develop
git pull
git switch -c feature/4.0/new-export-api
```

using a `bugfix/<desc>` branch name for a fix. When your work is committed, push the branch with:

```
git push -u origin feature/4.0/new-export-api
```

then open a pull request into `develop` by running:

```
gh pr create --base develop --head feature/4.0/new-export-api --title "New export API"
```

or open it in the GitHub web UI. After approval, the pull request is merged in the web UI.

To contribute a fix to a release being stabilized, create the branch from the `release/*` branch instead of `develop` by running:

```
git switch release/4.0.0
git pull
git switch -c bugfix/some-fix
```

When the fix is committed, push the branch and open a pull request targeting the release branch by running:

```
git push -u origin bugfix/some-fix
gh pr create --base release/4.0.0 --head bugfix/some-fix --title "Fix ..."
```

If you are working from a fork, the commands which create the branch are instead:

```
git fetch upstream
git switch -c bugfix/some-fix upstream/release/4.0.0
```

Operations for releases, tags and support lines are left out here on purpose. They are maintainer actions performed in a direct clone of the canonical repository, and are described in the [release procedures](release-procedures.md).
