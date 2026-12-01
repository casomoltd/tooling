/**
 * Which files are tests, said once: as globs for a tool that takes globs
 * (the lint rules' exemption) and as a predicate for one that walks paths
 * (check-public-assets, where a test naming a file is not a consumer of
 * it). Both forms are kept, since deriving the predicate from the globs
 * would ship a glob library to every consumer; they sit together so
 * neither can name a place the other leaves out, and `test-files.test.mjs`
 * checks they agree on its samples.
 */

/** A test file by its suffix, or by a directory it sits under. */
export const TEST_FILE_GLOBS = Object.freeze([
  "**/*.test.*", "**/*.spec.*", "**/tests/**", "**/test/**", "**/__tests__/**",
]);

const TEST_SUFFIX = /\.(?:test|spec)\.[^/]+$/;
const TEST_DIRECTORY = /(?:^|\/)(?:tests?|__tests__)\//;

/**
 * Whether a file is a test, by its path relative to its repo, written with
 * forward slashes: a path from the filesystem's root would count a repo
 * checked out under a `test/` directory as all tests.
 * @param {string} relativePath
 */
export const isTestFile = (relativePath) =>
  TEST_SUFFIX.test(relativePath) || TEST_DIRECTORY.test(relativePath);
