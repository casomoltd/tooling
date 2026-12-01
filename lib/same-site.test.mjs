#!/usr/bin/env node
// The same-site pattern matches the site's address in the forms a page may
// write it, and nothing that only looks like it; the text-wide form takes
// only the site's own origin off, leaving another host's URL whole.
import {strict as assert} from "node:assert";
import {sameSiteOrigins, sameSitePattern} from "./same-site.mjs";

const site = sameSitePattern("https://example.org");
for (const url of [
  "https://example.org/a", "http://www.example.org/", "HTTPS://example.org",
  "https://example.org?q=1", "https://example.org#top",
]) {
  assert.ok(site.test(url), `${url} should be the site's own`);
}
for (const url of [
  "https://evil-example.org/", "https://example.org.evil/", "https://cdn.example.org/",
]) {
  assert.ok(!site.test(url), `${url} should not be the site's own`);
}
assert.ok(sameSitePattern("http://localhost:3000").test("http://localhost:3000/a"));
assert.ok(!sameSitePattern("http://localhost:3000").test("http://localhost:4000/a"));
assert.equal(
  "a https://example.org/x.png b HTTP://www.example.org/y.png c"
    .replace(sameSiteOrigins("https://example.org"), ""),
  "a /x.png b /y.png c");
assert.equal(
  "https://cdn.example.org/x.png".replace(sameSiteOrigins("https://example.org"), ""),
  "https://cdn.example.org/x.png");
console.log("same-site: matches the site's forms, refuses look-alikes, keeps the"
  + " port, and strips only its own origin from a text");
