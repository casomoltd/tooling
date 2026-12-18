#!/usr/bin/env node
// Tests for the shared gitleaks rules and the script that joins them. Each
// rule is run through gitleaks itself, on text, so a test asserts what the
// pinned binary does with the rule as written. Every value is invented.
import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";

const pkg = dirname(dirname(fileURLToPath(import.meta.url)));
const scan = join(pkg, "bin", "gitleaks-scan.sh");

/** The scan's exit statuses. */
const CAUGHT = 3;
const PASSED = 0;
const REFUSED = 2;

/** A folder standing in for a repo: its visibility, and the private files a
 *  machine may hold. Not a git repo, since the text comes on stdin. */
function place({visibility, names, privateRules}) {
  const root = mkdtempSync(join(tmpdir(), "gitleaks-scan-"));
  const priv = join(root, "private");
  mkdirSync(priv);
  writeFileSync(join(root, "casomo.config.mjs"),
    `export default {privateRefs: {visibility: '${visibility}'}};\n`);
  if (names !== undefined) writeFileSync(join(priv, "names-denylist"), names);
  if (privateRules) writeFileSync(join(priv, "gitleaks-public.toml"), privateRules);
  return {root, priv};
}

/** Run the scan on `text`: its exit status and what it printed to stderr.
 *  `prepare` may change the folder before the scan. */
function run(text,
  {visibility = "public", names, privateRules, env = {}, prepare} = {}) {
  const {root, priv} = place({visibility, names, privateRules});
  try {
    prepare?.(priv);
    const r = spawnSync(scan, ["stdin"], {
      cwd: root, input: text, encoding: "utf8",
      env: {...process.env, GITLEAKS_PRIVATE_DIR: priv, ...env},
    });
    return {status: r.status, stderr: r.stderr};
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
}

test("a secret is refused in every repo", () => {
  assert.equal(run("key AKIAIOSFODNN7EXAMPLQ", {visibility: "private"}).status,
    CAUGHT);
});

test("a person's details are refused, and their placeholders pass", () => {
  for (const [text, want] of [
    ["write to jane.doe@realmail.co.uk", CAUGHT],
    ["write to jane@example.com", PASSED],
    ["a user part alone, a@b", PASSED],
    ["NI number AB 12 34 56 C", CAUGHT],
    ["call 07123 456789", CAUGHT],
    ["call +44 7700 900123", CAUGHT],
  ]) assert.equal(run(text).status, want, text);
});

test("a date counts only after words that name a birth", () => {
  for (const [text, want] of [
    ["born 1984-03-17", CAUGHT],
    ['{label: "Date of birth", value: {value: "1984-03-17"}}', CAUGHT],
    ["dob: 17 March 1984", CAUGHT],
    ["const dob = new Date(1984, 2, 17)", CAUGHT],
    ["memberDob: '1984-03-17'", CAUGHT],
    ["clientDOB 1984-03-17", CAUGHT],
    ["memberDobValue 1984-03-17", CAUGHT],
    ["Date of birth: 17/03/1984", CAUGHT],
    ["Date of birth: 01/01/1990", PASSED],
    ["paid on 17/03/2024", PASSED],
    ["adobe 1984-03-17", PASSED],
    ["dob 1990-01-01", PASSED],
    ["dob: 1 January 1990", PASSED],
    ["const dob = new Date(1990, 0, 1)", PASSED],
    ["effective from 2024-04-06", PASSED],
    ["kept until 17 March 2030", PASSED],
  ]) assert.equal(run(text).status, want, text);
});

test("tracker links and IP addresses are refused in a public repo only", () => {
  for (const [text, want, visibility] of [
    ["see https://www.notion.so/a1b2", CAUGHT],
    ["see https://acme.atlassian.net/browse/A-1", CAUGHT],
    ["host 10.1.2.3", CAUGHT],
    ["see https://www.notion.so/a1b2", PASSED, "private"],
    ["host 10.1.2.3", PASSED, "private"],
    ["host 127.0.0.1", PASSED],
    ["example 203.0.113.7", PASSED],
    ["version 1.2.3", PASSED],
  ]) assert.equal(run(text, {visibility}).status, want, text);
});

test("an issue's text may link a tracker", () => {
  const env = {GITLEAKS_SKIP_PUBLIC: "1"};
  assert.equal(run("see https://www.notion.so/a1b2", {env}).status, PASSED);
  assert.equal(run("write to jane.doe@realmail.co.uk", {env}).status, CAUGHT);
});

test("the private rules apply to a public repo only", () => {
  const privateRules = `[[rules]]
id = "private-repo"
description = "private repo name"
regex = '''\\bexample-org/hidden-repo\\b'''
`;
  const text = "clone example-org/hidden-repo";
  assert.equal(run(text, {privateRules}).status, CAUGHT);
  assert.equal(run(text, {privateRules, visibility: "private"}).status, PASSED);
});

test("a name on the list is refused in every repo, whole and in any case", () => {
  const names = "# invented\nJane Example\nO'Brien-Smith\n\n";
  for (const [text, want, visibility] of [
    ["written by jane  example", CAUGHT, "private"],
    ["O'Brien-Smith signed it", CAUGHT],
    ["Janet Exampleton", PASSED],
  ]) assert.equal(run(text, {names, visibility}).status, want, text);
  assert.equal(run("signed by Zoë today", {names: "Zoë\n"}).status, CAUGHT);
  assert.equal(run("Zoëlla wrote", {names: "Zoë\n"}).status, PASSED);
  assert.equal(run("anyone at all", {names: "\n# nobody yet\n"}).status, PASSED);
});

test("an unreadable names list stops the scan", () => {
  const {status, stderr} = run("clean", {
    names: "Jane Example\n",
    prepare: (priv) => chmodSync(join(priv, "names-denylist"), 0o000),
  });
  assert.equal(status, REFUSED);
  assert.match(stderr, /can't read .*names-denylist/);
});

test("a range git can't resolve stops the scan, never passes it", (t) => {
  // This package's own checkout, read and never changed; an installed copy
  // isn't a git repo, so there is nothing to resolve against.
  if (!existsSync(join(pkg, ".git"))) {
    t.skip("not a git checkout");
    return;
  }
  const r = spawnSync(scan, ["range", "no-such-ref..HEAD"],
    {cwd: pkg, encoding: "utf8"});
  assert.equal(r.status, REFUSED);
  assert.match(r.stderr, /can't resolve the range no-such-ref\.\.HEAD/);
});

test("a part left out is named, and CI refuses to leave one out", () => {
  assert.match(run("clean").stderr, /not checking private references, names/);
  const strict = run("clean", {env: {GITLEAKS_REQUIRE_PRIVATE: "1"}});
  assert.equal(strict.status, REFUSED);
  assert.match(strict.stderr, /not checking private references, names/);
});

test("a missing setting or a different binary stops the scan", () => {
  assert.equal(run("clean", {visibility: "unset"}).status, REFUSED);
  assert.equal(run("clean", {prepare: (priv) => writeFileSync(
    join(dirname(priv), "casomo.config.mjs"), "export default {nope: {}};")}).status,
  REFUSED);
  const bin = mkdtempSync(join(tmpdir(), "gitleaks-bin-"));
  try {
    writeFileSync(join(bin, "gitleaks"), "#!/bin/sh\necho 8.0.0\n");
    chmodSync(join(bin, "gitleaks"), 0o755);
    const {status, stderr} = run("clean", {env: {PATH: `${bin}:${process.env.PATH}`}});
    assert.equal(status, REFUSED);
    assert.match(stderr, /gitleaks is 8\.0\.0, and these gates pin/);
  } finally {
    rmSync(bin, {recursive: true, force: true});
  }
});

test("CI installs the release the hooks pin", () => {
  const pin = readFileSync(join(pkg, "gitleaks", "VERSION"), "utf8").trim();
  const workflow = readFileSync(join(pkg, ".github", "workflows", "check.yml"), "utf8");
  assert.equal(workflow.match(/VERSION: ([\d.]+)/)?.[1], pin);
});
