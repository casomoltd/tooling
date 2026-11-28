#!/usr/bin/env node
// check-links reads the sites a repo has checked by hand from links.skip,
// each with its reason, and names a broken link by linkinator's own reason.
import {strict as assert} from "node:assert";
import {mkdtemp, rm, writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {failureOf, isUncheckedAnchor, skipList} from "./check-links.mjs";

const MISSING_ANCHOR = "Fragment identifier '#x' not found";

/** A repo folder holding `config` as its casomo.config.mjs. Each gets a
 *  folder of its own, as Node keeps the first config it imports from a path. */
const repoWith = async (config) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "check-links-"));
  await writeFile(path.join(dir, "casomo.config.mjs"), `export default ${config};`);
  return dir;
};

const dirs = [];
try {
  const wall = {prefix: "https://a.example/", why: "a bot wall"};
  const walled = await repoWith(`{links: {skip: [${JSON.stringify(wall)}]}}`);
  dirs.push(walled);
  assert.deepEqual(await skipList(walled), [wall]);
  const shouted = await repoWith(
    '{links: {skip: [{prefix: "https://A.Example:443/", why: "x"}]}}',
  );
  dirs.push(shouted);
  assert.deepEqual(await skipList(shouted), [{prefix: "https://a.example/", why: "x"}]);
  const unexplained = await repoWith(
    '{links: {skip: [{prefix: "https://a.example/"}]}}',
  );
  dirs.push(unexplained);
  await assert.rejects(skipList(unexplained), /needs a prefix/);
  const blank = await repoWith('{links: {skip: [{prefix: "", why: " "}]}}');
  dirs.push(blank);
  await assert.rejects(skipList(blank), /needs a prefix/);
  const single = await repoWith(
    '{links: {skip: {prefix: "https://a.example/", why: "x"}}}',
  );
  dirs.push(single);
  await assert.rejects(skipList(single), /must be a list/);
  const misspelt = await repoWith('{links: {skips: []}}');
  dirs.push(misspelt);
  await assert.rejects(skipList(misspelt), /holds skips/);
  const noScheme = await repoWith(
    '{links: {skip: [{prefix: "a.example/", why: "x"}]}}',
  );
  dirs.push(noScheme);
  await assert.rejects(skipList(noScheme), /needs a prefix/);
  const unbounded = await repoWith(
    '{links: {skip: [{prefix: "https://gov.uk", why: "x"}]}}',
  );
  dirs.push(unbounded);
  await assert.rejects(skipList(unbounded), /ending in \//);
  const openPath = await repoWith(
    '{links: {skip: [{prefix: "https://gov.uk/guidance", why: "x"}]}}',
  );
  dirs.push(openPath);
  await assert.rejects(skipList(openPath), /ending in \//);
  console.log("check-links: refuses a skip entry with no why or address");

  assert.equal(
    failureOf({failureDetails: [new Error(MISSING_ANCHOR)], status: 200}),
    MISSING_ANCHOR,
  );
  assert.equal(failureOf({status: 404}), "404");
  assert.equal(failureOf({status: 0}), "no response");
  console.log("check-links: names a failure by linkinator's reason, else its status");

  const isOwn = (/** @type {string} */ url) => url.startsWith("https://a.example/");
  assert.equal(isUncheckedAnchor("https://a.example/page#TOP", isOwn), true);
  assert.equal(isUncheckedAnchor("https://b.example/page#x", isOwn), true);
  assert.equal(isUncheckedAnchor("https://a.example/page#x", isOwn), false);
  assert.equal(isUncheckedAnchor("https://b.example/page", isOwn), false);
  assert.equal(isUncheckedAnchor("https://a.example/page#%74op", isOwn), true);
  console.log("check-links: leaves #top and an outside anchor unchecked, no other");
} finally {
  await Promise.all(dirs.map((dir) => rm(dir, {recursive: true})));
}
