---
name: inline-brief
description: "Build self-contained, interactive HTML briefs, linear reading reports, and visual option pickers (KPI strips, trend charts, flow diagrams, swimlanes, steppers, topic sections, full-width figures, filterable selection cards, blind A/B boards). Compiles theme-native inline pages for T3 Code's html_render by default, or --standalone pages with Dark/Light themes for Claude Code, Codex, Cursor, and any browser. Use for architectures, metric audits, test/handoff reports, comparisons, OR visual shortlists. Do not use for simple one-paragraph answers. Unofficial community skill, not affiliated with T3 Tools Inc."
---

# Inline Brief

Turn complex systems, diagnostics, comparisons and multi-option user confirmations into compact interactive visuals. Write one short semantic `.src.html` using `<ib-*>` tags; a zero-dependency compiler expands it into one self-contained HTML file and statically enforces the offline/sandbox contract:

- **In T3 Code** (default): compiles a theme-native inline page for `html_preview` and `html_render` (zero outer chrome, follows T3's live CSS variables).
- **In Claude Code, Codex, Cursor, or any browser** (`--standalone`): compiles the same `.src.html` into a centered standalone HTML page with automatic `prefers-color-scheme` Light/Dark themes and a 1-click theme toggle. Add `--webmcp` with `--standalone` to register `<ib-picker>` read/write tools (`get_picker_state`, `propose_decision`, `set_picker_filter`) on W3C `document.modelContext` with a Human Priority Lock (zero external scripts, no demo UI).

> Unofficial community skill built for T3 Code's `html_render` and standalone browser briefs. Not affiliated with or endorsed by T3 Tools Inc.

## Core workflow

1. **Gather real evidence first.** Run read-only commands (`git log`, file stats, config reads, symbol lookups) before drawing. Never invent metrics, timings or code paths; state the sampling scope and its limits.
2. **Author a compact `.src.html`** with the `<ib-*>` components in `references/components.md`, choosing the pattern from `references/visual-grammar.md`. Keep custom CSS minimal and bound to theme variables (`references/t3-contract.md`).
3. **Compile and lint** (Node >= 20, no install step):
   ```bash
   # T3 Code inline mode (default — for html_preview / html_render)
   node <skill-dir>/scripts/compile.mjs <source.src.html> <output.html>

   # Standalone browser mode (Claude Code / Codex / Cursor / open directly in a browser)
   node <skill-dir>/scripts/compile.mjs <source.src.html> <output.html> --standalone
   # Optional initial theme override: --theme auto (default) | dark | light
   # Optional W3C WebMCP picker tool registration (requires --standalone): --webmcp
   ```
   Fix every `ERROR` before previewing. Use `--check` to lint without writing. Never bypass the static contract checks.
4. **Preview and deliver:**
   - **When `html_preview` / `html_render` are available (T3 Code):** run three-state QA with `html_preview` — desktop dark (`appearance: "dark"`, `width: 728`), desktop light (`appearance: "light"`, `width: 728`), and mobile (`appearance: "dark"`, `width: 390`). Read the returned PNGs, require empty `consoleMessages`, no clipped/overlapping text, and clean contrast, then call `html_render` with the compiled `output.html` path and desktop `contentHeight`.
   - **Outside T3 Code (Claude Code, Codex, Cursor, CLI):** compile with `--standalone` and return the clickable file path to `<output.html>` so the user can open it directly in any browser (offline, with built-in Dark/Light toggle).
5. **Keep the text reply complementary.** Do not repeat numbers or labels already in the visual; use the text for the verdict, reasoning boundaries and file or command citations.

## Design rules

- **Diagram first, prose second.** Lead with the answer (a `<ib-kpis>` strip or the mechanism diagram), not a banner. Fold raw logs and secondary checklists into `<ib-details>` at the bottom.
- **Linear reading reports vs. interactive boards.** For test reports, handoffs, postmortems, and step-by-step guides meant to be read top-to-bottom, use a single-column document flow with `<ib-section>` + full-width `<ib-figure>` (local screenshots or `<ib-preview>`) + inline parameters, tables, and SQL/commands right next to the step they verify. **Anti-patterns:** do not force pure-reading reports into `<ib-picker>` (whose approval buttons, note inputs, and 2-column thumbnail grid crush wide screenshots and turn prose into an approval console) or `<ib-stepper>` (which hides steps); do not split one topic across scattered blocks; do not fold step-adjacent SQL or verification commands away into bottom `<ib-details>`.
- **Show mechanisms, not label boxes.** Every `<ib-edge>` carries an action verb. For two-sided comparisons use sequential `<ib-lanes>` with `gate` (decision) and `break` (failure or gap) steps instead of two prose columns.
- **Use `<ib-trend>` for change over time**, with `mark` on the events that explain the curve (release, migration, incident).
- **Interactive when motion or selection clarifies.** Add `<ib-stepper>` plus `focus` keys for multi-step flows, state transitions and feedback loops. Whenever the user needs to pick, shortlist, or confirm directions, visual styles, assets, or multi-option trade-offs, use `<ib-picker>` (`mode="triage"` / `multi` / `single`) with real local image thumbnails (`src="imgs/..."`, auto-inlined as `data:` URIs at compile time) or inline `<ib-preview>` SVGs so the user can filter, click cards directly on screen, and copy their structured selection back to the thread instead of typing `1/2/3/4`. When the user must approve every slide, page or asset one by one (a deck, a screen set, a batch of generated images), use `mode="review"`: per-card `Approve / Revise / Drop`, multi-line comments, one overall comment, and a Markdown review sheet on copy. When you iterate a skill or prompt and need the human to compare outputs of several approaches without knowing which is which, use `mode="arena"`: blind A/B pairs per task, keyboard verdicts, reason tags, and a copied sheet with per-approach win rates plus a raw-votes JSON block (agents cannot vote).
- **Strict sandbox & self-contained hygiene.** While the T3 host allows remote URLs, this skill strictly forbids external URLs (`http(s)://` / `//`), `<iframe>`/`<object>`/`<embed>`, and script network calls (`fetch(`, `XMLHttpRequest`, `import(`) so briefs stay offline/proxy-safe (`data:`, `#id`, and `<ib-option>` / `<ib-figure>` local raster images inside the source directory are allowed and inlined at compile time). No `vh`/`dvh` units or `height: 100%` on `html`/`body`/` :root`, no outer page shell, and theme variables only (`--card`, `--border`, `--foreground`, `--chart-1..6`, `--success`, `--warning`, `--destructive`, `--info`). See `references/t3-contract.md` for host facts vs. skill policy.
- **Every figure earns a caption** that states its claim.

## Files

- `scripts/compile.mjs` - compiler and static linter (CLI `inline-brief`).
- `kit/base.css`, `kit/standalone.css`, `kit/runtime/`, `kit/webmcp.js` - inlined into compiled pages (`standalone.css` only with `--standalone`; `webmcp.js` only with `--standalone --webmcp`).
- `references/` - component DSL, visual grammar, `html_render` contract.
- `references/lessons.md` - traps that already broke pages, the compiler or packaging; read before adding a component or gate.
- `examples/` (repository root) - compiled demo pages (architecture flow, repo audit, visual direction picker, blind arena) with sources.
