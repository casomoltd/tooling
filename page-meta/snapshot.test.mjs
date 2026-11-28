import {strict as assert} from 'node:assert';
import {describe, it} from 'node:test';
import {snapshotFromHtml} from './snapshot.mjs';

const SITE = 'https://example.org';

describe('snapshotFromHtml', () => {
  it('extracts the key on-page facts from rendered HTML', () => {
    const html = `<!doctype html><html lang="en-GB"><head>
      <title>NHS Band 5</title>
      <meta name="description" content="Band 5 pay and take-home.">
      <link rel="canonical" href="https://example.org/x">
      <script type="application/ld+json">{"@context":"x",`
      + `"@type":"Article","headline":"H"}</script>
      </head><body><main>
      <h1>Band 5</h1>
      <img src="/chart.png" alt="A chart">
      <img src="/deco.png" alt="" aria-hidden="true">
      <a href="/glossary">Glossary</a>
      <a href="https://external.example/x">Out</a>
      </main></body></html>`;
    const s = snapshotFromHtml('/x', html, SITE);
    assert.equal(s.title, 'NHS Band 5');
    assert.equal(s.metaDescription, 'Band 5 pay and take-home.');
    assert.equal(s.canonical, 'https://example.org/x');
    assert.equal(s.htmlLang, 'en-GB');
    assert.deepEqual(s.h1s, ['Band 5']);
    assert.equal((s.images).length, 2);
    assert.equal(s.jsonLd[0].parsed['@type'], 'Article');
    assert.deepEqual(s.internalLinks, ['/glossary']);
    assert.equal(s.wordCount, 4); // "Band 5 Glossary Out"
  });

  it('reads only the prose a reader sees', () => {
    const html = '<html><body><main><p>Two words</p>'
      + '<script type="application/ld+json">{"a": "x — y"}</script>'
      + '<style>p{}</style></main></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.equal(page.mainText, 'Two words');
  });
  it('keeps only links on the site\'s own origin, as paths', () => {
    const html = '<html><body><main>'
      + '<a href="/a">a</a><a href="https://example.org/b">b</a>'
      + '<a href="https://example.org.au/c">c</a><a href="//cdn.example/d">d</a>'
      + '<a href="mailto:x@example.org">m</a><a href="#top">t</a>'
      + '</main></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.deepEqual(page.internalLinks, ['/a', '/b']);
  });
  it('resolves a relative link against the page it is on', () => {
    const html = '<html><body><main><a href="part-a">a</a><a href="../b">b</a>'
      + '</main></body></html>';
    const page = snapshotFromHtml('/guides/', html, SITE);
    assert.deepEqual(page.internalLinks, ['/guides/part-a', '/b']);
  });
  it('leaves out a link that does not parse', () => {
    const html = '<html><body><main><a href="https://">x</a><a href="/a">a</a>'
      + '</main></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.deepEqual(page.internalLinks, ['/a']);
  });
  it('takes no title from an icon', () => {
    const html = '<html><head></head><body><svg><title>Menu</title></svg>'
      + '</body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.equal(page.title, null);
  });

  it('counts a link to the site\'s www or http form as the site\'s own', () => {
    const html = '<html><body><main><a href="http://www.example.org/c">c</a>'
      + '</main></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.deepEqual(page.internalLinks, ['/c']);
  });

  it('reads a title streamed into the body, but never an icon\'s', () => {
    const html = '<html><head></head><body><svg><title>Menu</title></svg>'
      + '<title>The page</title></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.equal(page.title, 'The page');
  });

  it('reads a double-slash path as a path, not a host', () => {
    const html = '<html><body><main><a href="/a">a</a></main></body></html>';
    const page = snapshotFromHtml('//guides', html, SITE);
    assert.deepEqual(page.internalLinks, ['/a']);
  });

  it('keeps the words of neighbouring blocks apart', () => {
    const html = '<html><body><main><h2>Tax</h2><p>Pay</p><ul><li>NI</li>'
      + '<li>Pension</li></ul></main></body></html>';
    const page = snapshotFromHtml('/x', html, SITE);
    assert.equal(page.wordCount, 4);
  });
});

