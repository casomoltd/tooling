// Which commits and pushes are a session's work on its own branch, so pass
// without the person's confirmation. Such a branch releases nothing when every
// way a repo releases runs from a protected branch, the remote's default, a
// tag or a changed workflow: those still ask. Whether that holds for a set of
// repos is the person's call, so the pass is off until a setting names the
// folder they hold for.
//
// The commands are read in the two shapes command-shapes.mjs gives, and git
// is asked about the repo they name, the push answered by a dry run of
// itself. Anything that can't be read, and any git command that fails or
// takes too long, leaves the confirmation in place.
import {execFileSync} from "node:child_process";
import {existsSync, realpathSync} from "node:fs";
import path from "node:path";
import {matchOwnCommit, matchOwnPush} from "./command-shapes.mjs";

/** The setting, an environment variable, naming the folder whose repos may
 *  commit and push their own branches unasked. Unset, nothing passes. */
export const OWN_BRANCH_ROOT = "CASOMOLTD_OWN_BRANCH_ROOT";

/** The branches a change reaches only through a pull request. bin/pre-commit.sh
 *  runs the full check on each, held to this list by its test. */
export const PROTECTED: ReadonlySet<string> = new Set(["main", "master", "dev"]);

/** The folder holding a repo's workflows: a push that changes one can run
 *  it, and a publish workflow is trusted by its file name. */
const WORKFLOWS = ".github/workflows";

/** Where a branch's full name starts. */
const HEADS = "refs/heads/";

/** Settings that change where git reaches the remote or what it runs to get
 *  there: address rewrites, a password helper or prompt, the protocols
 *  allowed, another file's settings, a proxy or the trust of a certificate,
 *  a program in place of ssh or of the remote's own, or a second push
 *  address or refspec. The guard's calls to the remote would run them, and
 *  the push could reach another remote from the one the guard read. Set in
 *  the account's own or the system's config they're the person's; set
 *  anywhere else, the repo's included, the push asks. */
const TRANSPORT_SETTING = new RegExp(
  String.raw`^(url\.|credential\.|protocol\.|include\.|includeif\.|http\.)`
  + String.raw`|^core\.(sshcommand|fsmonitor|askpass)$`
  + String.raw`|^remote\.origin\.(pushurl|push|mirror|uploadpack|receivepack`
  + String.raw`|proxy|proxyauthmethod|vcs)$`,
  "i");

/** The config scopes the person owns. */
const OWNED_SCOPES = new Set(["global", "system"]);

/** The fields `git config --show-scope --list -z` gives each setting: its
 *  scope, then its key and value. */
const FIELDS_PER_SETTING = 2;

/** Settings that push submodules with the branch, and the values of them
 *  that don't. */
const SUBMODULE_PUSH = ["push.recurseSubmodules", "submodule.recurse"];
const NO_SUBMODULE_PUSH = new Set(["", "false", "no", "off", "0", "check"]);

/** The only ways the guard's calls may reach the remote: none of them runs a
 *  command named in the repo's config. */
const SAFE_TRANSPORT = [
  "-c", "protocol.allow=never",
  "-c", "protocol.ext.allow=never",
  "-c", "protocol.https.allow=always",
  "-c", "protocol.ssh.allow=always",
  "-c", "protocol.file.allow=always",
];

/** Variables that point git at another repo from the one the command names.
 *  Any other is left, so the guard's git sees what the push will. */
const LOCATION_VARIABLES = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
];

/** How long a git read may take: the guard wraps every Bash call. One that
 *  asks the remote gets longer. */
const LOCAL_TIMEOUT_MS = 5_000;
const REMOTE_TIMEOUT_MS = 15_000;

/** Whether a command commits a repo's own branch inside the root. */
export function isOwnBranchCommit(command: string, root: string | undefined): boolean {
  const repo = matchOwnCommit(command);
  if (!root || !repo) return false;
  return attempt(() => ownBranch(repo, root) !== undefined);
}

/** Whether a command pushes a repo's own branch, inside the root, and sends
 *  nothing else. */
export function isOwnBranchPush(command: string, root: string | undefined): boolean {
  const push = matchOwnPush(command);
  if (!root || !push) return false;
  return attempt(() => push.branch === ownBranch(push.repo, root)
    && sendsOnlyTheBranch(push.repo, push.branch, push.leased));
}

/** A check's answer, or false when a git command in it fails or times out,
 *  as it does for a detached HEAD or a repo git can't read. */
function attempt(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}

/** The branch checked out, when the repo and its git data are inside the
 *  root and the branch is a task's: undefined for a protected branch, and
 *  for a HEAD on a tag or on no branch. The full ref is read, since git
 *  shortens `refs/heads/main` to `heads/main` when a tag shares its name. */
function ownBranch(repo: string, root: string): string | undefined {
  if (!isInside(repo, root) || !isInside(gitDir(repo), root)) return undefined;
  const ref = git(repo, ["symbolic-ref", "-q", "HEAD"]).trim();
  if (!ref.startsWith(HEADS)) return undefined;
  const branch = ref.slice(HEADS.length);
  return PROTECTED.has(branch) ? undefined : branch;
}

/** Whether a path's real location lies inside the root's. A path with `.` or
 *  `..` in it is refused, since the shell's `cd` and git can resolve it
 *  apart. A path that doesn't exist throws, and so asks. */
function isInside(target: string, root: string): boolean {
  if (path.normalize(target) !== target || !path.isAbsolute(root)) return false;
  const realRoot = realpathSync(root);
  const real = realpathSync(target);
  return real === realRoot || real.startsWith(realRoot + path.sep);
}

/** Where a repo's git data lives, shared by its worktrees. */
function gitDir(repo: string): string {
  return git(repo, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim();
}

/** Whether pushing the branch to origin sends it, to itself, and nothing
 *  else, and runs no changed workflow. The remote's default branch is read
 *  from the address the push goes to, and its tip must already be a local
 *  commit, so the workflow check compares against what the remote holds. */
function sendsOnlyTheBranch(repo: string, branch: string, leased: boolean): boolean {
  if (!isPlainOrigin(repo)) return false;
  const base = remoteDefault(repo);
  if (base.branch === branch || !hasCommit(repo, base.commit)) return false;
  const changed = git(repo,
    ["diff", "--name-only", `${base.commit}...HEAD`, "--", WORKFLOWS]);
  return changed.trim() === "" && dryRunSendsOnly(repo, branch, leased);
}

/** Whether the push goes where a fetch does, as git resolves both; origin is
 *  set in config and in no older remote file; no setting that changes how
 *  git reaches it comes from anywhere but the person's own config; and
 *  nothing pushes submodules. Then origin, by its name, is one remote, for
 *  the guard's calls and for the push alike. */
function isPlainOrigin(repo: string): boolean {
  const raw = git(repo, ["config", "--get", "remote.origin.url"]).trim();
  const fetchUrl = git(repo, ["remote", "get-url", "origin"]).trim();
  const pushUrl = git(repo, ["remote", "get-url", "--push", "origin"]).trim();
  const legacy = ["remotes/origin", "branches/origin"]
    .some((file) => existsSync(path.join(gitDir(repo), file)));
  const submodules = SUBMODULE_PUSH
    .some((key) => !NO_SUBMODULE_PUSH.has(valueOf(repo, key)));
  const plain = raw !== "" && pushUrl === fetchUrl;
  return plain && !legacy && !submodules && !transportSetElsewhere(repo);
}

/** Whether a setting that changes how git reaches the remote comes from a
 *  scope the person doesn't own: the repo's config, a file it includes, a
 *  worktree's, or the command line's. Every scope is read, includes
 *  followed, each line with the scope it came from. */
function transportSetElsewhere(repo: string): boolean {
  // -z ends every field with a NUL, so a value holding a newline stays whole.
  // The fields come in pairs: the scope, then the key, a newline and the value.
  const fields = git(repo, ["config", "--show-scope", "--list", "-z"]).split("\0");
  for (let at = 0; at + 1 < fields.length; at += FIELDS_PER_SETTING) {
    const scope = fields[at] ?? "";
    const key = (fields[at + 1] ?? "").split("\n")[0] ?? "";
    if (TRANSPORT_SETTING.test(key) && !OWNED_SCOPES.has(scope)) return true;
  }
  return false;
}

/** The remote's default branch and its commit, as origin gives them: a local
 *  ref can be moved. Asked by origin's name, so it reaches what the push
 *  does. */
function remoteDefault(repo: string): {branch: string; commit: string} {
  const out = git(repo,
    [...SAFE_TRANSPORT, "ls-remote", "--symref", "origin", "HEAD"], REMOTE_TIMEOUT_MS);
  const symref = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(out)?.[1];
  const commit = /^([0-9a-f]{40,64})\tHEAD$/m.exec(out)?.[1];
  if (!symref || !commit) throw new Error("the remote gave no default branch");
  return {branch: symref, commit};
}

/** Whether a commit is in the local history. */
function hasCommit(repo: string, commit: string): boolean {
  return attempt(() => {
    git(repo, ["cat-file", "-e", `${commit}^{commit}`]);
    return true;
  });
}

/** Whether a dry run of the push, with the command's own lease, sends exactly
 *  one ref, the branch to itself, and deletes nothing. It covers what config
 *  or older remote files could add to a push: tags, mirrors, refspecs. Its
 *  own hooks are skipped, since the real push runs them. */
function dryRunSendsOnly(repo: string, branch: string, leased: boolean): boolean {
  const lease = leased ? ["--force-with-lease", "--force-if-includes"] : [];
  const out = git(repo,
    [...SAFE_TRANSPORT, "push", "--dry-run", "--porcelain", "--no-verify", ...lease,
      "origin", branch],
    REMOTE_TIMEOUT_MS);
  const refs = out.split("\n").filter((line) => line.includes("\t"));
  const [flag, refspec] = refs[0]?.split("\t") ?? [];
  const own = `${HEADS}${branch}`;
  return refs.length === 1 && flag !== "-" && refspec === `${own}:${own}`;
}

/** A git setting's value, or "" when it's unset. */
function valueOf(repo: string, key: string): string {
  try {
    return git(repo, ["config", "--get", key]).trim();
  } catch {
    // git exits 1 for a setting that isn't set.
    return "";
  }
}

/** Runs git in a repo and returns its output; throws when git fails. The
 *  variables that would point it at another repo are cleared, and it never
 *  asks for a password: not at a terminal, and not by a program, which
 *  `GIT_ASKPASS` names over any `core.askPass`, by an absolute path a
 *  session can't shadow on `PATH`. */
function git(
  repo: string,
  args: readonly string[],
  timeout = LOCAL_TIMEOUT_MS,
): string {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !LOCATION_VARIABLES.includes(key)));
  return execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    timeout,
    env: {...env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/bin/false"},
    stdio: ["ignore", "pipe", "ignore"],
  });
}
