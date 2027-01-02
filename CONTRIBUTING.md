# Contributing to Educates

Thank you for taking the time to contribute to Educates.

Please read this page before you open a pull request. We only review pull
requests for issues that we have assigned to their author, and
[How a change gets in](#how-a-change-gets-in) describes how to get there.

## What guides the project

* Educates is shaped by the people who run it, write workshops for it and take
  those workshops. The problems they run into come first.
* The core platform stays small. Many needs can already be met by a workshop
  definition, together with a Kubernetes operator of your own where necessary,
  so we look there before adding to Educates.
* We agree on a change in an issue before anyone writes it.
* A contribution should be worth more to the project than the time it takes to
  review.
* Whoever sends a change answers for it, whichever tools they used to make it.

## Ways to contribute

Most contributions don't need a pull request. You can:

* Report a bug you ran into, or a need that Educates doesn't meet.
* Tell us on an existing issue that you have the same problem, and how it shows
  up for you.
* Answer questions from other users in the `#educates` channel of the
  [Kubernetes community Slack](https://kubernetes.slack.com/).
* Tell us who uses Educates, by adding your organization to the
  [list of adopters](ADOPTERS.md).
* Improve the documentation, fix a bug or add a feature, once we have agreed on
  it in an issue.

## How a change gets in

### 1. Open an issue

Search the [existing issues](https://github.com/educates/educates-training-platform/issues)
first, then open a new one with the bug report or feature request form. Describe
a problem you ran into while using Educates, including the version, where you
run it and what you were doing.

We may close a report of a problem that nobody has run into, such as one that
comes only from running a scanner or an AI tool over the code.

For a typo or another very small fix, an issue is all we need. It is quicker for
us to make the change than to review it.

### 2. We triage it

A new issue goes to the `Untriaged` column of our
[project board](https://github.com/orgs/educates/projects/1), and stays there
until a maintainer has looked at it. We will then accept it, suggest a way to do
what you need without changing Educates, or close it and say why.

The column of an accepted issue tells you where it stands:

* `Backlog` - We want it, but haven't scheduled it.
* `Todo` - It is scheduled, and nobody has started on it.
* `In Progress` - It is assigned to someone, who is working on it.

### 3. Ask to take it

An open issue is not an invitation to send a pull request. Most of them are the
maintainers' own list of work. The `help wanted` label marks the ones we would
like help with, and you can also ask to take an issue you opened.

To take an issue, comment on it and say, in your own words, how you would make
the change and how you would test it. If we agree, we will assign the issue to
you and move it to `In Progress`. We only do that once the issue has been
triaged. Please wait for it before you start, so that you don't spend time on
something we can't accept.

Until you have had a pull request merged, please have only one open at a time.

### 4. Make the change and test it

The [developer documentation](developer-docs/README.md) describes how to set up,
build and deploy Educates from source. Create your branch from `develop` in your
own fork, as described in the
[branching strategy](developer-docs/branching-strategy.md).

Test the change on a running Educates which was built from your branch. Unit
tests are welcome, but are not enough on their own. For a change to the
documentation, build the documentation, and check what you wrote against
Educates itself.

If you can't test part of the change, for example because it needs OpenShift or
a particular cloud provider, say so when you ask to take the issue, so that we
can agree on how it will be checked.

### 5. Open the pull request

Open the pull request against `develop`, unless we asked for a release branch on
the issue, and fill in the template. Keep it to what the issue describes. Answer
the review comments yourself, since we want to talk to the person who made the
change.

Mention the issue in the description, as in `Fixes #123`. A pull request which
doesn't mention an issue assigned to its author is closed automatically. This is
not a judgement of the change. If it happens to yours, comment on the issue as
described in step 3, and we will reopen the pull request if we assign the issue
to you.

The one exception is adding your organization to [ADOPTERS.md](ADOPTERS.md),
which needs no issue.

## Using AI tools

You can use AI tools to contribute, as long as you understand, test and disclose
what you send. Please read the [AI policy](AI_POLICY.md) first.

## Pull request checklist

1. The issue is assigned to you, and the pull request links to it.
2. You haven't included any personal or company copyright notices. The project
   relies on a single copyright assignment in the [NOTICE](NOTICE) file, with
   attribution to "The Educates Authors".
3. Your commits are logical units with descriptive messages, which follow
   [How to Write a Git Commit Message](http://chris.beams.io/posts/git-commit/)
   and reference the issue.
4. You have checked the commits and their messages for typos.

## Code of conduct

Please read the [Code of Conduct](CODE_OF_CONDUCT.md) before contributing. It
applies everywhere the project meets, including issues and pull requests.

## Asking for help

If you have a question about a change you are working on, ask it on the issue.
For questions about using Educates, see the
[user documentation](https://docs.educates.dev/) or ask in the `#educates`
channel of the [Kubernetes community Slack](https://kubernetes.slack.com/).
