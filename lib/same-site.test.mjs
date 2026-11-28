#!/usr/bin/env node
// The same-site pattern matches the site's address in the forms a page may
// write it, and nothing that only looks like it.
import {strict as assert} from "node:assert";
import {sameSitePattern} from "./same-site.mjs";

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
console.log("same-site: matches the site's forms, refuses look-alikes, keeps the port");
