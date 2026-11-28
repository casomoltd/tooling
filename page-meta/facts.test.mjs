#!/usr/bin/env node
// loadFacts reads a site's facts from casomo.config.mjs and refuses
// one it would misread.
import {strict as assert} from "node:assert";
import {mkdtemp, rm, writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {loadFacts} from "./facts.mjs";

/** A repo folder holding `config` as its casomo.config.mjs. Each gets a
 *  folder of its own, as Node keeps the first config it imports from a path. */
const repoWith = async (config) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "check-page-meta-"));
  await writeFile(path.join(dir, "casomo.config.mjs"), `export default ${config};`);
  return dir;
};

const dirs = [];
try {
  const slashed = await repoWith('{pageMeta: {siteUrl: "https://example.org/"}}');
  dirs.push(slashed);
  assert.equal((await loadFacts(slashed)).siteUrl, "https://example.org");
  console.log("page-meta facts: takes the site's origin, without a trailing slash");

  const missing = await repoWith("{pageMeta: {}}");
  dirs.push(missing);
  await assert.rejects(loadFacts(missing), /no http\(s\) pageMeta.siteUrl/);
  console.log("page-meta facts: refuses a config with no site URL");

  const flagged = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", hubSpokeGroups: '
      + '[{hub: "/g", spoke: /^\\/g\\//g, label: "G"}]}}',
  );
  dirs.push(flagged);
  await assert.rejects(loadFacts(flagged), /must not carry the g or y flag/);
  console.log("page-meta facts: refuses a spoke pattern with the g flag");
  const badBan = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", noEmDash: "false"}}',
  );
  dirs.push(badBan);
  await assert.rejects(loadFacts(badBan), /noEmDash .* must be true or false/);
  const badExempt = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", thinExemptPaths: "/a"}}',
  );
  dirs.push(badExempt);
  await assert.rejects(loadFacts(badExempt), /thinExemptPaths .* must list paths/);
  console.log("page-meta facts: refuses a non-boolean ban and non-list exempt paths");
  const notList = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", hubSpokeGroups: {}}}',
  );
  dirs.push(notList);
  await assert.rejects(loadFacts(notList), /hubSpokeGroups .* must be a list/);
  const badGroup = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", hubSpokeGroups: '
      + '[{hub: 1, spoke: "/g", label: "G"}]}}',
  );
  dirs.push(badGroup);
  await assert.rejects(loadFacts(badGroup), /needs a hub, a RegExp spoke/);
  console.log("page-meta facts: refuses hub groups not in a list or malformed");
  const typo = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", noEmdash: true}}',
  );
  dirs.push(typo);
  await assert.rejects(loadFacts(typo), /holds noEmdash, which nothing reads/);
  console.log("page-meta facts: refuses a key no check reads");
  const nullGroup = await repoWith(
    '{pageMeta: {siteUrl: "https://example.org", hubSpokeGroups: [null]}}',
  );
  dirs.push(nullGroup);
  await assert.rejects(loadFacts(nullGroup), /hubSpokeGroups\[0\]/);
  console.log("page-meta facts: names a null hub group by its index");
  const withPath = await repoWith('{pageMeta: {siteUrl: "https://example.org/blog"}}');
  dirs.push(withPath);
  await assert.rejects(loadFacts(withPath), /bare origin/);
  console.log("page-meta facts: refuses a site URL with a path");
} finally {
  await Promise.all(dirs.map((dir) => rm(dir, {recursive: true})));
}
