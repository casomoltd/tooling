/**
 * The commit form, `cd <repo> && git commit -F <file>`, matched whole so
 * the commit prompt can read the repo and message file it names, and the
 * character class that keeps the match exact. Beside it, the two shapes of a
 * session's own-branch work (own-branch.mts): the commit form with its
 * `--amend` or `--allow-empty`, and the one push.
 *
 * Its types are shapes.d.mts.
 */

/** @import {FormCommit, FormPush} from "./shapes.d.mts" */

/** A character a path in a matched shape may hold: no `;`, `&`, `|`, `$`,
 *  quote, bracket or newline, any of which could carry a second command. */
export const PLAIN_PATH_CHAR = String.raw`[\w./@+-]`;

/** The commit form, as it is written to a person. */
export const COMMIT_FORM = inDir(
  "<absolute repo path>", commitFrom("<absolute message file>"));

/** An absolute path of plain characters, captured. */
const ABSOLUTE = `(/${PLAIN_PATH_CHAR}*)`;

/** The form, whole: single-spaced, each path absolute and plain. */
const COMMIT_COMMAND = new RegExp(`^${inDir(ABSOLUTE, commitFrom(ABSOLUTE))}$`);

/** A branch's name: no leading `-` or `+`, and no `:`, so it is never a flag,
 *  a forced refspec or a `from:to` pair. */
const BRANCH = String.raw`(\w[\w./-]*)`;

/** The lease a forced push of a branch must carry: the remote's tip must be
 *  the one last fetched, and be in the local history. */
const LEASE = "--force-with-lease --force-if-includes";

/** The commit form, with the one flag own-branch work may add. */
const OWN_COMMIT = new RegExp(
  `^${inDir(ABSOLUTE, commitFrom(ABSOLUTE, "(?: --amend| --allow-empty)?"))}$`);

/** The one push of a branch, plain or with the lease, its lease captured. */
const OWN_PUSH_ACTION = "git push(?: (" + LEASE + "))? -u origin " + BRANCH;
const OWN_PUSH = new RegExp(`^${inDir(ABSOLUTE, OWN_PUSH_ACTION)}$`);

/**
 * A command in the commit form, read to its repo and message file, or
 * undefined for any other command.
 * @param {string} command
 * @returns {FormCommit | undefined}
 */
export function matchCommitForm(command) {
  const [, repo, messageFile] = COMMIT_COMMAND.exec(command.trim()) ?? [];
  return repo && messageFile ? {repo, messageFile} : undefined;
}

/**
 * The repo a commit in the own-branch commit shape runs in, or undefined for
 * any other command. The command is read as written, with nothing joined, so
 * a line continuation, which bash would read apart, matches no shape.
 * @param {string} command
 * @returns {string | undefined}
 */
export function matchOwnCommit(command) {
  return OWN_COMMIT.exec(command)?.[1];
}

/**
 * A command in the own-branch push shape, read to its repo and branch, or
 * undefined for any other command, read as written as `matchOwnCommit` is.
 * @param {string} command
 * @returns {FormPush | undefined}
 */
export function matchOwnPush(command) {
  const [, repo, lease, branch] = OWN_PUSH.exec(command) ?? [];
  return repo && branch ? {repo, branch, leased: lease !== undefined} : undefined;
}

/** `cd <dir> && <action>`, single-spaced.
 *  @param {string} dir @param {string} action */
function inDir(dir, action) {
  return `cd ${dir} && ${action}`;
}

/** A commit from a message file, with any flags before it.
 *  @param {string} file @param {string} [flags] */
function commitFrom(file, flags = "") {
  return `git commit${flags} -F ${file}`;
}
