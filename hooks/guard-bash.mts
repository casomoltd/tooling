#!/usr/bin/env node
// PreToolUse guard for Bash commands: generic npm and uv discipline that no
// linter or CI step catches because it happens at the command line, not in a
// file. Verdicts:
//   ask   -> force a user confirmation dialog (a version bump)
//   deny  -> hard block (needs human authorisation)
// Everything else falls through untouched. Contains no repo-specific names —
// this ships in the public tooling plugin.
//
// Every rule searches the whole command text, so a command is caught however
// it is wrapped: behind `sudo`, an env prefix, a subshell or `bash -c`. A
// mention inside an argument is caught too, which errs towards caution.
//
// Git has no rule here: the remote's branch rules decide what a push may
// reach, and the harness's own permissions what a session may run.
import {isEntryPoint, runGuard} from "./lib/run.mts";
import {VERDICTS, type Rule, type ToolInput} from "./lib/rule.mts";

/** The space between two words of one command: never a newline, which ends
 *  the command. */
const GAP = String.raw`[^\S\n]+`;

/** One shell word: plain characters and quoted parts, so a separator inside
 *  quotes is part of the word rather than the end of the command. */
const WORD = String.raw`(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|'"])+`;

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

export const RULES = [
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

/** The id of a Bash rule, for a test case to name. */
export type BashRuleId = (typeof RULES)[number]["id"];

/** The command's text, a line continuation read as the space it stands for. */
function text(input: ToolInput): string {
  return String(input.command ?? "").replaceAll(/\\\r?\n/g, " ");
}

/** A short flag with this letter, alone, bundled or quoted: `-g`, `-Dg`,
 *  `'-g'`. */
function shortFlag(letter: string): string {
  return String.raw`\s['"]?-[A-Za-z]*${letter}[A-Za-z]*\b`;
}

/** A word, quoted or not, and nothing more of it after. */
function word(pattern: string): string {
  return String.raw`['"]?${pattern}['"]?(?![\w-])`;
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
