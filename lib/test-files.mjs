/**
 * Which files are tests, said once: as globs for a tool that takes globs
 * (the lint rules' exemption) and as a predicate for one that walks paths
 * (check-public-assets, where a test naming a file is not a consumer of
 * it). Both forms are kept, since deriving the predicate from the globs
 * would ship a glob library to every consumer; they sit together so
 * neither can name a place the other leaves out, and `test-files.test.mjs`
 * checks they agree on its samples.
 */

import path from "node:path";

/** A test file by its suffix, or by a directory it sits under. */
export const TEST_FILE_GLOBS = Object.freeze([
  "**/*.test.*", "**/*.spec.*", "**/tests/**", "**/test/**", "**/__tests__/**",
]);

const TEST_SUFFIX = /\.(?:test|spec)\.[^/]+$/;
const TEST_DIRECTORY = /(?:^|\/)(?:tests?|__tests__)\//;

/**
 * Whether `file` is a test, by its path from the repo's `root`, so a repo
 * checked out under a `test/` directory is not all tests. The path is read
 * with forward slashes on any platform, as the globs are; either argument
 * may be absolute or relative to the working directory.
 * @param {string} root
 * @param {string} file
 */
export function isTestFile(root, file) {
  const fromRoot = path.relative(root, file).split(path.sep).join("/");
  return TEST_SUFFIX.test(fromRoot) || TEST_DIRECTORY.test(fromRoot);
}
