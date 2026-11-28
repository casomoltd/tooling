#!/usr/bin/env node
/**
 * Request every page a built Next.js site lists in its sitemap from
 * `next start` on a local port, and fail if any answers anything but 200.
 *
 * A build can pass while a page still fails at request time: a server
 * component that throws, or a fetch that breaks only when the page renders.
 * The pre-push hook runs this after `npm run check`, against the build
 * `check` has just made; it makes no build of its own. It stays out of
 * `check` because the pre-commit hook runs `check`, and starting a server
 * belongs to a push, not to every commit.
 *
 * The pages are the ones the sitemap Next emits lists, read by
 * lib/sitemap.mjs.
 *
 * It then follows the links a site promises will work wherever they were
 * sent, through their redirects, and fails unless the final response is a
 * 200: every entry in `routes.links` of casomo.config.mjs (an address in an
 * email signature that redirects to a booking page, say), and every form in
 * the Tally id registry `tally.registry` names, at tally.so/r/<id>, so a
 * form deleted in Tally fails the push. A path's first request goes to the
 * local server; where it redirects, the check follows to wherever that is,
 * the live site included. A registered form must answer publicly, so a draft
 * not yet published fails the push too. A page that has gone but still
 * answers 200 passes; the check sees statuses, not content.
 *
 * Usage, in the site's root after `next build`:
 *   check-routes
 *
 * Exit codes:
 *   0  every listed page and link answered 200
 *   1  one did not, the sitemap failed or listed none, the config could not
 *      be read, or the server never started
 */

import {tallyFormHref} from "../tally/embed.mjs";
import {loadTallyRegistry} from "../tally/config.mjs";
import {
  CASOMO_CONFIG_KEYS, loadCasomoConfig, refuseUnknown,
} from "../lib/casomo-config.mjs";
import {HTTP_OK} from "../lib/http.mjs";
import {SERVED_BUILD_CONCURRENCY, fetchFromBuild} from "../lib/served-build.mjs";
import {messageOf} from "../lib/errors.mjs";
import {mapPooled} from "../lib/pool.mjs";
import {runSiteCheck} from "../lib/site-check.mjs";
import {sitemapPages} from "../lib/sitemap.mjs";
import {isEntryPoint} from "./utils.mjs";

/**
 * Something the check requests: its address, how the report names it, and
 * fetch's redirect setting. A sitemap page's is manual, since it should be
 * listed where it lives; a promised link's is follow, to its end.
 * @typedef {{url: string, label: string, redirect: "manual" | "follow"}} Target
 */

/** One target's outcome: its final status, or the error that stopped it.
 * @typedef {{label: string, status: number, error?: never}
 *   | {label: string, error: string, status?: never}} Result
 */

const NAME = "check-routes";

/** A sitemap path on the local server.
 *  @param {string} base @param {string} path @returns {Target} */
export const pageTarget = (base, path) => ({
  url: base + path, label: path, redirect: "manual",
});

/** A promised link's target, followed to its end: a site path asked of the
 *  local server, any other address as written (`readLink` says which).
 *  @param {string} base @param {{target: string, from: string}} link
 *  @returns {Target} */
export const linkTarget = (base, link) => {
  const {local, address} = readLink(link);
  const {target, from} = link;
  const url = local ? base + target : new URL(address).href;
  return {url, label: `${target}  (${from})`, redirect: "follow"};
};

/** Request every target, SERVED_BUILD_CONCURRENCY at a time; return the ones
 *  whose final answer is not 200, each with its status or the error that
 *  stopped it.
 *  @param {Target[]} targets */
export const failing = async (targets) =>
  (await mapPooled(targets, SERVED_BUILD_CONCURRENCY, probe))
    .filter((result) => result.status !== HTTP_OK);

/**
 * Every link the site's config promises: its `routes.links`, then each form
 * in its Tally registry at its public address. Each is `{target, from}`, the
 * address and where it was named, for the report.
 * @param {string} [dir]
 * @returns {Promise<{target: string, from: string}[]>}
 */
export const linkTargets = async (dir = process.cwd()) => {
  const routes = await loadCasomoConfig(CASOMO_CONFIG_KEYS.routes, dir);
  refuseUnknown(routes, ["links"], "routes");
  /** @type {string[]} */
  const promised = routes.links ?? [];
  const links = promised.map((target) => ({
    target, from: "routes.links",
  }));
  // Read each one now, so a bad entry fails before the build is served.
  links.forEach(readLink);
  const registry = await loadTallyRegistry(dir);
  if (!registry) return links;
  const ids = await registry.ids();
  return [
    ...links,
    ...Object.entries(ids).map(([key, id]) => ({
      target: tallyFormHref(id), from: `tally form ${key}`,
    })),
  ];
};

/** A promised link as a site path or an absolute address (a protocol-
 *  relative one over https); one that is neither is a mistake in the config,
 *  named as one.  @param {{target: string, from: string}} link */
const readLink = ({target, from}) => {
  const local = target.startsWith("/") && !target.startsWith("//");
  const address = target.startsWith("//") ? `https:${target}` : target;
  if (!local && !URL.canParse(address)) {
    throw new Error(
      `${from}: "${target}" is neither a site path nor an absolute address`,
    );
  }
  return {local, address};
};

/** One target's final status, or the error that stopped the request.
 *  @param {Target} target @returns {Promise<Result>} */
const probe = async ({url, label, redirect}) => {
  try {
    const res = await fetchFromBuild(url, {redirect});
    await res.arrayBuffer();
    return {label, status: res.status};
  } catch (err) {
    return {label, error: messageOf(err)};
  }
};

/** The verdict on the pages and links, printed; the exit code.
 *  @param {number} pages @param {number} links @param {Result[]} failures */
const report = (pages, links, failures) => {
  if (failures.length > 0) {
    console.error(
      `✗ ${NAME}: ${failures.length} of ${pages + links} failed`
        + ` (${pages} pages, ${links} links)`,
    );
    for (const {label, status, error} of failures) {
      console.error(`  ${status ?? error}  ${label}`);
    }
    return 1;
  }
  console.log(`✓ ${NAME}: ${pages} pages and ${links} links answered 200`);
  return 0;
};

const main = () => runSiteCheck(NAME, linkTargets, async (base, links) => {
  const paths = await sitemapPages(base);
  const failures = await failing([
    ...paths.map((page) => pageTarget(base, page)),
    ...links.map((link) => linkTarget(base, link)),
  ]);
  return report(paths.length, links.length, failures);
});

if (isEntryPoint(import.meta.url)) await main();
