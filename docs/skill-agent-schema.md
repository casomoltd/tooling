# Skill / agent authoring schema

*The house standard for authoring a Claude Code skill or agent. Read this when creating or editing one. It is the interface vocabulary that lets units compose without colliding — and the decision table that says which shape a given unit should take.*

Author a skill or agent as a **modular unit with a declared interface**, so units compose without overlap. The vocabulary below is **soft, not a rigid template** — which sections carry weight depends on the unit's *profile* (see the decision table). Include the **interface** sections whenever the unit composes with others; a tiny standalone skill may carry only Intent + Method.

## The interface vocabulary

- **Identity** — `name` (verb-object) + `description` (3rd-person imperative; **positive + negative** triggers — when to invoke *and* when NOT). *Dispatch.* (interface)
- **Intent** — the single job, one line, a **distinct verb**. The contract that makes overlap visible. (interface)
- **Principle** — where the unit carries out a principle written elsewhere (a policy, a strategy page, a design rationale), one line naming it and a link to where it is written. The principle keeps the *why*; the unit keeps the *how* and does not restate the reasoning. When the two disagree, the principle wins on intent and the unit on mechanics. In a public repo the link must be one a public reader can open; where the principle is written somewhere private, name it without linking. Optional: omit it when the unit applies nothing beyond its own method. (interface)
- **Scope** — in / out, plus a one-line seam to each sibling. (interface)
- **Inputs** — data sources (IDs/schema), files, prior artefacts, params, plus **validation** (required/optional, limits, reject rules) — what it reads. (interface)
- **Outputs** — artefacts/files, **which fields/artefacts it OWNS vs merely reads**, hand-offs, and **post-conditions** (what the output must satisfy before done). *Where write-ownership is declared.* (interface)
- **Method** — numbered steps or rules; keep it **slim + procedural** — push heavy reference (ID tables, schemas, rubrics) into a Reference section/file loaded just-in-time, off the spine (progressive disclosure).
- **Guardrails** — invariants ("never X").
- **Boundaries** — "vs `<sibling>` → use `<Y>`" (the composition graph).

**Name units verb-object** (a capability, like `play-piano`, not `piano`); a tight `description` gates auto-invocation.

## Three profiles — pick by frontmatter

A unit is one of three kinds, and the kind is **inferable from its frontmatter**. Use this table to pick the profile deterministically, then lean on the sections that are load-bearing for it. This is the trigger that keeps the schema applied to the *right* unit — an agent shouldn't be judged for lacking a numbered Method, and a style guide shouldn't be forced to fake `## Inputs`.

| If the unit… | Profile | Load-bearing sections |
|---|---|---|
| lives in `agents/` + has `tools:` | **agent** — *called as a function* | **Inputs** (a near-signature: "the caller provides…") → **Output** (a defined return shape the caller parses); Boundaries expressed as "owned elsewhere" |
| has `user-invocable: false` and/or a `paths:` glob | **standard / rubric** — *preloaded as reference* | **Intent** (1 line) · **Applies-to** (the surface it governs) · **Owns-vs-defers** (rules it owns vs a sibling/linter). The body stays the ruleset — that *is* its Method |
| has `user-invocable: true` + `argument-hint` + `allowed-tools` | **procedural skill** — *dispatched by intent* | **Intent** · **Scope** · numbered **Method** · **Boundaries** · **Guardrails**; Inputs/Outputs where it composes |

### agent — Inputs → Output

An agent is *called as a function*: its `description` is a capability + when-to-use (with `tools` / `model` / `skills` in frontmatter), its **Inputs** read as a near-signature ("the caller provides: …"), and its **Output** is a defined return shape the caller parses. It leans on **Inputs → Output**. Declare Inputs explicitly rather than burying them in Scope — the caller is coding against them. `design-xray` and `code-review` model this: each opens with `## Inputs` (the target
+ the rubrics it preloads) and ends with a fixed `## Output` shape.

Every name in an agent's `skills:` list must resolve to a skill in the repo or in this package: `remark-lint-agent-preloads`, run by `bin/skills-lint.config.mjs` in every repo's `lint:md`, fails the build on one that doesn't, because Claude Code skips an unresolvable preload with only a debug-log warning.

**An agent preloads a skill by name in `skills:`**, never by a path to its `SKILL.md`. A subagent resolves a path from the directory it was launched in, not from the agent file, so a path that works from one checkout fails silently from another, while an unresolvable `skills:` name fails the preload lint above.

### An agent that persists a report

An agent that returns a rendered report ([`design-xray`](../agents/design-xray.md), [`docs-xray`](../agents/docs-xray.md)) writes it and names it; the caller publishes it. The agent states only which sections it writes and what `<target>` is, and follows this contract:

1. After the last section, without waiting to be asked, write the sections verbatim to `<work-dir>/<target>.md` with a quoted heredoc (`<<'EOF'`), so backticks and `$` survive.
2. Render `<target>.html` beside it:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/bin/render-report.mjs" <work-dir>/<target>.md --no-open
   ```

   If the renderer isn't found, keep the `.md` and say HTML was skipped.
3. Report both paths as the final lines, plainly, so the caller can act on them without re-deriving anything.

`<work-dir>` is the working directory the caller gave, else a scratchpad or temp directory: **never a tracked tree**, so no gitignore line is needed and nothing is left behind in the repo. **Never publish the artifact, hand-roll the HTML, or open a browser**: the agent has no artifact tool, and the caller publishes the `.html` it names.

`render-report.mjs` converts the markdown in node and ships **no mermaid runtime**, because the artifact host renders every `pre.mermaid` block itself and a second runtime races it into black boxes. A page that builds its body at load time has no diagram blocks in it when the host looks.

### standard / rubric — the inverted interface

A rubric (`code-style`, `python-style`, `typescript`, `frontend-design`) is not invoked to produce an artefact; it is **preloaded as a rubric** by a consumer (an agent's `skills:` list, or an editor loading it before writing code). Its interface is therefore *inverted* — declare it with three short lines above the ruleset body:

- **Intent** — one distinct verb ("govern the design rules every language shares").
- **Applies-to** — the surface it governs (`**/*.py`; `.ts` / `.tsx`). Often already encoded as the `paths:` frontmatter.
- **Owns-vs-defers** — the rules this rubric owns vs those a sibling or linter owns. This is the rubric's analogue of Outputs-with-ownership: it stops two rubrics (or a rubric and a linter) from double-flagging the same thing. E.g. `code-style` owns the rules every language shares; `typescript` owns TypeScript data/type design and crawlable navigation; `eslint` owns the mechanical rules; a prose reviewer owns anchor *phrasing*.

The body remains the ruleset itself — that is the rubric's Method; don't add a second procedural Method on top of it.

### procedural skill — Intent + Method + Boundaries

A skill is *dispatched by intent* — its `description` is a router (trigger phrases
+ when-NOT + sibling redirect). It leans on **Intent + Scope**, a numbered **Method**, and explicit **Boundaries**. Push heavy reference off the spine.

## Composition — Outputs-with-ownership

**Declaring Outputs-with-ownership makes a write-collision self-evident:** two units that both write the same field/artefact each list it, so you assign one owner. The same move works across all three profiles — a procedural skill's Outputs, an agent's Output shape, a rubric's Owns-vs-defers.

The composition graph is the point. Some `tooling`-native seams:

- **`design-pass` ↔ `design-xray`** — `design-xray` maps a package's structure read-only and stops; `design-pass` chains that map into a review and an approved refactor. Each states the seam in its Boundaries so neither drifts into the other's lane.
- **`design-pass` → `design-xray` → `code-review`** — the `design-pass` skill orchestrates two agents: `design-xray` returns a structural map + a ranked refactor-target handoff, which `code-review` then judges file-by-file. The handoff table *is* the interface between them.
- **`code-style` / `python-style` / `typescript` vs `eslint` / `ruff`** — the rubrics own the design-judgment half; the linters own the mechanical half. `code-review`'s "Ignore — owned elsewhere" section names that seam so it never re-flags a lint rule.

**Reference material lives in interface docs, not always-loaded context.** When a unit's Inputs/Outputs reference a schema, a data layout, or an ID table, point at a canonical interface doc (like this one) loaded just-in-time — don't inline the heavy reference onto the unit's spine, and don't duplicate it into always-on context.

## Naming a place outside the unit

**A unit names a place by its role, never by a machine path.** A unit is read on more than one machine and outlives any directory layout, so an absolute path (`~/dev/…`, `/home/…`) in its prose is a fact about one machine that goes stale the day a directory moves.

- **Inside the same repo:** a relative markdown link, which moves with the repo and is checked by `lint:md`.
- **Under the session's root:** the path relative to that root, named by role: "the workspace's `scratch/`", or "`<repo>/docs/` from the workspace root".
- **Anywhere else** (another repo, another workspace, a credential the unit reads): an environment variable the workspace's or the user's `settings.json` sets, named in the unit, with what to do when it is unset. A move then edits one settings file, not every unit that names the place.

An example of where a person might put something, such as where a setup step suggests saving a credential, is not a dependency and may stay. Code follows the same rule from its own location ([`code-style`](../skills/code-style/SKILL.md#find-files-from-the-programs-own-location)), and [`skill-review`](../agents/skill-review.md) item 11 checks units against it.

## A rubric binds per adopter

**A rubric holds rules; each adopter's instance of them is in that adopter's binding doc.** A rubric is applied to many sites and products, so a fact true of one of them (a product name, a page, a vendor, a price, a settled decision) goes stale there and misleads every other. The rubric names the binding by role and says what it must record; the adopter's repo holds it. [`page-design`](../skills/page-design/SKILL.md) defers its tokens to a per-site binding this way, and [`skill-review`](../agents/skill-review.md) item 12 checks units against it.

## Enforcement

The **mechanical** half of this schema is linted, not just trusted: `bin/skills-lint.config.mjs` runs stock remark (`remark-frontmatter` + `remark-validate-links` + `remark-lint-frontmatter-schema`) to verify every skill/agent's frontmatter parses and carries `name` + `description`, and that every cross-link and `#anchor` resolves. `npm run check` runs it as `lint:md`, over the paths that script names in [`package.json`](../package.json), so a rename or hand-edit that breaks a link — the kind Claude Code's loader silently swallows — fails the build.

The **judgment** half stays human-reviewed — a linter can't check it:

- **profile fit** — is each unit shaped to the right profile (the decision table routes it, but a human confirms the load-bearing sections are actually there)?
- **Intent distinctness** — does each unit have one distinct verb, or do two units overlap?
- **Outputs-ownership** — does exactly one unit own each field/artefact/rule?
- **sibling seams** — does every Boundaries line point at a real sibling?
- **places by role** — does a unit name a place outside itself by a machine path ([Naming a place outside the unit](#naming-a-place-outside-the-unit))?
- **adopter facts** — does a rubric hold one adopter's instance of a rule ([A rubric binds per adopter](#a-rubric-binds-per-adopter))?
- **principle named** — does a unit that carries out a principle name it and link where it is written, does that source still say what the unit claims, and in a public repo can a public reader open the link?
