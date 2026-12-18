#!/bin/sh
# Scan for secrets, a person's details and, in a public repo, private
# references, with the one pinned gitleaks release. The hooks and CI run this
# alone, so a commit that passes here passes there.
#
#   gitleaks-scan staged          the staged changes (pre-commit)
#   gitleaks-scan push            the commits being pushed, refs on stdin
#   gitleaks-scan range <range>   a git revision range, such as a PR's (CI)
#   gitleaks-scan history         every commit the repo holds, scanned once
#                                 when a repo takes up the scan
#   gitleaks-scan stdin           text on stdin, such as a post or an issue
#
# Exit status: 0 clean, 3 a finding, 2 the scan refused to run, and anything
# else a failure of the scan itself. None but 0 is a pass.
#
# The config is joined from up to five parts, in this order:
#   1. gitleaks/base.toml         secrets and personal details, every repo
#   2. gitleaks/public.toml       tracker links and IP addresses, public only
#   3. gitleaks-public.toml       private references, public only, kept in
#                                 $GITLEAKS_PRIVATE_DIR, never in a repo
#   4. names-denylist             the names list, one per line, every repo,
#                                 also in $GITLEAKS_PRIVATE_DIR
#   5. gitleaks.allow.toml        the repo's own allowances and rules
# The private parts name what they protect, so they live outside every repo;
# without them the rest still runs, and the scan says what was left out.
# GITLEAKS_SKIP_PUBLIC=1 leaves out 2 and 3, for an issue's or a pull
# request's text, which may link a tracker.
set -eu

here=$(dirname "$(realpath "$0")")
pkg=$(dirname "$here")
pin=$(cat "$pkg/gitleaks/VERSION")
private_dir=${GITLEAKS_PRIVATE_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/casomo}
private_rules=$private_dir/gitleaks-public.toml
names_file=$private_dir/names-denylist
mode=${1:-}
range=${2:-}

fail() {
  echo "gitleaks-scan: $*" >&2
  exit 2
}

# A skipped scan is a silent pass, so a missing or different binary stops it.
have=$(gitleaks version 2>/dev/null) \
  || fail "gitleaks isn't installed. Install release $pin from" \
    "https://github.com/gitleaks/gitleaks/releases into ~/.local/bin."
[ "$have" = "$pin" ] \
  || fail "gitleaks is $have, and these gates pin $pin. Install $pin from" \
    "https://github.com/gitleaks/gitleaks/releases into ~/.local/bin."

root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)

# Required, never guessed: the public rules are the ones a wrong answer hides.
visibility=$(cd "$root" && node --input-type=module -e '
  const [lib] = process.argv.slice(1);
  const {loadCasomoConfig, refuseUnknown} = await import(lib);
  const c = await loadCasomoConfig("privateRefs", process.cwd());
  refuseUnknown(c, ["visibility"], "privateRefs");
  process.stdout.write(c.visibility ?? "");
' "$pkg/lib/casomo-config.mjs") || fail "can't read $root/casomo.config.mjs"
case "$visibility" in
  public | private) ;;
  *) fail "set privateRefs.visibility to 'public' or 'private' in" \
    "$root/casomo.config.mjs." ;;
esac
public=false
if [ "$visibility" = public ] && [ "${GITLEAKS_SKIP_PUBLIC:-}" != 1 ]; then
  public=true
fi

# The names list as one alternation, each name escaped and its spaces loose.
names_pattern() {
  sed -e 's/#.*//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' "$1" \
    | sed -e '/^$/d' -e 's/[][\\.*^$+?(){}|/]/\\&/g' \
      -e 's/[[:space:]][[:space:]]*/\\s+/g' \
    | paste -sd'|' -
}

config=$(cat "$pkg/gitleaks/base.toml")
left_out=""
if [ "$public" = true ]; then
  config="$config
$(cat "$pkg/gitleaks/public.toml")"
  if [ -f "$private_rules" ]; then
    config="$config
$(cat "$private_rules")"
  else
    left_out="$left_out private references,"
  fi
fi
if [ ! -e "$names_file" ]; then
  left_out="$left_out names,"
else
  [ -r "$names_file" ] || fail "can't read $names_file"
  names=$(names_pattern "$names_file")
  # A name is whole when no letter or digit, in any script, touches it: Go's
  # \b knows ASCII letters alone. An empty list checks no names, by choice.
  [ -z "$names" ] || config="$config

[[rules]]
id = \"denylisted-name\"
description = \"name on the denylist\"
regex = '''(?i)(?:^|[^\\p{L}\\p{N}_])($names)(?:[^\\p{L}\\p{N}_]|$)'''
secretGroup = 1"
fi
if [ -f "$root/gitleaks.allow.toml" ]; then
  config="$config
$(cat "$root/gitleaks.allow.toml")"
fi
if [ -n "$left_out" ]; then
  # CI sets this: there a missing part is a secret not passed, never a choice.
  [ "${GITLEAKS_REQUIRE_PRIVATE:-}" != 1 ] \
    || fail "not checking${left_out%,}: no file in $private_dir"
  echo "gitleaks-scan: not checking${left_out%,}: no file in $private_dir" >&2
fi
# A config path set in the environment would win over the joined config.
unset GITLEAKS_CONFIG
export GITLEAKS_CONFIG_TOML="$config"

# CI reads the private parts from organisation secrets copied from these
# files. A file changed since its secret was set means CI checks an older
# list, so a commit says so, only where `gh` can read the organisation's
# secrets.
warn_drift() {
  command -v gh >/dev/null || return 0
  org=$(git -C "$root" remote get-url origin 2>/dev/null \
    | sed -n 's#.*github\.com[:/]\([^/]*\)/.*#\1#p')
  [ -n "$org" ] || return 0
  for pair in "GITLEAKS_PRIVATE_RULES $private_rules" "GITLEAKS_NAMES $names_file"
  do
    secret=${pair%% *}
    file=${pair#* }
    [ -f "$file" ] || continue
    set_at=$(timeout 5 gh api "orgs/$org/actions/secrets/$secret" \
      --jq .updated_at 2>/dev/null) || continue
    changed=$(stat -c %Y "$file" 2>/dev/null) || continue
    set_s=$(date -d "$set_at" +%s 2>/dev/null) || continue
    [ "$changed" -le "$set_s" ] || echo "gitleaks-scan: $file changed after" \
      "the $secret secret was set; CI checks the older list until it's set" \
      "again: gh secret set $secret --org $org < $file" >&2
  done
}

# Enough of a match to find it in the file, never enough to read it back.
set -- --no-banner --redact=60 --log-level warn --exit-code 3
# GITLEAKS_REPORT names a JSON file for the findings, such as a CI artifact.
[ -z "${GITLEAKS_REPORT:-}" ] || set -- "$@" --report-path "$GITLEAKS_REPORT"

# Run gitleaks, and on a finding say what to do about it.
scan() {
  status=0
  gitleaks "$@" || status=$?
  [ "$status" != 3 ] || echo "gitleaks-scan: move it out of the repo, use a" \
    "placeholder, or, for a value that is no one's, allow it in" \
    "gitleaks.allow.toml." >&2
  return "$status"
}

# gitleaks scans nothing, and passes, on a revision it can't resolve.
resolves() {
  git -C "$root" rev-list "$@" >/dev/null 2>&1
}

case "$mode" in
  staged)
    warn_drift
    scan git --staged "$@" "$root"
    ;;
  range)
    [ -n "$range" ] || fail "range needs a revision range, such as base..head"
    resolves "$range" || fail "can't resolve the range $range"
    scan git --log-opts="$range" "$@" "$root"
    ;;
  history) scan git "$@" "$root" ;;
  stdin) scan stdin "$@" ;;
  push)
    # One line per ref: local ref, local sha, remote ref, remote sha. A
    # deletion pushes no commits; anything else pushes those no remote holds.
    zero=0000000000000000000000000000000000000000
    result=0
    while read -r _ local_sha _ _; do
      [ "$local_sha" = "$zero" ] && continue
      resolves "$local_sha" || fail "can't resolve the pushed commit $local_sha"
      scan git --log-opts="$local_sha --not --remotes" "$@" "$root" || result=$?
    done
    exit "$result"
    ;;
  *) fail "usage: gitleaks-scan staged|push|range <range>|history|stdin" ;;
esac
