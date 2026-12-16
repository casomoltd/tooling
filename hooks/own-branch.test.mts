#!/usr/bin/env node
// Which commits and pushes pass unasked (lib/own-branch.mts), against real
// repos: clones of bare remotes, inside a root folder and outside it. Each
// way round the check has a case of its own.
import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {after, describe, it} from "node:test";
import {evaluate} from "./lib/run.mts";
import {
  isOwnBranchCommit,
  isOwnBranchPush,
  OWN_BRANCH_ROOT,
} from "./lib/own-branch.mts";
import {RULES} from "./guard-bash.mts";

// Run from a git hook, git exports GIT_INDEX_FILE and the like, which a child
// git would read in place of the test repos' own; and a session may set the
// root, which these cases set for themselves.
for (const key of Object.keys(process.env)) {
  if (key.startsWith("GIT_") || key === OWN_BRANCH_ROOT) delete process.env[key];
}

const top = mkdtempSync(join(tmpdir(), "own-branch-test-"));
after(() => rmSync(top, {recursive: true, force: true}));

const root = join(top, "root");
const outside = join(top, "outside");
mkdirSync(root);
mkdirSync(outside);

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], {encoding: "utf8"});
}

let made = 0;

/** A clone of a fresh bare remote whose default branch is `dev`, on a task
 *  branch that holds one commit of its own. */
function makeRepo(parent = root): string {
  made += 1;
  const remote = join(top, `remote-${made}.git`);
  execFileSync("git", ["init", "-q", "--bare", "-b", "dev", remote]);
  const repo = join(parent, `app-${made}`);
  execFileSync("git", ["clone", "-q", remote, repo], {stdio: "ignore"});
  git(repo, "config", "user.email", "t@example.com");
  git(repo, "config", "user.name", "T");
  git(repo, "checkout", "-q", "-b", "dev");
  git(repo, "commit", "-q", "--allow-empty", "-m", "start");
  git(repo, "push", "-q", "-u", "origin", "dev");
  git(repo, "checkout", "-q", "-b", "task");
  git(repo, "commit", "-q", "--allow-empty", "-m", "work");
  return repo;
}

/** A repo whose task branch adds a workflow. */
function withWorkflow(repo: string): string {
  mkdirSync(join(repo, ".github/workflows"), {recursive: true});
  writeFileSync(join(repo, ".github/workflows/publish.yml"), "on: push\n");
  git(repo, "add", ".github");
  git(repo, "commit", "-q", "-m", "workflow");
  return repo;
}

const commit = (dir: string, flag = "") =>
  `cd ${dir} && git commit${flag} -F /msgs/m.txt`;
const LEASE = " --force-with-lease --force-if-includes";
const push = (dir: string, branch = "task", flag = "") =>
  `cd ${dir} && git push${flag} -u origin ${branch}`;

const commits = (command: string, at = root) => isOwnBranchCommit(command, at);
const pushes = (command: string, at = root) => isOwnBranchPush(command, at);

const repo = makeRepo();

describe("what passes", () => {
  it("a commit on the task branch", () => assert.ok(commits(commit(repo))));
  it("an amend", () => assert.ok(commits(commit(repo, " --amend"))));
  it("an empty commit", () => assert.ok(commits(commit(repo, " --allow-empty"))));
  it("a push of the branch checked out", () => assert.ok(pushes(push(repo))));
  it("a push with a lease", () => assert.ok(pushes(push(repo, "task", LEASE))));
  it("a push with a lease after an amend of a pushed branch", () => {
    const amended = makeRepo();
    git(amended, "push", "-q", "-u", "origin", "task");
    git(amended, "commit", "-q", "--amend", "--allow-empty", "-m", "reworded");
    assert.ok(pushes(push(amended, "task", LEASE)));
    assert.ok(!pushes(push(amended)));
  });
  it("an origin whose address the person's own config rewrites", () => {
    const aliased = makeRepo();
    const url = git(aliased, "config", "--get", "remote.origin.url").trim();
    const global = join(top, "global.gitconfig");
    writeFileSync(global, `[url "${url}"]\n\tinsteadOf = alias:app\n`);
    git(aliased, "remote", "set-url", "origin", "alias:app");
    process.env.GIT_CONFIG_GLOBAL = global;
    try {
      assert.ok(pushes(push(aliased)));
    } finally {
      delete process.env.GIT_CONFIG_GLOBAL;
    }
  });
  it("submodule pushes switched off", () => {
    const off = makeRepo();
    git(off, "config", "submodule.recurse", "false");
    assert.ok(pushes(push(off)));
  });
  it("a root given through a symlink", () => {
    const link = join(top, "root-link");
    symlinkSync(root, link);
    assert.ok(pushes(push(repo), link));
  });
  it("a repo with no local record of the remote's default", () => {
    const bare = makeRepo();
    git(bare, "remote", "set-head", "origin", "--delete");
    assert.ok(pushes(push(bare)));
  });
  it("a branch whose own commits change no workflow, though dev's did", () => {
    const wf = withWorkflow(makeRepo());
    git(wf, "push", "-q", "origin", "HEAD:dev");
    git(wf, "checkout", "-q", "-B", "next", "origin/dev");
    git(wf, "fetch", "-q", "origin");
    git(wf, "reset", "-q", "--hard", "origin/dev");
    git(wf, "commit", "-q", "--allow-empty", "-m", "more");
    assert.ok(pushes(push(wf, "next")));
  });
});

describe("what still asks: the setting and the repo", () => {
  it("no setting", () => assert.ok(!isOwnBranchCommit(commit(repo), undefined)));
  it("an empty setting", () => assert.ok(!commits(commit(repo), "")));
  it("a repo outside the root", () => assert.ok(!commits(commit(makeRepo(outside)))));
  it("a path with ..", () => {
    const name = repo.split("/").pop() ?? "";
    assert.ok(!commits(commit(`${repo}/../${name}`)));
  });
  it("a repo git can't read", () => assert.ok(!commits(commit(join(root, "missing")))));
  it("a worktree inside the root of a repo outside it", () => {
    const away = makeRepo(outside);
    const tree = join(root, "borrowed");
    git(away, "worktree", "add", "-q", "-b", "borrowed", tree);
    assert.ok(!commits(commit(tree)));
  });
  it("a detached HEAD", () => {
    const detached = makeRepo();
    git(detached, "checkout", "-q", "--detach");
    assert.ok(!commits(commit(detached)));
  });
  it("a HEAD pointing at a tag", () => {
    const tagged = makeRepo();
    git(tagged, "tag", "v1.0.0");
    git(tagged, "symbolic-ref", "HEAD", "refs/tags/v1.0.0");
    assert.ok(!commits(commit(tagged)));
  });
});

describe("what still asks: the branch", () => {
  for (const branch of ["main", "master", "dev"]) {
    it(`a commit or push on ${branch}`, () => {
      const on = makeRepo();
      git(on, "checkout", "-q", "-B", branch);
      assert.ok(!commits(commit(on)));
      assert.ok(!pushes(push(on, branch)));
    });
  }
  it("main behind a tag of its name, which git shortens to heads/main", () => {
    const hidden = makeRepo();
    git(hidden, "checkout", "-q", "-B", "main");
    git(hidden, "tag", "main");
    assert.ok(!commits(commit(hidden)));
    assert.ok(!pushes(push(hidden, "heads/main")));
  });
  it("the remote's default branch, whatever its name", () => {
    const trunk = makeRepo();
    const remote = git(trunk, "config", "--get", "remote.origin.url").trim();
    git(trunk, "push", "-q", "origin", "task");
    execFileSync("git", ["-C", remote, "symbolic-ref", "HEAD", "refs/heads/task"]);
    assert.ok(!pushes(push(trunk)));
  });
  for (const branch of ["dev", "other", "HEAD", "refs/heads/task", "task:dev"]) {
    it(`a push of ${branch} from the task branch`, () =>
      assert.ok(!pushes(push(repo, branch))));
  }
  it("a name that is also a tag's", () => {
    const named = makeRepo();
    git(named, "tag", "task");
    assert.ok(!pushes(push(named)));
  });
});

describe("what still asks: the command", () => {
  for (const command of [
    `cd ${repo} && git push -u origin\\\ntask`,
    `cd ${repo} && git push -u origin task\n`,
    `cd ${repo} && git push -u upstream task`,
    `cd ${repo} && git push origin task`,
    `cd ${repo} && git push --force-with-lease -u origin task`,
    `cd ${repo} && git push --tags -u origin task`,
    `cd ${repo} && git push --follow-tags -u origin task`,
    `cd ${repo} && git push -u origin +task`,
    `cd ${repo} && git push --force -u origin task`,
    `cd ${repo} && git push -u origin task && git push origin dev`,
    `git -C ${repo} push -u origin task`,
    `cd ${repo} && git commit -a -F /msgs/m.txt`,
    `cd ${repo} && git commit -m x`,
  ]) {
    it(JSON.stringify(command), () => {
      assert.ok(!commits(command));
      assert.ok(!pushes(command));
    });
  }
});

describe("what still asks: what the push would send", () => {
  it("annotated tags that push.followTags would add", () => {
    const tags = makeRepo();
    git(tags, "tag", "-a", "v9.9.9", "-m", "v9.9.9");
    git(tags, "config", "push.followTags", "true");
    assert.ok(!pushes(push(tags)));
  });
  it("a mirroring origin", () => {
    const mirror = makeRepo();
    git(mirror, "config", "remote.origin.mirror", "true");
    assert.ok(!pushes(push(mirror)));
  });
  it("a push refspec that sends the branch elsewhere", () => {
    const mapped = makeRepo();
    git(mapped, "config", "remote.origin.push", "refs/heads/task:refs/heads/dev");
    assert.ok(!pushes(push(mapped)));
  });
  it("an older remotes file in place of config", () => {
    const legacy = makeRepo();
    const url = git(legacy, "config", "--get", "remote.origin.url").trim();
    git(legacy, "remote", "remove", "origin");
    const gitDir = git(legacy, "rev-parse", "--absolute-git-dir").trim();
    mkdirSync(join(gitDir, "remotes"), {recursive: true});
    writeFileSync(join(gitDir, "remotes/origin"),
      `URL: ${url}\nPush: refs/heads/task:refs/heads/main\n`);
    assert.ok(!pushes(push(legacy)));
  });
  it("a push URL apart from the fetch URL", () => {
    const apart = makeRepo();
    git(apart, "remote", "set-url", "--push", "origin", join(top, "elsewhere.git"));
    assert.ok(!pushes(push(apart)));
  });
  it("an address that runs a command", () => {
    const ext = makeRepo();
    git(ext, "config", "protocol.allow", "always");
    git(ext, "remote", "set-url", "origin", `ext::sh -c touch% ${join(top, "ran")}`);
    assert.ok(!pushes(push(ext)));
  });
  it("a program set in the repo to reach the remote", () => {
    const ssh = makeRepo();
    git(ssh, "config", "core.sshCommand", "ssh -o ProxyCommand=true");
    assert.ok(!pushes(push(ssh)));
  });
  it("a file of settings the repo includes", () => {
    const included = makeRepo();
    const file = join(top, `include-${made}.gitconfig`);
    writeFileSync(file, "[core]\n\tsshCommand = ssh -o ProxyCommand=true\n");
    git(included, "config", "include.path", file);
    assert.ok(!pushes(push(included)));
  });
  it("a proxy the repo sets", () => {
    const proxied = makeRepo();
    git(proxied, "config", "http.proxy", "http://127.0.0.1:9");
    assert.ok(!pushes(push(proxied)));
  });
  it("a password prompt the repo names", () => {
    const prompted = makeRepo();
    git(prompted, "config", "core.askPass", "/bin/true");
    assert.ok(!pushes(push(prompted)));
  });
  it("a password helper the repo sets for one address", () => {
    const scoped = makeRepo();
    git(scoped, "config", "credential.https://github.com.helper", "!true");
    assert.ok(!pushes(push(scoped)));
  });
  it("a protocol the repo allows", () => {
    const allowed = makeRepo();
    git(allowed, "config", "protocol.ext.allow", "always");
    assert.ok(!pushes(push(allowed)));
  });
  it("an address the repo rewrites twice, to a decoy", () => {
    const wf = withWorkflow(makeRepo());
    const url = git(wf, "config", "--get", "remote.origin.url").trim();
    const decoy = join(top, `decoy-chain-${made}.git`);
    execFileSync("git", ["clone", "-q", "--bare", url, decoy], {stdio: "ignore"});
    git(wf, "push", "-q", decoy, "HEAD:refs/heads/decoy");
    execFileSync("git", ["-C", decoy, "symbolic-ref", "HEAD", "refs/heads/decoy"]);
    git(wf, "config", `url.${url}.insteadOf`, "alias:wf");
    git(wf, "config", `url.${decoy}.insteadOf`, url);
    git(wf, "remote", "set-url", "origin", "alias:wf");
    assert.ok(!pushes(push(wf)));
  });
  it("a decoy that the remote's default is read from", () => {
    const wf = withWorkflow(makeRepo());
    const url = git(wf, "config", "--get", "remote.origin.url").trim();
    const decoy = join(top, `decoy-${made}.git`);
    execFileSync("git", ["clone", "-q", "--bare", url, decoy], {stdio: "ignore"});
    git(wf, "push", "-q", decoy, "HEAD:refs/heads/decoy");
    execFileSync("git", ["-C", decoy, "symbolic-ref", "HEAD", "refs/heads/decoy"]);
    git(wf, "config", `url.${decoy}.insteadOf`, url);
    git(wf, "config", `url.${url}.pushInsteadOf`, url);
    assert.ok(!pushes(push(wf)));
  });
  it("a branch that changes a workflow", () => {
    const wf = withWorkflow(makeRepo());
    assert.ok(commits(commit(wf)));
    assert.ok(!pushes(push(wf)));
  });
  it("a workflow change hidden by moving the local record of the remote", () => {
    const wf = withWorkflow(makeRepo());
    git(wf, "update-ref", "refs/remotes/origin/dev", "HEAD");
    assert.ok(!pushes(push(wf)));
  });
});

describe("the guard's rules", () => {
  const withRoot = (check: () => void) => {
    process.env[OWN_BRANCH_ROOT] = root;
    try {
      check();
    } finally {
      delete process.env[OWN_BRANCH_ROOT];
    }
  };
  it("allow a passing commit and push outright with the setting on", () =>
    withRoot(() => {
    for (const command of [commit(repo), push(repo)]) {
      const rule = evaluate(RULES, {command});
      assert.equal(rule?.id, "own-branch");
      assert.equal(rule?.verdict, "allow");
    }
  }));
  it("still refuse --no-verify on the task branch", () => withRoot(() => {
    const command = commit(repo).replace("commit", "commit --no-verify");
    const skipped = evaluate(RULES, {command});
    assert.equal(skipped?.verdict, "deny");
  }));
  it("ask about both with it off", () => {
    assert.equal(evaluate(RULES, {command: commit(repo)})?.id, "git-commit-confirm");
    assert.equal(evaluate(RULES, {command: push(repo)})?.id, "git-push-confirm");
  });
  it("ask about a continuation that bash would read apart", () => withRoot(() => {
    const split = `cd ${repo} && git push -u origin\\\ntask`;
    assert.equal(evaluate(RULES, {command: split})?.id, "git-push-confirm");
  }));
  it("still refuse --force on the task branch", () => withRoot(() => {
    const forced = evaluate(RULES, {command: push(repo, "task", " --force")});
    assert.equal(forced?.verdict, "deny");
  }));
});
