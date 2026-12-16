// pre-commit.sh runs the check on a branch that releases and on a detached
// HEAD, and leaves a task branch's commit to the push and CI.
import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {PROTECTED} from "../hooks/lib/own-branch.mts";

const SCRIPT = fileURLToPath(new URL("pre-commit.sh", import.meta.url));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pre-commit-"));
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

// An `npm` that records it ran, so no real check runs.
const bin = path.join(dir, "bin");
fs.mkdirSync(bin);
const ran = path.join(dir, "ran");
fs.writeFileSync(path.join(bin, "npm"), `#!/bin/sh\necho "$@" > "${ran}"\n`);
fs.chmodSync(path.join(bin, "npm"), 0o700);

const repo = path.join(dir, "repo");
const git = (...args) => execFileSync("git", args, {cwd: repo, encoding: "utf-8"});
fs.mkdirSync(repo);
git("init", "-q", "-b", "main");
// A detached HEAD needs a commit, and a commit an identity: an empty one.
git("-c", "user.name=test", "-c", "user.email=",
  "commit", "-q", "--allow-empty", "-m", "start");

/** Whether the hook ran `npm run check` on the branch checked out now. */
function checks() {
  fs.rmSync(ran, {force: true});
  const result = spawnSync("sh", [SCRIPT], {
    cwd: repo,
    env: {...process.env, PATH: `${bin}:${process.env.PATH}`},
    encoding: "utf-8",
  });
  assert.equal(result.status, 0, result.stderr);
  return fs.existsSync(ran) && fs.readFileSync(ran, "utf-8").trim() === "run check";
}

test("a commit to each protected branch should run the check", () => {
  for (const branch of PROTECTED) {
    git("switch", "-q", "-C", branch);
    assert.equal(checks(), true, branch);
  }
});

test("a commit on a detached HEAD should run the check", () => {
  git("switch", "-q", "--detach");
  assert.equal(checks(), true);
});

test("a task branch's commit should leave the check to the push and CI", () => {
  git("switch", "-q", "-c", "task");
  assert.equal(checks(), false);
});

test("a commit to main should run the check when a tag shares its name", () => {
  git("tag", "main");
  try {
    git("switch", "-q", "main");
    assert.equal(checks(), true);
  } finally {
    git("tag", "-d", "main");
  }
});
