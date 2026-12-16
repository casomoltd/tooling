#!/usr/bin/env node
// PreToolUse guard for Bash commands: generic git, npm and uv discipline that no
// linter or CI step catches because it happens at the command line, not in a
// file. Verdicts:
//   allow -> let a session's own-branch commit or push through unasked
//   ask   -> force a user confirmation dialog (push is never automatic)
//   deny  -> hard block (destructive/irreversible or needs human authorisation)
// Everything else falls through untouched. Contains no repo-specific names —
// this ships in the public tooling plugin.
//
// Every rule searches the whole command text, so a command is caught however
// it is wrapped: behind `sudo`, an env prefix, a subshell or `bash -c`, and
// with options between `git` and its verb. A mention inside an argument is
// caught too, which errs towards caution.
import {commitDetail} from "./lib/commit-detail.mts";
import {isEntryPoint, runGuard} from "./lib/run.mts";
import {VERDICTS, type Rule, type ToolInput} from "./lib/rule.mts";
import {matchCommitForm} from "./lib/command-shapes.mjs";
import {
  isOwnBranchCommit,
  isOwnBranchPush,
  OWN_BRANCH_ROOT,
} from "./lib/own-branch.mts";

/** `git` as a word of its own: not the end of `.git` or `my-git`. */
const GIT = String.raw`(?<![\w.-])git`;

/** The space between two words of one command: never a newline, which ends
 *  the command. */
const GAP = String.raw`[^\S\n]+`;

/** One shell word: plain characters and quoted parts, so a separator inside
 *  quotes is part of the word rather than the end of the command. */
const WORD = String.raw`(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|'"])+`;

/** The rest of one command after a verb: up to a newline, `;`, `&` or `|`. */
const REST = String.raw`[^\n;&|]*`;

/** A flag after a verb and, where it takes one, its value: a word or a
 *  quoted string, as in `version -m "Release" major`. */
const FLAG = String.raw`\s+-\S+(?:\s+(?:"[^"]*"|'[^']*'|[^-\s]\S*))?`;

/** The bump levels a release takes, and those that need a person's say. */
const MAJOR = "(?:pre)?major";
const PATCH_OR_MINOR = "(?:pre)?(?:patch|minor)";

/** A redirect that holds an `&`, such as `2>&1` or `&>`, which doesn't end the
 *  command as an `&` alone does. */
const AMP_REDIRECT = String.raw`\d*[<>]&(?:\d+|-)?|&>>?`;

/** One whole npm command: `npm` and its words, up to what ends the command. */
const NPM_COMMAND = String.raw`(?<![\w.-])npm`
  + String.raw`(?:${GAP}(?:(?:${AMP_REDIRECT})(?:${WORD})?|${WORD}))+`;

/** npm's install verb, in each spelling npm accepts. */
const NPM_INSTALL = `(?:${[
  "i", "in", "ins", "inst", "insta", "instal", "install",
  "isnt", "isnta", "isntal", "isntall", "add", "it", "install-test",
].join("|")})`;

/** An npm flag that makes an install global. */
const GLOBAL_FLAG = new RegExp(
  String.raw`${shortFlag("g")}|--global\b|--location[\s=]global\b`,
);

// git history + remote safety.
const gitRules = [
  {
    id: "own-branch",
    verdict: VERDICTS.Allow,
    reason:
      "A commit or push on this session's own task branch, which the "
      + `${OWN_BRANCH_ROOT} setting lets through (hooks/README.md, Own-branch work).`,
    // Said outright: a guard that says nothing leaves the call to the
    // harness's own permission list, which may ask. The two shapes leave out
    // --no-verify and a forced push; any other ask or deny that matches
    // outranks the allow.
    matches: (i) => isOwnBranch(i),
  },
  {
    id: "git-commit-confirm",
    verdict: VERDICTS.Ask,
    reason:
      "Committing is deliberate, not automatic — stage and review first, then " +
      "confirm this commit is intended before it lands.",
    // A commit in the commit form (tooling's docs/commit.md) names its repo and
    // message file, so the prompt can show what it will record; any other
    // commit is asked about with the reason alone. It stands aside for a
    // session's own branch, which the own-branch rule allows, so its ask
    // doesn't outrank that allow.
    matches: (i) => gitRuns(i, "commit") && !isOwnBranch(i),
    detail: (i) => {
      const commit = matchCommitForm(text(i));
      return commit && commitDetail(commit);
    },
  },
  {
    id: "git-push-confirm",
    verdict: VERDICTS.Ask,
    reason:
      "git push is never automatic — confirm it's intended. " +
      "A release pushes `git push --atomic --follow-tags origin <branch>`, so "
      + "its tags ship with it, or nothing does.",
    // It stands aside for a session's own branch, which the own-branch rule
    // allows, so its ask doesn't outrank that allow.
    matches: (i) => gitRuns(i, "push") && !isOwnBranch(i),
  },
  {
    id: "git-force-push",
    verdict: VERDICTS.Deny,
    reason:
      "Force-pushing rewrites published history. Blocked — if a remote " +
      "rewrite is genuinely required, ask the user to run it themselves.",
    // `--force` (not the lease form), `-f`, or a `+` refspec such as `+main`.
    // `--force-if-includes` only narrows a lease, so it's the lease form too.
    matches: (i) => gitRuns(i, "push", String.raw`${REST}(?:--force`
      + String.raw`(?!-with-lease|-if-includes)\b|${shortFlag("f")}|\s\+\S)`),
  },
  {
    id: "git-reset-hard",
    verdict: VERDICTS.Deny,
    reason: "`git reset --hard` discards work irrecoverably. Blocked.",
    matches: (i) => gitRuns(i, "reset", String.raw`${REST}--hard\b`),
  },
  {
    id: "git-rebase-interactive",
    verdict: VERDICTS.Deny,
    reason: "Interactive rebase rewrites history. Blocked.",
    matches: (i) =>
      gitRuns(i, "rebase", String.raw`${REST}(?:${shortFlag("i")}|--interactive\b)`),
  },
  {
    id: "git-tag-delete",
    verdict: VERDICTS.Deny,
    reason: "Deleting tags can desync published versions. Blocked.",
    matches: (i) =>
      gitRuns(i, "tag", String.raw`${REST}(?:${shortFlag("d")}|--delete\b)`),
  },
  {
    id: "git-filter-branch",
    verdict: VERDICTS.Deny,
    reason: "`git filter-branch` rewrites entire history. Blocked.",
    matches: (i) => gitRuns(i, "filter-branch"),
  },
  {
    id: "git-no-verify",
    verdict: VERDICTS.Deny,
    reason:
      "Skipping git's hooks (`--no-verify`, or `git commit -n`) skips the "
      + "repo's checks and message gate. Blocked — if it's genuinely needed, "
      + "ask the user to run it themselves.",
    // `-n` is --no-verify only for a commit; on a push it is a dry run.
    // The verb doesn't matter to `--no-verify`, so it is matched as any word
    // of the git command, in one linear pass.
    matches: (i) => new RegExp(String.raw`${GIT}${REST}\s--no-verify\b`).test(text(i))
      || gitRuns(i, "commit", String.raw`${REST}${shortFlag("n")}`),
  },
] as const satisfies readonly Rule[];

// npm/uv package + version discipline.
const packageRules = [
  {
    id: "version-major",
    verdict: VERDICTS.Deny,
    reason:
      "Major version bumps need explicit human approval — never automatic. " +
      "Use patch/minor, or ask the user to authorise the major bump.",
    matches: (i) => bumps(i, MAJOR),
  },
  {
    id: "version-bump-confirm",
    verdict: VERDICTS.Ask,
    reason:
      "A version bump is the release tail, not a mid-work step — confirm you're " +
      "shipping now. Bump once, right before the push that publishes/deploys.",
    // patch/minor only; major is denied above, a bare `npm version` just prints.
    matches: (i) => bumps(i, PATCH_OR_MINOR),
  },
  {
    id: "npm-global-install",
    verdict: VERDICTS.Deny,
    reason:
      "Global installs are forbidden — project-local only " +
      "(`npm i` / `npm i -D`).",
    // Global by a flag before or after the verb (`-g`, bundled or quoted,
    // `--global`, `--location=global`) or by npm's own environment setting.
    // The flag counts only in the install's own command: another command on
    // the line, such as `git config --global`, has a `--global` of its own.
    matches: (i) => npmInstalls(i).some((install) => GLOBAL_FLAG.test(install))
      || (npmInstalls(i).length > 0
        && /\bnpm_config_global=true\b/i.test(text(i))),
  },
] as const satisfies readonly Rule[];

// One flat registry per Bash invocation, composed from the topical groups.
// NB: AI-attribution in commit messages is intentionally NOT guarded here —
// commitlint's `no-ai-attribution` (the commit-msg git hook) owns it, for every
// committer, not just a Claude session.
export const RULES = [...gitRules, ...packageRules] as const;

/** The id of a Bash rule, for a test case to name. */
export type BashRuleId = (typeof RULES)[number]["id"];

/** The command as written. Own-branch work is read from this, never from
 *  `text`: a continuation joined into a space would let the guard and bash
 *  read the command apart. */
function raw(input: ToolInput): string {
  return String(input.command ?? "");
}

/** The folder whose repos' own branches pass unasked, from the person's
 *  settings, read at each call so a test can set it. */
function ownRoot(): string | undefined {
  return process.env[OWN_BRANCH_ROOT];
}

/** Each command's answer, worked out once: three rules ask it, and a push's
 *  answer reaches the remote. Keyed by the input the rules share. */
const ownBranchAnswers = new WeakMap<ToolInput, boolean>();

/** Whether the command is a session's own-branch commit or push. */
function isOwnBranch(input: ToolInput): boolean {
  const known = ownBranchAnswers.get(input);
  if (known !== undefined) return known;
  const command = raw(input);
  const root = ownRoot();
  const answer = isOwnBranchCommit(command, root) || isOwnBranchPush(command, root);
  ownBranchAnswers.set(input, answer);
  return answer;
}

/** The command's text, a line continuation read as the space it stands for. */
function text(input: ToolInput): string {
  return String(input.command ?? "").replaceAll(/\\\r?\n/g, " ");
}

/** A short flag with this letter, alone, bundled or quoted: `-f`, `-uf`,
 *  `'-f'`. */
function shortFlag(letter: string): string {
  return String.raw`\s['"]?-[A-Za-z]*${letter}[A-Za-z]*\b`;
}

/** A word, quoted or not, and nothing more of it after. */
function word(pattern: string): string {
  return String.raw`['"]?${pattern}['"]?(?![\w-])`;
}

/** Whether a command's text runs git with this verb, any options between
 *  the two (each a word, quoted parts included, so `-c 'a;b'` is one word),
 *  then these words after it. All of it stays inside one command: a newline,
 *  `;`, `&` or `|` outside quotes ends it. */
function gitRuns(input: ToolInput, verb: string, after = ""): boolean {
  return new RegExp(
    String.raw`${GIT}(?:${GAP}${WORD})*?${GAP}${verb}(?![\w-])${after}`,
  ).test(text(input));
}

/** Each npm command in the text that installs, as its own text. */
function npmInstalls(input: ToolInput): string[] {
  const verb = new RegExp(String.raw`\s${NPM_INSTALL}(?:\s|$)`);
  return [...text(input).matchAll(new RegExp(NPM_COMMAND, "g"))]
    .map(([command]) => command)
    .filter((command) => verb.test(command));
}

/** Whether a command's text runs `npm version` or `uv version` naming one of
 *  these bump levels, after any flags. */
function bumps(input: ToolInput, levels: string): boolean {
  const c = text(input);
  const level = word(levels);
  return new RegExp(String.raw`\bnpm\b[^\n]*\bversion(?:${FLAG})*\s+${level}`).test(c)
    || new RegExp(String.raw`\buv\b[^\n]*\bversion\b[^\n]*--bump[\s=]+${level}`)
      .test(c);
}

if (isEntryPoint(import.meta.url)) {
  runGuard(RULES);
}
