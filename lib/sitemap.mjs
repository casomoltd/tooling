/**
 * The pages a built site lists in its sitemap, read from the server that
 * serves it: plain `<loc>` elements, in a urlset or a sitemap index one level
 * deep, their entities read back. The sitemap names the production host; a
 * check asks the local server, so each page comes back as its path.
 */

import {decodeEntities} from "./html.mjs";
import {HTTP_OK} from "./http.mjs";
import {fetchFromBuild} from "./served-build.mjs";

const SITEMAP = "/sitemap.xml";

/**
 * Every page path (with its query) the sitemap at `base` lists, once each,
 * following a sitemap index one level down. A sitemap that answers anything
 * but 200, or lists no page, throws: a check over no pages would pass.
 * @param {string} base
 * @returns {Promise<string[]>}
 */
export const sitemapPages = async (base) => {
  const rootXml = await readSitemap(base, SITEMAP);
  const paths = isSitemapIndex(rootXml)
    ? (await Promise.all(locPaths(rootXml).map((path) => readSitemap(base, path))))
      .flatMap(locPaths)
    : locPaths(rootXml);
  if (paths.length === 0) throw new Error(`${SITEMAP} lists no pages`);
  return [...new Set(paths)];
};

/** The path and query of every `<loc>` in a sitemap or sitemap index.
 * @param {string} xml */
export const locPaths = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => {
    const url = new URL(decodeEntities(loc.trim()));
    return url.pathname + url.search;
  });

/** A sitemap index lists other sitemaps, not pages.  @param {string} xml */
const isSitemapIndex = (xml) => /<sitemapindex[\s>]/.test(xml);

/** A sitemap's text; any answer but 200 is the failure, not a retry.
 *  @param {string} base @param {string} path */
const readSitemap = async (base, path) => {
  const res = await fetchFromBuild(base + path);
  if (res.status !== HTTP_OK) throw new Error(`${path} answered ${res.status}`);
  return res.text();
};
