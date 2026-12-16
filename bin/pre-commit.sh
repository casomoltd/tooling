#!/bin/sh
# The repo's health gate on a commit to a branch that releases, and on a
# detached HEAD, which git can't name. A commit to any other branch, a task's,
# leaves it to the pre-push hook and to CI on the pull request, which run the
# same check before the branch can merge; the commit-msg gate still runs.
#
# The branch is read by its full ref, since git shortens main to heads/main
# when a tag shares its name.
# The protected branches are hooks/lib/own-branch.mts's PROTECTED, which
# bin/pre-commit.test.mjs holds this list to.
ref=$(git symbolic-ref --quiet HEAD)
case "$ref" in
  "" | refs/heads/main | refs/heads/master | refs/heads/dev)
    npm run check
    ;;
  *)
    echo "pre-commit: ${ref#refs/heads/} is a task branch, so npm run check runs at push and in CI"
    ;;
esac
