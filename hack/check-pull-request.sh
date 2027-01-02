#!/usr/bin/env bash
# Close a pull request that CONTRIBUTING.md rules out, with a comment saying
# why. Its author has no write access to the repository, it mentions no issue
# assigned to them, and it changes more than ADOPTERS.md.
#
#   hack/check-pull-request.sh <number>
#
# A GitHub request that fails ends the script before it changes anything, so
# a pull request is never closed because its author could not be checked.
#
# Environment:
#   GH_REPO   the repository, as owner/name
#   DRY_RUN   true prints the outcome and changes nothing (default false)
#
# Requires jq, and gh logged in to an account that can close pull requests.
set -euo pipefail

: "${GH_REPO:?set it to the repository, as owner/name}"
DRY_RUN=${DRY_RUN:-false}

fail() {
  echo "error: $*" >&2
  exit 2
}

# The bots that work for the repository itself. Any other bot is held to the
# same rules as a person.
is_own_bot() {
  [[ $1 == "dependabot[bot]" || $1 == "github-actions[bot]" ]]
}

# GitHub reports the maintain role as write, and the triage role as read.
has_write_access() {
  local permission
  permission=$(gh api "repos/$GH_REPO/collaborators/$1/permission" --jq .permission) ||
    fail "could not read the permission of $1"
  [[ $permission == admin || $permission == write ]]
}

# The issues of this repository that the title and description of a pull
# request mention, as #12, owner/name#12 or the URL of the issue.
mentioned_issues() {
  jq -r --arg repo "$GH_REPO" '
    ($repo | gsub("\\."; "\\.")) as $repo
    | "\(.title)\n\(.body // "")"
    | [ scan("(?:^|[^\\w/&-])#([0-9]+)"),
        scan("(?i)\\b\($repo)#([0-9]+)"),
        scan("(?i)github\\.com/\($repo)/issues/([0-9]+)") ]
    | flatten | unique | .[]'
}

closing_comment() {
  cat <<COMMENT
Thank you for the pull request. We only review pull requests for issues that a maintainer has assigned to their author. This one doesn't mention an issue assigned to you, so it has been closed automatically. That is not a judgement of the change.

If you ran into this problem while using Educates, comment on its issue, or open one if there is none, and say in your own words how you would make the change and how you would test it. If we assign the issue to you, we will reopen this pull request.

The [contribution guidelines](https://github.com/$GH_REPO/blob/HEAD/CONTRIBUTING.md) describe each step, and the [AI policy](https://github.com/$GH_REPO/blob/HEAD/AI_POLICY.md) applies if you used AI tools.
COMMENT
}

check_pull_request() {
  local number=$1 pull author files mentioned assigned issue

  pull=$(gh api "repos/$GH_REPO/pulls/$number") || fail "could not read pull request $number"
  author=$(jq -r .user.login <<<"$pull")

  if is_own_bot "$author" || has_write_access "$author"; then
    echo "#$number: kept, $author is a maintainer or one of the repository's bots"
    return
  fi

  files=$(gh api --paginate "repos/$GH_REPO/pulls/$number/files" --jq '.[].filename') ||
    fail "could not read the files of pull request $number"
  if [[ $files == ADOPTERS.md ]]; then
    echo "#$number: kept, it changes only ADOPTERS.md"
    return
  fi

  mentioned=$(mentioned_issues <<<"$pull")
  assigned=$(gh api --paginate "repos/$GH_REPO/issues?assignee=$author&state=all&per_page=100" \
    --jq '.[] | select(.pull_request | not) | .number') ||
    fail "could not read the issues assigned to $author"
  for issue in $mentioned; do
    if grep -qx "$issue" <<<"$assigned"; then
      echo "#$number: kept, issue #$issue is assigned to $author"
      return
    fi
  done

  echo "#$number: closed, it mentions no issue assigned to $author (mentions: ${mentioned//$'\n'/, })"
  if [[ $DRY_RUN != true ]]; then
    gh pr close "$number" --comment "$(closing_comment)"
  fi
}

[[ $# -eq 1 && $1 =~ ^[0-9]+$ ]] || fail "usage: $0 <number>"

check_pull_request "$1"
