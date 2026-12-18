#!/bin/sh
# The leak scan on every commit, then the repo's health gate on a commit to a
# branch that releases, and on a detached HEAD, which git can't name.
#
# The leak scan runs on every branch: it reads only what's staged, so it costs
# little, and a leak is the one mistake a later fix can't take back once it's
# pushed.
"$(dirname "$(realpath "$0")")/gitleaks-scan.sh" staged || exit 1

# A commit to any other branch, a task's, leaves the health gate to the
# pre-push hook and to CI on the pull request, which run the same check before
# the branch can merge; the commit-msg gate still runs. The branch is read by
# its full ref, since git shortens main to heads/main when a tag shares its
# name.
ref=$(git symbolic-ref --quiet HEAD)
case "$ref" in
  "" | refs/heads/main | refs/heads/master | refs/heads/dev)
    npm run check
    ;;
  *)
    echo "pre-commit: ${ref#refs/heads/} is a task branch, so npm run check runs at push and in CI"
    ;;
esac
