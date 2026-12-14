# `<ib-*>` component DSL reference

Author a `.src.html` file whose content is wrapped in `<ib-page title="..." lang="en">` and compose it from the tags below. `scripts/compile.mjs` compiles every tag into one self-contained HTML file with inline theme-native CSS and a small runtime. Plain HTML between components (paragraphs, `<span class="ib-ref" data-focus="key">`) passes through. Attribute values may contain `>` when quoted. An unknown or misplaced `<ib-*>` tag is an error.

Shared rules: `tone` is one of `neutral` (default), `info`, `ok`, `warn`, `danger`. `focus` is a comma-separated list of keys; hovering or clicking an element lights every element that shares a key, and `<ib-stepper>` stages drive the same highlight.

## 1. `<ib-kpis>` - telemetry strip

```html
<ib-kpis>
  <ib-kpi label="Bundle deps" value="0" sub="Pure Node ESM" tone="ok" focus="lint"></ib-kpi>
  <ib-kpi label="Thread width" value="728px" sub="Stacks at 360px" tone="info"></ib-kpi>
</ib-kpis>
```

Two to four columns on desktop, two on mobile.

## 2. `<ib-bars>` - zero-baseline comparison bars

```html
<ib-bars title="Footprint" note="Measured per page" unit="lines" max="400" caption="The DSL is ~5x shorter.">
  <ib-bar label="Raw HTML + SVG" value="380" tone="danger"></ib-bar>
  <ib-bar label="inline-brief source" value="85" tone="ok"></ib-bar>
</ib-bars>
```

`value` must be a non-negative number. Omit `max` to scale to the largest bar; a `max` below the largest bar is an error. `caption` is optional but recommended.

## 3. `<ib-trend>` - line and area trend chart

```html
<ib-trend title="Merged PRs per week" note="12 weeks" unit="PRs" max="40" caption="Throughput stepped up after v1.0.">
  <ib-point label="Aug 04" value="6" />
  <ib-point label="Sep 01" value="14" mark="v1.0 release" tone="info" />
  <ib-point label="Oct 20" value="31" />
</ib-trend>
```

- `caption` is required; the compiler rejects a trend without it.
- Needs at least 2 `<ib-point>`. Points are evenly spaced categories in source order; `label` is required.
- `value` must be a non-negative number; the y axis starts at 0. `max` is optional (default: a "nice" ceiling above the largest value); a `max` below the largest value is an error.
- `mark` (optional) draws a dashed vertical milestone line with the text on top; `tone` colors the mark and its point. Two marks that would overlap raise a warning.
- Values are labelled when there are <= 8 points; with more points only marked points, the peak and the last point are labelled. Every point has a hover tooltip. `unit` appears as a pill in the header.
- Colors use `var(--chart-1)`, `var(--border)`, `var(--muted-foreground)` and the semantic tone variables.

## 4. `<ib-flow>` - auto-routed mechanism and loop diagram

Places nodes on a 1-indexed `(col, row)` grid and routes labeled SVG edges, so you never calculate pixel coordinates.

```html
<ib-flow title="Pipeline" note="Hover nodes" caption="Every page is linted before preview.">
  <ib-node id="src" col="1" row="1" sub=".src.html" focus="src">Author</ib-node>
  <ib-node id="lint" col="2" row="1" sub="compile.mjs" tone="info" focus="lint">Compile</ib-node>
  <ib-node id="qa" col="3" row="1" sub="3 states" tone="warn" focus="qa">Preview</ib-node>
  <ib-edge from="src" to="lint" label="validates" tone="info" focus="lint"></ib-edge>
  <ib-edge from="lint" to="qa" label="emits" tone="info" focus="qa"></ib-edge>
  <ib-edge from="qa" to="src" label="fix layout" tone="warn" dashed curve="bottom" focus="qa"></ib-edge>
</ib-flow>
```

- `caption` is required. Node `id` is required and unique; `col`/`row` are positive integers (use 1-4 columns for 728px).
- `<ib-edge>`: `from`/`to` must match node ids; `label` (an action verb) is required. `curve` is `auto` (default), `top` or `bottom` (back edges and loops; avoid two curves on the same side that share an endpoint). `dashed` draws a dashed line.
- Labels on edges between horizontally adjacent nodes must be short; the compiler warns when they exceed the gap.
- Below 560px the flow diagram keeps a 540px minimum width and scrolls horizontally inside its card to stay legible; keep labels short so desktop and mobile stay crisp.

## 5. `<ib-lanes>` - sequential swimlane comparison

```html
<ib-lanes title="Workflow" note="Execution order" caption="Static linting catches violations before preview.">
  <ib-lane name="Ad-hoc HTML" tone="danger">
    <ib-step kind="action" note="~380 lines">Hand-code CSS and SVG</ib-step>
    <ib-step kind="break" note="vh loop">Theme clash or iframe error</ib-step>
  </ib-lane>
  <ib-lane name="inline-brief" tone="ok">
    <ib-step kind="action" note="~80 lines" focus="src">Write semantic DSL</ib-step>
    <ib-step kind="gate" note="3 screenshots" focus="qa">Confirm dark, light, mobile</ib-step>
  </ib-lane>
</ib-lanes>
```

`kind` is `action` (default), `gate` (decision or review checkpoint) or `break` (failure or gap). Up to three lanes side by side; stacks on mobile.

## 6. `<ib-stepper>` - interactive walkthrough

```html
<ib-stepper title="Walk the pipeline" note="Click a step or Play">
  <ib-stage title="Author" focus="src">The agent writes nodes and data, not CSS boilerplate.</ib-stage>
  <ib-stage title="Gate" focus="lint">The compiler blocks vh units and hardcoded colors.</ib-stage>
</ib-stepper>
```

Prev, Next, Play and All controls. Selecting a stage highlights every element whose `focus` matches the stage's keys and dims the rest.

## 7. `<ib-picker>` - interactive visual option picker & confirmation board

Lets the user filter candidates by category, mark choices directly on screen, and copy a structured selection summary back into the chat thread (instead of typing option numbers manually).

```html
<ib-picker title="Shortlist 1–2 directions" note="Click cards, then copy summary" mode="triage" cols="2">
  <ib-option id="01" title="Low-Poly 3D" group="Game Art" badge="CC0" tone="ok" sub="3-head stylized base" src="assets/opt-lowpoly.png" fit="cover" focus="opt1">
    <ul>
      <li><b>Strength:</b> Fast palette swaps.</li>
      <li><b>Trade-off:</b> Needs custom modular hair/robe slots.</li>
    </ul>
  </ib-option>
  <ib-option id="02" title="Editorial Bento" group="Interface" badge="Recommended" tone="info" sub="KPI strip + one main visual" focus="opt2">
    <ib-preview>
      <svg viewBox="0 0 320 200" width="320" height="200">...</svg>
    </ib-preview>
    <p>Scans in 5 seconds and stacks cleanly on 390px mobile.</p>
  </ib-option>
</ib-picker>
```

- Needs at least 2 `<ib-option>` children. Every `<ib-option>` requires a unique `id` (within the picker) and a `title`.
- `mode` is `triage` (default: `★ Shortlist` / `✕ Skip`), `multi` (`✓ Select`), `single` (`◉ Choose`), `review` (`✓ Approve` / `✎ Revise` / `✕ Drop`, see below), or `arena` (blind pairwise comparison, see below). UI labels localize automatically when `<ib-page lang="zh...">` is set. `copy-label` overrides the Copy button text.
- `cols` is `2` (default, collapses to 1 column at `<= 560px`) or `3`.
- `group` (optional): when at least 2 distinct groups exist, the compiler auto-renders a category filter pill bar (`All (N)` + one pill per group).
- Visual thumbnail (optional — omit both `src` and `<ib-preview>` for clean text/decision cards):
  - `src`: either a `data:image/...` URI or a **relative local raster image path** inside the `.src.html` directory (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `<= 2 MiB` per image; total inlined images warn above `1.5 MiB` raw and fail above `6 MiB` raw — resize/convert thumbnails to WebP `<= 640px` wide; no `..`, no absolute paths, no symlink escapes). `compile.mjs` inlines local files as `data:image/...;base64,...` so the output stays strictly offline. External `http(s)://` URLs are rejected by Gate 3. `fit` is `cover` (default), `contain`, or `pixel` (`image-rendering: pixelated; object-fit: contain`).
  - `<ib-preview>...</ib-preview>`: inline theme-native `<svg viewBox="...">` or compact HTML preview. Cannot be combined with `src` on the same `<ib-option>`.
- Built-in **zoom & A/B compare** + **per-card notes** + **sandbox copy fallback**:
  - Cards with media render a `⤢` zoom/compare button (clicking an `<ib-preview>` SVG also opens it; bare `<img>` clicks remain compatible with T3's native image lightbox). Inside the `<dialog>` compare view, users step `←` / `→` across visible candidates and mark or annotate directly.
  - Each card includes a short single-line note input (a multi-line comment in `review` mode); notes are appended inside parentheses in the copied summary (and standalone notes on unmarked cards appear under `Notes:` / `备注：`).
  - If the sandboxed iframe blocks clipboard writes, clicking Copy reveals and auto-selects a read-only plain-text `<textarea>` for instant `⌘C` / `Ctrl+C`.
- `badge` + `tone` (`neutral`, `info`, `ok`, `warn`, `danger`) adds a status pill (e.g. license, risk, recommendation). `focus` links the card to other charts/flows on the page.

### Choosing a mode

| Mode | Use when | Card controls | Copied text |
| --- | --- | --- | --- |
| `triage` | shortlist a few directions out of many | `★ Shortlist` / `✕ Skip`, one-line note | one line: `Shortlist: … \| Skip: …` |
| `multi` | pick any number of items | `✓ Select`, one-line note | one line: `Selected: …` |
| `single` | pick exactly one | `◉ Choose`, one-line note | one line: `Selected: …` |
| `review` | approve every slide, page or asset one by one and hand the decisions back to an agent | `✓ Approve` / `✎ Revise` / `✕ Drop`, multi-line comment, plus one overall comment | a Markdown review sheet |
| `arena` | iterate a skill or prompt: several approaches answer the same tasks and the human compares outputs without knowing which approach made which | one pair at a time labelled only `A` / `B`; `A wins` / `Tie` / `Both bad` / `B wins` / `Skip`, reason tags, one comment | a Markdown results sheet ending in a raw-votes JSON block |

### `mode="review"` - batch approval

```html
<ib-picker title="Deck review (12 slides)" note="Zoom to page through, mark each slide, then copy" mode="review" cols="2">
  <ib-option id="S01" title="Slide 01 Cover" src="slides/slide-01.webp" fit="contain"></ib-option>
  <ib-option id="S02" title="Slide 02 Architecture Proposal" src="slides/slide-02.webp" fit="contain"></ib-option>
</ib-picker>
```

- Each card gets three state buttons (`--success` / `--warning` / `--destructive`); clicking the active one again clears it. The card and the zoom dialog share one 2-row `<textarea>` comment that keeps line breaks.
- An overall comment box sits above the bar. The bar shows counts only (`Approve 3 · Revise 2 · Drop 1 · Pending 6`); Copy works as soon as any card is marked or any comment, card or overall, is written.
- Copy produces Markdown in a fixed order, skipping empty groups: picker title, `## Overall`, `## Revise (n)`, `## Drop (n)`, `## Approve (n)`, `## Notes only (n)`. Each item is `- <id> <title>`; every comment line is quoted with `>` so it can never forge a heading or an item. Chinese pages use `总体意见 / 需改 / 删掉 / 通过 / 仅备注`.
- With `--standalone --webmcp`, `propose_decision` accepts `approve`, `revise`, `drop` or `clear` and the Human Priority Lock protects every card the human marked or commented on. `get_picker_state` also returns `overallNote` and the Markdown sheet as `summary`; the overall comment is human-only and agents cannot write it.

### `mode="arena"` - blind pairwise comparison

```html
<ib-picker mode="arena" title="Infographic style blind test" tags="Better layout|Richer illustration|Text and data clearer|Less clutter|Stronger style|Wrong numbers or typos|Overlapping or clipped labels|Low contrast">
  <ib-option id="t03-a" task="03 Liver chip" group="Approach A" title="Liver chip, approach A" src="imgs/t03-a.webp" fit="contain"></ib-option>
  <ib-option id="t03-b" task="03 Liver chip" group="Approach B" title="Liver chip, approach B" src="imgs/t03-b.webp" fit="contain"></ib-option>
  <ib-option id="t03-c" task="03 Liver chip" group="Approach C" title="Liver chip, approach C" src="imgs/t03-c.webp" fit="contain"></ib-option>
  <!-- more tasks, each with one candidate per approach -->
</ib-picker>
```

- Attributes. `task` (required): candidates of one task are paired with each other. `group` (required): the approach that produced the candidate; never shown while voting. `id`, `title`, `src` / `<ib-preview>` and `fit` work as in other modes, but `src` or `<ib-preview>` is required (nothing to compare otherwise). `title` stays required by the shared option rules and is never shown or copied. `fit` defaults to `contain` here (not `cover`), so tall pictures are never cropped differently from their rivals; `cover` and `pixel` still work when set. Picker `tags` is `a|b|c` (optional; omitted gives 8 built-in reasons: layout, illustration, text and data clarity, clutter, style, wrong numbers or typos, overlapping or clipped labels, low contrast; they localize with `<ib-page lang>`), `hide-task` drops the task name above the pair, `copy-label` renames Copy. `badge`, `sub`, option body text, `focus` and `cols` are ignored (a warning is printed for the first three).
- Pairing. Every task contributes all C(k,2) pairs of its different groups. Pair order and left/right sides are shuffled each time the page opens. Only the labels `A` and `B` are shown: no id, title, group, badge or filter bar, in the visible text, `alt`, `title` and `aria-*` alike. Clicking a picture (or its `⤢ Zoom` button) opens the zoom dialog, which shows only `A` / `B` and steps between the two. A host that also lightboxes bare images may show its own viewer on a bitmap click; the `⤢ Zoom` button avoids that.
- Verdicts and keys. `A wins` `1`, `Tie` `T`, `Both bad` `B`, `B wins` `2`, `Skip` `S`, plus `Undo` `U` (reopens the previous pair with its tags and comment). A verdict moves to the next pair and clears tags and comment. Keys are page-wide, so a page may hold only one arena; they are ignored while typing in a field, with Ctrl/Cmd/Alt held, on key repeat and while the zoom dialog is open. The reason tags (multi-select pills) and a two-line comment belong to the pair being judged. Progress reads `Compared 12 / 40` (skips are counted as handled and shown as `(skipped n)`). Copy works at any moment after the first verdict, but copying reveals the approach names of every judged pair, so before the last pair the first click only warns (`Not finished: click again to reveal`) and a second click within 1.6 s copies. Undo drops the tags and comment typed for the pair currently on screen.
- Copied Markdown, in this order. (1) Per approach `Wins / Losses / Ties / Both bad / Win rate`, best first. Win rate = (wins + 0.5 x ties) / (wins + losses + ties + both bad): a tie is half a win, both-bad stays in the denominator and credits nobody, skips are excluded. (2) Per approach the ticked tags with counts: `When it won` (tags of pairs it won) and `When it lost` (tags of pairs it lost, both-bad included for both sides); tags ticked on a tie belong to no side and appear only in the raw votes. (3) Every pair with a comment, now revealing task, approach names and ids, with the comment quoted line by line with `>`. (4) A final ```` ```json ```` block with the raw votes, one line each: `task`, `left` / `right` (`id`, `group`), `verdict` (`left`, `right`, `tie`, `both_bad`, `skip`), `winner` (group or `null`), `tags`, `comment`. Backticks inside it are written as `\u0060`, so a comment can never close the fence. Agents save that block as `votes.json`.
- State lives in memory only (no `localStorage`): Copy before closing the page. If the sandbox blocks the clipboard, the usual selected plain-text box appears and is hidden again by the next verdict.
- `--standalone --webmcp`: `get_picker_state` returns `progress` (`done`, `total`, `skipped`), `finished`, `current` (the pair being judged, with groups; agents only read), per-approach `groups` stats and the Markdown as `summary`. `propose_decision` always fails with `error: "arena_blind_only"` and `set_picker_filter` with `no_filter`: only the human votes.
- Static checks (each reports a line number): every option has `task`, `group` and an image or preview; every task has at least 2 different groups; a group appears once per task; `tags`, when written, is not empty after splitting on `|`; at most one arena per page. Put approach names in `group` only: never in `title`, `alt` or the image itself, and never let the pictures carry a visible watermark or label that identifies the approach.

## 8. `<ib-figure>` - full-width reading figure

Pure-reading, full-width image or inline SVG diagram (no approval buttons, no note inputs, no card-crop overlay). Renders a bare `<img>` inside a full-width card so screenshots remain legible across desktop and mobile and stay compatible with T3's native image lightbox.

```html
<ib-figure title="Checkout smoke pass" sub="Chromium 1440×900 · dark" src="imgs/checkout-pass.png" fit="contain" caption="All 3 payment assertions rendered with zero console errors." focus="checkout" />
```

Or with an inline `<ib-preview>` SVG sketch instead of `src`:

```html
<ib-figure title="Partition layout" caption="Hot keys route to shard 0..3." focus="shards">
  <ib-preview>
    <svg viewBox="0 0 640 180"><rect width="640" height="180" fill="var(--secondary)" stroke="var(--border)" /></svg>
  </ib-preview>
</ib-figure>
```

- **Media (choose exactly one):** provide either `src` (relative local `.png/.jpg/.jpeg/.webp/.gif` inside the `.src.html` directory or `data:image/...`, sharing the same security checks and `1.5 MiB` warn / `6 MiB` error page budget with `<ib-option>`) OR a single inner `<ib-preview>...</ib-preview>`. Missing both or providing both is a compiler error.
- `title`, `sub`, `caption` (bottom takeaway line), `alt` (defaults to `title` if omitted), and `focus` are optional.
- `fit`: `contain` (default — preserves full aspect ratio at full width without cropping), `cover` (caps height and crops excess), or `pixel` (`image-rendering: pixelated`).

## 9. `<ib-section>` - topic section container

Clean, restrained vertical section for long-form linear reading reports (test reports, handoffs, postmortems, guides). Uses a crisp heading, optional badge, and hairline divider rather than heavy nested card borders.

```html
<ib-section id="db-check" title="2. Database migration verification" sub="Staging Postgres 16" badge="PASS" tone="ok" focus="db">
  <p>Applied migration <code>20261214_add_idx</code>; verify the row count before cutover:</p>
  <pre><code>SELECT count(*) FROM orders WHERE migrated_at IS NOT NULL;</code></pre>
  <div class="ib-table-wrap">
    <table>
      <thead><tr><th>Table</th><th>Rows</th><th>Duration</th></tr></thead>
      <tbody><tr><td>orders</td><td>1,420,880</td><td>1.8 s</td></tr></tbody>
    </table>
  </div>
  <ib-figure title="Explain analyze plan" src="imgs/explain-plan.png" caption="Index-only scan replaced sequential scan." />
</ib-section>
```

- `title` is required; `id` (duplicate ids emit a warning), `sub`, `badge`, `tone` (`neutral` default, `info`, `ok`, `warn`, `danger`), and `focus` are optional. Avoid setting `focus` on both an `<ib-section>` and a child with a different key, since dimming the section dims its descendants.
- Supports plain HTML (`<p>`, `<ul>`, `<ol>`, `<pre><code>`, `<table>` / `.ib-table-wrap`) as well as nested `<ib-*>` components (`<ib-figure>`, `<ib-flow>`, `<ib-lanes>`, `<ib-details>`, `<ib-grid>`, etc.), compiled recursively.
- Wrap tables in `<div class="ib-table-wrap">` for full-width alignment and horizontal scroll on narrow screens; `<pre><code>` blocks and direct `<table>` children also scroll inside their own box so 390px mobile views never overflow horizontally.

## 10. `<ib-grid>` - two-column wrapper

`<ib-grid>` (or `cols="2"`) places its children in two columns on desktop and stacks them on mobile. Any other `cols` value renders a plain vertical stack.

## 11. `<ib-details>` - folded reference block

```html
<ib-details summary="Commands and scope">
  <pre><code>git log --since="12 weeks ago" --merges</code></pre>
</ib-details>
```

Escape literal `<` as `&lt;` inside the body.

## 12. Page-specific CSS

An optional `<style>` block inside `<ib-page>` is appended to the base kit. It must use `var(--*)` tokens only (no hex, `rgb(`, `hsl(`), no `vh` units and no external URLs.
