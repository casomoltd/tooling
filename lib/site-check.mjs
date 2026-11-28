/**
 * The one way a site check runs from its bin: read what it needs, serve the
 * build, run the check against it, print why it could not run if it threw,
 * and end with its code. check-routes, check-page-meta and check-links each
 * give it their name, their loader and their check.
 */

import {messageOf} from "./errors.mjs";
import {withBuiltSite} from "./served-build.mjs";

/**
 * Run `load()` first, so a bad config fails before the build is served; then
 * serve the build and run `check(base, loaded)`. The process exits with the
 * code `check` returns, or 1, with the reason printed under `name`, when
 * either throws.
 * @template L
 * @param {string} name
 * @param {() => Promise<L>} load
 * @param {(base: string, loaded: L) => Promise<number>} check
 */
export const runSiteCheck = async (name, load, check) => {
  try {
    const loaded = await load();
    process.exitCode = await withBuiltSite((base) => check(base, loaded));
  } catch (err) {
    console.error(`✗ ${name}: ${messageOf(err)}`);
    process.exitCode = 1;
  }
  // Exit now: a check abandoned when the server died may still have requests
  // in flight, and the push must not wait on them. A pipe is written to
  // asynchronously on some platforms, so the report is flushed first.
  await Promise.all([process.stdout, process.stderr].map((stream) =>
    new Promise((resolve) => stream.write("", () => resolve(undefined)))));
  process.exit(process.exitCode);
};
