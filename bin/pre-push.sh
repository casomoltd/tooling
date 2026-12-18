#!/bin/sh
# Capture ref info from git — sub-scripts need it to detect
# whether we're pushing to main.
PRE_PUSH_REFS=$(cat)
export PRE_PUSH_REFS

# Uniform pre-push for every repo: the leak scan, the repo's own health gate,
# then the release-protocol gates.
#
# Building belongs to `check`, not here. A repo whose build fails is not
# healthy, and any assertion that reads build output (SSR, page meta, sitemap)
# has to run after the build inside that same script — so `check` is where the
# step already has to live. Declaring it here as well would give the build two
# owners and run it twice wherever `check` builds. A repo that needs a build
# gate adds `npm run build` to its own `check`; one that produces no artifact
# simply doesn't.
#
# `check:routes`, `check:page-meta` and `check:links` run after `check`, not
# in it: each starts the built site, which belongs to a push, not to every
# commit (docs/quality-gates.md, "`check` owns the build"). Repos without one
# skip it. Every gate in PRE_PUSH
# (bin/check-gates.mjs) must be run here.
# The leak scan goes first: it reads only the commits being pushed, and those
# leave this machine whatever the other gates say.
echo "$PRE_PUSH_REFS" | "$(dirname "$(realpath "$0")")/gitleaks-scan.sh" push \
  && npm run check \
  && npm run --if-present check:routes \
  && npm run --if-present check:page-meta \
  && npm run --if-present check:links \
  && echo "$PRE_PUSH_REFS" | check-version \
  && echo "$PRE_PUSH_REFS" | check-tags \
  && echo "$PRE_PUSH_REFS" | check-linear
