/**
 * Whether an address is the site's own, in any form a page might write it:
 * http or https, with or without www. The page checks share it, so the page
 * reader and the link check agree on which links stay on the site.
 */

import {escapeRegExp} from "./html.mjs";

/** A pattern matching the start of any address on the site's origin.
 *  @param {string} origin the site's origin, such as https://example.org */
export const sameSitePattern = (origin) => {
  const {hostname, port} = new URL(origin);
  const host = escapeRegExp(hostname.replace(/^www\./, ""));
  const portPart = port ? `:${port}` : "";
  return new RegExp(`^https?://(?:www\\.)?${host}${portPart}(?=[/?#]|$)`, "i");
};
