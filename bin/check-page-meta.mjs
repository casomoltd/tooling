#!/usr/bin/env node
/**
 * Request every page a built Next.js site lists in its sitemap and judge what
 * it renders: one <h1>, alt text, a title and description of the right
 * length, a self-referential canonical, <html lang>, valid structured data,
 * no em dash where the site opts in (`noEmDash`), no title or description
 * shared by two pages, and every hub linking its spokes and back. A missing
 * tag or a broken one is an error and fails the run; a length or a thin page
 * is a warning and is reported.
 *
 * It reads the rendered HTML, what a search engine sees, so it runs after
 * `next build`, and the pre-push hook runs it beside check-routes: starting a
 * server belongs to a push, not to every commit. The rules are
 * page-meta/rules.mjs; the site's own facts are the `pageMeta` key of its
 * casomo.config.mjs, which that file describes.
 *
 * Usage, in the site's root after `next build`:
 *   check-page-meta           # errors fail the run
 *   check-page-meta --json    # also writes page-meta-report.json to
 *                             # $SCRATCH_DIR, else the temp directory
 *
 * Exit codes:
 *   0  no errors (warnings may be reported)
 *   1  an error, a missing or malformed `pageMeta` in casomo.config.mjs,
 *      no build, or a server that never started
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {HTTP_OK} from "../lib/http.mjs";
import {SERVED_BUILD_CONCURRENCY, fetchFromBuild} from "../lib/served-build.mjs";
import {messageOf} from "../lib/errors.mjs";
import {mapPooled} from "../lib/pool.mjs";
import {runSiteCheck} from "../lib/site-check.mjs";
import {sitemapPages} from "../lib/sitemap.mjs";
import {LEVEL, judge} from "../page-meta/rules.mjs";
import {loadFacts} from "../page-meta/facts.mjs";
import {failedSnapshot, snapshotFromHtml} from "../page-meta/snapshot.mjs";
import {isEntryPoint} from "./utils.mjs";

/** @typedef {import("../page-meta/facts.mjs").Facts} Facts */
/** @typedef {import("../page-meta/rules.mjs").Issue} Issue */
/** @typedef {import("../page-meta/snapshot.mjs").Snapshot} Snapshot */
/** One run: where it was served, every page's snapshot, every finding.
 *  @typedef {{base: string, snapshots: Snapshot[], issues: Issue[]}} Audit */

const NAME = "check-page-meta";
const REPORT_FILE = "page-meta-report.json";
const JSON_INDENT = 2;
/** How much of each structured-data block the JSON report keeps. */
const JSON_LD_KEPT_CHARS = 400;

/** A snapshot as the report keeps it: each JSON-LD block's text trimmed.
 *  @param {Snapshot} snap */
const forReport = (snap) => ({
  ...snap,
  jsonLd: snap.jsonLd.map((block) => ({
    ...block, raw: block.raw.slice(0, JSON_LD_KEPT_CHARS),
  })),
});

/** One page's snapshot. A request that fails outright (a timeout, a reset)
 *  is a page that did not load, named by its path, so the rest of the site
 *  is still judged.
 *  @param {string} base @param {string} pathname @param {string} siteUrl
 *  @returns {Promise<Snapshot>} */
const snapshotOf = async (base, pathname, siteUrl) => {
  try {
    // A page is judged where the sitemap lists it: a redirect is a page that
    // did not load there, as check-routes counts it too.
    const res = await fetchFromBuild(`${base}${pathname}`, {redirect: "manual"});
    if (res.status === HTTP_OK) {
      return snapshotFromHtml(pathname, await res.text(), siteUrl);
    }
    // An unread body holds its connection open until it is collected.
    await res.body?.cancel();
    return failedSnapshot(pathname, res.status);
  } catch (err) {
    return failedSnapshot(pathname, 0, messageOf(err));
  }
};

/** Every sitemap page's snapshot, fetched from the served build
 *  SERVED_BUILD_CONCURRENCY at a time, in sitemap order.
 *  @param {string} base @param {string} siteUrl */
const crawl = async (base, siteUrl) =>
  mapPooled(await sitemapPages(base), SERVED_BUILD_CONCURRENCY,
    (pathname) => snapshotOf(base, pathname, siteUrl));

/** Crawl the served build and run every rule over what it renders.
 *  @param {string} base @param {Facts} facts @returns {Promise<Audit>} */
const audit = async (base, facts) => {
  const snapshots = await crawl(base, facts.siteUrl);
  return {base, snapshots, issues: judge(snapshots, facts)};
};

/** @param {Issue[]} issues */
const printIssues = (issues) => {
  const byPath = new Map();
  for (const issue of issues) {
    const list = byPath.get(issue.path) ?? [];
    list.push(issue);
    byPath.set(issue.path, list);
  }
  const pages = [...byPath].sort(([a], [b]) => String(a).localeCompare(String(b)));
  for (const [pagePath, list] of pages) {
    console.error(`\n  ${pagePath}`);
    for (const issue of list) {
      const mark = issue.level === LEVEL.Error ? "✗" : "⚠";
      console.error(`    ${mark} [${issue.rule}] ${issue.detail}`);
    }
  }
};

/** @param {Audit} audit */
const writeReport = ({base, snapshots, issues}) => {
  // A build artefact, so it goes to the shared scratch pool, else the system's
  // temp directory: never inside the repo, where it could be committed.
  const dir = path.resolve(process.env.SCRATCH_DIR || os.tmpdir());
  fs.mkdirSync(dir, {recursive: true});
  const out = path.join(dir, REPORT_FILE);
  fs.writeFileSync(
    out,
    JSON.stringify({generatedFrom: base, pages: snapshots.map(forReport), issues},
      null, JSON_INDENT),
  );
  console.error(`${NAME}: wrote ${out}`);
};

/** The verdict, printed; the exit code.  @param {Audit} audit */
const verdict = ({snapshots, issues}) => {
  if (issues.length === 0) {
    console.log(`✓ ${NAME}: ${snapshots.length} pages, no issues`);
    return 0;
  }
  const errors = issues.filter((i) => i.level === LEVEL.Error);
  const warns = issues.filter((i) => i.level === LEVEL.Warn);
  printIssues(issues);
  console.error(
    `\n  ${errors.length} error(s), ${warns.length} warning(s) `
      + `across ${snapshots.length} pages\n`,
  );
  return errors.length > 0 ? 1 : 0;
};

/** The run's flags: `--json` alone; anything else is refused, not ignored. */
const loadRun = async () => {
  // argv's first two are node and this script.
  const [, , ...args] = process.argv;
  const unknown = args.filter((arg) => arg !== "--json");
  if (unknown.length > 0) throw new Error(`unknown argument ${unknown.join(" ")}`);
  return {facts: await loadFacts(), json: args.includes("--json")};
};

const main = () => runSiteCheck(NAME, loadRun, async (base, {facts, json}) => {
  const result = await audit(base, facts);
  if (json) writeReport(result);
  return verdict(result);
});

if (isEntryPoint(import.meta.url)) await main();
