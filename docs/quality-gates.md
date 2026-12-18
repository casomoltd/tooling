# Quality gates

Every consuming repo is gated twice. Git hooks run `check` locally, so code is deployment-ready by the time it reaches the remote, and GitHub Actions runs it again on every pull request, where the branch's rules make it the gate a merge waits on ([The check on a pull request](#the-check-on-a-pull-request)). Wiring the hooks into a repo is the README's [Husky hooks](../README.md#husky-hooks) section.

## The hooks

- **pre-commit**: `npm run check`, the repo's full health gate, on `main`, `master`, `dev` or a detached HEAD. A commit to any other branch, a task's, skips it: the pre-push hook runs it before the branch leaves the machine, and [the check on a pull request](#the-check-on-a-pull-request) before it can merge.
- **commit-msg**: commitlint (house rules and the AI-attribution ban), then [`check-listed-files`](lint.md#the-list).
- **pre-push**: `npm run check`, then `check:routes`, `check:page-meta` and `check:links` where the repo defines them, then the version, tag and linear-history guards. The version and tag guards act on a push to `main`, which a repo [released by pull request](release.md#releasing-by-pull-request) never makes.

## The leak scan

A step of [`check.yml`](../.github/workflows/check.yml), straight after the install, runs [gitleaks](https://github.com/gitleaks/gitleaks) over a pull request's commits, for a secret, a person's details, and in a public repo a reference to something private. A finding fails the check; the branch is fixed with a force push, since a pushed branch on a public repo is public, and nothing scans before the push.

Its config is joined from three parts:

1. **The repo's `.gitleaks.toml`** extends [`gitleaks/base.toml`](../gitleaks/base.toml), shipped in this package, so the rules are the installed version's: gitleaks' own secret rules, and the shapes of an email, a National Insurance number, a UK mobile number and a date of birth, a date counting only after words that name a birth. It lists the repo's allowances as allowlist tables, and any rule of its own:

   ```toml
   [extend]
   path = "node_modules/@casomoltd/tooling/gitleaks/base.toml"
   ```

   The path is read from the repo's root; this repo's own file names `gitleaks/base.toml`. The workflow finds `public.toml` beside it, so the caller's installed tooling must ship `gitleaks/`.

2. **In a public repo,** [`gitleaks/public.toml`](../gitleaks/public.toml) (tracker links and IP addresses) and the organisation secret `GITLEAKS_PRIVATE_RULES` (the names of private repos).
3. **In every repo,** the organisation secret `GITLEAKS_NAMES`: the names to refuse, one per line, each matched whole.

A repo whose `.gitleaks.toml` is missing or doesn't extend `base.toml` fails the run, and so does a secret that applies and is missing or empty, rather than passing on less. Run `gitleaks git` at a repo's root to scan with its `.gitleaks.toml` alone.

## The check on a pull request

[`check.yml`](../.github/workflows/check.yml) is a reusable workflow: it fails a pull request that holds more than one commit ahead of its base, since a change lands as one, then runs [the leak scan](#the-leak-scan) over the pull request's commits, lints that commit's message by the repo's own commitlint config and runs `npm run check` on the pull request's head. Dependabot's messages aren't linted, since it writes its own. A repo calls it from a job named `ci`, so the status its ruleset requires is `ci / check`; renaming the job breaks that rule. The call passes `secrets: inherit`, for the leak scan's private parts. A pull request that releases many commits on purpose, such as `dev` into `main`, calls it with `single-commit: false`.

```yaml
on:
  pull_request:
    branches: [main]
    # edited covers a pull request whose base is changed to main.
    types: [opened, synchronize, reopened, edited]
  # The version bump starts it here (release.md).
  workflow_dispatch:
permissions:
  contents: read
# A new push or an edit cancels the run before it, and the new run checks
# the whole PR: a skipped required check would count as passed.
concurrency:
  group: ci-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
jobs:
  ci:
    uses: casomoltd/tooling/.github/workflows/check.yml@<commit> # v<version>
    secrets: inherit
```

A run started by `workflow_dispatch` has no pull request, so it skips the commit count, scans only its last commit, and lints and checks the branch's head. The version bump starts one ([why](release.md#the-version-bump)).

Pin it to a tagged commit with its version in a comment, as every other Action is: Dependabot's `github-actions` updates move the pin from tag to tag, and an unreleased change here never alters another repo's gate. This repo calls it by its local path, `./.github/workflows/check.yml`, so a pull request here runs the version it changes.

## `check` owns the build

A repo whose build fails is not healthy, and any assertion that reads build output has to run after the build in the same script. So `build` belongs in `check` and appears nowhere else: declaring it in the pre-push gate as well would give it two owners and build twice.

The exceptions are `check:routes`, `check:page-meta` and `check:links`, which read the build outside `check`. Each starts a server and `check:links` calls other people's sites, so none belongs in every commit: the pre-push hook runs them after `check`, and `check-gates` refuses them inside it. They share one way to serve the build ([`lib/served-build.mjs`](../lib/served-build.mjs)) and to read its sitemap ([`lib/sitemap.mjs`](../lib/sitemap.mjs)).

## What every repo's `check` must contain

`check` is a hand-written, ordered chain, because the repos are heterogeneous and some orderings are load-bearing. Its **composition is enforced**, not remembered: run `check-gates` as its first step.

```json
"check": "check-gates && npm run lint && npm run typecheck && ..."
```

It fails if a required gate is missing, if one is defined but never run (a dead gate), or if an exception outlives the problem it was written for. Required: `lint`, `typecheck`, `test`, `knip`, `jscpd`, `lint:md`, `spell`, `build`.

A site, which serves a `public/` directory, also runs [`check-public-assets`](../README.md#bin-commands) in `check`: it refuses a file nothing on the site loads, which no unused-code tool sees. It needs `pageMeta.siteUrl` in `casomo.config.mjs`. `check-gates` does not require it, since a library has no `public/`.

A repo opts out by declaring a **reason**. A blank one fails, so an opt-out is never silent, and every exception is printed on each run:

```json
"casomo": {
  "gates": { "test": "content site — no suite yet" }
}
```

## Wire a missing gate, never rewrite it

If a house gate is missing from a repo, **wire the shared one**; if the shared one cannot run there, fix this package. Never write a local equivalent: a local copy drifts from the shared rules, and the length limits are what it loses first. `check-hooks` reports whether a repo is gated, testing it by behaviour rather than by the hook file existing. A repo whose toolchain is not npm still wires the shared `commit-msg` gate, through the [dev-only npm layer](../README.md#a-repo-whose-toolchain-is-not-npm).

## Fix issues, don't disable checks

When a check fails, **fix what it found**. Never weaken the check to make the failure go away: no `strict: false`, `skipLibCheck: true` or `noImplicitAny: false` in a `tsconfig`, no blanket `# type: ignore` or `# noqa`, no `@ts-ignore`, no `eslint-disable` without a scope and a reason. A weakened check passes while the defect it guarded is still there, and every later change builds on that false green.

A deviation the code genuinely needs is declared where it is enforced, with its reason beside it:

- a lint rule a repo turns off for some paths: [Where a deviation lives](lint.md#where-a-deviation-lives);
- lint debt from the day a rule came in: [the list](lint.md#the-list);
- a required gate a repo cannot run yet: the opt-out with a reason, above.

The same rule applies below the config, to a type relaxed to quiet the compiler: `typescript`'s [Don't Weaken a Type to Silence the Compiler](../skills/typescript/SKILL.md#dont-weaken-a-type-to-silence-the-compiler). The plugin's guard hook refuses the `tsconfig` and bare `# type: ignore` cases ([What the guards enforce](../hooks/README.md#what-the-guards-enforce)); the rest is held in review.

## Out of scope

- The lint rules and their limits: [lint.md](lint.md).
- Making a commit and its message shape: [Commits](commit.md).
- Bumping, tagging and pushing: [Releases](release.md).
