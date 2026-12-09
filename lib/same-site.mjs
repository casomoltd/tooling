/**
 * Whether an address is the site's own, in any form a page might write it:
 * http or https, with or without www. One answer for every check that asks
 * it: the page reader, the link check, the public-assets check and the
 * newsletter post gate.
 */

import {escapeRegExp} from "./regexp.mjs";

/** A pattern matching the start of any address on the site's origin.
 *  @param {string} origin the site's origin, such as https://example.org */
export const sameSitePattern = (origin) =>
  new RegExp(`^${originSource(origin)}`, "i");

/** A pattern matching the site's origin wherever a text writes it, for
 *  taking it off each address to leave the path. Global, so it is for
 *  `replace`: a global pattern keeps its place between calls to `test`.
 *  @param {string} origin the site's origin, such as https://example.org */
export const sameSiteOrigins = (origin) =>
  new RegExp(originSource(origin), "gi");

/** The site's origin in every form, as a pattern's source: either scheme,
 *  with or without www, ending where the host does.
 *  @param {string} origin */
function originSource(origin) {
  const {hostname, port} = new URL(origin);
  const host = escapeRegExp(hostname.replace(/^www\./, ""));
  const portPart = port ? `:${port}` : "";
  return `https?://(?:www\\.)?${host}${portPart}(?=[/?#]|$)`;
}
