# Releases

How a repo on this package's gates releases a version: how the version is bumped and tagged, and what publishes or deploys it. A repo releases on GitHub, by a pull request a maintainer merges: [Releasing by pull request](#releasing-by-pull-request). One that still releases from a maintainer's machine follows [Releasing from a machine](#releasing-from-a-machine). A commit never releases; that is [Commits](commit.md). Anyone may propose a change that meets the gates; a release is made by a maintainer.

## The rules

- **The repo's own tooling bumps the version.** Never hand-edit the `version` field and never hand-create a tag. On GitHub [a workflow runs the bump](#the-version-bump) and opens it as a pull request, and another makes the tag once the release is merged.
- **Patch by default, minor when asked, major only with a maintainer's approval.**

## Releasing by pull request

Nobody pushes `main` in a repo released by pull request: its ruleset asks for a pull request, the approval of a code owner, whom `.github/CODEOWNERS` names, and a passing check, so a release is a merge like any other change. There are two shapes. A package takes its pull requests straight into `main` and releases from there. An app integrates on `dev` and releases by merging `dev` into `main`, so each change is previewed on `dev` first.

### The version bump

Both shapes bump the same way. A maintainer runs the repo's Bump version workflow, picks the branch, `dev` or `main`, and the level, patch or minor. It opens one pull request into that branch, holding the bump alone, and they merge it before starting another. It refuses any other branch, and merges nothing.

The workflow is [`bump.yml`](../.github/workflows/bump.yml), which a repo calls from its own, with `<commit>` a released commit of this repo:

```yaml
# .github/workflows/bump.yml
name: Bump version
on:
  workflow_dispatch:
    inputs:
      level:
        description: Which part of the version to bump
        type: choice
        options: [patch, minor]
        required: true
permissions:
  contents: read
jobs:
  bump:
    permissions:
      contents: write
      pull-requests: write
      actions: write
    uses: casomoltd/tooling/.github/workflows/bump.yml@<commit>
    with:
      level: ${{ inputs.level }}
```

GitHub holds the checks of a pull request a workflow opened until a maintainer approves them to run ([GitHub's rule](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)). So where the repo has a `ci.yml`, the workflow starts it on the bump's branch, and `ci / check` reports on the pull request. That file has to take `workflow_dispatch` ([The check on a pull request](quality-gates.md#the-check-on-a-pull-request)). The repo's settings must allow Actions to create pull requests. The same setting lets a workflow approve one, which is why the ruleset asks for a code owner's approval: a workflow can't give that.

### A package, from `main`

1. **A maintainer [bumps the version](#the-version-bump) on `main`.**
2. **They approve and merge it.**
3. **The merge's push to `main` runs `publish.yml`.** It releases only a version that isn't tagged yet, so a merge that carries no bump releases nothing. It checks and builds the package, stages the version on npm, then tags the merged commit.
4. **A maintainer approves the staged version on npmjs.com,** with 2FA. Only then is it `latest`.

- **npm trusts one workflow, in one environment.** The package's trusted publisher names `publish.yml` and a `release` environment that takes deployments from `main` alone, and may only stage a version. So a branch that edits `publish.yml` can't publish, and a run from any other branch is refused.
- **The tag records the release, and publishes nothing.** A workflow makes it, with a token that has write access and no bypass, so the `v` tag ruleset lets anyone with write create a tag, and blocks changing or deleting one.
- **A staged version that's rejected on npm needs a fresh bump.** Its tag is made once the stage succeeds, so the workflow treats that version as released.
- **A failed tag is made again with "Re-run failed jobs".** The tag is a job of its own, and npm refuses a version staged twice, so "Re-run all jobs" fails at the stage.
- **A package needs two settings of its own:** the `release` environment limited to `main`, and the trusted publisher naming `publish.yml` and that environment.

`publish.yml` is the repo's own, since npm trusts the calling workflow's file name: copy this repo's [`publish.yml`](../.github/workflows/publish.yml).

### An app, from `dev`

Rulesets on both branches ask for a pull request and a code owner's approval. A release merges `dev`, and GitHub's "Automatically delete head branches" setting deletes a merged branch unless it's the default one. So `dev` is the default branch, and the setting is off as well.

`main` takes a release and nothing else. The repo calls [`check-release.yml`](../.github/workflows/check-release.yml) on each pull request into `main`, and `main`'s ruleset requires it. It passes only `dev`, at a version that isn't tagged yet.

1. **A maintainer [bumps the version](#the-version-bump) on `dev` as work goes on,** as often as they like between releases. The release takes the version `dev` holds.
2. **They open `dev` into `main` when they're ready, and merge it.** No workflow opens or merges this one, so when to release stays theirs. Since a person opened it, its release check runs by itself.
3. **The merge into `main` tags it.** The repo's workflow calls [`tag-release.yml`](../.github/workflows/tag-release.yml), which puts the tag on the `dev` commit that was released, so `git describe` on `dev` sees it.

- **`main` takes merge commits only.** A squash or a rebase gives `main` a commit `dev` doesn't hold, and the tag step refuses it.
- **`dev` takes a rebase, not a squash.** A change's branch is one commit by the time it's merged, so a rebase lays that commit onto `dev` as it is. On a private repo Vercel refuses to deploy a squash merge of a pull request whose author isn't in its team, since the squash takes that author's name, while a rebase keeps the commit's own author.
- **A job that runs on the tag is called, not triggered.** GitHub starts no workflow from a tag pushed with a workflow's own token ([GitHub's rule](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)), so the release workflow calls that job with the tag `tag-release.yml` returns, which is empty when the release was already tagged. If that job fails, choose "Re-run failed jobs": "Re-run all jobs" finds the tag made, and skips it.
- **An app's production deployment belongs to the merge commit on `main`,** and the tag to a commit on `dev`. Read the deployment's status from `main`.

The calling workflow, pinned to a commit of this repo:

```yaml
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  tag:
    permissions:
      contents: write
    uses: casomoltd/tooling/.github/workflows/tag-release.yml@<commit>
```

## Releasing from a machine

A repo with no release workflow is bumped, tagged and pushed by a maintainer. These rules hold for it, and the `pre-push` hook enforces the ones it can.

- **Release from a clean tree.** `git status --porcelain` prints nothing: every change is already committed through the gates.
- **Bump with the repo's own tooling.** In an npm repo, `npm version patch` (or `minor`) edits `package.json`, commits and creates an annotated tag in one step. In a Python repo, `uv version --bump patch` edits the files, and the commit and the annotated tag (`git tag -a v<version>`) follow by hand; a lightweight tag is skipped by `--follow-tags`.
- **Fetch the remote's tags first** (`git fetch origin --tags`). Without it, a tag only the remote holds goes unseen, and the bump can pick a version another clone already released; if the bump refuses a version, stop rather than bump past it.
- **Each step is a command of its own,** never run in parallel with another command, so a bump can never land in the wrong working directory.
- **A push to `main` must carry a new version and its tag.** The `pre-push` hook refuses it if `package.json`'s `version` equals `origin/main`'s, or if `git config push.followTags` is not `true` (a Python repo runs these through its dev-only npm layer: [README](../README.md#a-repo-whose-toolchain-is-not-npm)). Other branches skip both.
- **A branch catches up by rebase.** The `pre-push` hook refuses any push that would add a merge commit no remote branch already holds.
- **A push is a release.** After the `pre-push` gate ([Quality gates § The hooks](quality-gates.md#the-hooks)), CI runs the gate again on the pushed commit, and the publish workflow runs on whatever its `on:` block names. Push with `git push --atomic --follow-tags origin <default branch>`, one repo at a time, so the branch and its tag land together or not at all.
- **Confirm the release after the push.** A workflow's run is `gh run list -L 1`. An app deployed through Vercel's Git integration has no Actions run: read the release commit's status, `gh api repos/<owner>/<repo>/commits/v<version>/status`, whose `Vercel` context gives the deployment's state and links it.
