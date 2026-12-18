#!/usr/bin/env node
// Tests for the shared gate config loader: each case writes its own
// casomo.config.mjs into a fresh directory, so none reads this repo's.
import {strict as assert} from "node:assert";
import {mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {loadCasomoConfig} from "./casomo-config.mjs";

/** @param {Record<string, string>} files */
const repo = (files) => {
  const dir = mkdtempSync(join(tmpdir(), "casomo-config-"));
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(dir, name), text);
  }
  return dir;
};

// A key present returns its settings; one absent, or no file, returns none.
const both = repo({"casomo.config.mjs":
  "export default {privateRefs: {visibility: 'public'}};"});
assert.deepEqual(await loadCasomoConfig("privateRefs", both), {visibility: "public"});
assert.deepEqual(await loadCasomoConfig("pageMeta", both), {});
assert.deepEqual(await loadCasomoConfig("privateRefs", repo({})), {});

// A key nothing reads is refused rather than read as no settings.
await assert.rejects(loadCasomoConfig("privateRefs", repo({"casomo.config.mjs":
  "export default {privateRef: {visibility: 'public'}};"})), /which nothing reads/);

// A retired key is refused, naming where its settings go.
await assert.rejects(loadCasomoConfig("privateRefs", repo({"casomo.config.mjs":
  "export default {personalData: {}};"})), /go in the leak scan's gitleaks\.allow\.toml/);

// A retired per-tool file is refused, naming where its settings go.
await assert.rejects(loadCasomoConfig("privateRefs", repo({
  "check-private-refs.config.mjs": "export default {visibility: 'public'};",
})), /move its settings under `privateRefs`/);

console.log("casomo-config tests OK");
