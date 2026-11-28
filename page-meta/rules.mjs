/**
 * The page-meta rules: pure functions over a rendered page's snapshot
 * (`snapshot.mjs`), each returning its issues as
 * `{rule, level: LEVEL.Error|LEVEL.Warn, detail}`, and a site-wide rule's
 * issue its `path` too. `bin/check-page-meta.mjs` runs them over the served
 * build; the unit tests run them over hand-made snapshots.
 *
 * What only the site knows comes in as its facts (`facts.mjs`).
 */

import {HTTP_OK} from '../lib/http.mjs';

/** @typedef {import('./snapshot.mjs').Snapshot} Snapshot */
/** @typedef {import('./snapshot.mjs').JsonLd} JsonLd */
/** One finding: which rule, how serious, what; and the page it is on.
 *  @typedef {{rule: RuleId, level: Level, detail: string, path?: string}} Issue */
/** @typedef {(typeof LEVEL)[keyof typeof LEVEL]} Level */
/** @typedef {(typeof RULE)[keyof typeof RULE]} RuleId */
/** @typedef {import('./facts.mjs').Facts} Facts */
/** @typedef {import('./facts.mjs').HubSpokeGroup} HubSpokeGroup */

/** How serious an issue is: an error fails the check, a warning is reported. */
export const LEVEL = Object.freeze(/** @type {const} */ ({
  Error: 'error',
  Warn: 'warn',
}));
/** Each rule's id, as an issue and the report name it. */
const RULE = Object.freeze(/** @type {const} */ ({
  H1: 'h1',
  ImgAlt: 'img-alt',
  Title: 'title',
  MetaDescription: 'meta-description',
  Canonical: 'canonical',
  HtmlLang: 'html-lang',
  StructuredData: 'structured-data',
  ThinContent: 'thin-content',
  ProseEmDash: 'prose-em-dash',
  DuplicateTitle: 'duplicate-title',
  DuplicateDescription: 'duplicate-description',
  HubSpokeLinks: 'hub-spoke-links',
  Http: 'http',
}));
/** The `path` of an issue about the site as a whole, not one page. */
const SITE_SCOPE = '(site)';
/** The fields no two pages may share, and the rule each breaks.
 *  @type {Record<'title' | 'metaDescription', RuleId>} */
const UNIQUE_FIELDS = {
  title: RULE.DuplicateTitle,
  metaDescription: RULE.DuplicateDescription,
};
/** How much of a heading or a duplicated title a finding quotes. */
const H1_EXCERPT_CHARS = 40;
const DUPLICATE_EXCERPT_CHARS = 50;
/** The text either side of an em dash a finding quotes. */
const EM_DASH_CONTEXT_CHARS = 30;

// Title/description bounds are a house choice: long enough to say what the
// page answers, short enough to read whole in a search result. The min is a
// laxer backstop so a tight-but-short description doesn't warn.
// Outside these is a warning (suboptimal), not a defect (missing is the defect).
const TITLE_MAX = 60;
const DESC_MIN = 120;
const DESC_MAX = 160;

// Thin-content advisory. A conservative floor that flags only *egregiously*
// thin content pages, a backstop and never a block: whether a page is thin
// beside its richer siblings is a reviewer's judgement, and word count is not
// the target, so this never errors and never pressures padding. Every page's
// wordCount is in the report for that reviewer to cite.
const THIN_WORD_FLOOR = 300;

// Top-level structured-data types whose absence of a key field is a real
// authoring slip worth a warning. Unknown types only get the generic
// @context/@type gate so the scanner never false-fails on schema it hasn't
// catalogued.
/** @type {Record<string, string[]>} */
const SCHEMA_REQUIRED = {
  Article: ['headline'],
  FAQPage: ['mainEntity'],
  BreadcrumbList: ['itemListElement'],
  WebApplication: ['name'],
};

/** The rules `runPageRules` applies to each page; the site-wide ones
 *  (`ruleDuplicates`, `ruleHubSpokeLinks`) take every snapshot at once.
 *  @type {((snap: Snapshot, facts: Facts) => Issue[])[]} */
const PAGE_RULES = [
  ruleSingleH1,
  ruleImgAlt,
  ruleTitle,
  ruleMetaDescription,
  ruleCanonical,
  ruleHtmlLang,
  ruleStructuredData,
  ruleThinContent,
  ruleNoEmDash,
];

// ── Pure rule functions ───────────────────────────

/** A page that did not answer 200: `runPageRules` gives such a page this
 *  rule alone, so the others judge only a page that loaded.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleHttp(snap) {
  if (isLive(snap)) return [];
  const detail = snap.error ? `request failed: ${snap.error}` : `HTTP ${snap.status}`;
  return [{rule: RULE.Http, level: LEVEL.Error, detail}];
}

/** Exactly one <h1> per page. 0 = missing, >1 = duplicate.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleSingleH1(snap) {
  if (snap.h1s.length === 0) {
    return [{rule: RULE.H1, level: LEVEL.Error, detail: 'no <h1>'}];
  }
  if (snap.h1s.length > 1) {
    return [
      {
        rule: RULE.H1,
        level: LEVEL.Error,
        detail: `${snap.h1s.length} <h1>: ${snap.h1s
          .map((t) => JSON.stringify(t.slice(0, H1_EXCERPT_CHARS)))
          .join(', ')}`,
      },
    ];
  }
  return [];
}

/**
 * Every <img> needs a usable alt. An empty alt is allowed only when the
 * image is marked decorative (aria-hidden, or role=presentation or none), so an
 * image a screen reader announces always says what it shows.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleImgAlt(snap) {
  const issues = [];
  for (const img of snap.images) {
    const decorative =
      img.ariaHidden === 'true' || ['presentation', 'none'].includes(img.role ?? '');
    if (img.alt === null) {
      issues.push({
        rule: RULE.ImgAlt,
        level: LEVEL.Error,
        detail: `<img> has no alt attribute: ${img.src}`,
      });
    } else if (img.alt.trim() === '' && !decorative) {
      issues.push({
        rule: RULE.ImgAlt,
        level: LEVEL.Error,
        detail:
          'empty alt without aria-hidden or role=presentation/none: ' + img.src,
      });
    }
  }
  return issues;
}

/** A non-empty <title>; over the length budget is a warning.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleTitle(snap) {
  const title = (snap.title ?? '').trim();
  if (!title) {
    return [{rule: RULE.Title, level: LEVEL.Error, detail: 'missing <title>'}];
  }
  if (title.length > TITLE_MAX) {
    return [
      {
        rule: RULE.Title,
        level: LEVEL.Warn,
        detail: `title ${title.length} chars (> ${TITLE_MAX})`,
      },
    ];
  }
  return [];
}

/** A non-empty meta description; outside the length window is a warning.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleMetaDescription(snap) {
  const desc = (snap.metaDescription ?? '').trim();
  if (!desc) {
    return [
      {rule: RULE.MetaDescription, level: LEVEL.Error, detail: 'missing'},
    ];
  }
  if (desc.length < DESC_MIN || desc.length > DESC_MAX) {
    return [
      {
        rule: RULE.MetaDescription,
        level: LEVEL.Warn,
        detail: `description ${desc.length} chars (want ${DESC_MIN}-${DESC_MAX})`,
      },
    ];
  }
  return [];
}

/** A self-referential canonical link. Missing = defect; mismatch = warn.
 * @param {Snapshot} snap
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function ruleCanonical(snap, {siteUrl}) {
  if (!snap.canonical) {
    return [{rule: RULE.Canonical, level: LEVEL.Error, detail: 'missing'}];
  }
  // The canonical names the page, not a query the sitemap listed it with.
  const pagePath = normalisePath(snap.path);
  const expected = pagePath === '/' ? siteUrl : `${siteUrl}${pagePath}`;
  if (snap.canonical.replace(/\/$/, '') !== expected.replace(/\/$/, '')) {
    return [
      {
        rule: RULE.Canonical,
        level: LEVEL.Warn,
        detail: `canonical ${snap.canonical} != ${expected}`,
      },
    ];
  }
  return [];
}

/** <html lang> must be present so engines know the page language.
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleHtmlLang(snap) {
  if (!snap.htmlLang) {
    return [{rule: RULE.HtmlLang, level: LEVEL.Error, detail: 'missing <html lang>'}];
  }
  return [];
}

/**
 * Each JSON-LD block must be valid JSON with a context and a type. A parse
 * error or a missing core field is a defect; a missing per-type field is a
 * warning (the catalogue is deliberately incomplete).
 * @param {Snapshot} snap
 * @returns {Issue[]}
 */
export function ruleStructuredData(snap) {
  return snap.jsonLd.flatMap(validateJsonLdBlock);
}

/**
 * Advisory: an indexable content page below the word floor. Always a warning —
 * thinness is an info-gain signal a human/agent judges, never a build gate.
 * Utility/index pages are exempt; failed fetches are left to the http rule.
 * @param {Snapshot} snap
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function ruleThinContent(snap, {thinExemptPaths = []}) {
  if (thinExemptPaths.map(normalisePath).includes(normalisePath(snap.path))) {
    return [];
  }
  const words = snap.wordCount;
  if (words < THIN_WORD_FLOOR) {
    return [
      {
        rule: RULE.ThinContent,
        level: LEVEL.Warn,
        detail: `${words} words (< ${THIN_WORD_FLOOR}) — advisory: `
          + "check depth/info-gain, don't pad",
      },
    ];
  }
  return [];
}

/**
 * No em-dash (U+2014) in rendered prose, for a site whose house style bans
 * it (`noEmDash` in its facts). Scans the text fields a reader and a search
 * result actually see; code comments live outside the DOM, so they are out of
 * scope by construction. There is no N/A exemption: a table cell says it in
 * words. En-dashes (ranges) and ellipses are untouched.
 * @param {Snapshot} snap
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function ruleNoEmDash(snap, {noEmDash = false}) {
  if (!noEmDash) return [];
  const fields = [
    ['mainText', snap.mainText],
    ['title', snap.title],
    ['metaDescription', snap.metaDescription],
  ];
  const issues = [];
  for (const [field, value] of fields) {
    const text = value ?? '';
    const idx = text.indexOf('—');
    if (idx === -1) continue;
    const excerpt = text.slice(
      Math.max(0, idx - EM_DASH_CONTEXT_CHARS), idx + EM_DASH_CONTEXT_CHARS + 1,
    ).trim();
    issues.push({
      rule: RULE.ProseEmDash,
      level: LEVEL.Error,
      detail: `em-dash in ${field}: ...${excerpt}...`,
    });
  }
  return issues;
}

/** Cross-page: two indexable URLs must not share a title or description.
 * @param {Snapshot[]} snapshots
 * @returns {Issue[]}
 */
export function ruleDuplicates(snapshots) {
  const issues = [];
  const fields = /** @type {['title' | 'metaDescription', RuleId][]} */ (
    Object.entries(UNIQUE_FIELDS)
  );
  for (const [field, rule] of fields) {
    const byValue = new Map();
    for (const snap of snapshots) {
      const value = (snap[field] ?? '').trim();
      if (!value) continue;
      // Query variants of one page are one page, not a duplicate.
      const paths = byValue.get(value) ?? new Set();
      paths.add(normalisePath(snap.path));
      byValue.set(value, paths);
    }
    for (const [value, pathSet] of byValue) {
      const paths = [...pathSet];
      if (paths.length > 1) {
        issues.push({
          rule,
          level: LEVEL.Error,
          path: SITE_SCOPE,
          detail: `${JSON.stringify(value.slice(0, DUPLICATE_EXCERPT_CHARS))} `
            + `on ${paths.join(', ')}`,
        });
      }
    }
  }
  return issues;
}

/** Strip a trailing slash and any query/hash so link comparisons are exact.
 * @param {string} p
 * @returns {string}
 */
export function normalisePath(p) {
  return p.split(/[?#]/)[0].replace(/\/$/, '') || '/';
}

/**
 * Cross-page: every hub must link to all its spokes — and each spoke back to
 * its hub — via crawlable anchors. JS-only navigation (router.push/onClick or a
 * <select>) emits no <a href>, so a spoke that relies on it never appears in
 * the hub's rendered internalLinks and is flagged here. A group whose pattern
 * matches zero pages warns (config drift), never silently passes. Hub/spoke
 * pages that failed to fetch are skipped — the http rule owns those.
 * @param {Snapshot[]} snapshots
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function ruleHubSpokeLinks(snapshots, {hubSpokeGroups = []}) {
  // Query variants of one page are one page, judged once, by the first the
  // sitemap lists.
  const byPath = firstOfEachPage(snapshots.filter(isLive));
  return hubSpokeGroups.flatMap((group) => {
    const hubPath = normalisePath(group.hub);
    const hub = byPath.get(hubPath);
    if (!hub) {
      // Listed but not loaded is the http rule's; not listed at all means
      // the config has gone stale, and the guard must not switch off quietly.
      const listed = snapshots.some((snap) => normalisePath(snap.path) === hubPath);
      return listed ? [] : [staleGroup(group, hubPath,
        `hub ${hubPath} is not in the sitemap`)];
    }
    // Matched against every listed page, so spokes that all failed to load
    // are the http rule's, not a stale config.
    const spokes = snapshots.filter((s) => normalisePath(s.path) !== hubPath
      && group.spoke.test(normalisePath(s.path)));
    if (spokes.length === 0) {
      return [staleGroup(group, hubPath, `no spokes matched ${group.spoke}`)];
    }
    const judged = new Set(spokes.map((spoke) => normalisePath(spoke.path)));
    return [...judged].flatMap((spokePath) => {
      const spoke = byPath.get(spokePath);
      return spoke ? missingHubLinks(group, hub, spoke) : [];
    });
  });
}

/** Every issue across the site: each page's own, then the site-wide rules'.
 * @param {Snapshot[]} snapshots
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function judge(snapshots, facts) {
  return [
    ...snapshots.flatMap((snap) => runPageRules(snap, facts)),
    ...ruleDuplicates(snapshots),
    ...ruleHubSpokeLinks(snapshots, facts),
  ];
}

/** Run every per-page rule and tag each issue with its page.
 * @param {Snapshot} snap
 * @param {Facts} facts
 * @returns {Issue[]}
 */
export function runPageRules(snap, facts) {
  // A page that did not load has nothing to judge but its status.
  const rules = isLive(snap) ? PAGE_RULES : [ruleHttp];
  return rules.flatMap((rule) => rule(snap, facts)).map((issue) => ({
    ...issue,
    path: snap.path,
  }));
}

// ── Private helpers ───────────────────────────────

/** Each page once by its normalised path, the first snapshot listed for it.
 *  @param {Snapshot[]} snapshots @returns {Map<string, Snapshot>} */
const firstOfEachPage = (snapshots) => {
  const byPath = new Map();
  for (const snap of snapshots) {
    const key = normalisePath(snap.path);
    if (!byPath.has(key)) byPath.set(key, snap);
  }
  return byPath;
};

/** A hub group whose config no longer matches the site, as a warning, so
 *  the guard never switches off quietly.
 *  @param {HubSpokeGroup} group @param {string} hubPath @param {string} why
 *  @returns {Issue} */
function staleGroup(group, hubPath, why) {
  return {
    rule: RULE.HubSpokeLinks,
    level: LEVEL.Warn,
    path: hubPath,
    detail: `${group.label}: ${why}; config stale or route renamed (guard inactive)`,
  };
}

/** The links missing between a hub and one spoke, each way.
 *  @param {HubSpokeGroup} group @param {Snapshot} hub @param {Snapshot} spoke
 *  @returns {Issue[]} */
function missingHubLinks(group, hub, spoke) {
  const hubPath = normalisePath(hub.path);
  const spokePath = normalisePath(spoke.path);
  /** @type {Issue[]} */
  const issues = [];
  if (!hub.internalLinks.map(normalisePath).includes(spokePath)) {
    issues.push({
      rule: RULE.HubSpokeLinks,
      level: LEVEL.Error,
      path: hubPath,
      detail: `${group.label}: hub does not link spoke ${spokePath} via a `
        + 'crawlable <a href> (JS-only nav is not crawlable)',
    });
  }
  if (!spoke.internalLinks.map(normalisePath).includes(hubPath)) {
    issues.push({
      rule: RULE.HubSpokeLinks,
      level: LEVEL.Error,
      path: spokePath,
      detail: `${group.label}: spoke does not link back to hub ${hubPath} `
        + 'via a crawlable <a href>',
    });
  }
  return issues;
}

/** A page that answered 200.
 * @param {Snapshot} snap
 * @returns {boolean}
 */
function isLive(snap) {
  return snap.status === HTTP_OK;
}

/** Validate one <script type="ld+json"> block.
 * @param {JsonLd} block
 * @returns {Issue[]}
 */
function validateJsonLdBlock(block) {
  if (block.parseError) {
    return [
      {
        rule: RULE.StructuredData,
        level: LEVEL.Error,
        detail: `invalid JSON-LD: ${block.parseError}`,
      },
    ];
  }
  // A block may be a single node or a @graph / array of nodes.
  const nodes = collectSchemaNodes(block.parsed);
  if (nodes.length === 0) {
    return [{rule: RULE.StructuredData, level: LEVEL.Error,
      detail: 'JSON-LD block holds no node'}];
  }
  const issues = nodes.flatMap(validateSchemaNode);
  if (!hasContext(block.parsed)) {
    issues.push({
      rule: RULE.StructuredData,
      level: LEVEL.Error,
      detail: 'JSON-LD missing @context',
    });
  }
  return issues;
}

/** A node needs a type; known types warn on a missing required field.
 * @param {Record<string, unknown>} node
 * @returns {Issue[]}
 */
function validateSchemaNode(node) {
  const type = node['@type'];
  if (!type) {
    return [
      {rule: RULE.StructuredData, level: LEVEL.Error, detail: 'node missing @type'},
    ];
  }
  // A node may name several types; it needs every field each of them does.
  const types = (Array.isArray(type) ? type : [type]).map(String);
  const required = [...new Set(types.flatMap((t) => SCHEMA_REQUIRED[t] ?? []))];
  return required
    .filter((field) => node[field] === undefined)
    .map((field) => ({
      rule: RULE.StructuredData,
      level: LEVEL.Warn,
      detail: `${types.join(', ')} missing ${field}`,
    }));
}

/** Flatten a JSON-LD payload (object, array, or @graph) to its nodes.
 * @param {unknown} parsed
 * @returns {Record<string, unknown>[]}
 */
function collectSchemaNodes(parsed) {
  if (Array.isArray(parsed)) return parsed.flatMap(collectSchemaNodes);
  if (isNode(parsed)) {
    const graph = parsed['@graph'];
    return Array.isArray(graph) ? graph.flatMap(collectSchemaNodes) : [parsed];
  }
  return [];
}

/** @param {unknown} parsed */
function hasContext(parsed) {
  // A top-level array is several nodes, and each needs its own context.
  if (Array.isArray(parsed)) return parsed.length > 0 && parsed.every(hasContext);
  return isNode(parsed) && Boolean(parsed['@context']);
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isNode(value) {
  return Boolean(value) && typeof value === 'object';
}
