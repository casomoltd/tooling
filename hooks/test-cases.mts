// The guards' cases: each a tool input and the verdict it should get, read
// by test.mts. `verdict` is the expected verdict, or null for "no match
// (allowed)"; `id`, where given, is the rule that must fire.
import type {BashRuleId} from "./guard-bash.mts";
import type {EditRuleId} from "./guard-edit.mts";
import type {Verdict} from "./lib/rule.mts";
import {wrappedCases} from "./wrapped-cases.mts";

/** A Bash command and the verdict it should get. */
export interface BashCase {
  command: string;
  verdict: Verdict | null;
  id?: BashRuleId;
}

/** An Edit or Write and the verdict it should get: Write carries `content`,
 *  Edit `new_string`. */
export interface EditCase {
  file_path: string;
  content?: string;
  new_string?: string;
  verdict: Verdict | null;
  id?: EditRuleId;
}

export const bashCases: BashCase[] = [
  {command: "npm version major", verdict: "deny", id: "version-major"},
  {command: "uv version --bump major", verdict: "deny", id: "version-major"},
  {command: "npm i -g typescript", verdict: "deny", id: "npm-global-install"},
  {command: "npm install --global eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm version patch", verdict: "ask", id: "version-bump-confirm"},
  {command: "npm version minor", verdict: "ask", id: "version-bump-confirm"},
  {command: "uv version --bump patch", verdict: "ask", id: "version-bump-confirm"},
  // Allowed — no rule should fire.
  {command: "git status", verdict: null},
  // bare — prints, doesn't bump
  {command: "npm version", verdict: null},
  {command: "npm i -D eslint", verdict: null},
  {command: "npm i eslint && git config --global user.name x", verdict: null},
  {command: "npm ci; npm i eslint; npm ls -g", verdict: null},
  {
    command: "git config --global a b && npm i -g eslint",
    verdict: "deny", id: "npm-global-install",
  },
  {command: "npm i eslint 2>&1 -g", verdict: "deny", id: "npm-global-install"},
  {command: "npm i eslint &>log -g", verdict: "deny", id: "npm-global-install"},
  {command: "npm --prefix /r version major", verdict: "deny", id: "version-major"},
  {
    command: "npm --prefix /r version minor",
    verdict: "ask", id: "version-bump-confirm",
  },
  {command: "npm -g install eslint", verdict: "deny", id: "npm-global-install"},
  ...wrappedCases,
];

export const editCases: EditCase[] = [
  {
    file_path: "/x/tsconfig.json",
    content: '{"compilerOptions":{"strict":false}}',
    verdict: "deny",
    id: "tsconfig-strict-weakening",
  },
  {
    file_path: "/x/tsconfig.base.json",
    content: '{"compilerOptions":{"skipLibCheck":true}}',
    verdict: "deny",
  },
  {
    file_path: "/x/bar.py",
    content: "x = thing()  # type: ignore",
    verdict: "deny",
    id: "py-type-ignore-blanket",
  },
  // Allowed cases.
  {
    file_path: "/x/bar.py",
    content: "x = thing()  # type: ignore[arg-type]",
    verdict: null,
  },
  {
    file_path: "/x/tsconfig.json",
    content: '{"compilerOptions":{"strict":true}}',
    verdict: null,
  },
  // `@ts-ignore` is eslint's job (`ban-ts-comment`): the hook must not fire on it.
  {
    file_path: "/x/foo.ts",
    new_string: "// @ts-ignore\nconst a = bad();",
    verdict: null,
  },
];
