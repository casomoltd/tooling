/** A site's settings for `check-public-assets`, under `publicAssets` in its
 *  `casomo.config.mjs`. Read by the bin's typecheck only; a site's config
 *  is plain JavaScript, checked at run time. */
export interface PublicAssetsConfig {
  /** Directories whose files load what is in `public/`. Required: which
   *  files count as consumers decides every answer. */
  readonly consumers: readonly string[];
  /** Single files that do, such as the framework's config. */
  readonly consumerFiles?: readonly string[];
  /** Files fetched from outside the site, by public path or by directory
   *  (ending in `/`), each with why it stays. */
  readonly fetchedFromOutside?: Readonly<Record<string, string>>;
  /** Public paths the code builds rather than writes out, given each
   *  consumer file's text by its path relative to the repo. */
  readonly builtPaths?: (
    consumers: ReadonlyMap<string, string>,
  ) => Iterable<string>;
}

