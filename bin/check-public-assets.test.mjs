#!/usr/bin/env node
// check-public-assets' tests: each way a file counts as used, that an
// unused file, another site's URL and a node_modules path fail, that a
// missing directory or setting is refused rather than read as empty, and
// that the bin really runs when npm reaches it through a symlink.
import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {mkdir, mkdtemp, rm, symlink, writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {publicAssetProblems} from "./check-public-assets.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "public-assets-"));

/** Writes a file under the fixture repo, making its directory. */
async function put(rel, text = "") {
  const file = path.join(root, rel);
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, text);
}

try {
  await put("public/written.png");
  await put("public/configured.png");
  await put("public/shots/joined.png");
  await put("public/built/page-1.webp");
  await put("public/sig/icon.png");
  await put("public/orphan.webp");
  // Orphans a substring match would miss: a top-level file whose path ends
  // a nested one's, and a name that ends another name.
  await put("public/joined.png");
  // A file named by the site's own full URL counts as used.
  await put("public/og.png");
  await put("public/shots/b.png");
  await put("public/fonts/node_modules/face.woff2");
  await put("src/page.tsx", "<img src=\"/written.png\" />");
  await put("src/shots.ts", "const dir = '/shots/'; const s = ['joined.png'];");
  await put("src/more.ts", "const used = '/shots/joined.png'; const x = 'ab.png';");
  await put("next.config.ts", "const icon = '/configured.png';"
    + " const og = 'https://example.com/og.png';");
  // Another site's URL whose path matches a file does not make it used:
  // only the site's own origin comes off before the paths are matched.
  // Nor does it for a nested file, by its name beside its directory.
  await put("public/elsewhere.png");
  await put("public/shots/elsewhere.png");
  await put("src/email.css", "url(https://cdn.example.net/elsewhere.png)"
    + " url(https://cdn.example.net/shots/elsewhere.png)");
  // The site's own origin counts in any form a page may write it.
  await put("public/www.png");
  await put("src/share.ts", "const u = 'http://www.example.com/www.png';");
  // A top-level file's bare name in a file with a `//` comment does not
  // make it used: only its full path does.
  await put("src/notes.ts", "// orphan.webp was the old hero");
  // A test naming a file does not make it used, under either suffix.
  await put("src/page.test.ts", "'/orphan.webp'");
  await put("public/spec-only.png");
  await put("src/page.spec.tsx", "'/spec-only.png'");
  await put("src/__tests__/page.tsx", "'/spec-only.png'");
  // Nor does a generator outside the consumers.
  await put("scripts/make.mjs", "'/orphan.webp'");

  const config = {
    consumers: ["src"],
    consumerFiles: ["next.config.ts"],
    fetchedFromOutside: {"/sig/": "loaded by the email signature"},
    builtPaths: (consumers) => {
      assert.ok(consumers.has(path.join("src", "page.tsx")));
      return ["/built/page-1.webp"];
    },
  };
  const siteUrl = "https://example.com";
  const {stripped, unused} = await publicAssetProblems(root, config, siteUrl);
  assert.deepEqual(stripped, ["/fonts/node_modules/face.woff2"]);
  assert.deepEqual(unused.sort(), [
    "/elsewhere.png", "/fonts/node_modules/face.woff2", "/joined.png",
    "/orphan.webp", "/shots/b.png", "/shots/elsewhere.png", "/spec-only.png",
  ]);
  console.log("check-public-assets: fails an unused file and a stripped path");

  // A missing consumer, consumer file or public/ is refused, never read as
  // empty, which would pass the check on nothing.
  await assert.rejects(
    publicAssetProblems(root, {...config, consumers: ["sorc"]}, siteUrl),
    /sorc/);
  await assert.rejects(
    publicAssetProblems(
      root, {...config, consumerFiles: ["next.cfg.ts"]}, siteUrl),
    /consumerFiles entry does not exist/);
  await assert.rejects(
    publicAssetProblems(root, {}, siteUrl), /consumers is required/);
  await assert.rejects(publicAssetProblems(root, config), /origin is required/);
  await assert.rejects(
    publicAssetProblems(
      root, {...config, consumerFiles: ["src/page.test.ts"]}, siteUrl),
    /consumerFiles entry is a test file/);
  await assert.rejects(
    publicAssetProblems(
      root, {...config, consumers: ["src", "src/__tests__"]}, siteUrl),
    /src\/__tests__ holds only test files/);
  const empty = await mkdtemp(path.join(os.tmpdir(), "public-assets-empty-"));
  await assert.rejects(
    publicAssetProblems(empty, config, siteUrl), /public\//);
  await rm(empty, {recursive: true, force: true});
  console.log("check-public-assets: refuses a missing directory or setting");

  // npm installs a bin as a symlink; run the real bin through one, from the
  // fixture, and it must fail on the orphan rather than exit 0 unseen.
  await writeFile(path.join(root, "casomo.config.mjs"),
    "export default {pageMeta: {siteUrl: 'https://example.com'},"
    + " publicAssets: {consumers: ['src'],"
    + " consumerFiles: ['next.config.ts'],"
    + " fetchedFromOutside: {'/sig/': 'signature'},"
    + " builtPaths: () => ['/built/page-1.webp']}};");
  const link = path.join(root, "linked-check-public-assets.mjs");
  await symlink(
    fileURLToPath(new URL("./check-public-assets.mjs", import.meta.url)), link);
  const run = spawnSync("node", [link], {cwd: root, encoding: "utf8"});
  assert.equal(run.status, 1, `stdout: ${run.stdout} stderr: ${run.stderr}`);
  assert.match(run.stderr, /\/orphan\.webp/);
  console.log("check-public-assets: runs, and fails, through a symlink");
} finally {
  await rm(root, {recursive: true, force: true});
}
