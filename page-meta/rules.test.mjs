import {strict as assert} from 'node:assert';
import {describe, it} from 'node:test';
import {
  normalisePath,
  ruleCanonical,
  ruleDuplicates,
  ruleHtmlLang,
  ruleHttp,
  ruleHubSpokeLinks,
  ruleImgAlt,
  ruleMetaDescription,
  ruleNoEmDash,
  ruleSingleH1,
  ruleStructuredData,
  ruleThinContent,
  ruleTitle,
  runPageRules,
} from './rules.mjs';
import {failedSnapshot} from './snapshot.mjs';

/** Each key `expected` names holds the same value in `actual`, deeply, as in
 *  a partial match; an array is matched element by element. */
function assertMatches(actual, expected) {
  if (Array.isArray(expected)) {
    assert.equal(actual.length, expected.length);
    expected.forEach((item, i) => assertMatches(actual[i], item));
    return;
  }
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(actual[key], value);
  }
}

/** A site's facts, as its casomo.config.mjs gives them. */
const FACTS = {
  siteUrl: 'https://example.org',
  noEmDash: true,
  thinExemptPaths: ['/', '/about', '/articles'],
  hubSpokeGroups: [{
    hub: '/guides',
    spoke: /^\/guides\/part-\d[a-z]?$/,
    label: 'Guide parts',
  }],
};

/** A clean baseline snapshot; each test perturbs one field. */
function snap(overrides = {}) {
  return {
    path: '/guides/part-5',
    title: 'NHS Band 5 Salary 2026/27',
    metaDescription: 'x'.repeat(140),
    canonical: 'https://example.org/guides/part-5',
    htmlLang: 'en-GB',
    h1s: ['NHS Band 5 pay'],
    images: [],
    jsonLd: [],
    internalLinks: [],
    mainText: '',
    status: 200,
    ...overrides,
  };
}

describe('ruleSingleH1', () => {
  it('passes with exactly one h1', () => {
    assert.deepEqual(ruleSingleH1(snap()), []);
  });
  it('errors on missing h1', () => {
    assert.equal(ruleSingleH1(snap({h1s: []}))[0].level, 'error');
  });
  it('errors on duplicate h1', () => {
    const out = ruleSingleH1(snap({h1s: ['a', 'b']}));
    assert.equal(out[0].level, 'error');
  });
});

describe('ruleImgAlt', () => {
  it('passes a described image', () => {
    const images = [{src: '/a.png', alt: 'A chart'}];
    assert.deepEqual(ruleImgAlt(snap({images})), []);
  });
  it('errors when alt attribute is absent', () => {
    const out = ruleImgAlt(snap({images: [{src: '/a.png', alt: null}]}));
    assert.equal(out[0].level, 'error');
  });
  it('errors on empty alt without a decorative marker', () => {
    const out = ruleImgAlt(snap({images: [{src: '/a.png', alt: ''}]}));
    assert.equal(out[0].level, 'error');
  });
  it('allows empty alt when aria-hidden', () => {
    const out = ruleImgAlt(
      snap({images: [{src: '/a.png', alt: '', ariaHidden: 'true'}]}),
    );
    assert.deepEqual(out, []);
  });
  it('allows empty alt when role=presentation', () => {
    const out = ruleImgAlt(
      snap({images: [{src: '/a.png', alt: '', role: 'presentation'}]}),
    );
    assert.deepEqual(out, []);
  });

  it('takes role=none as decorative', () => {
    const images = [{src: '/a.png', alt: '', ariaHidden: null, role: 'none'}];
    assert.deepEqual(ruleImgAlt(snap({images})), []);
  });
});

describe('ruleTitle', () => {
  it('errors on missing title', () => {
    assert.equal(ruleTitle(snap({title: ''}))[0].level, 'error');
  });
  it('warns when over the length budget', () => {
    assert.equal(ruleTitle(snap({title: 'x'.repeat(70)}))[0].level, 'warn');
  });
});

describe('ruleMetaDescription', () => {
  it('errors on missing description', () => {
    assert.equal(ruleMetaDescription(snap({metaDescription: ''}))[0].level, 'error',);
  });
  it('warns when too short', () => {
    const out = ruleMetaDescription(snap({metaDescription: 'short'}));
    assert.equal(out[0].level, 'warn');
  });
});

describe('ruleCanonical', () => {
  it('errors when canonical is absent', () => {
    assert.equal(ruleCanonical(snap({canonical: null}), FACTS)[0].level, 'error');
  });
  it('warns when canonical points elsewhere', () => {
    const out = ruleCanonical(snap({canonical: 'https://example.org/other'}), FACTS);
    assert.equal(out[0].level, 'warn');
  });
  it('passes a self-referential canonical', () => {
    assert.deepEqual(ruleCanonical(snap(), FACTS), []);
  });

  it('names a page\'s canonical without the query the sitemap gave it', () => {
    const page = snap({path: '/tool?year=2026', canonical: 'https://example.org/tool'});
    assert.deepEqual(ruleCanonical(page, FACTS), []);
  });
});

describe('ruleHtmlLang', () => {
  it('errors when lang is missing', () => {
    assert.equal(ruleHtmlLang(snap({htmlLang: null}))[0].level, 'error');
  });
});

describe('ruleStructuredData', () => {
  it('errors on invalid JSON-LD', () => {
    const out = ruleStructuredData(
      snap({jsonLd: [{raw: '{', parsed: null, parseError: 'bad'}]}),
    );
    assert.equal(out[0].level, 'error');
  });
  it('errors when @type is missing', () => {
    const out = ruleStructuredData(
      snap({jsonLd: [{parsed: {'@context': 'x'}, parseError: null}]}),
    );
    assert.equal(out.some((i) => i.level === 'error'), true);
  });
  it('warns on a missing per-type field', () => {
    const out = ruleStructuredData(
      snap({
        jsonLd: [
          {
            parsed: {'@context': 'https://schema.org', '@type': 'Article'},
            parseError: null,
          },
        ],
      }),
    );
    assert.ok(out.some((i) => i.level === 'warn' && /headline/.test(i.detail)));
  });
  it('accepts a complete Article node', () => {
    const out = ruleStructuredData(
      snap({
        jsonLd: [
          {
            parsed: {
              '@context': 'https://schema.org',
              '@type': 'Article',
              headline: 'Hi',
            },
            parseError: null,
          },
        ],
      }),
    );
    assert.deepEqual(out, []);
  });
  it('walks a @graph payload', () => {
    const out = ruleStructuredData(
      snap({
        jsonLd: [
          {
            parsed: {
              '@context': 'https://schema.org',
              '@graph': [{'@type': 'Article', headline: 'Hi'}],
            },
            parseError: null,
          },
        ],
      }),
    );
    assert.deepEqual(out, []);
  });

  it('asks a node of several types for the fields of each', () => {
    const block = {raw: '', parseError: null, parsed: {
      '@context': 'https://schema.org', '@type': ['Article', 'NewsArticle'],
    }};
    const out = ruleStructuredData(snap({jsonLd: [block]}));
    assert.ok(out.some((i) => /missing headline/.test(i.detail)));
  });

  it('wants a context on every node of a top-level array', () => {
    const block = {raw: '', parseError: null, parsed: [
      {'@context': 'https://schema.org', '@type': 'Organization'},
      {'@type': 'FAQPage', mainEntity: []},
    ]};
    const out = ruleStructuredData(snap({jsonLd: [block]}));
    assert.ok(out.some((i) => /missing @context/.test(i.detail)));
  });

  it('refuses a block that holds no node', () => {
    const block = {raw: 'null', parseError: null, parsed: null};
    const out = ruleStructuredData(snap({jsonLd: [block]}));
    assert.ok(out.some((i) => /holds no node/.test(i.detail)));
  });
});

describe('ruleThinContent', () => {
  it('warns on a content page below the floor', () => {
    const out = ruleThinContent(snap({path: '/resources/x', wordCount: 120}), FACTS);
    assert.equal(out[0].level, 'warn');
    assert.equal(out[0].rule, 'thin-content');
  });
  it('never errors — thinness is advisory only', () => {
    const out = ruleThinContent(snap({path: '/resources/x', wordCount: 0}), FACTS);
    assert.equal(out.every((i) => i.level === 'warn'), true);
  });
  it('passes a content page above the floor', () => {
    const page = snap({path: '/resources/x', wordCount: 900});
    assert.deepEqual(ruleThinContent(page, FACTS), []);
  });
  it('exempts utility/index pages even when short', () => {
    assert.deepEqual(ruleThinContent(snap({path: '/about', wordCount: 40}), FACTS), []);
    const listing = snap({path: '/articles', wordCount: 80});
    assert.deepEqual(ruleThinContent(listing, FACTS), []);
  });

  it('exempts a page whatever its trailing slash', () => {
    const page = snap({path: '/about/', wordCount: 10});
    assert.deepEqual(ruleThinContent(page, FACTS), []);
  });
});

describe('ruleNoEmDash', () => {
  it('passes clean prose', () => {
    const page = snap({mainText: 'Band 5 pay. Clear sentences.'});
    assert.deepEqual(ruleNoEmDash(page, FACTS), []);
  });
  it('errors on an em-dash in mainText', () => {
    const out = ruleNoEmDash(snap({mainText: 'Your pay — roughly — rises.'}), FACTS);
    assert.equal((out).length, 1);
    assertMatches(out[0], {rule: 'prose-em-dash', level: 'error'});
  });
  it('errors on an em-dash in the meta description', () => {
    const out = ruleNoEmDash(snap({metaDescription: 'See your pay — and tax.'}), FACTS);
    assert.equal(out[0].level, 'error');
  });
  it('errors on an em-dash in the title', () => {
    assert.equal(ruleNoEmDash(snap({title: 'Band 5 — pay'}), FACTS)[0].level, 'error');
  });
  it('leaves en-dashes (ranges) and ellipses alone', () => {
    const out = ruleNoEmDash(
      snap({mainText: 'Pay rose 2015–2022. More to come…', title: 'A–Z'}),
      FACTS,
    );
    assert.deepEqual(out, []);
  });

  it('leaves the em dash to a site that bans it', () => {
    const page = snap({mainText: 'Band 5 — pay.'});
    assert.deepEqual(ruleNoEmDash(page, {...FACTS, noEmDash: false}), []);
  });
});

describe('ruleDuplicates', () => {
  it('errors when two pages share a title', () => {
    const out = ruleDuplicates([
      snap({path: '/a', title: 'Same'}),
      snap({path: '/b', title: 'Same'}),
    ]);
    assert.equal(out.some((i) => i.rule === 'duplicate-title'), true);
  });
  it('ignores distinct titles', () => {
    const out = ruleDuplicates([
      snap({path: '/a', title: 'One', metaDescription: 'd1'}),
      snap({path: '/b', title: 'Two', metaDescription: 'd2'}),
    ]);
    assert.deepEqual(out, []);
  });

  it('counts query variants of one page as one page', () => {
    const out = ruleDuplicates([
      snap({path: '/tool', title: 'Tool'}),
      snap({path: '/tool?band=5', title: 'Tool'}),
    ]);
    assert.deepEqual(out.filter((i) => i.rule === 'duplicate-title'), []);
  });
});

describe('ruleHubSpokeLinks', () => {
  const HUB = '/guides';
  const SPOKE = '/guides/part-2';

  it('passes when hub links the spoke and the spoke links back', () => {
    const hub = snap({path: HUB, internalLinks: [SPOKE]});
    const spoke = snap({path: SPOKE, internalLinks: [HUB]});
    assert.deepEqual(ruleHubSpokeLinks([hub, spoke], FACTS), []);
  });

  it('errors when the hub does not link a spoke (JS-only nav)', () => {
    const hub = snap({path: HUB, internalLinks: []});
    const spoke = snap({path: SPOKE, internalLinks: [HUB]});
    const out = ruleHubSpokeLinks([hub, spoke], FACTS);
    assert.equal((out).length, 1);
    assertMatches(out[0], {
      rule: 'hub-spoke-links',
      level: 'error',
      path: HUB,
    });
  });

  it('errors when a spoke does not link back to the hub', () => {
    const hub = snap({path: HUB, internalLinks: [SPOKE]});
    const spoke = snap({path: SPOKE, internalLinks: []});
    const out = ruleHubSpokeLinks([hub, spoke], FACTS);
    assert.equal((out).length, 1);
    assertMatches(out[0], {level: 'error', path: SPOKE});
  });

  it('counts a back-link that carries a fragment', () => {
    const hub = snap({path: HUB, internalLinks: [SPOKE]});
    const spoke = snap({
      path: SPOKE,
      internalLinks: [`${HUB}#pay-progression`],
    });
    assert.deepEqual(ruleHubSpokeLinks([hub, spoke], FACTS), []);
  });

  it('warns (never silently passes) when no spokes match the pattern', () => {
    const hub = snap({path: HUB, internalLinks: []});
    const out = ruleHubSpokeLinks([hub], FACTS);
    assert.equal((out).length, 1);
    assert.equal(out[0].level, 'warn');
  });

  it('skips a spoke that failed to fetch (left to the http rule)', () => {
    const hub = snap({path: HUB, internalLinks: []});
    const spoke = snap({path: SPOKE, internalLinks: [], status: 404});
    // The spoke is listed, so the config is not stale, and a page that did
    // not load has no links to judge.
    assert.deepEqual(ruleHubSpokeLinks([hub, spoke], FACTS), []);
  });

  it('judges a spoke listed with and without a query once', () => {
    const hub = snap({path: HUB, internalLinks: []});
    const spoke = snap({path: SPOKE, internalLinks: [HUB]});
    const variant = snap({path: `${SPOKE}?tab=2`, internalLinks: [HUB]});
    const out = ruleHubSpokeLinks([hub, spoke, variant], FACTS);
    assert.equal(out.length, 1);
    assertMatches(out[0], {level: 'error', path: HUB});
  });

  it('never makes a hub its own spoke', () => {
    const facts = {...FACTS, hubSpokeGroups: [{hub: '/guides', spoke: /^\/guides/,
      label: 'Guides'}]};
    const hub = snap({path: '/guides', internalLinks: ['/guides/a']});
    const spoke = snap({path: '/guides/a', internalLinks: ['/guides']});
    assert.deepEqual(ruleHubSpokeLinks([hub, spoke], facts), []);
  });

  it('warns when a hub group\'s hub is not in the sitemap', () => {
    const out = ruleHubSpokeLinks([snap({path: '/guides/part-1'})], FACTS);
    assert.equal(out.length, 1);
    assert.equal(out[0].level, 'warn');
    assert.match(out[0].detail, /not in the sitemap/);
  });
});

describe('normalisePath', () => {
  it('strips trailing slash, query and hash', () => {
    assert.equal(normalisePath('/a/'), '/a');
    assert.equal(normalisePath('/a?x=1'), '/a');
    assert.equal(normalisePath('/a#frag'), '/a');
    assert.equal(normalisePath('/'), '/');
  });
});

describe('ruleHttp', () => {
  it('passes a page that answered 200', () => {
    assert.deepEqual(ruleHttp(snap()), []);
  });

  it('fails a page that did not', () => {
    assertMatches(ruleHttp(snap({status: 404})), [
      {rule: 'http', level: 'error', detail: 'HTTP 404'},
    ]);
  });
});

describe('runPageRules', () => {
  it('judges a page that did not load by its status alone', () => {
    const issues = runPageRules(snap({status: 500, h1s: [], title: null}), FACTS);
    assert.deepEqual(issues.map((i) => i.rule), ['http']);
  });

  it('names why a page that failed to load failed', () => {
    const issues = runPageRules(failedSnapshot('/x', 0, 'timeout'), FACTS);
    assert.deepEqual(issues.map((i) => i.detail), ['request failed: timeout']);
  });
});
