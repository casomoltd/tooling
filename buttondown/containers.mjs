/**
 * What a newsletter post's containers become: the HTML its body is sent as,
 * and the Markdown its prose is scored on. A post is Markdown only: a card,
 * a callout, a figure or the action button is a container (`:::card`, its
 * contents, `:::`), sent as the HTML the skins style, and hand-written HTML
 * is refused. `marked` reads the whole post, so its own parser decides what
 * is code, a fence, a list or HTML; each top-level container is replaced by
 * its HTML and every other token goes out exactly as written. A refusal
 * names its line. The scoring view lives here as it reads the same grammar.
 */
import {Lexer, Marked, Parser, Renderer} from "marked";

/** The token type the container extension produces. */
const CONTAINER = "container";
/** A container's opening line, its name captured, and its closing line. */
const OPENER = /^:::([a-z][\w-]*)[ \t]*$/;
const CLOSER = /^:::[ \t]*$/;
/** A line opening with `:::` that `marked` left as text. */
const STRAY_COLONS = /^[ \t]*:::/m;
/** A line holding nothing, which ends an HTML block in Buttondown. */
const BLANK_LINE = /\n[ \t]*\n/;
/** A `class` attribute in any case, quoted or not. */
const CLASS_ATTRIBUTE = /\sclass\s*=/i;
/** An HTML token that is one complete comment and nothing else. */
const COMMENT_ONLY = /^\s*<!--[\s\S]*?-->\s*$/;
const COMMENT_OPEN = "<!--";
const COMMENT_CLOSE = "-->";
/** The text that sets a replaced container off from what's around it:
 *  Buttondown ends an HTML block only at a blank line. */
const SEPARATOR = "\n\n";
/** The token types whose raw text is their own, not only their children's. */
const TEXT_TYPES = new Set(["paragraph", "text", "heading"]);

/** The container extension: an opener, the contents, and the first
 *  closer line that isn't inside a fence by `marked`'s own fence rules. */
const containers = {
  name: CONTAINER,
  level: "block",
  tokenizer(src) {
    const lines = src.split("\n");
    const kind = lines[0].match(OPENER)?.[1];
    if (!kind) return undefined;
    for (let at = 1; at < lines.length; at += 1) {
      const contents = lines.slice(1, at).join("\n");
      // Another opener before a closer means this one was never closed:
      // stop, so the refusal names this opener, not the next.
      if (OPENER.test(lines[at]) && closesOutsideFence(contents)) return undefined;
      if (CLOSER.test(lines[at]) && closesOutsideFence(contents)) {
        const raw = lines.slice(0, at + 1).join("\n")
          + (at + 1 < lines.length ? "\n" : "");
        return {type: CONTAINER, raw, kind, contents,
          tokens: this.lexer.blockTokens(contents, [])};
      }
    }
    return undefined;
  },
};

// marked escapes text as HTML needs, and writes `'` as `&#39;` and `"` as
// `&quot;` besides. Those two are put back in plain text alone: the gate's
// spelling and banned-word checks would read the entities in place of the
// words. A token with tokens of its own may hold an attribute or inline
// HTML, so its parts are rendered as marked renders them.
const markdown = new Marked({
  extensions: [containers],
  renderer: {
    text(token) {
      if (token.tokens) return this.parser.parseInline(token.tokens);
      return Renderer.prototype.text.call(this, token)
        .replaceAll("&#39;", "'").replaceAll("&quot;", "\"");
    },
  },
});

/** Each container: what it's sent as, and whether its contents are running
 *  prose the readability formulas score (a caption and a label aren't). */
const CONTAINERS = {
  card: {render: (parts) => block("casomo-card", parts), scored: true},
  callout: {render: (parts) => block("casomo-callout", parts), scored: true},
  figure: {render: figure, scored: false},
  button: {render: button, scored: false},
};

/**
 * `body`, with `\n` line endings as `parsePost` gives it, with each
 * container replaced by its HTML. `firstLine` is the file line the body
 * starts on, so a refusal names the line an editor shows; it has no
 * default, as a guess would name the wrong line.
 */
export function renderContainers(body, firstLine) {
  if (!Number.isInteger(firstLine)) {
    throw new Error("renderContainers needs the body's first file line");
  }
  const out = [];
  let line = firstLine;
  for (const token of markdown.lexer(body)) {
    assertSendable(token, {line, top: true});
    out.push(token.type === CONTAINER ? replaced(token, line) : token.raw);
    line += newlines(token.raw);
  }
  return out.join("");
}

/**
 * `body` as the readability formulas read it: a card's or callout's
 * Markdown in place of the container, and a figure or a button left out,
 * since a caption and a label aren't running prose. The sent HTML would
 * hide a card's prose from the formulas, which leave out any block opening
 * with `<`. Call it on a body `renderContainers` accepted.
 */
export function containerProse(body) {
  return markdown.lexer(body).map((token) => {
    if (token.type !== CONTAINER) return token.raw;
    return CONTAINERS[token.kind].scored
      ? `${SEPARATOR}${token.contents}${SEPARATOR}` : SEPARATOR;
  }).join("");
}

/** A container as sent: its HTML set off by blank lines, then any link
 *  reference definitions written inside it, which the HTML can't carry and
 *  a link elsewhere in the post may use. */
function replaced(token, line) {
  const definitions = token.tokens.filter((t) => t.type === "def")
    .map((t) => t.raw.trim());
  const after = definitions.length
    ? `${definitions.join("\n")}${SEPARATOR}` : "";
  return `${SEPARATOR}${render(token, {line})}${SEPARATOR}${after}`;
}

/** Whether a closer after `contents` sits outside every fence: marked reads
 *  the `:::` as text, not as part of a code block. */
function closesOutsideFence(contents) {
  return new Lexer().lex(`${contents}\n:::`).at(-1)?.type !== "code";
}

/** The container's HTML, refused if it holds a blank line. */
function render(token, place) {
  const renderer = CONTAINERS[token.kind]?.render;
  if (!renderer) {
    refuse(place, `:::${token.kind} isn't a container: use one of `
      + containerNames());
  }
  const parts = token.tokens.filter((t) => t.type !== "space" && t.type !== "def");
  if (!parts.length) refuse(place, `:::${token.kind} is empty`);
  const html = renderer(parts, place);
  if (BLANK_LINE.test(html)) {
    refuse(place, `:::${token.kind} renders with a blank line (a code block, `
      + "say), which would end its HTML in Buttondown and send the rest as text");
  }
  return html;
}

/** The containers a post may use, as a writer types them. */
function containerNames() {
  return Object.keys(CONTAINERS).map((k) => `:::${k}`).join(", ");
}

/** A container sent as a `<div>` with the skin's class. */
function block(className, parts) {
  return `<div class="${className}">\n${markdown.parser(parts)}</div>`;
}

/** An image, then its caption as one paragraph. */
function figure(parts, place) {
  const found = figureParts(parts);
  if (!found) {
    refuse(place, ":::figure holds an image line, then its caption as one "
      + "paragraph");
  }
  return `<figure class="casomo-figure">\n${inline([found.image])}\n`
    + `<figcaption>${inline(found.caption).trim()}</figcaption>\n</figure>`;
}

/** A figure's image token and its caption's inline tokens, or undefined
 *  when it holds anything else. The caption follows the image on its
 *  paragraph or is the paragraph after it, but never both. */
function figureParts([first, second, ...more]) {
  if (more.length || first.type !== "paragraph") return undefined;
  const [image, ...after] = first.tokens;
  if (image?.type !== "image") return undefined;
  // Only the break after the image is dropped, written as a newline or a
  // `\` line break: a space between two styled words is a whitespace token
  // too, and the caption needs it.
  const start = after.findIndex((t) => t.type !== "br" && t.raw.trim());
  const rest = start === -1 ? [] : after.slice(start);
  if (rest.length) return second ? undefined : {image, caption: rest};
  return second?.type === "paragraph" ? {image, caption: second.tokens} : undefined;
}

/** One link, sent as the skins' button. It's wrapped in a `<p>`: a line
 *  holding an `<a>` and its text isn't an HTML block, so Buttondown would
 *  read its label as Markdown again. */
function button(parts, place) {
  const links = parts.length === 1 && parts[0].type === "paragraph"
    ? parts[0].tokens.filter((t) => t.raw.trim()) : [];
  if (links.length !== 1 || links[0].type !== "link") {
    refuse(place, ":::button holds one link, such as [Book a call](https://…)");
  }
  return `<p>${inline(links).replace(/^<a /, "<a class=\"button\" ")}</p>`;
}

/** Inline tokens as marked renders them, with this module's text rule. */
function inline(tokens) {
  return Parser.parseInline(tokens, markdown.defaults);
}

/** Refuses a token, or one inside it, that wouldn't go out as written.
 *  `place` is its line, and whether that line is its own or its block's. */
function assertSendable(token, place) {
  if (token.type === "code") return;
  if (token.type === CONTAINER && !place.top) {
    refuse(place, `:::${token.kind} can't sit inside a list or a quote: only `
      + "a container on its own is sent as HTML");
  }
  if (token.type === "html") assertHtml(token, place);
  if (TEXT_TYPES.has(token.type)) assertNoStrayColons(token, place);
  assertChildren(token, place);
}

/** Checks each token inside `token`. Each child is found after the one
 *  before it, so a repeated item is placed on its own line rather than the
 *  first copy's. Once one isn't found (a quote's lines lose their `> `),
 *  the ones after it are placed by their block, never claimed exact. */
function assertChildren(token, place) {
  let from = 0;
  let lost = place.exact === false;
  for (const child of children(token)) {
    const found = lost ? undefined
      : findWithin(token.raw ?? "", child.raw ?? child.text ?? "", from);
    if (found) from = found.end;
    else lost = true;
    assertSendable(child, {line: place.line + (found?.lines ?? 0), top: false,
      exact: Boolean(found)});
  }
}

/** Refuses a `:::` line `marked` left in text, naming that line. */
function assertNoStrayColons(token, place) {
  const stray = token.raw.search(STRAY_COLONS);
  if (stray === -1) return;
  refuse({...place, line: place.line + newlines(token.raw.slice(0, stray))},
    "a `:::` line here isn't a container: an opener needs a blank line "
      + "before it, a known name and a closing `:::`, and a closer needs an "
      + "open container");
}

/** Refuses HTML a post can't hold: a post is Markdown only. */
function assertHtml({raw, block: isBlock}, place) {
  if (raw.includes(COMMENT_OPEN) && !raw.includes(COMMENT_CLOSE)) {
    refuse(place, "this comment is never closed, so it would hide the rest "
      + "of the email");
  }
  if (!isBlock) {
    if (CLASS_ATTRIBUTE.test(raw)) {
      refuse(place, "styling comes from a container, not a class on a tag");
    }
    return;
  }
  if (!COMMENT_ONLY.test(raw)) {
    refuse(place, "a post is Markdown only: write a styled block as a "
      + `container (${containerNames()})`);
  }
  if (BLANK_LINE.test(raw) || STRAY_COLONS.test(raw)) {
    refuse(place, "a comment can't hold a blank line or a `:::` line");
  }
}

/** The tokens a token holds: its own, a list's items, a table's cells. */
function children(token) {
  const cells = token.type === "table"
    ? [...token.header, ...token.rows.flat()] : [];
  return [...(token.tokens ?? []), ...(token.items ?? []), ...cells];
}

/** Where `inner` starts in `outer` at or after `from`: how many lines in,
 *  and where it ends. Undefined when it isn't there as written, as with a
 *  table cell, which has only its text. */
function findWithin(outer, inner, from) {
  const at = inner ? outer.indexOf(inner, from) : -1;
  if (at === -1) return undefined;
  return {lines: newlines(outer.slice(0, at)), end: at + inner.length};
}

/** How many line breaks `text` holds. */
function newlines(text) {
  return text.split("\n").length - 1;
}

/** Throws, naming the file line. `place.line` is the block the fault sits
 *  in when `place.exact` is false, as the fault's own line couldn't be found. */
function refuse({line, exact = true}, why) {
  const where = exact ? `line ${line}` : `line ${line} (the block it sits in)`;
  throw new Error(`${where}: ${why}`);
}
