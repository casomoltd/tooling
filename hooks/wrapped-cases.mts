// The Bash guard's cases for a command wrapped or quoted: behind a prefix,
// inside a subshell, a substitution or `bash -c`, split over lines, or with
// its flag quoted or bundled. The rules search the whole text, so each must
// still get its verdict.
import type {BashCase} from "./test-cases.mts";

export const wrappedCases: BashCase[] = [
  {command: "sudo npm version major", verdict: "deny", id: "version-major"},
  {command: "FOO=1 npm version major", verdict: "deny", id: "version-major"},
  {command: "(cd /a && npm version major)", verdict: "deny", id: "version-major"},
  {command: "echo $(npm version major)", verdict: "deny", id: "version-major"},
  {
    command: "bash -c 'npm i -g eslint'",
    verdict: "deny", id: "npm-global-install",
  },
  {
    command: "uv version --bump beta --bump major",
    verdict: "deny", id: "version-major",
  },
  {command: "uv version --bump=major", verdict: "deny", id: "version-major"},
  {command: "uv version major", verdict: null},
  {
    command: "npm version --no-git-tag-version major",
    verdict: "deny", id: "version-major",
  },
  {
    command: 'npm version patch -m "Fix a major bug"',
    verdict: "ask", id: "version-bump-confirm",
  },
  {command: "npm i --global=true eslint", verdict: "deny", id: "npm-global-install"},
  {
    command: "npm install --location=global eslint",
    verdict: "deny", id: "npm-global-install",
  },
  {command: "npm --prefix /r i -g eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm ls -g", verdict: null},
  {command: "npm version \\\n  major", verdict: "deny", id: "version-major"},
  {command: "npm i \\\n  -g eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm install-test -g eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm it -g eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm i -gD eslint", verdict: "deny", id: "npm-global-install"},
  {command: "npm i -Dg eslint", verdict: "deny", id: "npm-global-install"},
  {command: 'npm i "-g" eslint', verdict: "deny", id: "npm-global-install"},
  {
    command: "npm_config_global=true npm i eslint",
    verdict: "deny", id: "npm-global-install",
  },
  {
    command: "NPM_CONFIG_GLOBAL=true npm install eslint",
    verdict: "deny", id: "npm-global-install",
  },
  {command: 'npm version -m "Release" major', verdict: "deny", id: "version-major"},
  {command: "npm version --message x major", verdict: "deny", id: "version-major"},
  {command: 'npm version "major"', verdict: "deny", id: "version-major"},
  {command: 'uv version --bump "major"', verdict: "deny", id: "version-major"},
  {command: "npm version premajor", verdict: "deny", id: "version-major"},
  {
    command: "npm version --message x patch",
    verdict: "ask", id: "version-bump-confirm",
  },
  {command: "npm version preminor", verdict: "ask", id: "version-bump-confirm"},
];
