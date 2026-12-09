/**
 * A site's page facts, read from the `pageMeta` key of its casomo.config.mjs
 * and refused, with the key named, where one is malformed:
 *   siteUrl          the production origin, which a canonical link names,
 *                    which check-links asks of the served build instead,
 *                    whose URLs check-public-assets reads as the site's own,
 *                    and which the newsletter post gate holds own links to
 *   thinExemptPaths  pages short by design (a form, a listing), which the
 *                    thin-content advisory skips
 *   hubSpokeGroups   [{hub, spoke, label}]: a hub page that must link every
 *                    page whose path matches `spoke` (a RegExp) through a
 *                    crawlable <a href>, and each of them back. A chart or
 *                    selector that navigates by script emits no anchor, so a
 *                    page it alone reaches is an orphan to a crawler.
 *   noEmDash         true where the site's house style bans the em dash in
 *                    rendered prose, a title or a description
 */

import {
  CASOMO_CONFIG_KEYS, loadCasomoConfig, refuseUnknown,
} from "../lib/casomo-config.mjs";

/** A hub page and the pages it must link, and each must link back.
 *  @typedef {{hub: string, spoke: RegExp, label: string}} HubSpokeGroup */
/** What only the site knows, from `pageMeta` in its casomo.config.mjs.
 *  @typedef {{siteUrl: string, thinExemptPaths?: string[],
 *    hubSpokeGroups?: HubSpokeGroup[], noEmDash?: boolean}} Facts */

/** The keys `pageMeta` may hold. */
const FACT_KEYS = ["siteUrl", "thinExemptPaths", "hubSpokeGroups", "noEmDash"];

/** The site's facts, every field checked; the origin without a trailing
 *  slash, so a canonical's path is never doubled.
 *  @returns {Promise<Facts>} */
export const loadFacts = async (dir = process.cwd()) => {
  const facts = await loadCasomoConfig(CASOMO_CONFIG_KEYS.pageMeta, dir);
  refuseUnknown(facts, FACT_KEYS, "pageMeta");
  const siteUrl = originOf(facts.siteUrl);
  if (facts.noEmDash !== undefined && typeof facts.noEmDash !== "boolean") {
    throw new Error("pageMeta.noEmDash in casomo.config.mjs must be true or false");
  }
  const exempt = facts.thinExemptPaths;
  if (exempt !== undefined
    && !(Array.isArray(exempt) && exempt.every((p) => typeof p === "string"))) {
    throw new Error("pageMeta.thinExemptPaths in casomo.config.mjs must list paths");
  }
  const groups = facts.hubSpokeGroups ?? [];
  if (!Array.isArray(groups)) {
    throw new Error("pageMeta.hubSpokeGroups in casomo.config.mjs must be a list");
  }
  groups.forEach(checkGroup);
  return {...facts, siteUrl};
};

/** @param {unknown} siteUrl */
const originOf = (siteUrl) => {
  const url = typeof siteUrl === "string" && URL.canParse(siteUrl)
    ? new URL(siteUrl) : null;
  if (!url || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("casomo.config.mjs has no http(s) pageMeta.siteUrl");
  }
  // A path would be dropped without a word: the site is its origin alone.
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("pageMeta.siteUrl in casomo.config.mjs must be the bare "
      + "origin, with no path, query or hash");
  }
  return url.origin;
};

/** A hub group, refused with its index named unless it has a hub, a RegExp
 *  for its spokes and a label.
 *  @param {Partial<HubSpokeGroup> | null} group @param {number} i */
const checkGroup = (group, i) => {
  const wellFormed = typeof group === "object" && group !== null
    && typeof group.hub === "string" && group.spoke instanceof RegExp
    && typeof group.label === "string";
  if (!wellFormed) {
    throw new Error(`pageMeta.hubSpokeGroups[${i}] in casomo.config.mjs needs `
      + "a hub, a RegExp spoke and a label");
  }
  // A g or y flag makes test() remember where it stopped, so it would skip
  // every other page.
  const spoke = /** @type {RegExp} */ (group?.spoke);
  if (spoke.global || spoke.sticky) {
    throw new Error(`pageMeta.hubSpokeGroups[${i}].spoke must not carry the `
      + "g or y flag");
  }
};
