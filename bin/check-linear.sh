#!/bin/sh
# Refuse a push that would put a new merge commit on the remote.
#
# History is linear here: a branch catches up by rebasing, never by merging.
# A merge commit costs the thing a linear history is kept for — `git log` on a
# file stops being the list of changes to it, `git bisect` has two parents to
# choose between, and a revert has to name which side it means.
#
# Each repo decides which merges the forge may make (docs/release.md). This
# refuses the other route, a local `git merge` followed by an ordinary push.
#
# Only commits no remote branch holds are judged. A branch rebased onto one
# that takes merge commits carries those merges along, and they are already
# there to be read.

STATUS=0

while read -r _ LOCAL_SHA REMOTE_REF REMOTE_SHA; do
  # A deletion pushes the zero sha and adds nothing.
  case "$LOCAL_SHA" in
    *[!0]*) ;;
    *) continue ;;
  esac

  RANGE="$LOCAL_SHA --not --remotes"
  # The remote's tip is zero for a new branch, and unknown here when someone
  # else has pushed since the last fetch.
  if git cat-file -e "$REMOTE_SHA^{commit}" 2>/dev/null; then
    RANGE="$RANGE $REMOTE_SHA"
  fi

  # shellcheck disable=SC2086  # RANGE carries its own arguments.
  if ! MERGES=$(git rev-list --merges $RANGE); then
    echo "$REMOTE_REF: its commits can't be listed, so the push is refused."
    STATUS=1
    continue
  fi

  if [ -n "$MERGES" ]; then
    COUNT=$(printf '%s\n' "$MERGES" | wc -l | tr -d ' ')
    echo "$REMOTE_REF would gain $COUNT merge commit(s):"
    printf '%s\n' "$MERGES" | while read -r SHA; do
      echo "  $(git log --format='%h %s' -1 "$SHA")"
    done
    echo "A branch catches up by rebasing onto the one it merges into."
    STATUS=1
  fi
done

exit $STATUS
