/**
 * A repo's `casomo.config.mjs`: the one file every gate and engine reads its
 * settings from, each under its own key. The bins, `page-meta`'s facts, and
 * the Buttondown and Tally engines all read it here.
 */

import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";

/** The keys a repo's `casomo.config.mjs` may hold, each named for what it
 *  configures; a gate reads its own, `pageMeta` serves check-page-meta,
 *  check-links and check-public-assets (its site URL), and `privateRefs`
 *  holds the repo's visibility, which picks the leak scan's rules. */
export const CASOMO_CONFIG_KEYS = Object.freeze(/** @type {const} */ ({
  buttondown: "buttondown",
  links: "links",
  pageMeta: "pageMeta",
  privateRefs: "privateRefs",
  publicAssets: "publicAssets",
  routes: "routes",
  tally: "tally",
}));

/** A key a gate reads its settings under.
 *  @typedef {(typeof CASOMO_CONFIG_KEYS)[keyof typeof CASOMO_CONFIG_KEYS]}
 *  CasomoConfigKey */

/** The files each gate read before `casomo.config.mjs`, by the key their
 *  settings now go under. A repo still holding one would have its settings
 *  ignored, so their presence fails the run. */
const RETIRED_CONFIGS = {
  "check-private-refs.config.mjs": CASOMO_CONFIG_KEYS.privateRefs,
};

/** Keys whose settings now live elsewhere, with where they go. A repo still
 *  holding one would have them ignored, so it fails the run. */
const RETIRED_KEYS = {
  personalData: "the leak scan's gitleaks.allow.toml at the repo's root, as "
    + "allowlist tables and rules",
};

/**
 * Load an optional per-repo config file from `dir` (the working directory by
 * default): the module, or `{}` where there is no file. The file-level loader
 * under `loadCasomoConfig`, which is where a gate's settings belong; a tool
 * still reading its own `<tool>.config.mjs` (`readability`) calls this.
 * @param {string} filename
 * @param {string} [dir]
 */
export async function loadConfig(filename, dir = process.cwd()) {
  const cfgPath = path.join(dir, filename);
  if (!fs.existsSync(cfgPath)) return {};
  return import(pathToFileURL(cfgPath).href);
}

/**
 * One key's settings from the repo's `casomo.config.mjs`, read by the gates
 * that use it: every gate a repo configures is configured in that one file, so a
 * repo carries one config rather than one per tool. An absent file or key
 * reads as no settings; a retired per-tool file, or a key nothing reads, is
 * refused, because either would otherwise read as no settings too and a
 * gate would pass on less than it was given.
 * @param {CasomoConfigKey} key
 * @param {string} [dir]
 */
export async function loadCasomoConfig(key, dir = process.cwd()) {
  for (const [file, moveTo] of Object.entries(RETIRED_CONFIGS)) {
    if (fs.existsSync(path.join(dir, file))) {
      throw new Error(`${file} is no longer read: move its settings under `
        + `\`${moveTo}\` in casomo.config.mjs and delete it`);
    }
  }
  const mod = await loadConfig("casomo.config.mjs", dir);
  // The settings are the module's default export; the module object itself
  // holds no gate key and would read as no settings.
  const config = mod?.default ?? {};
  for (const [retired, moveTo] of Object.entries(RETIRED_KEYS)) {
    if (retired in config) {
      throw new Error(`casomo.config.mjs holds ${retired}, which is no longer `
        + `read: its settings go in ${moveTo}`);
    }
  }
  refuseUnknown(config, Object.values(CASOMO_CONFIG_KEYS));
  return config[key] ?? {};
}

/**
 * Refuse a key nothing reads: a misspelt one would switch its setting off
 * without a word. `where` names the gate's key for a key inside it, and is
 * left out for the file's own top-level keys.
 * @param {object} settings
 * @param {readonly string[]} known
 * @param {string} [where]
 */
export function refuseUnknown(settings, known, where) {
  const scope = where ? `${where} in casomo.config.mjs` : "casomo.config.mjs";
  if (typeof settings !== "object" || settings === null || Array.isArray(settings)) {
    throw new Error(`${scope} must be an object`);
  }
  const unknown = Object.keys(settings).filter((k) => !known.includes(k));
  if (unknown.length) {
    throw new Error(`${scope} holds ${unknown.join(", ")}, which nothing reads; `
      + `the keys are ${known.join(", ")}`);
  }
}
