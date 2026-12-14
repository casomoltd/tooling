#!/usr/bin/env node
// The linear-history guard, run on a throwaway repo with a remote, as the
// pre-push hook runs it. Its dev branch holds a merge the forge made, so the
// cases tell a merge the remote already has from one a push would add.
import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {after, it} from "node:test";
import {fileURLToPath} from "node:url";

const GUARD = join(dirname(fileURLToPath(import.meta.url)), "check-linear.sh");
const NO_COMMIT = "0".repeat(40);
const dir = mkdtempSync(join(tmpdir(), "check-linear-test-"));
after(() => rmSync(dir, {recursive: true, force: true}));

// A git hook runs its tests with GIT_DIR and the like set to the real repo.
const outsideGit = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
const env = {
  ...outsideGit,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com",
};
const repo = join(dir, "repo");

const git = (...args) => {
  const run = spawnSync("git", ["-C", repo, ...args], {env, encoding: "utf8"});
  if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
  return run.stdout.trim();
};
const commit = (message) => git("commit", "--allow-empty", "-qm", message);

/** The guard's exit status on a push of `branch` over `remoteSha`. */
const push = (branch, remoteSha) => spawnSync("sh", [GUARD], {
  cwd: repo, env, encoding: "utf8",
  input: `refs/heads/${branch} ${git("rev-parse", branch)} `
    + `refs/heads/${branch} ${remoteSha}\n`,
}).status;

spawnSync("git", ["init", "-q", "--bare", join(dir, "remote.git")], {env});
spawnSync("git", ["init", "-q", "-b", "dev", repo], {env});
git("remote", "add", "origin", join(dir, "remote.git"));
commit("first");
git("switch", "-qc", "task");
commit("task work");
git("push", "-q", "origin", "dev", "task");
const taskAsPushed = git("rev-parse", "task");
// Another task's PR, merged on the forge.
git("switch", "-qc", "other", "dev");
commit("other work");
git("switch", "-q", "dev");
git("merge", "-q", "--no-ff", "-m", "merge other", "other");
git("push", "-q", "origin", "dev");

it("passes a pushed branch rebased onto a dev that holds merges", () => {
  git("switch", "-qC", "rebased", "dev");
  commit("task work, rebased");
  assert.equal(push("rebased", taskAsPushed), 0);
});

it("passes a new branch cut from a dev that holds merges", () => {
  git("switch", "-qC", "fresh", "dev");
  commit("new work");
  assert.equal(push("fresh", NO_COMMIT), 0);
});

it("refuses a merge made locally, on a new branch or a pushed one", () => {
  git("switch", "-qC", "merged", "task");
  git("merge", "-q", "--no-ff", "-m", "catch up by merging", "dev");
  assert.equal(push("merged", NO_COMMIT), 1);
  assert.equal(push("merged", taskAsPushed), 1);
});

it("refuses a local merge when the remote's tip was never fetched", () => {
  const unfetched = "1".repeat(40);
  git("switch", "-qC", "behind", "task");
  git("merge", "-q", "--no-ff", "-m", "catch up by merging", "dev");
  assert.equal(push("behind", unfetched), 1);
  git("switch", "-qC", "caught-up", "dev");
  commit("more work");
  assert.equal(push("caught-up", unfetched), 0);
});
