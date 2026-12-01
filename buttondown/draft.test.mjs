#!/usr/bin/env node
// `draft` sends the rendered body: a container reaches Buttondown as the
// HTML the skins style, and the rest of the post as written.
import {strict as assert} from "node:assert";
import {mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {draft} from "./engine.mjs";
import {finish, test} from "./post-check.fixture.mjs";

const dir = mkdtempSync(join(tmpdir(), "draft-"));

/** What `draft` sends for `body`, through an API that records each call. */
async function sent(body) {
  const file = join(dir, "post.md");
  // An `image:` keeps `draft` from reading the newsletter's own.
  writeFileSync(file,
    `---\nimage: https://x.test/og.png\n---\n# Hi\n\n${body}\n`);
  const calls = [];
  const api = {
    call: async (method, url, payload) => {
      calls.push({method, url, payload});
      return {ok: true, data: {id: "em_1"}};
    },
  };
  await draft({dir}, api, file, () => {});
  assert.equal(calls.length, 1);
  return calls[0].payload.body;
}

await test("draft should send a card as the skin's HTML", async () => {
  assert.match(await sent(":::card\n- See [the page](https://x.test/a)\n:::"),
    /<div class="casomo-card">\n<ul>\n<li>See <a href="https:\/\/x\.test\/a">/);
});

await test("draft should send the rest of the post as written", async () => {
  const prose = "Intro with *emphasis*.\n\n- a list";
  assert.ok((await sent(prose)).endsWith(`\n${prose}`));
});

finish();
