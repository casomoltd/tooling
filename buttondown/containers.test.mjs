#!/usr/bin/env node
// Tests for a post's containers: what each is sent as, what passes as
// written, and what is refused. How a post reaches them is
// post-check.test.mjs's (parsePost) and draft.test.mjs's.
import {strict as assert} from "node:assert";
import {containerProse, renderContainers} from "./containers.mjs";
import {finish, test} from "./post-check.fixture.mjs";

const render = (body) => renderContainers(body, 1);
/** The HTML a body's one container is sent as, without its separators. */
const html = (body) => render(body).trim();
const kept = (body) => assert.equal(render(body), body);
const refused = (body, why) => assert.throws(() => render(body), why);

await test("a card should be sent as the skin's div, its Markdown rendered", () => {
  assert.equal(html(":::card\n- **Pay rise:** 4%\n- See [the page](https://x.test/a)\n:::"),
    "<div class=\"casomo-card\">\n<ul>\n<li><strong>Pay rise:</strong> 4%</li>\n"
      + "<li>See <a href=\"https://x.test/a\">the page</a></li>\n</ul>\n</div>");
});

await test("a callout should be sent as the skin's div", () => {
  assert.equal(html(":::callout\nA worked *example*.\n:::"),
    "<div class=\"casomo-callout\">\n<p>A worked <em>example</em>.</p>\n</div>");
});

await test("a figure should be its image, then its caption", () => {
  const expected = "<figure class=\"casomo-figure\">\n"
    + "<img src=\"https://x.test/i.png?a=1&amp;b=2\" alt=\"a &quot;q&quot; &amp; b\">\n"
    + "<figcaption><em>Chart</em> from <a href=\"https://x.test/o\">ONS</a>"
    + "</figcaption>\n</figure>";
  const image = "![a \"q\" & b](https://x.test/i.png?a=1&b=2)";
  const caption = "*Chart* from [ONS](https://x.test/o)";
  assert.equal(html(`:::figure\n${image}\n${caption}\n:::`), expected);
  assert.equal(html(`:::figure\n${image}\n\n${caption}\n:::`), expected);
  // A `\` line break after the image leaves no `<br>` at the caption's start.
  assert.match(html(`:::figure\n${image}\\\n${caption}\n:::`),
    /<figcaption><em>Chart<\/em>/);
  // The space between two styled words survives on the image's paragraph.
  assert.match(html(`:::figure\n${image}\n**Band 5** *pay* rises\n:::`),
    /<figcaption><strong>Band 5<\/strong> <em>pay<\/em> rises<\/figcaption>/);
});

await test("a button should be its link with the skin's class, in a <p>", () => {
  assert.equal(html(":::button\n[**Book** a call](https://x.test/b \"Book\")\n:::"),
    "<p><a class=\"button\" href=\"https://x.test/b\" title=\"Book\">"
      + "<strong>Book</strong> a call</a></p>");
});

await test("a definition inside a container should still serve links outside", () => {
  assert.equal(render(":::card\nHi [x][r]\n\n[r]: https://x.test/r\n:::\n\nOut [y][r].\n"),
    "\n\n<div class=\"casomo-card\">\n<p>Hi <a href=\"https://x.test/r\">x</a></p>\n"
      + "</div>\n\n[r]: https://x.test/r\n\nOut [y][r].\n");
});

await test("a container's text should keep its quotes and resolve references", () => {
  assert.match(render("[r]: https://x.test/r\n\n:::card\nIt's \"here\": [link][r]\n:::"),
    /<p>It's "here": <a href="https:\/\/x\.test\/r">link<\/a><\/p>/);
});

await test("a loose list in a card should render without a blank line", () => {
  assert.match(html(":::card\n- one\n\n- two\n:::"), /<li><p>one<\/p>/);
});

await test("a fenced `:::` inside a card should not close it", () => {
  const fences = [
    "```md\n:::\n```",
    "~~~md\n```\n:::\n~~~",
    "```md\n:::\n`````",
  ];
  for (const fence of fences) {
    assert.match(html(`:::card\n${fence}\nafter\n:::`), /<p>after<\/p>\n<\/div>$/);
  }
  // Four spaces in, a backtick line is indented code, not a fence.
  assert.match(html(":::card\nText\n\n    ```\n\nafter\n:::"), /<p>after<\/p>/);
  refused(":::card\n```md\n:::\nno closing fence\n", /isn't a container/);
});

await test("text right after a closer should stay Markdown", () => {
  assert.match(render(":::card\nx\n:::\nNext **step**.\n- a\n"),
    /<\/div>\n\nNext \*\*step\*\*\.\n- a\n$/);
});

await test("the post outside containers should go out byte for byte", () => {
  kept("Intro *x*.\n\n\tTabbed\n\n- a\n- b\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n"
    + "```md\n:::card\nnot a card\n:::\n```\n\n<!-- a note -->\n\nText <br> here.\n");
});

await test("a `:::` that isn't a container should be refused at its line", () => {
  const cases = [
    [":::Card\nx\n:::", 1], ["::: card\nx\n:::", 1], [":::card x\nx\n:::", 1],
    ["Text\n\n:::", 3], ["Intro one\nIntro two\n:::card\nx\n:::", 3],
    [":::card\nx\n", 1], ["Intro\n\n:::card\nhi\n:::\nmore\n:::\n", 7],
    // A card left open before a callout is named, not the callout.
    ["# S\n\n:::card\nA\n\n:::callout\nB\n:::\n", 3],
    // Past a quote's first paragraph, a line is placed by its block.
    ["# S\n\n> one\n> two :::\n>\n> :::\n", "3 \\(the block it sits in\\)"],
  ];
  for (const [body, line] of cases) {
    refused(body, new RegExp(`^Error: line ${line}: a \`:::\` line here isn't`));
  }
});

await test("a misplaced or malformed container should be refused by line", () => {
  refused(":::banner\nx\n:::", /line 1: :::banner isn't a container/);
  refused(":::card\n:::", /line 1: :::card is empty/);
  // marked strips a list item's indent, so the container is placed by the
  // list it sits in.
  refused("Text.\n\n- a\n\n  :::card\n  x\n  :::\n",
    /line 3 \(the block it sits in\): :::card can't sit/);
  refused("> :::card\n> x\n> :::\n", /line 1 \(the block it sits in\): :::card can't sit/);
  refused(":::figure\nNo image\n:::", /:::figure holds an image line/);
  refused(":::figure\n![a](https://x.test/i.png)\n:::", /:::figure holds/);
  refused(":::figure\n![a](https://x.test/i.png)\n\nOne.\n\nTwo.\n:::",
    /:::figure holds an image line/);
  refused(":::button\n[A](https://x.test/a) and [B](https://x.test/b)\n:::",
    /:::button holds one link/);
  refused(":::card\n```\na\n\nb\n```\n:::", /line 1: :::card renders with a blank line/);
});

await test("hand-written HTML should be refused, pointing to containers", () => {
  refused("Text.\n\n<div class=\"card\">\n- a\n</div>\n", /line 3: a post is Markdown only/);
  refused("<div>\nx\n</div>\n", /a post is Markdown only/);
  refused("Text.\n\n<br>\n", /a post is Markdown only/);
  refused("<!-- c --><div>x</div>\n", /a post is Markdown only/);
  refused("Book <a class=\"button\" href=\"x\">now</a>.", /class on a tag/);
  refused("Book <A CLASS='button' href=x>now</A>.", /class on a tag/);
  refused("| a |\n|---|\n| <span class=\"casomo-x\">b</span> |\n", /class on a tag/);
  kept("Text <br> here, and <sup>1</sup>.\n");
});

await test("a comment should pass only when whole and on its own", () => {
  kept("<!-- a note -->\n\nText.\n");
  refused("Text.\n\n<!-- note\n\nmore\n", /line 3: this comment is never closed/);
  refused("<!-- one\n\ntwo -->\n", /can't hold a blank line/);
  refused("<!-- one\n:::card\n-->\n", /can't hold a blank line or a `:::` line/);
});

await test("a card's prose should be its Markdown, a figure and button none", () => {
  const prose = containerProse("Intro.\n\n:::card\nA *card* line.\n:::\n\n"
    + ":::figure\n![a](https://x.test/i.png)\nCaption\n:::\n\n"
    + ":::button\n[Book](https://x.test/b)\n:::\n");
  assert.match(prose, /^Intro\.\n\n\n\nA \*card\* line\.\n\n/);
  assert.doesNotMatch(prose, /Caption|Book|casomo/);
});

await test("a body with no containers should score exactly as written", () => {
  const body = "\n\nIntro *x*.\n\n\tTabbed\n\n[r]: https://x.test/r\n\n- a\n  - b\n\n"
    + "```md\n:::card\nnot a card\n:::\n```\n\n    indented code\n";
  assert.equal(containerProse(body), body);
});

await test("the first file line should be required", () => {
  assert.throws(() => renderContainers("x"), /needs the body's first file line/);
});

finish();
