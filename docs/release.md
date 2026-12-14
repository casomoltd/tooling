# Releases

How a repo on this package's gates releases a version: what has to be true before, how the version is bumped and tagged, and what the push does. The rules are for a repo released by a push from a maintainer's machine; one that releases on GitHub follows [Releasing by pull request](#releasing-by-pull-request) instead. A commit never releases; that is [Commits](commit.md). Anyone may propose a change that meets the gates; a release is made by a maintainer.

## The rules

- **Release from a clean tree.** `git status --porcelain` prints nothing: every change is already committed through the gates.
- **The repo's own tooling bumps the version.** Never hand-edit the `version` field and never hand-create a tag. In an npm repo, `npm version patch` (or `minor`) edits `package.json`, commits and creates an annotated tag in one step. In a Python repo, `uv version --bump patch` edits the files, and the commit and the annotated tag (`git tag -a v<version>`) follow by hand; a lightweight tag is skipped by `--follow-tags`.
- **Patch by default, minor when asked, major only with a maintainer's approval.**
- **Fetch the remote's tags first** (`git fetch origin --tags`). Without it, a tag only the remote holds goes unseen, and the bump can pick a version another clone already released; if the bump refuses a version, stop rather than bump past it.
- **Each step is a command of its own,** never run in parallel with another command, so a bump can never land in the wrong working directory.
- **A push to `main` must carry a new version and its tag.** The `pre-push` hook refuses it if `package.json`'s `version` equals `origin/main`'s, or if `git config push.followTags` is not `true` (a Python repo runs these through its dev-only npm layer: [README](../README.md#a-repo-whose-toolchain-is-not-npm)). Other branches skip both.
- **A branch catches up by rebase.** The `pre-push` hook refuses any push that would add a merge commit no remote branch already holds.
- **A push is a release.** After the `pre-push` gate ([Quality gates § The hooks](quality-gates.md#the-hooks)), CI runs the gate again on the pushed commit, and the publish workflow runs on whatever its `on:` block names: a tag push publishes a package, a branch push deploys an app. Push with `git push --atomic --follow-tags origin <default branch>`, one repo at a time, so the branch and its tag land together or not at all.
- **Confirm the release after the push.** A workflow's run is `gh run list -L 1`. An app deployed through Vercel's Git integration has no Actions run: read the release commit's status, `gh api repos/<owner>/<repo>/commits/v<version>/status`, whose `Vercel` context gives the deployment's state and links it.

## Releasing by pull request

A repo can integrate on a `dev` branch and release by merging `dev` into `main` on GitHub. Nobody pushes to either branch: rulesets on both ask for a pull request, a code owner's approval and a merge commit. A release merges `dev`, and GitHub's "Automatically delete head branches" setting deletes a merged branch unless it's the default one. So `dev` is the default branch, and the setting is off as well.

`main` takes a release and nothing else. The repo calls [`check-release.yml`](../.github/workflows/check-release.yml) on each pull request into `main`, and `main`'s ruleset requires it. It passes only `dev`, at a version that isn't tagged yet.

1. **A maintainer starts the bump.** The repo's workflow calls [`bump.yml`](../.github/workflows/bump.yml), which opens two pull requests: the version bump into `dev`, and `dev` into `main`. GitHub holds the checks on a pull request a workflow opened, so neither shows a result yet.
2. **They merge the bump, then the release.** The second pull request holds the bump once the first is merged. That merge is a person's, so the release check then runs by itself.
3. **The merge into `main` tags it.** The repo's workflow calls [`tag-release.yml`](../.github/workflows/tag-release.yml), which puts the tag on the `dev` commit that was released, so `git describe` on `dev` sees it.

- **Merge commits only.** A squash or a rebase gives `main` a commit `dev` doesn't hold, and the tag step refuses it. On a private repo Vercel also refuses to deploy a squash merge of a pull request whose author isn't in its team, since the squash takes that author's name.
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
