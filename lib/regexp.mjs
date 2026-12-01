/**
 * Text made literal in a regular expression, for any module: pure and free
 * of Node, so the markup helpers and the bins import it alike. Consumers
 * import it from `@casomoltd/tooling/html`, which re-exports it.
 */

/**
 * `text` with every character a regular expression reads as syntax
 * escaped, so a pattern built around it matches it literally: a page's id
 * or a link's address or text. `RegExp.escape` does this from Node 24 and
 * an ES2025 lib; this package sets no `engines` floor, and a consumer may
 * run it below Node 24, so it keeps its own.
 * @param {string} text
 */
export function escapeRegExp(text) {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}
