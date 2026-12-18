#!/usr/bin/env node
// Hard leak-gate: assert the files a consumer would receive (via the
// `files` allowlist, on publish OR git-dependency install) never escape
// the allowlist and never look like a secret. Defence-in-depth on top of
// package.json "files" — this fails CI if that allowlist is ever loosened
// or a secret-bearing file sneaks in. The tooling repo is public, so the
// published/installed surface must stay configs, CLIs and the build-time
// data sites import, and nothing private.
import {execSync} from "node:child_process";

// Dirs/files a consumer is allowed to receive. npm always adds
// package.json + LICENSE regardless of the allowlist, so permit those too.
const ALLOWED_PREFIXES = [
  "bin/",
  "lib/",
  "eslint/",
  "prettier/",
  "commitlint/",
  "knip/",
  "jscpd/",
  "readability/",
  "report/",
  "styles/",
  "buttondown/",
  "identity/",
  "attribution/",
  "tally/",
  "signature/",
  "retention/",
  "page-meta/",
  "gitleaks/",
  "tokens/",
  "skills/",
];
const ALLOWED_FILES = [
  "README.md", "package.json", "LICENSE", "LICENSE.md",
];

// A file whose name alone marks it as a secret must never ship, even from an
// allowed dir: an env file, local settings, a key, or an npm token file.
const SECRET_NAMES = new Set([".env", ".npmrc", "id_rsa", "id_dsa"]);
const SECRET_ENDINGS = [".pem", ".key", "settings.local.json"];

function looksSecret(path) {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  return SECRET_NAMES.has(name)
    || name.startsWith(".env.")
    || SECRET_ENDINGS.some((ending) => name.endsWith(ending));
}

// Tests live beside what they test, which puts them inside an allowed dir —
// so the allowlist alone would ship them. Consumers get the tool, not its
// test suite.
const TEST_PATTERN = /\.test\.[cm]?[jt]s$/i;

// --ignore-scripts: `npm pack` would otherwise run `prepare` (husky), which
// breaks the hooks when run by a second user of a shared checkout (README,
// "A checkout shared by two users").
const raw = execSync("npm pack --dry-run --json --ignore-scripts", {
  encoding: "utf8",
});
const files = JSON.parse(raw)[0].files.map((entry) => entry.path);

const escaped = files.filter(
  (f) =>
    !ALLOWED_FILES.includes(f) &&
    !ALLOWED_PREFIXES.some((prefix) => f.startsWith(prefix)),
);
const secrets = files.filter(looksSecret);
const tests = files.filter((f) => TEST_PATTERN.test(f));

if (escaped.length || secrets.length || tests.length) {
  if (escaped.length) {
    console.error("✖ files outside the allowlist:\n  " + escaped.join("\n  "));
  }
  if (secrets.length) {
    console.error("✖ secret-like files in package:\n  " + secrets.join("\n  "));
  }
  if (tests.length) {
    console.error("✖ test files in package:\n  " + tests.join("\n  "));
  }
  process.exit(1);
}

console.log(`verify-pack OK — ${files.length} files, all within allowlist`);
