# inline-brief-skill

**Turn evidence into interactive HTML briefs & visual option pickers — theme-native inside T3 Code (`html_render`), or `--standalone` with built-in Dark/Light themes for Claude Code, Codex, Cursor, and any browser.** Write ~60 lines of semantic `<ib-*>` tags, get one zero-dependency, offline-safe HTML page with KPI strips, trend charts, auto-routed flow diagrams, swimlanes, a step-through player, and interactive visual option pickers (`<ib-picker>`), already linted against sandbox and offline contract rules.

> Unofficial community skill for T3 Code's `html_render` and standalone browser briefs. Not affiliated with or endorsed by T3 Tools Inc.

[中文说明](README.zh-CN.md) · [**Live WebMCP Demo (5s)**](https://jieyuexing.github.io/inline-brief-skill/webmcp-demo.html) · [Skill](skills/inline-brief/SKILL.md) · [Component reference](skills/inline-brief/references/components.md) · [`html_render` contract](skills/inline-brief/references/t3-contract.md)

![A cursor works an <ib-picker> board inside a T3 Code thread: filters by group, shortlists one card and skips another, opens the zoom dialog and pages to the next option, types a short note, then copies the summary and gets the selected plain-text fallback](docs/images/picker-demo.webp)

<sub>Recorded from the compiled [`visual-direction-picker.html`](examples/visual-direction-picker.html) in headless Chromium with T3's own theme variables and a sandboxed clipboard; every click is a real mouse event (`scripts/record-demos.py`).</sub>

## Give this to your agent

Paste this into a T3 Code thread (or any agent session with shell access):

```text
Install the inline-brief skill from https://github.com/jieyuexing/inline-brief-skill:
clone it, copy skills/inline-brief into this project's skill directory
(.claude/skills/ for Claude Code, .agents/skills/ for Codex and Antigravity),
read skills/inline-brief/SKILL.md, then use it to explain <your topic> with an
interactive HTML brief (default mode for T3 Code html_render, or --standalone
to open directly in a browser).
```

## Why

Raw HTML and SVG written by an LLM for an inline preview tends to fail in the same ways: `100vh` resize loops, hardcoded colors that clash with the theme, web fonts or CDN scripts that never load behind a proxy, hand-calculated SVG coordinates that overlap. `inline-brief` moves all of that into a compiler:

- **Semantic DSL.** The agent writes nodes, edges, points and bars with real data. Styles, SVG routing and interaction code are generated.
- **Static contract gates.** Six classes of `html_render` violations fail the build with a line number (see [below](#static-gates)).
- **Two targets, one source.** Default mode emits theme-native HTML using T3 CSS variables (`--card`, `--border`, `--chart-1`, `--info`, ...), so it follows T3 Dark, Light and custom themes live. Add `--standalone` (with optional `--theme auto|dark|light`) to emit a centered browser page with automatic `prefers-color-scheme` Dark/Light palettes and a 1-click theme toggle for Claude Code, Codex, Cursor, or offline sharing.
- **Zero dependencies.** One Node >= 20 ES module, no install step, no network access, zero external URLs or embeds in the output (`data:` and `#id` allowed).

![inline-brief-skill: 55-line semantic DSL compiled into an interactive, theme-native T3 Code visual](docs/images/hero-pipeline.png)

## Examples

![A cursor steps through <ib-stepper> with Next and Play while the flow nodes, back edges and swimlane steps light up in sync, hovers the Postgres node to cross-highlight its lane step, then the T3 theme switches from Dark to Light and the page follows](docs/images/stepper-flow-demo.webp)

<sub>[`cache-read-path.html`](examples/cache-read-path.html): the stepper drives the flow and the swimlanes, hovering a node highlights the same key in every figure, and a theme switch only swaps the host's CSS variables.</sub>

![Same compiled brief across Dark 728px, Light 728px, and Mobile 390px using T3 CSS variables](docs/images/themes-qa.png)

| Page | Components | Source |
| --- | --- | --- |
| [`visual-direction-picker.html`](examples/visual-direction-picker.html) | Interactive `<ib-picker>` triage board (local PNG inlining + theme-native SVG wireframes, category filter pills, ★ Shortlist / ✕ Skip, 1-click copy summary) + linked effort bars | [`.src.html`](examples/visual-direction-picker.src.html) |
| [`arena-blind-comparison.html`](examples/arena-blind-comparison.html) | `<ib-picker mode="arena">` blind pairwise board: 2 tasks x 3 approaches drawn as illustrative inline SVGs, shuffled pairs labelled only A / B, shortcuts `1` `2` `T` `B` `S` `U`, reason tags, comment, win-rate sheet + raw JSON votes | [`.src.html`](examples/arena-blind-comparison.src.html) |
| [`cache-read-path.html`](examples/cache-read-path.html) | KPIs, flow with back edges, stepper linked to the flow, Cold vs. Warm swimlanes, latency bars | [`.src.html`](examples/cache-read-path.src.html) |
| [`repo-health-audit.html`](examples/repo-health-audit.html) | KPIs, trend chart with milestone marks, causal-loop flow, module-size bars, folded method | [`.src.html`](examples/repo-health-audit.src.html) |

All figures and artwork in the examples are original illustrative sample data.

## Install

```bash
npx skills add jieyuexing/inline-brief-skill
```

That uses the [`npx skills`](https://github.com/vercel-labs/skills) CLI, which installs `skills/inline-brief/` for Claude Code, Codex, Cursor, Gemini CLI, OpenCode and other agents. Start a new agent session afterwards. Nothing else is needed: the compiler has no dependencies (Node >= 20).

<details>
<summary>Claude Code plugin</summary>

```
/plugin marketplace add jieyuexing/inline-brief-skill
/plugin install inline-brief-skill@inline-brief-skill
```

</details>

<details>
<summary>Copy the skill by hand</summary>

Copy `skills/inline-brief/` into the skill directory your agent reads, or clone and symlink it. Under T3 Code each provider reads its own location:

| Agent (running in T3 Code) | Project scope | User scope |
| --- | --- | --- |
| Claude Code | `.claude/skills/inline-brief/` | `~/.claude/skills/inline-brief/` |
| Codex | `.agents/skills/inline-brief/` | `~/.codex/skills/inline-brief/` (some Codex versions read `~/.agents/skills/`) |
| Antigravity | `.agents/skills/inline-brief/` (legacy `.agent/skills/`) | `~/.gemini/antigravity/skills/inline-brief/` (the CLI also reads `~/.gemini/config/skills/`) |

```bash
git clone https://github.com/jieyuexing/inline-brief-skill.git
mkdir -p .claude/skills && cp -R inline-brief-skill/skills/inline-brief .claude/skills/   # Claude Code
mkdir -p .agents/skills && cp -R inline-brief-skill/skills/inline-brief .agents/skills/   # Codex / Antigravity
```

</details>

The repository also ships an [Agent Plugins 1.0](https://agent-plugins.org) `plugin.json`. Skill paths vary by agent version; check your agent's documentation if the skill is not discovered.

## DSL at a glance

![7 semantic <ib-*> primitives and 6 static build-time sandbox gates](docs/images/components-gates.png)

```html
<ib-page title="Cache read path" lang="en">
  <ib-kpis>
    <ib-kpi label="p99 latency" value="38 ms" sub="cold reads" tone="warn"></ib-kpi>
  </ib-kpis>

  <ib-trend title="Merged PRs per week" unit="PRs" caption="Throughput stepped up after v1.0.">
    <ib-point label="Aug 04" value="6" />
    <ib-point label="Sep 01" value="14" mark="v1.0 release" tone="info" />
    <ib-point label="Oct 20" value="31" />
  </ib-trend>

  <ib-flow title="Read path" caption="Postgres is reached only after both tiers miss.">
    <ib-node id="l1" col="1" row="1" sub="in-process">L1 cache</ib-node>
    <ib-node id="db" col="2" row="1" tone="warn">Postgres</ib-node>
    <ib-edge from="l1" to="db" label="miss" tone="warn"></ib-edge>
  </ib-flow>
</ib-page>
```

| Tag | Purpose |
| --- | --- |
| `<ib-kpis>` / `<ib-kpi>` | telemetry strip, 2-4 cards |
| `<ib-trend>` / `<ib-point>` | line and area trend chart, axes, value labels, `mark` milestone lines |
| `<ib-bars>` / `<ib-bar>` | zero-baseline comparison bars with units |
| `<ib-flow>` / `<ib-node>` / `<ib-edge>` | grid-placed, auto-routed diagram with labeled and back edges |
| `<ib-lanes>` / `<ib-lane>` / `<ib-step>` | sequential swimlanes with `action`, `gate`, `break` steps |
| `<ib-stepper>` / `<ib-stage>` | step-through player that highlights elements by `focus` key |
| `<ib-picker>` / `<ib-option>` / `<ib-preview>` | interactive visual confirmation & batch-review board (`triage` / `multi` / `single` / `review`: 3-state Approve/Revise/Drop, multi-line per-card notes, optional overall note, structured Markdown export; `arena`: blind A/B pair comparison with keyboard shortcuts, reason tags, win rates and a raw-votes JSON block), auto group filters, zoom & A/B compare dialog, budgeted local image inlining, copyable summary with plain-text fallback |
| `<ib-figure>` | full-width pure-reading figure (local raster image inlining or `<ib-preview>` SVG, no approval buttons/inputs, lightbox-compatible) |
| `<ib-section>` | clean vertical topic section for linear reading reports (`title`, optional `id`/`sub`/`badge`/`tone`, nested `<ib-*>` + auto-scrolling tables/code) |
| `<ib-grid>`, `<ib-details>` | two-column wrapper, folded reference block |

Full attribute reference: [`components.md`](skills/inline-brief/references/components.md).

## Static gates

`compile.mjs` exits non-zero and prints `ERROR line N: ...` for:

1. `vh` / `dvh` / `svh` / `lvh` units in CSS (`<style>` and `style=`)
2. `height: 100%` on `html`, `body`, or `:root` selectors
3. external URLs (`http(s)://` or `//`) in URL attributes (`src`, `href`, `srcset`, `poster`, `data`, `action`, `formaction`, `xlink:href`, quoted or unquoted), CSS `@import` / `url()` (`<style>` and `style=`), `<iframe>`/`<object>`/`<embed>`, or `<script>` (`fetch(`, `XMLHttpRequest`, `import(`, external URL strings); `data:` URIs and `#id` anchors are allowed (enforced as self-contained skill policy; the T3 host itself permits remote URLs)
4. hardcoded colors (`#hex`, `rgb()`, `hsl()`, `oklch()`, named colors) in CSS declarations (`<style>`, `style=`) or SVG `fill`/`stroke`/`stop-color`
5. a raw `<svg>` without `viewBox`
6. invalid DSL structure or figure data: unknown/misplaced `<ib-*>` tags, content outside `<ib-page>`, empty/non-numeric values, `max` below peak, unknown `tone`/`kind`/`curve`, flow cell collisions or column overflow, empty `<ib-lane>`, dangling edges, duplicate node ids, missing `caption` on a flow or trend, fewer than two trend points

It also warns about edge labels wider than their gap, overlapping trend marks, and dangling `focus` keys.

## Use and verify locally

```bash
# compile for T3 Code html_render (writes examples/cache-read-path.html by default)
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html

# compile a standalone browser page (auto Dark/Light + built-in theme toggle)
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html cache-standalone.html --standalone
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html cache-dark.html --standalone --theme dark

# register <ib-picker> tools on W3C document.modelContext (with Human Priority Lock; no demo UI or external scripts)
node skills/inline-brief/scripts/compile.mjs docs/webmcp-demo.src.html picker-webmcp.html --standalone --webmcp

# build the 5-second public interactive demo (adds demo-only shim + Agent Console to docs/webmcp-demo.html)
npm run build:webmcp-demo

# lint only, no output file
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html --check

# tests (Node >= 20, no install)
node --test test/*.test.mjs

# optional browser checks (Python Playwright + Chromium; Pillow for the clips)
python3 scripts/smoke-browser.py                 # T3-framed 728 dark/light and 390 dark
python3 scripts/smoke-browser.py --standalone --examples /path/to/standalone-dir
python3 scripts/smoke-webmcp.py                  # pure --webmcp host test + docs/webmcp-demo.html E2E
python3 scripts/record-demos.py                  # re-records docs/images/*-demo.webp
```

In T3 Code the agent then runs `html_preview` three times (dark 728px, light 728px, dark 390px), checks that `consoleMessages` is empty, and calls `html_render` with the compiled file. See [`SKILL.md`](skills/inline-brief/SKILL.md).

## License

[MIT](LICENSE)
