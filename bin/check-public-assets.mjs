#!/usr/bin/env node
/**
 * Two checks on a site's `public/`, either of which fails the run:
 *
 * 1. No path holds a `node_modules` directory. Vercel strips these from
 *    a deployment, so a font or image under one 404s.
 *
 * 2. Every file is used. A file nothing loads is left behind when its
 *    last consumer goes (`code-style` § Remove What Loses Its Last
 *    Consumer), and an unused-code tool never sees a static file. A file
 *    counts as used when one of these holds:
 *    - its public path is written in one of the site's consumer files;
 *    - its name is written in a consumer file that also writes its
 *      directory, as a lookup that joins the two does;
 *    - the repo's `builtPaths` returns it, for a path its code builds;
 *    - it is listed under `fetchedFromOutside`, with the reason.
 *    A generator script or a test naming a file does not make it used, so
 *    neither belongs among the consumers.
 *
 * Settings, under `publicAssets` in the repo's `casomo.config.mjs`:
 *
 *   export default {
 *     publicAssets: {
 *       consumers: ['src'],             // required: directories that load files
 *       consumerFiles: ['next.config.ts'],
 *       fetchedFromOutside: {           // by public path, or a directory
 *         '/sig/': 'loaded by the email signature',  // ending in '/'
 *       },
 *       // Paths the code builds rather than writes, given each consumer
 *       // file's text by path.
 *       builtPaths: (consumers) => ['/images/a.webp'],
 *     },
 *   };
 */
import {readFile, readdir} from "node:fs/promises";
import path from "node:path";
import {CASOMO_CONFIG_KEYS, loadCasomoConfig} from "../lib/casomo-config.mjs";
import {escapeRegExp} from "../lib/html.mjs";
import {isEntryPoint} from "./utils.mjs";

const PUBLIC_DIR = "public";
const STRIPPED = "node_modules";
const TEXT = /\.(?:[cm]?[jt]sx?|mdx?|json|css|html|ya?ml)$/;
const TEST = /\.test\.[cm]?[jt]sx?$/;
/** What may sit next to a public path, or a file name, inside a longer one:
 *  a path continues before with a word character, a dot, a slash or a dash,
 *  and a name with a word character, a dot or a dash. */
const PATH_EDGE = String.raw`\w./-`;
const NAME_EDGE = String.raw`\w.-`;
/** A URL's scheme and host, before its path. */
const ORIGIN = /https?:\/\/[^/\s'"`]+/g;

/**
 * The problems with a site's `public/`: paths Vercel would strip, and
 * files nothing loads, each as its public path.
 * @param {string} root the repo's directory
 * @param {import("./check-public-assets.types.d.mts").PublicAssetsConfig} config
 * @returns {Promise<{stripped: string[], unused: string[]}>}
 */
export async function publicAssetProblems(root, config) {
  const {
    consumers, consumerFiles = [], fetchedFromOutside = {},
    builtPaths = () => [],
  } = config;
  // Which files count as consumers decides every answer, so it is never
  // defaulted (`code-style` § No Silent Default for a Domain-Selecting Input).
  if (!consumers?.length) {
    throw new Error("publicAssets.consumers is required: the directories "
      + "whose files load what is in public/");
  }
  const publicDir = path.join(root, PUBLIC_DIR);
  const files = await required(() => walk(publicDir), `${PUBLIC_DIR}/`, publicDir);
  const served = files.map((file) => servedPath(root, file));
  const texts = await consumerTexts(root, consumers, consumerFiles);
  const built = new Set(builtPaths(texts));
  // A site may name its own file by full URL; its origin is not part of
  // the path, so it comes off before the paths are matched.
  const all = [...texts.values()].map((text) => text.replace(ORIGIN, ""));
  return {
    stripped: served.filter((p) => p.split("/").includes(STRIPPED)),
    unused: served.filter((p) => !built.has(p)
      && !isFetchedFromOutside(p, fetchedFromOutside) && !isWritten(p, all)),
  };
}

async function main() {
  const config = await loadCasomoConfig(CASOMO_CONFIG_KEYS.publicAssets);
  const {stripped, unused} = await publicAssetProblems(process.cwd(), config);
  const failures = [];
  if (stripped.length > 0) {
    failures.push(
      `Found "${STRIPPED}" paths in ${PUBLIC_DIR}/; Vercel excludes these`
        + " from deployments:",
      ...stripped.map((p) => `  ${p}`),
    );
  }
  if (unused.length > 0) {
    failures.push(
      `Found files in ${PUBLIC_DIR}/ that nothing on the site loads. Delete`
        + " each, along with whatever names it only to build it, or if"
        + " something outside the site fetches it, list it under"
        + " publicAssets.fetchedFromOutside with the reason:",
      ...unused.map((p) => `  ${p}`),
    );
  }
  if (failures.length > 0) {
    console.error(`\n✗ check-public-assets: ${failures.join("\n")}\n`);
    process.exit(1);
  }
  console.log(`✓ check-public-assets: every file in ${PUBLIC_DIR}/ is used`);
}

/** What `load` returns, refusing a missing path the check must read,
 *  named as `what`: reading it as empty would pass the check on nothing.
 *  @template T
 *  @param {() => Promise<T>} load
 *  @param {string} what
 *  @param {string} target
 *  @returns {Promise<T>} */
async function required(load, what, target) {
  try {
    return await load();
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") {
      throw new Error(`${what} does not exist: ${target}`);
    }
    throw error;
  }
}

/** Every file under `dir`.
 *  @param {string} dir
 *  @returns {Promise<string[]>} */
async function walk(dir) {
  const entries = await readdir(dir, {withFileTypes: true});
  /** @type {string[][]} */
  const found = await Promise.all(entries.map((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  }));
  return found.flat();
}

/** A file under public/ as the site serves it.
 *  @param {string} root
 *  @param {string} file */
function servedPath(root, file) {
  const rel = path.relative(path.join(root, PUBLIC_DIR), file);
  return `/${rel.split(path.sep).join("/")}`;
}

/** Each consumer file's text, by its path relative to the repo.
 *  @param {string} root
 *  @param {readonly string[]} dirs
 *  @param {readonly string[]} files
 *  @returns {Promise<Map<string, string>>} */
async function consumerTexts(root, dirs, files) {
  const found = await Promise.all(dirs.map((dir) => {
    const full = path.join(root, dir);
    return required(() => walk(full), `publicAssets.consumers entry ${dir}`, full);
  }));
  const readable = (/** @type {string} */ file) =>
    TEXT.test(file) && !TEST.test(file);
  const walked = found.flat().filter(readable);
  const listed = files.map((f) => path.join(root, f)).filter(readable);
  const texts = await Promise.all([
    ...walked.map((file) => readFile(file, "utf8")),
    ...listed.map((file) => required(() => readFile(file, "utf8"),
      "publicAssets.consumerFiles entry", file)),
  ]);
  const paths = [...walked, ...listed];
  return new Map(paths.map((file, i) => [path.relative(root, file), texts[i]]));
}

/** Whether a file is on the list of files fetched from outside the site.
 *  @param {string} served
 *  @param {Readonly<Record<string, string>>} listed */
function isFetchedFromOutside(served, listed) {
  return Object.keys(listed).some(
    (key) => (key.endsWith("/") ? served.startsWith(key) : served === key),
  );
}

/** Whether a consumer writes a file's path, or its name with its directory.
 *  Each is matched as a whole token, so `/a.png` is not found inside
 *  `/shots/a.png`, nor `b.png` inside `ab.png`.
 *  @param {string} served
 *  @param {readonly string[]} texts */
function isWritten(served, texts) {
  const parent = path.posix.dirname(served);
  const dir = `${parent}/`;
  const fullPath = token(served, PATH_EDGE);
  const name = token(path.posix.basename(served), NAME_EDGE);
  // A top-level file's directory is "/", which nearly every file holds, so
  // only its full path counts.
  const atRoot = parent === "/";
  return texts.some((text) => fullPath.test(text)
    || (!atRoot && name.test(text) && text.includes(dir)));
}

/** A pattern matching `text` only where it is not part of a longer path or
 *  name: no `edge` character directly before or after it.
 *  @param {string} text
 *  @param {string} edge */
function token(text, edge) {
  return new RegExp(`(?<![${edge}])${escapeRegExp(text)}(?![${edge}])`);
}

if (isEntryPoint(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    // Any failure reads like the other gates' refusals, not a trace.
    console.error(`✗ check-public-assets: ${/** @type {Error} */ (error).message}`);
    process.exit(1);
  }
}
