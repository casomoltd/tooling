#!/usr/bin/env node
// The sitemap reader returns each page's path once, from a plain sitemap or
// through an index one level down, its entities read back.
import {strict as assert} from "node:assert";
import {createServer} from "node:http";
import {locPaths, sitemapPages} from "./sitemap.mjs";

const HOST = "127.0.0.1";
/** @param {string} loc */
const urlEntry = (loc) => `<url><loc>${loc}</loc></url>`;
/** @param {...string} locs */
const urlset = (...locs) => `<urlset>${locs.map(urlEntry).join("")}</urlset>`;

/** A sitemap index listing one child sitemap.  @param {string} loc */
const sitemapIndex = (loc) =>
  `<sitemapindex><sitemap><loc>${loc}</loc></sitemap></sitemapindex>`;

/** What the server answers at each path, by the case under test.
 *  @type {Record<string, Record<string, string>>} */
const CASES = {
  plain: {"/sitemap.xml": urlset(
    "https://example.org/",
    "https://example.org/a?x=1&amp;y=2",
    "https://example.org/",
  )},
  index: {
    "/sitemap.xml": sitemapIndex("https://example.org/one.xml"),
    "/one.xml": urlset("https://example.org/b"),
  },
  brokenChild: {"/sitemap.xml": sitemapIndex("https://example.org/gone.xml")},
  missing: {},
  empty: {"/sitemap.xml": "<urlset></urlset>"},
};
let current = CASES.plain;

const server = createServer((req, res) => {
  const body = current[req.url ?? ""];
  res.writeHead(body ? 200 : 404).end(body ?? "");
});
await new Promise((resolve) => server.listen(0, HOST, () => resolve(undefined)));
const {port} = /** @type {import("node:net").AddressInfo} */ (server.address());
const base = `http://${HOST}:${port}`;

try {
  const encoded = urlset("https://example.org/p?q=1&amp;r=2");
  assert.deepEqual(locPaths(encoded), ["/p?q=1&r=2"]);
  console.log("sitemap: reads a loc's path and query, its entities read back");

  assert.deepEqual(await sitemapPages(base), ["/", "/a?x=1&y=2"]);
  console.log("sitemap: lists each page once");

  // The index names its child on the production host; it is read from the
  // server under test, by its path.
  current = CASES.index;
  assert.deepEqual(await sitemapPages(base), ["/b"]);
  console.log("sitemap: follows an index one level down");

  current = CASES.brokenChild;
  await assert.rejects(sitemapPages(base), /gone.xml answered 404/);
  current = CASES.missing;
  await assert.rejects(sitemapPages(base), /sitemap.xml answered 404/);
  current = CASES.empty;
  await assert.rejects(sitemapPages(base), /lists no pages/);
  console.log("sitemap: refuses a sitemap that is not a 200 or lists no page");
} finally {
  server.close();
}
