/**
 * What a URL fragment means to a browser, for the checks that test anchors.
 */

/** The fragment every page has: a browser scrolls `#top` to the top. */
const TOP_FRAGMENT = "top";

/** Whether a decoded fragment is `top`, which needs no element; HTML matches
 *  it in any case.
 *  @param {string} fragment */
export const isTopFragment = (fragment) => fragment.toLowerCase() === TOP_FRAGMENT;

/** A fragment percent-decoded, as a browser and linkinator read it.
 *  @param {string} raw */
export const decodedFragment = (raw) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    // An undecodable fragment is looked up as written.
    return raw;
  }
};
