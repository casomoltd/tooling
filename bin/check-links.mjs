#!/usr/bin/env node
/**
 * Request every link on the pages of a built Next.js site, its `#fragment`
 * included, and fail on any that is dead.
 *
 * A page's outbound links often live in components or come from constants,
 * so a markdown linter never sees them; the rendered page holds them all.
 * check-routes asks whether each page answers; this asks whether each link on
 * it does, outside sites included. It runs after `next build`, and the
 * pre-push hook runs it beside check-routes: it calls other people's sites,
 * which belongs to a push, not to every commit.
 *
 * The pages are every page the sitemap lists. A link on the site's own
 * origin, `pageMeta.siteUrl` in casomo.config.mjs, which it requires (a
 * canonical, an og:url, an absolute anchor), is asked of the served build,
 * since production has not got a new page yet. A site that refuses every
 * script but answers a person (a bot wall) is named in `links.skip`, each
 * entry `{prefix, why}`, checked by hand in a browser: its links are listed
 * as skipped, never silently passed. linkinator does the requesting, with
 * retries.
 *
 * Usage, in the site's root after `next build`:
 *   check-links
 *
 * Exit codes:
 *   0  every link answered (a 429, 503 or 504 from an outside site is
 *      reported, not failed; from the site's own build it fails)
 *   1  a link is dead or names an anchor its page lacks, a `links` entry in
 *      casomo.config.mjs is malformed, no build, or a server that never
 *      started
 */

import {LinkChecker} from "linkinator";
import {
  CASOMO_CONFIG_KEYS, loadCasomoConfig, refuseUnknown,
} from "../lib/casomo-config.mjs";
import {sameSitePattern} from "../lib/same-site.mjs";
import {runSiteCheck} from "../lib/site-check.mjs";
import {sitemapPages} from "../lib/sitemap.mjs";
import {decodedFragment, isTopFragment} from "../lib/fragment.mjs";
import {loadFacts} from "../page-meta/facts.mjs";
import {isEntryPoint} from "./utils.mjs";

/** A site checked by hand because it refuses scripts.
 *  @typedef {{prefix: string, why: string}} SkipEntry */
/** A link that failed, the page it is on and why.
 *  @typedef {{url: string, reason: string, page: string}} Broken */
/** A link whose site said it was struggling for now.
 *  @typedef {{url: string, status: number}} Unavailable */
/** What the check reads from the config: the skip list and the site's origin.
 *  @typedef {{skip: SkipEntry[], origin: string}} Settings */
/** One run's outcome.
 *  @typedef {{pages: number, broken: Broken[], unavailable: Unavailable[],
 *    skipped: Map<string, string>, checked: number}} Outcome */

const NAME = "check-links";
/** A slow government site answers in seconds; a dead one never does. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Retries for a 429, a 5xx or a dropped connection, which a busy site
 *  gives at random, each after a short backoff; a 404 is never retried. A
 *  429 still failing after them is reported, not failed. */
const RETRY_COUNT = 2;
/** Requests in flight at once: every link on every page, mostly outside
 *  sites each answering at its own pace. */
const CONCURRENCY = 8;
/** A 429, 503 or 504 is a site saying it is struggling for now (a rate
 *  limit, maintenance, or a gateway timing out on a slow minute): the link
 *  is right and the outage is theirs, so from an outside site it is reported,
 *  not failed; from the site's own build it is ours and fails. Any other
 *  failure, a 404, a gone domain or a timeout, fails.
 *  @type {Record<string, "ok" | "warn" | "skip" | "error">} */
const STATUS_CODES = {429: "warn", 503: "warn", 504: "warn"};
/** The page label for a link no page was found holding, and for a page the
 *  run started from. */
const NO_PAGE = "(site)";
const START_PAGE = "(start)";
/** Why a link linkinator skipped by itself was left: it recognises a bot
 *  wall, and a redirect onto a `links.skip` site lands here too. */
const LINKINATOR_SKIP = "skipped by linkinator: a bot wall, or a redirect to a "
  + "skipped site";

/** The addresses a repo has checked by hand because the site refuses
 *  scripts: `links.skip`, each `{prefix, why}`, the reason required.
 *  @returns {Promise<SkipEntry[]>} */
export const skipList = async (dir = process.cwd()) => {
  const settings = await loadCasomoConfig(CASOMO_CONFIG_KEYS.links, dir);
  refuseUnknown(settings, ["skip"], "links");
  const {skip = []} = settings;
  if (!Array.isArray(skip)) {
    throw new Error("links.skip in casomo.config.mjs must be a list");
  }
  for (const entry of skip) {
    const {prefix, why} = entry ?? {};
    // It ends on a boundary (a trailing slash) so it cannot also skip a path
    // that merely starts the same way.
    if (typeof prefix !== "string" || !/^https?:\/\/[^/]+\/(?:.*\/)?$/.test(prefix)
      || typeof why !== "string" || !why.trim()) {
      throw new Error("each links.skip entry in casomo.config.mjs needs a prefix "
        + "(an http or https address ending in /) and a why");
    }
  }
  // linkinator hands over each link parsed (its host lower-cased, a default
  // port dropped), so a prefix is compared in the same form.
  return skip.map(({prefix, why}) => ({prefix: new URL(prefix).href, why}));
};

/** Why linkinator called a link broken: its own message where it gives one
 *  (a missing `#fragment`, a refused connection), else the status.
 *  @param {{failureDetails?: unknown[], status?: number}} link */
export const failureOf = (link) => {
  const error = link.failureDetails?.find((detail) => detail instanceof Error);
  if (error instanceof Error) return error.message;
  return link.status ? String(link.status) : "no response";
};

/** Whether a link is an anchor check-links leaves unchecked: an outside
 *  page's, or `#top`.
 *  @param {string} url @param {(url: string) => boolean} isOwn */
export const isUncheckedAnchor = (url, isOwn) => {
  const hash = URL.canParse(url) ? new URL(url).hash : "";
  return hash !== "" && skipsFragment(decodedFragment(hash.slice(1)), url, isOwn);
};

/** linkinator over `pages`, a link on the site's origin asked of `base`, and
 *  each link whose site said it was struggling, or that was skipped, noted.
 *  @param {string} base @param {string[]} pages @param {Settings} settings */
const requestLinks = async (base, pages, {skip, origin}) => {
  const onSite = sameSitePattern(origin);
  const isOwn = ownLinkTest(base, onSite);
  /** @type {Map<string, string>} */
  const skipped = new Map();
  /** @type {Unavailable[]} */
  const unavailable = [];
  const checker = new LinkChecker();
  /** @type {Unavailable[]} */
  const ownDown = [];
  checker.on("statusCodeWarning", ({url, status}) => {
    // The site's own page answering 503 is our outage, not theirs.
    (isOwn(url) ? ownDown : unavailable)
      .push({url: url.replace(base, ""), status});
  });
  const result = await checker.check({
    path: pages.map((page) => `${base}${page}`),
    recurse: false,
    checkFragments: true,
    timeout: REQUEST_TIMEOUT_MS,
    retryErrors: true,
    retryErrorsCount: RETRY_COUNT,
    concurrency: CONCURRENCY,
    statusCodes: STATUS_CODES,
    urlRewriteExpressions: [{pattern: onSite, replacement: base}],
    fragmentsToSkip: async (fragment, url) => skipsFragment(fragment, url, isOwn),
    linksToSkip: async (link) => {
      const entry = skip.find(({prefix}) => link.startsWith(prefix));
      if (entry) skipped.set(link, entry.why);
      return Boolean(entry);
    },
  });
  return {links: result.links, skipped, unavailable, ownDown, isOwn};
};

/** Whether a link is the site's own: on the served build, or on the site's
 *  origin in any form (linkinator tests some before it rewrites them).
 *  @param {string} base @param {RegExp} onSite */
const ownLinkTest = (base, onSite) => (/** @type {string} */ url) =>
  url.startsWith(base) || onSite.test(url);

/** Whether check-links leaves a link's anchor unchecked: an outside page's
 *  anchors are often built by script or prefixed (as a README's are), so
 *  only the site's own are checked, and `#top` needs no element. The one
 *  rule linkinator is told and the report reads.
 *  @param {string} fragment decoded @param {string} url
 *  @param {(url: string) => boolean} isOwn */
const skipsFragment = (fragment, url, isOwn) => !isOwn(url) || isTopFragment(fragment);

/** An http or https address, the only kind a page link check requests.
 *  @param {string} url */
const isWeb = (url) => /^https?:/i.test(url);

/** Each of the site's own links that answered 429, 503 or 504, with the
 *  first page linkinator found holding it: the outage is ours, so it fails.
 *  @param {string} base
 *  @param {import("linkinator").LinkResult[]} links
 *  @param {Unavailable[]} ownDown
 *  @returns {Broken[]} */
const ownFailures = (base, links, ownDown) => ownDown.flatMap(({url, status}) => {
  const reason = `${status} from the site's own build`;
  const pages = links.filter((link) => link.url === base + url && link.parent)
    .map((link) => /** @type {string} */ (link.parent).replace(base, ""));
  return (pages.length > 0 ? pages : [NO_PAGE]).map((page) => ({url, reason, page}));
});

/** What a run found, from linkinator's results.
 *  @param {string} base @param {number} pages
 *  @param {Awaited<ReturnType<typeof requestLinks>>} run
 *  @returns {Outcome} */
const outcomeOf = (base, pages, {links, skipped, unavailable, ownDown, isOwn}) => {
  // linkinator skips a bot wall it recognises (a 999, a Cloudflare 403) by
  // itself; those are listed too, never passed silently.
  // A mailto: or tel: link is not a web page, so it is not listed at all.
  for (const link of links) {
    // An anchor left unchecked by design is not a bot wall either.
    if (link.state === "SKIPPED" && !skipped.has(link.url) && isWeb(link.url)
      && !isUncheckedAnchor(link.url, isOwn)) {
      skipped.set(link.url, LINKINATOR_SKIP);
    }
  }
  const broken = links.filter((link) => link.state === "BROKEN")
    .map((link) => ({
      url: link.url.replace(base, ""),
      reason: failureOf(link),
      page: link.parent?.replace(base, "") ?? START_PAGE,
    }));
  broken.push(...ownFailures(base, links, ownDown));
  // A redirect onto a skipped site records its target too; list only what
  // a page actually holds.
  const held = new Set(links.map((link) => link.url));
  for (const url of skipped.keys()) if (!held.has(url)) skipped.delete(url);
  // Each link once, the start pages themselves and every skipped link left out.
  const checked = new Set(links
    .filter((link) => link.parent && link.state !== "SKIPPED")
    .map((link) => link.url));
  return {pages, broken, unavailable, skipped, checked: checked.size};
};

/** The verdict, printed; the exit code.  @param {Outcome} outcome */
const verdict = ({pages, broken, unavailable, skipped, checked}) => {
  for (const [url, why] of skipped) console.error(`  - ${url} (skipped: ${why})`);
  for (const {url, status} of unavailable) {
    console.error(`  ⚠ ${url} (${status}: struggling for now, not failed)`);
  }
  if (broken.length === 0) {
    console.log(`✓ ${NAME}: ${checked} links on ${pages} page(s) answer`);
    return 0;
  }
  for (const {page, url, reason} of broken) {
    console.error(`  ✗ ${page} → ${url} (${reason})`);
  }
  const dead = new Set(broken.map(({url}) => url)).size;
  console.error(`\n✗ ${NAME}: ${dead} dead link(s)`);
  return 1;
};

/** The settings, every `links` and `pageMeta` key checked.
 *  @returns {Promise<Settings>} */
const load = async () => ({
  skip: await skipList(), origin: (await loadFacts()).siteUrl,
});

const main = () => runSiteCheck(NAME, load, async (base, settings) => {
  const pages = await sitemapPages(base);
  const run = await requestLinks(base, pages, settings);
  return verdict(outcomeOf(base, pages.length, run));
});

if (isEntryPoint(import.meta.url)) await main();
