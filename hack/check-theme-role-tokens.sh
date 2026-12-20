#!/usr/bin/env bash
# Check: the stylesheets declaring Educates' role tokens give them the same
# light and dark values.
#
# The workshop dashboard's educates.css, the educates Hugo theme's
# educates.css for the workshop instructions, and the training portal's
# project.css each declare the role tokens, their light values on :root and
# their dark values under [data-bs-theme="dark"], since each page loads only
# its own stylesheet. One palette is meant to style all three, so this fails
# when a file lacks the light value of a role token or the dark value of a
# colour role token, or when a file gives a role token another light or dark
# value than the first file does.
#
# Usage: hack/check-theme-role-tokens.sh [STYLESHEET...]
#
# With no arguments, it checks the three stylesheets of the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ $# -eq 0 ]; then
    set -- \
        "$ROOT/workshop-images/base-environment/opt/gateway/src/frontend/styles/educates.css" \
        "$ROOT/workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/styles/educates.css" \
        "$ROOT/training-portal/src/project/static/styles/project.css"
fi

COLOR_ROLE_TOKENS="
--educates-color-background
--educates-color-surface
--educates-color-ink
--educates-color-ink-muted
--educates-color-line
--educates-color-accent
--educates-color-accent-strong
--educates-color-on-accent
--educates-color-accent-soft
--educates-color-header
--educates-color-on-header
"

OTHER_ROLE_TOKENS="
--educates-font-sans
--educates-font-heading
--educates-radius-card
--educates-radius-control
"

fail=0
err() {
    echo "ERROR: $*" >&2
    fail=1
}

# declarations prints each role token a stylesheet declares, a line each, as
# "light <name>: <value>" for a declaration on :root and "dark <name>:
# <value>" for one under [data-bs-theme="dark"], with its white space
# collapsed, sorted. The declaration of the modes, --educates-color-modes,
# is a theme's, not a role token.
declarations() {
    awk '
        /^:root[[:space:]]*[{]/ { mode = "light"; next }
        /^\[data-bs-theme="dark"\][[:space:]]*[{]/ { mode = "dark"; next }
        /^[}]/ { mode = ""; next }
        mode != "" && /^[[:space:]]*--educates-(color|font|radius)-[a-z-]+[[:space:]]*:/ {
            line = $0
            gsub(/[[:space:]]+/, " ", line)
            sub(/^ /, "", line)
            sub(/ $/, "", line)
            sub(/;$/, "", line)
            sub(/ *: */, ": ", line)
            if (line ~ /^--educates-color-modes:/) next
            print mode " " line
        }
    ' "$1" | LC_ALL=C sort
}

first="$1"
reference="$(declarations "$first")"

for file in "$@"; do
    if [ ! -f "$file" ]; then
        err "$file does not exist"
        continue
    fi

    found="$(declarations "$file")"

    for token in $COLOR_ROLE_TOKENS $OTHER_ROLE_TOKENS; do
        grep -q -- "^light $token: " <<<"$found" \
            || err "$file declares no light value of $token on :root"
    done

    for token in $COLOR_ROLE_TOKENS; do
        grep -q -- "^dark $token: " <<<"$found" \
            || err "$file declares no dark value of $token under [data-bs-theme=\"dark\"]"
    done

    if [ "$file" != "$first" ] && [ "$found" != "$reference" ]; then
        err "$file gives the role tokens other values than $first (< $first, > $file):"
        diff <(echo "$reference") <(echo "$found") | grep '^[<>]' | sed 's/^/  /' >&2 || true
    fi
done

if [ "$fail" -ne 0 ]; then
    echo "The role tokens' light and dark values must agree across the stylesheets above. Change them in each file." >&2
    exit 1
fi

echo "The role tokens' light and dark values agree across $# stylesheets."
