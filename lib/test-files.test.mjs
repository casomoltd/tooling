#!/usr/bin/env node
// The predicate and the globs agree on every sample: one path that each
// glob matches, and paths that only resemble a test. The globs are read
// here by Node's matcher, which skips a path segment that starts with a
// dot; ESLint, which reads them for the lint rules, does not. So dot-led
// paths are checked on the predicate alone, as ESLint reads the globs.
import {strict as assert} from "node:assert";
import path from "node:path";
import {TEST_FILE_GLOBS, isTestFile} from "./test-files.mjs";

/** One file each glob is there to match, by the glob. */
const TESTS = {
  "**/*.test.*": "src/page.test.ts",
  "**/*.spec.*": "src/page.spec.tsx",
  "**/tests/**": "tests/e2e/home.ts",
  "**/test/**": "src/test/fixture.json",
  "**/__tests__/**": "src/__tests__/page.ts",
};
const NOT_TESTS = [
  "src/page.tsx", "src/latest/page.ts", "src/contest.ts", "src/testing.ts",
  "src/attest/page.ts",
];

/** Whether any glob matches the file.
 *  @param {string} file */
const matchesAGlob = (file) =>
  TEST_FILE_GLOBS.some((glob) => path.matchesGlob(file, glob));

// A glob with no sample would go unchecked.
assert.deepEqual(Object.keys(TESTS), [...TEST_FILE_GLOBS]);
for (const [glob, file] of Object.entries(TESTS)) {
  assert.ok(path.matchesGlob(file, glob), `${glob} should match ${file}`);
}
for (const file of [...Object.values(TESTS), ...NOT_TESTS]) {
  assert.equal(isTestFile(".", file), matchesAGlob(file), file);
}
for (const file of NOT_TESTS) {
  assert.ok(!isTestFile(".", file), `${file} should not be a test`);
}
for (const file of [".github/test/x.ts", "src/test/.fixture.json", ".test.js"]) {
  assert.ok(isTestFile(".", file), `${file} should be a test`);
}
// Read from the repo's root, not the filesystem's: a repo checked out under
// a `test/` directory is not all tests.
const checkout = path.join(path.sep, "home", "test", "repo");
assert.ok(!isTestFile(checkout, path.join(checkout, "src", "page.ts")));
assert.ok(isTestFile(checkout, path.join(checkout, "src", "page.test.ts")));
console.log("test-files: the predicate and the globs agree on every sample");
