/**
 * The newsletter post format, read and written in one place. The reading
 * is shared by `buttondown check <file.md>` and `buttondown draft`: whatever
 * this refuses, both refuse, so a post the copy gate passes is one `draft`
 * accepts on the same grounds.
 *
 * A post is a markdown file whose first line, after any front matter, is
 * `# Subject`. The front matter is `key: value` lines between `---` fences.
 */
import {readFile} from "node:fs/promises";
import {FENCE, FRONT_MATTER} from "../readability/markdown.mjs";
import {containerProse, renderContainers} from "./containers.mjs";

/** The line that opens a post's body names its subject. */
const HEADING = "# ";
/** Line endings other than `\n`. */
const LINE_ENDING = /\r\n?/g;
/** A front-matter field: a key at the line's start, then its value. */
const FIELD = /^([A-Za-z][\w-]*):(.*)$/;
/** A YAML block scalar's indicator (`>`, `|`, with any modifiers). */
const BLOCK_SCALAR = /^\s*[>|][+-]?\d*\s*$/;
/** The file line of the first front-matter field, the one after the
 *  opening fence: the fence ends in `\n`, so splitting it counts its own
 *  line plus one. */
const FIRST_FIELD_LINE = FENCE.split("\n").length;
/** A UTF-8 byte-order mark, which some Windows editors write first. */
const BYTE_ORDER_MARK_CODE = 0xfeff;
const BYTE_ORDER_MARK = String.fromCodePoint(BYTE_ORDER_MARK_CODE);

/** Throws unless an image field holds an absolute URL, since Buttondown
 *  stores a relative one as given and the image then never loads. */
export function assertAbsoluteUrl(field, value) {
  if (!URL.canParse(value)) {
    throw new Error(`${field} must be an absolute URL, got `
      + JSON.stringify(value));
  }
}

/**
 * A post split into what `check` and `draft` read. `fields` is the front
 * matter as written, and a key it does not set is absent (`undefined`), as
 * `draft` passes a key through only when set. `body` has each container
 * (`:::card` and the rest) replaced by its HTML (`containers.mjs`), so the
 * gate checks what is sent; `prose` is the body the readability formulas
 * score, a card's or callout's Markdown in place of its HTML. Refuses a
 * post whose body doesn't open on
 * `# Subject`, an empty `id:` or `image:`, an `image:` that isn't an
 * absolute URL and whatever `containers.mjs` refuses.
 */
export function parsePost(file) {
  // The post is read, and written back by `withId`, with `\n` line endings
  // and no byte-order mark, as `marked` and the front-matter fences expect:
  // a CRLF, bare-CR or BOM-led file reads the same as any other.
  const unmarked = file.startsWith(BYTE_ORDER_MARK) ? file.slice(1) : file;
  const text = unmarked.replace(LINE_ENDING, "\n");
  const m = text.match(FRONT_MATTER);
  const fields = frontMatterFields(m?.[1] ?? "");
  const lines = (m ? text.slice(m[0].length) : text).trimStart().split("\n");
  if (!lines[0]?.startsWith(HEADING)) {
    throw new Error("after any front matter, the first line must be `# Subject`");
  }
  assertFrontMatter(fields);
  const body = lines.slice(1).join("\n");
  // The body is the tail of the text, so the lines before it give its
  // first line in the file.
  const firstLine = text.slice(0, text.length - body.length).split("\n").length;
  return {
    raw: text,
    hasFrontMatter: Boolean(m),
    fields,
    subject: lines[0].slice(HEADING.length).trim(),
    body: renderContainers(body, firstLine),
    prose: containerProse(body),
  };
}

/** The post at `file`, read and parsed. */
export async function readPost(file) {
  return parsePost(await readFile(file, "utf8"));
}

/**
 * What a reader reads, part by part: the subject, the description when the
 * front matter sets one, and the body. The rest of the front matter is not
 * read: an `id:` is Buttondown's key and an `image:` a URL, and neither is a
 * word. Each part is `[name, text]`, so a check can say where it found a
 * problem.
 */
export function readerParts(post) {
  return [
    ["subject", post.subject],
    ["description", post.fields.description],
    ["body", post.body],
  ].filter(([, text]) => text !== undefined);
}

/** The parts a reader reads as one markdown document, the subject as its
 *  heading, so a check reading markdown sees each part as its own block. */
export function readerText(post) {
  return readerParts(post)
    .map(([name, text]) => (name === "subject" ? HEADING + text : text))
    .join("\n\n");
}

/** The post's file with `id: <id>` as the first front-matter line, opening
 *  front matter if it has none, so a re-run of `draft` finds its email. */
export function withId(post, id) {
  const idLine = `id: ${id}\n`;
  return post.hasFrontMatter
    ? FENCE + idLine + post.raw.slice(FENCE.length)
    : FENCE + idLine + FENCE + post.raw;
}

/** Throws on a front-matter field that is set but unusable. */
function assertFrontMatter(fields) {
  if ("id" in fields && !fields.id) {
    throw new Error("front matter has an empty `id:`; delete the line to "
      + "create a draft");
  }
  if ("image" in fields && !fields.image) {
    throw new Error("front matter has an empty `image:`; delete the line "
      + "to use the newsletter's share image");
  }
  if (fields.image) assertAbsoluteUrl("image", fields.image);
}

/**
 * The front matter's fields. Each non-blank line is one `key: value`, split
 * at its first colon and trimmed, with one pair of surrounding quotes
 * removed. It reads lines, not YAML: a wrapped value, a comment line or a
 * block scalar would be misread or dropped, so each is refused, naming its
 * line. A `#` inside a value is kept as text, so `Issue #3` reads whole.
 * A post's few fields don't need YAML, and a YAML parser would be a runtime
 * dependency.
 */
function frontMatterFields(text) {
  return Object.fromEntries(text.split("\n")
    .map((line, at) => [line, at + FIRST_FIELD_LINE])
    .filter(([line]) => line.trim())
    .map(([line, fileLine]) => {
      const field = line.match(FIELD);
      if (!field || BLOCK_SCALAR.test(field[2])) {
        throw new Error(`front matter line ${fileLine}: each field is one `
          + "`key: value` line, with no wrapped value, comment line or block scalar");
      }
      return [field[1], scalar(field[1], field[2].trim())];
    }));
}

/**
 * A value with its quoting removed, so a quoted one doesn't go out with its
 * quotes: one matching pair is the quoting, and `''` inside single quotes is
 * one quote mark, as in YAML. A quote left open, or any other quote mark
 * or backslash inside, is one this reader doesn't decode, so it refuses the
 * value rather than send it half read.
 */
function scalar(key, value) {
  const quote = value[0];
  if (quote !== '"' && quote !== "'") return value;
  const inner = value.slice(1, -1);
  // A value that opens a quote must be one matching pair, with no quote
  // mark left inside ('"Band 5" is not "band 6"', '"Never closed'), as YAML
  // requires too.
  const loose = value.length === 1 || value.at(-1) !== quote || (quote === "'"
    ? inner.replaceAll("''", "").includes("'")
    : inner.includes('"') || inner.includes("\\"));
  if (loose) {
    throw new Error(`front matter \`${key}:\` isn't one matching pair of `
      + "quotes with no quote mark or backslash inside; write the value "
      + "unquoted");
  }
  return quote === "'" ? inner.replaceAll("''", "'") : inner;
}
