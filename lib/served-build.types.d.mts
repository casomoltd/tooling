/** Serve a Next.js site's production build for as long as a check needs it. */

/** Requests a check sends the served build at once. */
export declare const SERVED_BUILD_CONCURRENCY: number;

/** A request a page check makes, to the build or a link, that gives up
 *  rather than hang. */
export declare function fetchFromBuild(
  url: string,
  init?: RequestInit,
): Promise<Response>;

/**
 * Run `check(base)` against the Next.js build in the working directory,
 * served on a free local port at `base`, and stop the server however the run
 * ends. If the server dies under the check, it rejects at once and leaves
 * the check running, for the caller to stop. Throws with no build, or when
 * the server dies or never answers. On a Ctrl-C, a kill or a closed terminal
 * it stops the server, and raises the signal again only when nothing else
 * handles it.
 */
export declare function withBuiltSite<T>(
  check: (base: string) => Promise<T>,
): Promise<T>;
