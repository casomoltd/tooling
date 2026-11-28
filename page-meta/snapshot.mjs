/**
 * Read a fetched page into the snapshot the page-meta rules judge: its
 * status, head tags, headings, images, structured data, main text and
 * internal links. The one producer of a snapshot, so a page that failed to
 * load has the same shape as one that rendered.
 */
import {JSDOM, VirtualConsole} from 'jsdom';
import {messageOf} from '../lib/errors.mjs';
import {HTTP_OK} from '../lib/http.mjs';
import {sameSitePattern} from '../lib/same-site.mjs';

/** @typedef {{src: string, alt: string | null, ariaHidden: string | null,
 *    role: string | null}} Image */
/** @typedef {{raw: string, parsed: unknown, parseError: string | null}} JsonLd */
/** A page as the rules see it.
 *  @typedef {{path: string, status: number, title: string | null,
 *    metaDescription: string | null, canonical: string | null,
 *    htmlLang: string | null, h1s: string[], images: Image[],
 *    jsonLd: JsonLd[], internalLinks: string[], mainText: string,
 *    wordCount: number, error?: string}} Snapshot */

/** Elements whose text no reader sees as prose. */
const HIDDEN_ELEMENTS = 'script, style, noscript, template';
/** Elements whose text a reader sees as its own line or cell. */
const BLOCK_ELEMENTS = 'p, li, dt, dd, h1, h2, h3, h4, h5, h6, td, th, tr, div, '
  + 'section, article, header, footer, nav, aside, blockquote, figcaption, pre, br';

/** The snapshot of a page that did not answer 200: nothing to read. A
 *  request that failed outright has status 0 and its error.
 *  @param {string} pathname @param {number} status @param {string} [error]
 *  @returns {Snapshot} */
export function failedSnapshot(pathname, status, error) {
  return {
    path: pathname,
    status,
    ...(error === undefined ? {} : {error}),
    title: null,
    metaDescription: null,
    canonical: null,
    htmlLang: null,
    h1s: [],
    images: [],
    jsonLd: [],
    internalLinks: [],
    mainText: '',
    wordCount: 0,
  };
}

/** Build a page snapshot from the HTML of a page that loaded (a 200).
 *  @param {string} pathname @param {string} html @param {string} siteUrl
 *  @returns {Snapshot} */
export function snapshotFromHtml(pathname, html, siteUrl) {
  // A console that prints nothing: jsdom reports CSS it cannot parse (nesting,
  // @layer) as an error, and the check never reads the CSS.
  const {document} = new JSDOM(html, {virtualConsole: new VirtualConsole()}).window;

  const h1s = [...document.querySelectorAll('h1')].map((el) =>
    (el.textContent ?? '').trim(),
  );

  const images = readImages(document);
  const jsonLd = readJsonLd(document);

  const mainText = readMainText(document);
  const wordCount = mainText ? mainText.split(' ').length : 0;

  // Joined, not resolved: a path like //guides must not read as a host.
  const internalLinks = readInternalLinks(document, new URL(siteUrl + pathname));

  return {
    path: pathname,
    status: HTTP_OK,
    ...readHead(document),
    h1s,
    images,
    jsonLd,
    internalLinks: [...new Set(internalLinks)],
    mainText,
    wordCount,
  };
}

/** @param {Document} document */
function readHead(document) {
  // Anywhere in the page, as Next streams a dynamic page's metadata into the
  // body; but an <svg><title> is an icon's label, never the page's title.
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  const descEl = document.querySelector('meta[name="description"]');
  const titleEl = [...document.querySelectorAll('title')]
    .find((el) => !el.closest('svg'));
  return {
    title: titleEl?.textContent ?? null,
    metaDescription: descEl?.getAttribute('content') ?? null,
    canonical: canonicalEl?.getAttribute('href') ?? null,
    htmlLang: document.querySelector('html')?.getAttribute('lang') ?? null,
  };
}

/** @param {Document} document @returns {Image[]} */
function readImages(document) {
  return [...document.querySelectorAll('img')].map((el) => ({
    src: el.getAttribute('src') ?? '(no src)',
    alt: el.hasAttribute('alt') ? el.getAttribute('alt') : null,
    ariaHidden: el.getAttribute('aria-hidden'),
    role: el.getAttribute('role'),
  }));
}

/** @param {Document} document @returns {JsonLd[]} */
function readJsonLd(document) {
  return [
    ...document.querySelectorAll('script[type="application/ld+json"]'),
  ].map((el) => {
    const raw = el.textContent ?? '';
    try {
      return {raw, parsed: JSON.parse(raw), parseError: null};
    } catch (error) {
      return {raw, parsed: null, parseError: messageOf(error)};
    }
  });
}

/** The text a reader sees in <main> (or <body>): a script, style, noscript
 *  or template inside it holds code or markup, not prose.
 *  @param {Document} document */
function readMainText(document) {
  const main = document.querySelector('main') ?? document.body;
  if (!main) return '';
  const visible = /** @type {HTMLElement} */ (main.cloneNode(true));
  for (const hidden of visible.querySelectorAll(HIDDEN_ELEMENTS)) hidden.remove();
  // Rendered HTML puts no space between tags, so a block's text would run
  // into the next one's; a space after each block keeps the words apart.
  for (const block of visible.querySelectorAll(BLOCK_ELEMENTS)) block.append(' ');
  return (visible.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Each anchor that stays on the site, as its path: an href resolved against
 *  the page it is on, as a browser does, kept where it lands on the site
 *  (http or https, with or without www). One that does not parse as an
 *  address is left out.
 *  @param {Document} document @param {URL} pageUrl */
function readInternalLinks(document, pageUrl) {
  const onSite = sameSitePattern(pageUrl.origin);
  return [...document.querySelectorAll('a[href]')]
    .map((el) => el.getAttribute('href') ?? '')
    .filter((href) => !href.startsWith('#') && URL.canParse(href, pageUrl))
    .map((href) => new URL(href, pageUrl))
    .filter((url) => onSite.test(url.href))
    .map((url) => url.pathname);
}
