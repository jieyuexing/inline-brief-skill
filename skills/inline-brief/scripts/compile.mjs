#!/usr/bin/env node
/**
 * inline-brief compiler & static T3 html_render contract linter.
 * Zero external dependencies (Node >= 20 ESM).
 *
 * Usage:
 *   node scripts/compile.mjs <input.src.html> [output.html] [--check]
 */
import { readFileSync, writeFileSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const KIT_DIR = resolve(__dirname, "../kit");
const RUNTIME_DIR = resolve(KIT_DIR, "runtime");
const RUNTIME_FILES = [
  "behaviors.js",
  "focus.js",
  "stepper.js",
  "picker-format.js",
  "picker-dialog.js",
  "picker.js",
  "picker-arena-format.js",
  "picker-arena.js",
  "theme.js",
];

export function assembleRuntime(options) {
  const files = options
    ? [
        ...(options.hasStepper || options.hasPicker || options.hasArena ? ["behaviors.js"] : []),
        "focus.js",
        ...(options.hasStepper ? ["stepper.js"] : []),
        ...(options.hasPicker || options.hasArena ? ["picker-format.js"] : []),
        ...(options.hasPicker ? ["picker-dialog.js", "picker.js"] : []),
        ...(options.hasArena ? ["picker-arena-format.js", "picker-arena.js"] : []),
        ...(options.standalone ? ["theme.js"] : []),
      ]
    : RUNTIME_FILES;
  const parts = files.map((file) => readFileSync(resolve(RUNTIME_DIR, file), "utf8").trim());
  return `(() => {\n${parts.join("\n\n")}\n})();\n`;
}

// Single version source for every install path (copied skill directories ship without package.json).
export const VERSION = "0.7.0";
const VALID_THEMES = new Set(["auto", "dark", "light"]);

const TONE_STROKE = {
  neutral: "var(--border)",
  info: "var(--info)",
  ok: "var(--success)",
  warn: "var(--warning)",
  danger: "var(--destructive)",
};

const TONE_TEXT = {
  neutral: "var(--foreground)",
  info: "var(--info)",
  ok: "var(--success)",
  warn: "var(--warning)",
  danger: "var(--destructive)",
};

const TONE_EDGE = {
  neutral: "var(--muted-foreground)",
  info: "var(--info)",
  ok: "var(--success)",
  warn: "var(--warning)",
  danger: "var(--destructive)",
};

const VALID_TONES = new Set(["neutral", "info", "ok", "warn", "danger"]);
const VALID_KINDS = new Set(["action", "gate", "break"]);
const VALID_CURVES = new Set(["auto", "top", "bottom"]);
const VALID_PICK_MODES = new Set(["triage", "multi", "single", "review", "arena"]);
const VALID_PICK_FITS = new Set(["cover", "contain", "pixel"]);
const VALID_PICK_COLS = new Set(["2", "3"]);
const LOCAL_IMAGE_MIMES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const MAX_LOCAL_IMAGE_BYTES = 2 * 1024 * 1024;
const WARN_TOTAL_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024);
const MAX_TOTAL_IMAGE_BYTES = 6 * 1024 * 1024;

// Standard CSS Color 4 named colors (excluding allowed keywords like transparent / currentColor).
const NAMED_COLORS = new Set([
  "aliceblue", "antiquewhite", "aqua", "aquamarine", "azure", "beige", "bisque", "black", "blanchedalmond",
  "blue", "blueviolet", "brown", "burlywood", "cadetblue", "chartreuse", "chocolate", "coral", "cornflowerblue",
  "cornsilk", "crimson", "cyan", "darkblue", "darkcyan", "darkgoldenrod", "darkgray", "darkgreen", "darkgrey",
  "darkkhaki", "darkmagenta", "darkolivegreen", "darkorange", "darkorchid", "darkred", "darksalmon",
  "darkseagreen", "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise", "darkviolet", "deeppink",
  "deepskyblue", "dimgray", "dimgrey", "dodgerblue", "firebrick", "floralwhite", "forestgreen", "fuchsia",
  "gainsboro", "ghostwhite", "gold", "goldenrod", "gray", "green", "greenyellow", "grey", "honeydew", "hotpink",
  "indianred", "indigo", "ivory", "khaki", "lavender", "lavenderblush", "lawngreen", "lemonchiffon",
  "lightblue", "lightcoral", "lightcyan", "lightgoldenrodyellow", "lightgray", "lightgreen", "lightgrey",
  "lightpink", "lightsalmon", "lightseagreen", "lightskyblue", "lightslategray", "lightslategrey",
  "lightsteelblue", "lightyellow", "lime", "limegreen", "linen", "magenta", "maroon", "mediumaquamarine",
  "mediumblue", "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue", "mediumspringgreen",
  "mediumturquoise", "mediumvioletred", "midnightblue", "mintcream", "mistyrose", "moccasin", "navajowhite",
  "navy", "oldlace", "olive", "olivedrab", "orange", "orangered", "orchid", "palegoldenrod", "palegreen",
  "paleturquoise", "palevioletred", "papayawhip", "peachpuff", "peru", "pink", "plum", "powderblue", "purple",
  "rebeccapurple", "red", "rosybrown", "royalblue", "saddlebrown", "salmon", "sandybrown", "seagreen",
  "seashell", "sienna", "silver", "skyblue", "slateblue", "slategray", "slategrey", "snow", "springgreen",
  "steelblue", "tan", "teal", "thistle", "tomato", "turquoise", "violet", "wheat", "white", "whitesmoke",
  "yellow", "yellowgreen",
]);

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BASIC_REFS = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };

// Single pass so "&amp;lt;" decodes to the literal text "&lt;", not "<".
function unescBasic(s) {
  return String(s ?? "").replace(/&(?:amp|lt|gt|quot);/g, (ref) => BASIC_REFS[ref]);
}

function maskKeepNewlines(s) {
  return s.replace(/[^\n]/g, " ");
}

function stripHtmlComments(s) {
  return s.replace(/<!--[\s\S]*?-->/g, maskKeepNewlines);
}

// Quoted attribute values may hold raw "<" and ">" (HTML allows it), but the block and tag
// scanners below are regex based and would read "<style>" or "</ib-kpis>" inside a value as
// markup. Encode them as &lt; / &gt; up front: parseAttrs decodes them again, browsers treat
// both spellings the same, and no newline moves, so reported line numbers stay exact.
// Comments and raw <script>/<style> bodies are copied unchanged.
function encodeBracketsInAttrValues(s) {
  let out = "";
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("<!--", i)) {
      const close = s.indexOf("-->", i + 4);
      const end = close < 0 ? s.length : close + 3;
      out += s.slice(i, end);
      i = end;
      continue;
    }
    const open = /^<([a-zA-Z][\w:-]*)/.exec(s.slice(i, i + 64));
    if (!open) {
      out += s[i++];
      continue;
    }
    let j = i + open[0].length;
    let quote = null;
    out += open[0];
    while (j < s.length) {
      const c = s[j++];
      if (quote) {
        if (c === quote) quote = null;
        out += c === "<" ? "&lt;" : c === ">" ? "&gt;" : c;
        continue;
      }
      out += c;
      if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
    }
    i = j;
    const name = open[1].toLowerCase();
    if (name === "script" || name === "style") {
      const close = s.toLowerCase().indexOf(`</${name}`, i);
      const end = close < 0 ? s.length : close;
      out += s.slice(i, end);
      i = end;
    }
  }
  return out;
}

function lineAt(source, index) {
  return source.slice(0, Math.max(0, index)).split("\n").length;
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = unescBasic(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

// Attribute text up to the tag's closing ">", allowing ">" inside quoted values.
const ATTR_SRC = `((?:[^>"']|"[^"]*"|'[^']*')*?)`;

function parseChildTags(body, tagName, sourceOffset, fullSource) {
  const results = [];
  const re = new RegExp(`<${tagName}\\b${ATTR_SRC}(?:\\/>|>([\\s\\S]*?)<\\/${tagName}>)`, "g");
  let m;
  while ((m = re.exec(body)) !== null) {
    const rawInner = m[2] ?? "";
    const leadWs = rawInner.length - rawInner.trimStart().length;
    const innerOffset =
      m[2] !== undefined
        ? sourceOffset + m.index + 1 + tagName.length + (m[1] || "").length + 1 + leadWs
        : sourceOffset + m.index;
    results.push({
      attrs: parseAttrs(m[1] || ""),
      inner: rawInner.trim(),
      innerOffset,
      line: lineAt(fullSource, sourceOffset + m.index),
    });
  }
  return results;
}

function parseNonNegativeNumber(raw) {
  if (raw === undefined || raw === null) return { valid: false, num: 0 };
  const s = String(raw).trim();
  if (!s || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return { valid: false, num: 0 };
  const num = Number(s);
  if (!Number.isFinite(num) || num < 0) return { valid: false, num: 0 };
  return { valid: true, num };
}

function parsePositiveNumber(raw) {
  if (raw === undefined || raw === null) return { valid: false, num: 0 };
  const s = String(raw).trim();
  if (!s || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return { valid: false, num: 0 };
  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) return { valid: false, num: 0 };
  return { valid: true, num };
}

function validateTone(rawTone, line, tagName, ctx) {
  if (rawTone === undefined) return "neutral";
  if (!VALID_TONES.has(rawTone)) {
    ctx.errors.push(`line ${line} <${tagName}>: unknown tone="${rawTone}" (expected neutral, info, ok, warn, danger)`);
    return "neutral";
  }
  return rawTone;
}

function parseFocusKeys(val) {
  return String(val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function focusAttr(val) {
  if (!val) return "";
  return ` data-focus="${escHtml(val)}"`;
}

function approxLabelWidth(text) {
  let w = 0;
  for (const ch of String(text || "")) {
    w += ch.charCodeAt(0) > 127 ? 10.5 : 6.2;
  }
  return w;
}

function renderKpis(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const items = parseChildTags(body, "ib-kpi", bodyOffset, src);
  if (!items.length) {
    ctx.errors.push(`line ${lineAt(src, offset)} <ib-kpis>: must contain at least one <ib-kpi>`);
    return "";
  }
  const cols = Math.min(4, Math.max(2, items.length));
  const cards = items
    .map((it) => {
      const tone = validateTone(it.attrs.tone, it.line, "ib-kpi", ctx);
      const valCls = tone !== "neutral" ? ` ib-tone-${escHtml(tone)}` : "";
      const sub = it.attrs.sub ? `<div class="ib-kpi-sub">${escHtml(it.attrs.sub)}</div>` : "";
      return `<div class="ib-kpi"${focusAttr(it.attrs.focus)}>
        <div class="ib-kpi-label">${escHtml(it.attrs.label || "")}</div>
        <div class="ib-kpi-val${valCls}">${escHtml(it.attrs.value || "")}</div>
        ${sub}
      </div>`;
    })
    .join("\n");
  return `<div class="ib-kpis" style="--ib-kpi-cols:${cols}">${cards}</div>`;
}

function renderBars(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const barLine = lineAt(src, offset);
  const items = parseChildTags(body, "ib-bar", bodyOffset, src);
  if (!items.length) {
    ctx.errors.push(`line ${barLine} <ib-bars>: must contain at least one <ib-bar>`);
    return "";
  }
  const unit = attrs.unit || "";
  const parsed = items.map((it) => {
    const { valid, num } = parseNonNegativeNumber(it.attrs.value);
    if (!valid) {
      ctx.errors.push(`line ${it.line} <ib-bar>: value="${it.attrs.value ?? ""}" must be a non-negative number`);
    }
    const tone = validateTone(it.attrs.tone, it.line, "ib-bar", ctx);
    return { ...it, num, tone };
  });
  const peak = Math.max(...parsed.map((p) => p.num), 0);
  let denom = Math.max(peak, 1);
  if (attrs.max !== undefined) {
    const { valid, num } = parsePositiveNumber(attrs.max);
    if (!valid) {
      ctx.errors.push(`line ${barLine} <ib-bars>: max="${attrs.max}" must be > 0`);
    } else if (num < peak) {
      ctx.errors.push(`line ${barLine} <ib-bars>: max="${attrs.max}" is below the largest value ${peak}`);
      denom = Math.max(peak, 1);
    } else {
      denom = num;
    }
  }
  ctx.stats.figures += 1;

  const rows = parsed
    .map((p) => {
      const pct = Math.min(100, Math.max(0, (p.num / denom) * 100));
      const valText = unit ? `${p.num} ${unit}` : String(p.num);
      return `<div class="ib-bar-row"${focusAttr(p.attrs.focus)}>
        <div class="ib-bar-lbl" title="${escHtml(p.attrs.label || "")}">${escHtml(p.attrs.label || "")}</div>
        <div class="ib-bar-track"><div class="ib-bar-fill ib-fill-${escHtml(p.tone)}" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="ib-bar-num">${escHtml(valText)}</div>
      </div>`;
    })
    .join("\n");

  const cap = attrs.caption ? `<div class="ib-caption">${escHtml(attrs.caption)}</div>` : "";
  return `<div class="ib-card">
    <div class="ib-head">
      <div class="ib-title">${escHtml(attrs.title || "")}</div>
      ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
    </div>
    <div class="ib-bars">${rows}</div>
    ${cap}
  </div>`;
}

function renderFlow(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const flowLine = lineAt(src, offset);
  if (!attrs.caption) {
    ctx.errors.push(`line ${flowLine} <ib-flow>: missing required caption attribute (state the figure's claim)`);
  }
  const nodes = parseChildTags(body, "ib-node", bodyOffset, src);
  const edges = parseChildTags(body, "ib-edge", bodyOffset, src);
  if (!nodes.length) {
    ctx.errors.push(`line ${flowLine} <ib-flow>: must contain at least one <ib-node>`);
    return "";
  }
  ctx.stats.figures += 1;

  const nodeMap = new Map();
  const cellMap = new Map();
  let maxCol = 1;
  let maxRow = 1;
  for (const n of nodes) {
    const id = n.attrs.id;
    const col = Number(n.attrs.col || 1);
    const row = Number(n.attrs.row || 1);
    const tone = validateTone(n.attrs.tone, n.line, "ib-node", ctx);
    if (!id) {
      ctx.errors.push(`line ${n.line} <ib-node>: missing id attribute`);
      continue;
    }
    if (nodeMap.has(id)) {
      ctx.errors.push(`line ${n.line} <ib-node id="${id}">: duplicate node id`);
      continue;
    }
    if (!Number.isInteger(col) || col < 1 || !Number.isInteger(row) || row < 1) {
      ctx.errors.push(`line ${n.line} <ib-node id="${id}">: col/row must be positive integers`);
      continue;
    }
    const cellKey = `${col},${row}`;
    if (cellMap.has(cellKey)) {
      ctx.errors.push(`line ${n.line} <ib-node id="${id}">: cell (${col}, ${row}) collides with <ib-node id="${cellMap.get(cellKey)}">`);
    } else {
      cellMap.set(cellKey, id);
    }
    const label = unescBasic(n.inner);
    if (approxLabelWidth(label) > 138) {
      ctx.warnings.push(`line ${n.line} <ib-node id="${id}">: label "${label}" may crowd on 728px; consider shortening`);
    }
    maxCol = Math.max(maxCol, col);
    maxRow = Math.max(maxRow, row);
    nodeMap.set(id, { ...n, id, col, row, label, tone });
  }

  for (const e of edges) {
    if (!nodeMap.has(e.attrs.from)) {
      ctx.errors.push(`line ${e.line} <ib-edge>: unknown from="${e.attrs.from ?? ""}"`);
    }
    if (!nodeMap.has(e.attrs.to)) {
      ctx.errors.push(`line ${e.line} <ib-edge>: unknown to="${e.attrs.to ?? ""}"`);
    }
    if (!(e.attrs.label ?? "").trim()) {
      ctx.errors.push(`line ${e.line} <ib-edge>: missing label attribute (every edge carries an action verb)`);
    }
    validateTone(e.attrs.tone, e.line, "ib-edge", ctx);
    if (e.attrs.curve !== undefined && !VALID_CURVES.has(e.attrs.curve)) {
      ctx.errors.push(`line ${e.line} <ib-edge>: unknown curve="${e.attrs.curve}" (expected auto, top, bottom)`);
    }
    if (e.attrs.label && approxLabelWidth(e.attrs.label) > 125) {
      ctx.warnings.push(`line ${e.line} <ib-edge>: label "${e.attrs.label}" may overlap adjacent nodes`);
    }
  }

  const hasTopCurve = edges.some((e) => e.attrs.curve === "top");
  const hasBottomCurve = edges.some((e) => e.attrs.curve === "bottom");

  const svgW = 680;
  const padX = 12;
  const padTop = hasTopCurve ? 46 : 14;
  const padBottom = hasBottomCurve ? 50 : 14;
  const gapX = maxCol >= 4 ? 58 : 64;
  const gapY = 48;
  const nodeH = 56;
  const rawNodeW = Math.floor((svgW - padX * 2 - gapX * (maxCol - 1)) / maxCol);
  if (rawNodeW <= 0) {
    ctx.errors.push(`line ${flowLine} <ib-flow>: too many columns (${maxCol}) for 680px diagram (node width ${rawNodeW}px <= 0)`);
  }
  const nodeW = Math.max(1, rawNodeW);
  const svgH = padTop + maxRow * nodeH + (maxRow - 1) * gapY + padBottom;

  for (const n of nodeMap.values()) {
    n.x = padX + (n.col - 1) * (nodeW + gapX);
    n.y = padTop + (n.row - 1) * (nodeH + gapY);
    n.cx = n.x + nodeW / 2;
    n.cy = n.y + nodeH / 2;
  }

  const markerId = (tone) => `ib-arr-${ctx.stats.figures}-${tone}`;
  const defs = Object.entries(TONE_EDGE)
    .map(
      ([tone, color]) =>
        `<marker id="${markerId(tone)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="${color}" /></marker>`
    )
    .join("");

  const edgePathSvgs = [];
  const edgeLabelSvgs = [];

  for (const e of edges) {
    if (!nodeMap.has(e.attrs.from) || !nodeMap.has(e.attrs.to)) continue;
    const a = nodeMap.get(e.attrs.from);
    const b = nodeMap.get(e.attrs.to);
    const tone = TONE_EDGE[e.attrs.tone] ? e.attrs.tone : "neutral";
    const stroke = TONE_EDGE[tone];
    const dash = "dashed" in e.attrs ? ` stroke-dasharray="5,3"` : "";
    const curve = e.attrs.curve || "auto";

    let d = "";
    let lx = (a.cx + b.cx) / 2;
    let ly = (a.cy + b.cy) / 2;
    let isAdjHorizontal = false;

    if (curve === "bottom") {
      const yBot = Math.max(a.y, b.y) + nodeH;
      const laneY = yBot + 30;
      d = `M ${a.cx} ${yBot} L ${a.cx} ${laneY} L ${b.cx} ${laneY} L ${b.cx} ${b.y + nodeH + 3}`;
      lx = (a.cx + b.cx) / 2;
      ly = laneY;
    } else if (curve === "top") {
      const yTop = Math.min(a.y, b.y);
      const laneY = yTop - 28;
      d = `M ${a.cx} ${a.y} L ${a.cx} ${laneY} L ${b.cx} ${laneY} L ${b.cx} ${b.y - 3}`;
      lx = (a.cx + b.cx) / 2;
      ly = laneY;
    } else if (a.row === b.row && Math.abs(b.col - a.col) === 1) {
      isAdjHorizontal = true;
      const right = b.col > a.col;
      const x1 = right ? a.x + nodeW : a.x;
      const x2 = right ? b.x - 3 : b.x + nodeW + 3;
      d = `M ${x1} ${a.cy} L ${x2} ${b.cy}`;
      lx = (x1 + x2) / 2;
      ly = a.cy - 14;
    } else if (a.col === b.col) {
      const down = b.row > a.row;
      const y1 = down ? a.y + nodeH : a.y;
      const y2 = down ? b.y - 3 : b.y + nodeH + 3;
      d = `M ${a.cx} ${y1} L ${b.cx} ${y2}`;
      lx = a.cx;
      ly = (y1 + y2) / 2;
    } else {
      const x1 = a.cx;
      const y1 = b.row > a.row ? a.y + nodeH : a.y;
      const x2 = b.cx;
      const y2 = b.row > a.row ? b.y - 3 : b.y + nodeH + 3;
      const midY = (y1 + y2) / 2;
      d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
      lx = (x1 + x2) / 2;
      ly = midY;
    }

    edgePathSvgs.push(
      `<g class="ib-edge"${focusAttr(e.attrs.focus)}><path class="ib-edge-path" d="${d}" fill="none" stroke="${stroke}" stroke-width="1.5"${dash} marker-end="url(#${markerId(tone)})" /></g>`
    );

    if (e.attrs.label) {
      const pillW = Math.max(40, Math.ceil(approxLabelWidth(e.attrs.label) * 0.92 + 10));
      const pillH = 16;
      if (isAdjHorizontal && pillW > gapX - 2) {
        ctx.warnings.push(`line ${e.line} <ib-edge>: label "${e.attrs.label}" (${pillW}px) exceeds horizontal gap (${gapX}px); shorten label`);
      }
      edgeLabelSvgs.push(
        `<g class="ib-edge"${focusAttr(e.attrs.focus)}>
          <rect x="${(lx - pillW / 2).toFixed(1)}" y="${(ly - pillH / 2).toFixed(1)}" width="${pillW}" height="${pillH}" rx="8" fill="var(--card)" stroke="var(--border)" stroke-width="0.9" />
          <text x="${lx.toFixed(1)}" y="${(ly + 3.2).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="${stroke}">${escHtml(e.attrs.label)}</text>
        </g>`
      );
    }
  }

  const nodeSvgs = Array.from(nodeMap.values())
    .map((n) => {
      const tone = n.tone;
      const stroke = TONE_STROKE[tone];
      const titleColor = TONE_TEXT[tone];
      const fill = tone === "ok" ? "var(--accent-surface, var(--secondary))" : "var(--secondary)";
      const hasSub = Boolean(n.attrs.sub);
      const titleY = hasSub ? n.y + 23 : n.y + 32;
      const subSvg = hasSub
        ? `<text x="${n.cx.toFixed(1)}" y="${(n.y + 40).toFixed(1)}" text-anchor="middle" font-size="9" fill="var(--muted-foreground)">${escHtml(n.attrs.sub)}</text>`
        : "";
      return `<g class="ib-node"${focusAttr(n.attrs.focus)}>
        <rect class="ib-node-box" x="${n.x}" y="${n.y}" width="${nodeW}" height="${nodeH}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1.4" />
        <text x="${n.cx.toFixed(1)}" y="${titleY.toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${titleColor}">${escHtml(n.label)}</text>
        ${subSvg}
      </g>`;
    })
    .join("\n");

  return `<div class="ib-card">
    <div class="ib-head">
      <div class="ib-title">${escHtml(attrs.title || "")}</div>
      ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
    </div>
    <div class="ib-flow-wrap">
      <svg class="ib-flow-svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" preserveAspectRatio="xMidYMid meet">
        <defs>${defs}</defs>
        ${edgePathSvgs.join("\n")}
        ${nodeSvgs}
        ${edgeLabelSvgs.join("\n")}
      </svg>
    </div>
    <div class="ib-caption">${escHtml(attrs.caption || "")}</div>
  </div>`;
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * p;
}

function fmtNum(n) {
  const [int, frac] = String(Number(n.toFixed(2))).split(".");
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac ? `.${frac}` : "");
}

function anchorFor(x, w, svgW) {
  if (x - w / 2 < 4) return "start";
  if (x + w / 2 > svgW - 4) return "end";
  return "middle";
}

function renderTrend(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const line = lineAt(src, offset);
  if (!attrs.caption) {
    ctx.errors.push(`line ${line} <ib-trend>: missing required caption attribute (state the figure's claim)`);
  }
  const items = parseChildTags(body, "ib-point", bodyOffset, src);
  if (items.length < 2) {
    ctx.errors.push(`line ${line} <ib-trend>: needs at least 2 <ib-point> (found ${items.length})`);
    return "";
  }
  ctx.stats.figures += 1;

  const pts = items.map((it) => {
    const { valid, num } = parseNonNegativeNumber(it.attrs.value);
    if (!valid) {
      ctx.errors.push(`line ${it.line} <ib-point>: value="${it.attrs.value ?? ""}" must be a non-negative number`);
    }
    if (!it.attrs.label) {
      ctx.errors.push(`line ${it.line} <ib-point>: missing label attribute`);
    }
    const tone = validateTone(it.attrs.tone, it.line, "ib-point", ctx);
    return { ...it, num, tone, label: it.attrs.label || "", mark: it.attrs.mark || "" };
  });

  const peak = Math.max(...pts.map((p) => p.num));
  let top;
  let step;
  if (attrs.max !== undefined && attrs.max !== "") {
    const { valid, num } = parsePositiveNumber(attrs.max);
    if (!valid) {
      ctx.errors.push(`line ${line} <ib-trend>: max="${attrs.max}" must be > 0`);
      top = 4;
    } else if (num < peak) {
      ctx.errors.push(`line ${line} <ib-trend>: max="${attrs.max}" is below the largest value ${peak}`);
      top = peak;
    } else {
      top = num;
    }
    step = top / 4;
  } else if (peak > 0) {
    step = niceStep(peak / 4);
    top = step * Math.ceil(peak / step);
  } else {
    step = 1;
    top = 4;
  }
  const tickCount = Math.max(1, Math.round(top / step));

  const svgW = 560;
  const padL = 46;
  const padR = 18;
  const padT = 34;
  const padB = 32;
  const plotW = svgW - padL - padR;
  const plotH = 168;
  const svgH = padT + plotH + padB;
  const baseY = padT + plotH;
  const n = pts.length;
  const xAt = (i) => padL + (plotW * i) / (n - 1);
  const yAt = (v) => baseY - (Math.min(v, top) / top) * plotH;

  const grid = [];
  for (let t = 0; t <= tickCount; t++) {
    const v = (top * t) / tickCount;
    const y = yAt(v);
    const dash = t === 0 ? "" : ` stroke-dasharray="2,4"`;
    grid.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1"${dash} />`);
    grid.push(`<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="11" font-family="var(--font-mono, monospace)" fill="var(--muted-foreground)">${fmtNum(v)}</text>`);
  }

  const maxLabelW = Math.max(...pts.map((p) => approxLabelWidth(p.label)));
  const fit = Math.max(1, Math.floor(plotW / (maxLabelW + 20)));
  const every = Math.max(1, Math.ceil(n / fit));
  const shown = [];
  for (let i = 0; i < n; i++) if (i % every === 0) shown.push(i);
  if (!shown.includes(n - 1) && (n - 1 - shown[shown.length - 1]) * (plotW / (n - 1)) >= maxLabelW + 24) {
    shown.push(n - 1);
  }
  const xLabels = shown
    .map((i) => {
      const w = approxLabelWidth(pts[i].label);
      return `<text x="${xAt(i).toFixed(1)}" y="${baseY + 18}" text-anchor="${anchorFor(xAt(i), w, svgW)}" font-size="11" fill="var(--muted-foreground)">${escHtml(pts[i].label)}</text>`;
    })
    .join("");

  const coords = pts.map((p, i) => ({ x: xAt(i), y: yAt(p.num) }));
  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${coords[n - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;

  const peakIdx = pts.findIndex((p) => p.num === peak);
  const labelAll = n <= 8;
  const markSvgs = [];
  let prevMark = null;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!p.mark) continue;
    const color = p.tone !== "neutral" ? TONE_EDGE[p.tone] : "var(--muted-foreground)";
    const w = approxLabelWidth(p.mark) * 1.04;
    const x = coords[i].x;
    if (prevMark && x - prevMark.x < (prevMark.w + w) / 2 + 6) {
      ctx.warnings.push(`line ${p.line} <ib-point>: mark "${p.mark}" may overlap the previous mark; shorten or move it`);
    }
    prevMark = { x, w };
    markSvgs.push(
      `<g class="ib-pt"${focusAttr(p.attrs.focus)}>
        <line x1="${x.toFixed(1)}" y1="18" x2="${x.toFixed(1)}" y2="${baseY}" stroke="${color}" stroke-width="1.2" stroke-dasharray="4,3" />
        <text x="${x.toFixed(1)}" y="12" text-anchor="${anchorFor(x, w, svgW)}" font-size="10.5" font-weight="700" fill="${color}">${escHtml(p.mark)}</text>
      </g>`
    );
  }

  const unit = attrs.unit || "";
  const pointSvgs = pts
    .map((p, i) => {
      const { x, y } = coords[i];
      const toned = p.tone !== "neutral";
      const stroke = toned ? TONE_EDGE[p.tone] : "var(--chart-1)";
      const showValue = labelAll || Boolean(p.mark) || i === n - 1 || i === peakIdx;
      const vText = fmtNum(p.num);
      const valueSvg = showValue
        ? `<text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="${anchorFor(x, approxLabelWidth(vText), svgW)}" font-size="11" font-weight="600" font-family="var(--font-mono, monospace)" fill="var(--foreground)" stroke="var(--card)" stroke-width="3" paint-order="stroke">${vText}</text>`
        : "";
      const tip = `${p.label}: ${vText}${unit ? ` ${unit}` : ""}${p.mark ? ` (${p.mark})` : ""}`;
      return `<g class="ib-pt"${focusAttr(p.attrs.focus)}>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${toned ? stroke : "var(--card)"}" stroke="${stroke}" stroke-width="1.8"><title>${escHtml(tip)}</title></circle>
        ${valueSvg}
      </g>`;
    })
    .join("\n");

  const label = `${attrs.title || "Trend"}: ${attrs.caption || ""}`;
  return `<div class="ib-card">
    <div class="ib-head">
      <div class="ib-title">${escHtml(attrs.title || "")}</div>
      <div class="ib-head-meta">${attrs.note ? `<span class="ib-note">${escHtml(attrs.note)}</span>` : ""}${unit ? `<span class="ib-unit">${escHtml(unit)}</span>` : ""}</div>
    </div>
    <div class="ib-chart-wrap">
      <svg class="ib-chart-svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escHtml(label)}">
        ${grid.join("\n")}
        ${xLabels}
        ${markSvgs.join("\n")}
        <path d="${areaPath}" fill="var(--chart-1)" fill-opacity="0.13" stroke="none" />
        <path d="${linePath}" fill="none" stroke="var(--chart-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        ${pointSvgs}
      </svg>
    </div>
    <div class="ib-caption">${escHtml(attrs.caption || "")}</div>
  </div>`;
}

function renderLanes(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const lanes = parseChildTags(body, "ib-lane", bodyOffset, src);
  if (!lanes.length) {
    ctx.errors.push(`line ${lineAt(src, offset)} <ib-lanes>: must contain at least one <ib-lane>`);
    return "";
  }
  ctx.stats.figures += 1;
  const cols = Math.min(3, Math.max(1, lanes.length));
  const laneHtml = lanes
    .map((lane) => {
      const tone = validateTone(lane.attrs.tone, lane.line, "ib-lane", ctx);
      const headCls = tone !== "neutral" ? ` ib-tone-${escHtml(tone)}` : "";
      const steps = parseChildTags(lane.inner, "ib-step", lane.innerOffset, src);
      if (!steps.length) {
        ctx.errors.push(`line ${lane.line} <ib-lane name="${lane.attrs.name || ""}">: must contain at least one <ib-step>`);
      }
      const stepsHtml = steps
        .map((st, idx) => {
          let kind = st.attrs.kind;
          if (kind === undefined) {
            kind = "action";
          } else if (!VALID_KINDS.has(kind)) {
            ctx.errors.push(`line ${st.line} <ib-step>: unknown kind="${kind}" (expected action, gate, break)`);
            kind = "action";
          }
          const kindLabel = kind === "gate" ? "GATE" : kind === "break" ? "BREAK" : "STEP";
          const arrow = idx < steps.length - 1 ? `<div class="ib-step-arrow">↓</div>` : "";
          return `<div class="ib-step"${focusAttr(st.attrs.focus)}>
            <div class="ib-step-top">
              <span class="ib-step-title">${escHtml(unescBasic(st.inner))}</span>
              <span class="ib-kind ib-kind-${kind}">${kindLabel}</span>
            </div>
            ${st.attrs.note ? `<div class="ib-step-note">${escHtml(st.attrs.note)}</div>` : ""}
          </div>${arrow}`;
        })
        .join("\n");
      return `<div class="ib-lane">
        <div class="ib-lane-head${headCls}"><span>${escHtml(lane.attrs.name || "")}</span><span>${steps.length} steps</span></div>
        ${stepsHtml}
      </div>`;
    })
    .join("\n");

  const cap = attrs.caption ? `<div class="ib-caption">${escHtml(attrs.caption)}</div>` : "";
  return `<div class="ib-card">
    <div class="ib-head">
      <div class="ib-title">${escHtml(attrs.title || "")}</div>
      ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
    </div>
    <div class="ib-lanes" style="--ib-lane-cols:${cols}">${laneHtml}</div>
    ${cap}
  </div>`;
}

function renderStepper(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const stages = parseChildTags(body, "ib-stage", bodyOffset, src);
  if (!stages.length) {
    ctx.errors.push(`line ${lineAt(src, offset)} <ib-stepper>: must contain at least one <ib-stage>`);
    return "";
  }
  ctx.hasStepper = true;
  for (const st of stages) {
    const keys = parseFocusKeys(st.attrs.focus);
    if (keys.length) {
      ctx.stageFocusChecks.push({ line: st.line, keys });
    }
  }
  ctx.stats.interactive += 1;
  const dots = stages
    .map((_, i) => `<button type="button" class="ib-dot${i === 0 ? " is-active" : ""}" aria-label="Step ${i + 1}">${i + 1}</button>`)
    .join("");
  const dataEls = stages
    .map(
      (st) =>
        `<div class="ib-stage-data" hidden data-title="${escHtml(st.attrs.title || "")}" data-stage-focus="${escHtml(st.attrs.focus || "")}">${expandBlocks(st.inner, st.innerOffset, src, ctx)}</div>`
    )
    .join("\n");

  return `<div class="ib-card ib-stepper">
    <div class="ib-stepper-bar">
      <div>
        <div class="ib-title">${escHtml(attrs.title || "Interactive Walkthrough")}</div>
        ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
      </div>
      <div class="ib-stepper-btns">
        <button type="button" class="ib-btn" data-act="prev">←</button>
        <div class="ib-dots">${dots}</div>
        <button type="button" class="ib-btn" data-act="next">→</button>
        <button type="button" class="ib-btn" data-act="play" aria-pressed="false">▶ Play</button>
        <button type="button" class="ib-btn" data-act="reset">All</button>
      </div>
    </div>
    <div class="ib-stage-box">
      <div class="ib-stage-title"></div>
      <div class="ib-stage-body"></div>
    </div>
    ${dataEls}
  </div>`;
}

function renderDetails(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const compiledBody = expandBlocks(body, bodyOffset, src, ctx);
  return `<details class="ib-fold">
    <summary>${escHtml(attrs.summary || "Reference")}</summary>
    <div class="ib-fold-body">${compiledBody}</div>
  </details>`;
}

function resolveLocalImageSrc(rawSrc, line, ctx, tagLabel = "<ib-option>") {
  const val = String(rawSrc || "").trim();
  if (!val) return "";
  // External URLs are already reported by Gate 3.
  if (isExternalUrl(val)) return "";
  if (/^data:/i.test(val)) {
    if (!/^data:image\/[a-z0-9.+-]+(?:;charset=[^;,]+)?(?:;base64)?,/i.test(val)) {
      ctx.errors.push(`line ${line} ${tagLabel}: src data URI must be an image (data:image/...)`);
      return "";
    }
    const comma = val.indexOf(",");
    const payload = comma >= 0 ? val.slice(comma + 1) : "";
    const approxBytes = /;base64,/i.test(val.slice(0, comma + 1)) ? Math.floor((payload.length * 3) / 4) : Buffer.byteLength(payload, "utf8");
    ctx.inlinedImageBytes += approxBytes;
    return val;
  }
  if (!ctx.baseDir) {
    ctx.errors.push(`line ${line} ${tagLabel}: relative src="${val}" requires a file baseDir (pass a file path or use a data:image/... URI)`);
    return "";
  }
  if (val.startsWith("/") || val.startsWith("\\") || /^[a-zA-Z]:/.test(val)) {
    ctx.errors.push(`line ${line} ${tagLabel}: src="${val}" must be a relative path inside the source directory (no absolute paths)`);
    return "";
  }
  const normalizedParts = val.replace(/\\/g, "/").split("/");
  if (normalizedParts.some((p) => p === "..")) {
    ctx.errors.push(`line ${line} ${tagLabel}: src="${val}" cannot traverse above the source directory (".." forbidden)`);
    return "";
  }
  const ext = extname(val).toLowerCase();
  const mime = LOCAL_IMAGE_MIMES[ext];
  if (!mime) {
    ctx.errors.push(`line ${line} ${tagLabel}: unsupported local image extension "${ext || "(none)"}" in src="${val}" (allowed: .png, .jpg, .jpeg, .webp, .gif; for SVG use <ib-preview>)`);
    return "";
  }
  let baseReal;
  let fileReal;
  try {
    baseReal = realpathSync(ctx.baseDir);
    fileReal = realpathSync(resolve(baseReal, val));
  } catch {
    ctx.errors.push(`line ${line} ${tagLabel}: local image "${val}" not found relative to source directory`);
    return "";
  }
  const prefix = baseReal.endsWith(sep) ? baseReal : baseReal + sep;
  if (!fileReal.startsWith(prefix)) {
    ctx.errors.push(`line ${line} ${tagLabel}: local image "${val}" resolves outside the source directory`);
    return "";
  }
  let st;
  try {
    st = statSync(fileReal);
  } catch {
    ctx.errors.push(`line ${line} ${tagLabel}: cannot stat local image "${val}"`);
    return "";
  }
  if (!st.isFile()) {
    ctx.errors.push(`line ${line} ${tagLabel}: src="${val}" is not a regular file`);
    return "";
  }
  if (st.size > MAX_LOCAL_IMAGE_BYTES) {
    ctx.errors.push(`line ${line} ${tagLabel}: local image "${val}" is ${(st.size / (1024 * 1024)).toFixed(2)} MiB (max 2 MiB; resize or compress before inlining)`);
    return "";
  }
  ctx.inlinedImageBytes += st.size;
  const b64 = readFileSync(fileReal).toString("base64");
  return `data:${mime};base64,${b64}`;
}

function renderFigure(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const figLine = lineAt(src, offset);
  let fit = attrs.fit === undefined ? "contain" : attrs.fit;
  if (!VALID_PICK_FITS.has(fit)) {
    ctx.errors.push(`line ${figLine} <ib-figure>: unknown fit="${fit}" (expected contain, cover, pixel)`);
    fit = "contain";
  }

  const previewRe = new RegExp(`<ib-preview(?=[\\s/>])${ATTR_SRC}>([\\s\\S]*?)<\\/ib-preview>`, "g");
  const previews = [];
  const leftover = (body || "").replace(previewRe, (full, _rawAttrs, previewBody) => {
    previews.push(previewBody.trim());
    return maskKeepNewlines(full);
  });
  const maskedLeftover = stripHtmlComments(leftover);
  const firstNonWs = maskedLeftover.search(/\S/);
  if (firstNonWs !== -1 && !/<\/?ib-[a-z0-9-]+/i.test(maskedLeftover)) {
    const strayLine = lineAt(src, bodyOffset + firstNonWs);
    ctx.errors.push(`line ${strayLine} <ib-figure>: unexpected content outside <ib-preview> (use title, sub, caption, or <ib-preview>)`);
  }

  const rawSrc = (attrs.src || "").trim();
  const hasSrcAttr = attrs.src !== undefined;
  if (previews.length > 1) {
    ctx.errors.push(`line ${figLine} <ib-figure>: at most one <ib-preview> is allowed`);
  }
  if ((rawSrc || hasSrcAttr) && previews.length > 0) {
    ctx.errors.push(`line ${figLine} <ib-figure>: specify either src or <ib-preview>, not both`);
  }
  if (!rawSrc && previews.length === 0) {
    ctx.errors.push(`line ${figLine} <ib-figure>: requires either src or <ib-preview>`);
  }
  if (previews.length > 0 && !previews[0]) {
    ctx.errors.push(`line ${figLine} <ib-figure>: <ib-preview> cannot be empty`);
  }

  const resolvedSrc = rawSrc ? resolveLocalImageSrc(attrs.src, figLine, ctx, "<ib-figure>") : "";
  ctx.stats.figures += 1;

  const hasHead = Boolean(attrs.title || attrs.sub);
  const headerHtml = hasHead
    ? `<div class="ib-figure-head">
      ${attrs.title ? `<div class="ib-title">${escHtml(attrs.title)}</div>` : ""}
      ${attrs.sub ? `<div class="ib-note">${escHtml(attrs.sub)}</div>` : ""}
    </div>`
    : "";
  const altText = attrs.alt !== undefined ? attrs.alt : attrs.title || "";
  const fitCls = fit === "pixel" ? " ib-fit-pixel" : fit === "cover" ? " ib-fit-cover" : " ib-fit-contain";
  const mediaHtml = resolvedSrc
    ? `<img class="ib-figure-img${fitCls}" src="${escHtml(resolvedSrc)}" alt="${escHtml(altText)}" />`
    : previews[0]
      ? `<div class="ib-figure-preview">${previews[0]}</div>`
      : "";
  const capHtml = attrs.caption ? `<figcaption class="ib-caption">${escHtml(attrs.caption)}</figcaption>` : "";
  return `<figure class="ib-card ib-figure"${focusAttr(attrs.focus)}>
    ${headerHtml}
    <div class="ib-figure-media">${mediaHtml}</div>
    ${capHtml}
  </figure>`;
}

function renderSection(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const secLine = lineAt(src, offset);
  const title = (attrs.title || "").trim();
  if (!title) {
    ctx.errors.push(`line ${secLine} <ib-section>: missing required title attribute`);
  }
  const tone = validateTone(attrs.tone, secLine, "ib-section", ctx);
  const id = (attrs.id || "").trim();
  if (id) {
    if (!ctx.sectionIds) ctx.sectionIds = new Set();
    if (ctx.sectionIds.has(id)) {
      ctx.warnings.push(`line ${secLine} <ib-section>: duplicate id="${id}"`);
    } else {
      ctx.sectionIds.add(id);
    }
  }
  const idAttr = id ? ` id="${escHtml(id)}"` : "";
  const toneCls = tone !== "neutral" ? ` ib-section-${escHtml(tone)}` : "";
  const badgeToneCls = tone !== "neutral" ? ` ib-badge-${escHtml(tone)}` : "";
  const badgeHtml = attrs.badge ? `<span class="ib-section-badge${badgeToneCls}">${escHtml(attrs.badge)}</span>` : "";
  const subHtml = attrs.sub ? `<div class="ib-section-sub">${escHtml(attrs.sub)}</div>` : "";
  const compiledBody = expandBlocks(body, bodyOffset, src, ctx);
  return `<section${idAttr} class="ib-section${toneCls}"${focusAttr(attrs.focus)}>
    <header class="ib-section-head">
      <div class="ib-section-title-row">
        <h2 class="ib-section-title">${escHtml(title)}</h2>
        ${badgeHtml}
      </div>
      ${subHtml}
    </header>
    <div class="ib-section-body">
      ${compiledBody.trim()}
    </div>
  </section>`;
}

function parsePickerOptions(options, ctx) {
  const seenIds = new Set();
  const groupCounts = new Map();
  const parsed = options.map((opt) => {
    const id = (opt.attrs.id || "").trim();
    const title = (opt.attrs.title || "").trim();
    const group = (opt.attrs.group || "").trim();
    const tone = validateTone(opt.attrs.tone, opt.line, "ib-option", ctx);
    let fit = opt.attrs.fit === undefined ? "cover" : opt.attrs.fit;
    if (!VALID_PICK_FITS.has(fit)) {
      ctx.errors.push(`line ${opt.line} <ib-option>: unknown fit="${fit}" (expected cover, contain, pixel)`);
      fit = "cover";
    }
    if (!id) {
      ctx.errors.push(`line ${opt.line} <ib-option>: missing required id attribute`);
    } else if (seenIds.has(id)) {
      ctx.errors.push(`line ${opt.line} <ib-option id="${id}">: duplicate option id in <ib-picker>`);
    } else {
      seenIds.add(id);
    }
    if (!title) {
      ctx.errors.push(`line ${opt.line} <ib-option${id ? ` id="${id}"` : ""}>: missing required title attribute`);
    }
    if (group) {
      groupCounts.set(group, (groupCounts.get(group) || 0) + 1);
    }

    const previewRe = new RegExp(`<ib-preview\\b${ATTR_SRC}>([\\s\\S]*?)<\\/ib-preview>`, "g");
    const previews = [];
    const descHtml = opt.inner
      .replace(previewRe, (_, _rawAttrs, previewBody) => {
        previews.push(previewBody.trim());
        return "";
      })
      .trim();

    if (previews.length > 1) {
      ctx.errors.push(`line ${opt.line} <ib-option${id ? ` id="${id}"` : ""}>: at most one <ib-preview> is allowed per option`);
    }
    if (opt.attrs.src && previews.length > 0) {
      ctx.errors.push(`line ${opt.line} <ib-option${id ? ` id="${id}"` : ""}>: specify either src or <ib-preview>, not both`);
    }

    const resolvedSrc = opt.attrs.src ? resolveLocalImageSrc(opt.attrs.src, opt.line, ctx, "<ib-option>") : "";
    return {
      ...opt,
      id,
      title,
      group,
      tone,
      fit,
      resolvedSrc,
      previewHtml: previews[0] || "",
      descHtml,
    };
  });
  return { parsed, groupCounts };
}

const ARENA_TEXT = {
  zh: {
    defaultTags: ["布局更好", "插图更丰富", "文字数据更清楚", "更少杂乱", "风格更强", "数字或错字", "标签重叠或截断", "对比度低"],
    votes: { left: "A 胜", tie: "平", both_bad: "都差", right: "B 胜", skip: "跳过" },
    undo: "↶ 撤销",
    copy: "复制结果",
    copied: "已复制",
    fallback: "已选中，按 ⌘C 复制",
    emptyCopy: "先比一对再复制",
    earlyCopy: "还没比完，再点一次提前揭晓",
    zoom: "⤢ 放大",
    zoomOne: "放大",
    verdicts: "判定",
    reasons: "原因（可多选）",
    comment: "评论（选填，复制时带出）",
    finished: "全部比完，点「复制结果」交回给 Agent。",
    md: {
      progress: "已比 {done} / {total}",
      skipped: "（跳过 {n}）",
      sep: "、",
      commentsHead: "评论（{n}）",
      stats: "各做法战绩",
      rateNote: "胜率 = (胜 + 0.5×平) ÷ (胜+负+平+都差)，跳过不计；都差计入分母。",
      group: "做法",
      win: "胜",
      loss: "负",
      tie: "平",
      bad: "都差",
      rate: "胜率",
      reasons: "勾选原因",
      reasonsNote: "胜负里勾的标签；平局的标签不归任何一方，都差的标签两边都算输。",
      won: "赢时",
      lost: "输时",
      none: "无",
      colon: "：",
      wins: "{group} 胜",
      tie_: "平",
      bad_: "都差",
      skip_: "跳过",
      raw: "原始投票",
    },
  },
  en: {
    defaultTags: [
      "Better layout",
      "Richer illustration",
      "Text and data clearer",
      "Less clutter",
      "Stronger style",
      "Wrong numbers or typos",
      "Overlapping or clipped labels",
      "Low contrast",
    ],
    votes: { left: "A wins", tie: "Tie", both_bad: "Both bad", right: "B wins", skip: "Skip" },
    undo: "↶ Undo",
    copy: "Copy results",
    copied: "Copied",
    fallback: "Selected — press Ctrl/Cmd+C",
    emptyCopy: "Compare a pair first",
    earlyCopy: "Not finished: click again to reveal",
    zoom: "⤢ Zoom",
    zoomOne: "Zoom",
    verdicts: "Verdict",
    reasons: "Reasons (pick any)",
    comment: "Comment (optional, included on copy)",
    finished: "All pairs compared. Press Copy results and hand the sheet back to the agent.",
    md: {
      progress: "Compared {done} / {total}",
      skipped: " (skipped {n})",
      sep: ", ",
      commentsHead: "Comments ({n})",
      stats: "Record per approach",
      rateNote: "Win rate = (wins + 0.5 × ties) ÷ (wins + losses + ties + both bad); skips do not count and both-bad stays in the denominator.",
      group: "Approach",
      win: "Wins",
      loss: "Losses",
      tie: "Ties",
      bad: "Both bad",
      rate: "Win rate",
      reasons: "Reasons ticked",
      reasonsNote: "Tags ticked on decided pairs; a tie credits no one, both bad counts as a loss for both sides.",
      won: "When it won",
      lost: "When it lost",
      none: "none",
      colon: ": ",
      wins: "{group} wins",
      tie_: "Tie",
      bad_: "Both bad",
      skip_: "Skip",
      raw: "Raw votes",
    },
  },
};

// Blind pairwise comparison board. Candidate metadata (task, group) lives in a data attribute and a
// hidden media pool keyed by index, so the visible DOM never carries a group, id or title.
function renderArena(attrs, parsed, line, ctx) {
  const optLabel = (o) => `<ib-option${o.id ? ` id="${o.id}"` : ""}>`;
  ctx.arenaCount += 1;
  if (ctx.arenaCount > 1) {
    ctx.errors.push(`line ${line} <ib-picker>: only one mode="arena" picker is allowed per page (the keyboard shortcuts are page-wide)`);
  }
  ctx.hasArena = true;
  const t = /^zh\b/i.test(ctx.lang || "") ? ARENA_TEXT.zh : ARENA_TEXT.en;

  let tags = t.defaultTags;
  if (attrs.tags !== undefined) {
    tags = [...new Set(attrs.tags.split("|").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))];
    if (!tags.length) {
      ctx.errors.push(`line ${line} <ib-picker>: tags is empty (use "a|b|c", or omit tags for the built-in reasons)`);
      tags = t.defaultTags;
    }
  }

  const taskGroups = new Map();
  for (const o of parsed) {
    const task = (o.attrs.task || "").trim();
    o.task = task;
    if (!task) ctx.errors.push(`line ${o.line} ${optLabel(o)}: mode="arena" requires a task attribute (candidates of one task are paired with each other)`);
    if (!o.group) ctx.errors.push(`line ${o.line} ${optLabel(o)}: mode="arena" requires a group attribute (the approach that produced this candidate)`);
    if (!o.attrs.src && !o.previewHtml) {
      ctx.errors.push(`line ${o.line} ${optLabel(o)}: mode="arena" needs a src image or an <ib-preview> to compare`);
    }
    if (o.attrs.badge || o.attrs.sub || o.descHtml) {
      ctx.warnings.push(`line ${o.line} ${optLabel(o)}: badge, sub and body text are never shown in mode="arena" (blind comparison)`);
    }
    if (!task || !o.group) continue;
    const groups = taskGroups.get(task) || { line: o.line, seen: new Set() };
    if (groups.seen.has(o.group)) {
      ctx.errors.push(`line ${o.line} ${optLabel(o)}: group "${o.group}" appears twice in task "${task}" (one candidate per approach and task)`);
    }
    groups.seen.add(o.group);
    taskGroups.set(task, groups);
  }
  for (const [task, { line: first, seen }] of taskGroups) {
    if (seen.size < 2) {
      ctx.errors.push(`line ${first} <ib-picker>: task "${task}" has ${seen.size} group (mode="arena" needs at least 2 different groups per task)`);
    }
  }

  const cfg = {
    title: attrs.title || "",
    hideTask: "hide-task" in attrs,
    tags,
    options: parsed.map((o) => ({ id: o.id, task: o.task, group: o.group })),
    ui: { emptyCopy: t.emptyCopy, earlyCopy: t.earlyCopy, copied: t.copied, fallback: t.fallback, md: t.md },
  };
  const slot = (k, label) => `<div class="ib-arena-slot">
        <div class="ib-pick-media ib-arena-media">
          <div class="ib-arena-view" data-arena-view="${k}" data-arena-zoom="${k}"></div>
          <span class="ib-pick-id" aria-hidden="true">${label}</span>
          <button type="button" class="ib-pick-zoom" data-arena-zoom="${k}" aria-label="${escHtml(t.zoomOne)} ${label}">${escHtml(t.zoom)}</button>
        </div>
      </div>`;
  const keys = { left: "1", tie: "T", both_bad: "B", right: "2", skip: "S" };
  const voteButtons = Object.keys(keys)
    .map(
      (v) =>
        `<button type="button" class="ib-pick-btn ib-arena-vote ib-arena-vote-${v}" data-arena-vote="${v}">${escHtml(t.votes[v])} <kbd>${keys[v]}</kbd></button>`
    )
    .join("\n        ");
  const tagButtons = tags
    .map((tag, i) => `<button type="button" class="ib-pick-pill" data-arena-tag="${i}" aria-pressed="false">${escHtml(tag)}</button>`)
    .join("\n        ");
  const pool = parsed
    .map((o, i) => {
      // Unlike the card pickers, arena defaults to contain: cropping tall pictures would bias the comparison.
      const fitCls = o.attrs.fit === undefined || o.fit === "contain" ? "ib-fit-contain" : o.fit === "pixel" ? "ib-fit-pixel" : "";
      const inner = o.resolvedSrc
        ? `<img${fitCls ? ` class="${fitCls}"` : ""} src="${escHtml(o.resolvedSrc)}" alt="" />`
        : `<div class="ib-pick-preview">${o.previewHtml}</div>`;
      return `<div data-arena-media="${i}">${inner}</div>`;
    })
    .join("\n      ");
  const headerHtml =
    attrs.title || attrs.note
      ? `<div class="ib-pick-top">
        ${attrs.title ? `<div class="ib-title">${escHtml(attrs.title)}</div>` : ""}
        ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
      </div>`
      : "";
  const capHtml = attrs.caption ? `<div class="ib-note">${escHtml(attrs.caption)}</div>` : "";
  return `<section class="ib-picker ib-arena" data-mode="arena" data-arena="${escHtml(JSON.stringify(cfg))}">
    ${headerHtml}
    ${cfg.hideTask ? "" : `<div class="ib-arena-task" data-arena-task></div>`}
    <div class="ib-arena-pair" data-arena-pair>
      ${slot(0, "A")}
      ${slot(1, "B")}
    </div>
    <div class="ib-arena-done ib-note" data-arena-done hidden>${escHtml(t.finished)}</div>
    <div class="ib-arena-votes" role="group" aria-label="${escHtml(t.verdicts)}">
        ${voteButtons}
    </div>
    <div class="ib-arena-reasons-label ib-note">${escHtml(t.reasons)}</div>
    <div class="ib-arena-reasons" role="group" aria-label="${escHtml(t.reasons)}">
        ${tagButtons}
    </div>
    <textarea class="ib-pick-note ib-arena-comment" data-arena-comment rows="2" placeholder="${escHtml(t.comment)}" aria-label="${escHtml(t.comment)}"></textarea>
    <div class="ib-pick-bar">
      <div class="ib-pick-summary" data-arena-progress aria-live="polite"></div>
      <div class="ib-pick-bar-btns">
        <button type="button" class="ib-btn" data-arena-undo disabled>${escHtml(t.undo)} <kbd>U</kbd></button>
        <button type="button" class="ib-pick-copy" data-arena-copy>${escHtml(attrs["copy-label"] || t.copy)}</button>
      </div>
      <textarea class="ib-pick-fallback" rows="10" readonly hidden aria-label="Arena results plain text"></textarea>
    </div>
    <dialog class="ib-pick-dialog" aria-label="${escHtml(attrs.title || "Compare")}">
      <div class="ib-pick-dlg-head">
        <div class="ib-pick-dlg-title"><span class="ib-pick-id-inline ib-pick-dlg-id"></span></div>
        <div class="ib-pick-dlg-nav">
          <button type="button" class="ib-btn" data-dlg-prev aria-label="Previous">←</button>
          <span class="ib-pick-dlg-pos"></span>
          <button type="button" class="ib-btn" data-dlg-next aria-label="Next">→</button>
          <button type="button" class="ib-btn" data-dlg-close aria-label="Close">✕</button>
        </div>
      </div>
      <div class="ib-pick-dlg-stage"></div>
    </dialog>
    <div class="ib-arena-pool" hidden>
      ${pool}
    </div>
    ${capHtml}
  </section>`;
}

function renderPicker(attrs, body, offset, src, ctx, bodyOffset = offset) {
  const line = lineAt(src, offset);
  let mode = attrs.mode === undefined ? "triage" : attrs.mode;
  if (!VALID_PICK_MODES.has(mode)) {
    ctx.errors.push(`line ${line} <ib-picker>: unknown mode="${mode}" (expected triage, multi, single, review, arena)`);
    mode = "triage";
  }
  let cols = attrs.cols === undefined ? "2" : String(attrs.cols);
  if (!VALID_PICK_COLS.has(cols)) {
    ctx.errors.push(`line ${line} <ib-picker>: unsupported cols="${cols}" (expected 2 or 3)`);
    cols = "2";
  }

  const options = parseChildTags(body, "ib-option", bodyOffset, src);
  if (options.length < 2) {
    ctx.errors.push(`line ${line} <ib-picker>: needs at least 2 <ib-option> (found ${options.length})`);
    return "";
  }
  ctx.stats.figures += 1;
  ctx.stats.interactive += 1;
  if (mode === "arena") return renderArena(attrs, parsePickerOptions(options, ctx).parsed, line, ctx);
  ctx.hasPicker = true;

  const isZh = /^zh\b/i.test(ctx.lang || "");
  const ui = isZh
    ? {
        all: "全部",
        like: "★ 心仪",
        skip: "✕ 排除",
        select: mode === "single" ? "◉ 选择" : "✓ 选中",
        approve: "✓ 通过",
        revise: "✎ 需改",
        drop: "✕ 删掉",
        clear: "清空",
        copy: attrs["copy-label"] || (mode === "review" ? "复制审批单" : "复制选择"),
        copied: "已复制",
        fallback: "已选中，按 ⌘C 复制",
        emptyCopy: "请先标记选项或填备注",
        zoom: "⤢ 对比",
        notePlaceholder: mode === "review" ? "批注（选填，可换行）" : "微调意见（选填，复制时带出）",
        overallPlaceholder: "整体意见 / 补充要求（选填，复制时置顶带出）",
        empty:
          mode === "triage"
            ? "尚未标记：点卡片上的「★ 心仪 / ✕ 排除」或填微调意见，再复制汇总。"
            : mode === "review"
              ? "尚未审批：逐卡点「✓ 通过 / ✎ 需改 / ✕ 删掉」或写批注，再复制审批单。"
              : "尚未选择：点卡片按钮标记选项或填微调意见，再复制汇总。",
        review: {
          approve: "通过",
          revise: "需改",
          drop: "删掉",
          notes: "仅备注",
          overall: "总体意见",
          noteCount: "备注",
          overallSet: "已写总评",
          pending: "待审",
          countOpen: "（",
          countClose: "）",
        },
        likePrefix: "心仪：",
        skipPrefix: "排除：",
        selectPrefix: "已选：",
        notePrefix: "备注：",
        noteOpen: "（",
        noteClose: "）",
        itemSep: "、",
        groupSep: " ｜ ",
      }
    : {
        all: "All",
        like: "★ Shortlist",
        skip: "✕ Skip",
        select: mode === "single" ? "◉ Choose" : "✓ Select",
        approve: "✓ Approve",
        revise: "✎ Revise",
        drop: "✕ Drop",
        clear: "Clear",
        copy: attrs["copy-label"] || (mode === "review" ? "Copy review" : "Copy selection"),
        copied: "Copied",
        fallback: "Selected — press Ctrl/Cmd+C",
        emptyCopy: "Mark a card or add a note first",
        zoom: "⤢ Zoom",
        notePlaceholder: mode === "review" ? "Comment (optional, multi-line)" : "Short note (optional, included on copy)",
        overallPlaceholder: "Overall comment / extra requests (optional, copied first)",
        empty:
          mode === "triage"
            ? "No selection yet: mark cards with Shortlist / Skip or add a note, then copy."
            : mode === "review"
              ? "Nothing reviewed yet: mark cards Approve / Revise / Drop or add a comment, then copy."
              : "No selection yet: pick cards or add a note, then copy.",
        review: {
          approve: "Approve",
          revise: "Revise",
          drop: "Drop",
          notes: "Notes only",
          overall: "Overall",
          noteCount: "Notes",
          overallSet: "Overall note",
          pending: "Pending",
          countOpen: " (",
          countClose: ")",
        },
        likePrefix: "Shortlist: ",
        skipPrefix: "Skip: ",
        selectPrefix: "Selected: ",
        notePrefix: "Notes: ",
        noteOpen: " (",
        noteClose: ")",
        itemSep: ", ",
        groupSep: " | ",
      };

  const { parsed, groupCounts } = parsePickerOptions(options, ctx);

  const filterBar =
    groupCounts.size >= 2
      ? `<div class="ib-pick-filters" role="group" aria-label="Filter options">
        <button type="button" class="ib-pick-pill is-active" data-pick-filter="__all__" aria-pressed="true">${escHtml(ui.all)} (${parsed.length})</button>
        ${Array.from(groupCounts.entries())
          .map(
            ([grp, count]) =>
              `<button type="button" class="ib-pick-pill" data-pick-filter="${escHtml(grp)}" aria-pressed="false">${escHtml(grp)} (${count})</button>`
          )
          .join("\n        ")}
      </div>`
      : "";

  const headerHtml =
    attrs.title || attrs.note
      ? `<div class="ib-pick-top">
        ${attrs.title ? `<div class="ib-title">${escHtml(attrs.title)}</div>` : ""}
        ${attrs.note ? `<div class="ib-note">${escHtml(attrs.note)}</div>` : ""}
      </div>`
      : "";

  // Review mode: three-state buttons and multi-line notes; other modes keep their exact markup.
  const acts = mode === "triage" ? ["like", "skip"] : mode === "review" ? ["approve", "revise", "drop"] : ["select"];
  const actionButtons = (dataAttr, cardCls, sep) =>
    acts
      .map(
        (act) =>
          `<button type="button" class="ib-pick-btn${cardCls ? ` ib-pick-btn-${act}` : ""}" ${dataAttr}="${act}" aria-pressed="false">${escHtml(ui[act])}</button>`
      )
      .join(sep);
  const noteField = (dataAttr, label) =>
    mode === "review"
      ? `<textarea class="ib-pick-note" ${dataAttr} rows="2" placeholder="${escHtml(ui.notePlaceholder)}" aria-label="${escHtml(label)}"></textarea>`
      : `<input type="text" class="ib-pick-note" ${dataAttr} placeholder="${escHtml(ui.notePlaceholder)}" aria-label="${escHtml(label)}" />`;

  let hasAnyMedia = false;
  const cardsHtml = parsed
    .map((o) => {
      const hasMedia = Boolean(o.resolvedSrc || o.previewHtml);
      if (hasMedia) hasAnyMedia = true;
      const fitCls = o.fit === "pixel" ? " ib-fit-pixel" : o.fit === "contain" ? " ib-fit-contain" : "";
      const mediaHtml = hasMedia
        ? `<div class="ib-pick-media">
            ${
              o.resolvedSrc
                ? `<img class="${fitCls.trim()}" src="${escHtml(o.resolvedSrc)}" alt="${escHtml(o.attrs.alt || o.title)}" />`
                : `<div class="ib-pick-preview" data-pick-zoom>${o.previewHtml}</div>`
            }
            <span class="ib-pick-id">${escHtml(o.id)}</span>
            ${o.group ? `<span class="ib-pick-grp">${escHtml(o.group)}</span>` : ""}
            <button type="button" class="ib-pick-zoom" data-pick-zoom aria-label="${escHtml(ui.zoom)} ${escHtml(o.title)}">${escHtml(ui.zoom)}</button>
          </div>`
        : "";

      const badgeCls = o.tone !== "neutral" ? ` ib-badge-${escHtml(o.tone)}` : "";
      const badgeHtml = o.attrs.badge ? `<span class="ib-pick-badge${badgeCls}">${escHtml(o.attrs.badge)}</span>` : "";
      const inlineIdHtml = !hasMedia ? `<span class="ib-pick-id-inline">${escHtml(o.id)}</span>` : "";
      const subHtml = o.attrs.sub ? `<div class="ib-pick-sub">${escHtml(o.attrs.sub)}</div>` : "";
      const descHtml = o.descHtml ? `<div class="ib-pick-desc">${o.descHtml}</div>` : "";
      const actionsHtml = actionButtons("data-pick-act", true, "\n            ");

      return `<article class="ib-opt" data-opt-id="${escHtml(o.id)}" data-opt-title="${escHtml(o.title)}" data-opt-group="${escHtml(o.group)}"${focusAttr(o.attrs.focus)}>
        ${mediaHtml}
        <div class="ib-pick-body">
          <div class="ib-pick-head">
            <div class="ib-pick-title-wrap">${inlineIdHtml}<span class="ib-pick-title">${escHtml(o.title)}</span></div>
            ${badgeHtml}
          </div>
          ${subHtml}
          ${descHtml}
          <div class="ib-pick-note-wrap">
            ${noteField("data-pick-note", `${o.title} note`)}
          </div>
          <div class="ib-pick-actions">
            ${actionsHtml}
          </div>
        </div>
      </article>`;
    })
    .join("\n");

  const dlgBtnsHtml = actionButtons("data-dlg-act", false, "\n          ");

  const dialogHtml = hasAnyMedia
    ? `<dialog class="ib-pick-dialog" aria-label="${escHtml(attrs.title || "Compare options")}">
      <div class="ib-pick-dlg-head">
        <div class="ib-pick-dlg-title"><span class="ib-pick-id-inline ib-pick-dlg-id"></span><span class="ib-pick-dlg-name"></span></div>
        <div class="ib-pick-dlg-nav">
          <button type="button" class="ib-btn" data-dlg-prev aria-label="Previous">←</button>
          <span class="ib-pick-dlg-pos"></span>
          <button type="button" class="ib-btn" data-dlg-next aria-label="Next">→</button>
          <button type="button" class="ib-btn" data-dlg-close aria-label="Close">✕</button>
        </div>
      </div>
      <div class="ib-pick-dlg-stage"></div>
      <div class="ib-pick-dlg-foot">
        <div class="ib-pick-dlg-desc"></div>
        <div class="ib-pick-dlg-controls">
          ${noteField("data-dlg-note", "Option note")}
          <div class="ib-pick-dlg-btns">
            ${dlgBtnsHtml}
          </div>
        </div>
      </div>
    </dialog>`
    : "";

  const capHtml = attrs.caption ? `<div class="ib-note">${escHtml(attrs.caption)}</div>` : "";
  const isReview = mode === "review";
  const reviewAttr = isReview ? ` data-review-text="${escHtml(JSON.stringify({ title: attrs.title || "", ...ui.review }))}"` : "";
  const overallHtml = isReview
    ? `
    <div class="ib-pick-overall-wrap">
      <textarea class="ib-pick-note ib-pick-overall" data-pick-overall rows="2" placeholder="${escHtml(ui.overallPlaceholder)}" aria-label="${escHtml(ui.overallPlaceholder)}"></textarea>
    </div>`
    : "";
  return `<section class="ib-picker" data-mode="${escHtml(mode)}" data-empty-text="${escHtml(ui.empty)}" data-like-prefix="${escHtml(ui.likePrefix)}" data-skip-prefix="${escHtml(ui.skipPrefix)}" data-select-prefix="${escHtml(ui.selectPrefix)}" data-note-prefix="${escHtml(ui.notePrefix)}" data-note-open="${escHtml(ui.noteOpen)}" data-note-close="${escHtml(ui.noteClose)}" data-item-sep="${escHtml(ui.itemSep)}" data-group-sep="${escHtml(ui.groupSep)}" data-copied-label="${escHtml(ui.copied)}" data-copy-fallback-label="${escHtml(ui.fallback)}" data-copy-empty-label="${escHtml(ui.emptyCopy)}"${reviewAttr}>
    ${headerHtml}
    ${filterBar}
    <div class="ib-pick-grid" style="--ib-pick-cols:${cols}">
      ${cardsHtml}
    </div>${overallHtml}
    <div class="ib-pick-bar">
      <div class="ib-pick-summary is-empty">${escHtml(ui.empty)}</div>
      <div class="ib-pick-bar-btns">
        <button type="button" class="ib-btn" data-pick-clear hidden>${escHtml(ui.clear)}</button>
        <button type="button" class="ib-pick-copy" data-pick-copy>${escHtml(ui.copy)}</button>
      </div>
      <textarea class="ib-pick-fallback" rows="${isReview ? 8 : 2}" readonly hidden aria-label="Selection summary plain text"></textarea>
    </div>
    ${dialogHtml}
    ${capHtml}
  </section>`;
}

function stripCssComments(css) {
  let out = "";
  let inStr = null;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (inStr) {
      out += ch;
      if (ch === "\\" && i + 1 < css.length) {
        out += css[++i];
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += ch;
      continue;
    }
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end === -1) {
        out += maskKeepNewlines(css.slice(i));
        break;
      }
      out += maskKeepNewlines(css.slice(i, end + 2));
      i = end + 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function maskCssStringsAndUrls(val) {
  let out = "";
  let inStr = null;
  for (let i = 0; i < val.length; i++) {
    const ch = val[i];
    if (inStr) {
      out += ch === "\n" ? "\n" : " ";
      if (ch === "\\" && i + 1 < val.length) {
        const next = val[++i];
        out += next === "\n" ? "\n" : " ";
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += " ";
      continue;
    }
    if (
      (ch === "u" || ch === "U") &&
      /^url\s*\(/i.test(val.slice(i)) &&
      (i === 0 || !/[\w-]/.test(val[i - 1]))
    ) {
      let j = val.indexOf("(", i) + 1;
      let depth = 1;
      let str = null;
      while (j < val.length && depth > 0) {
        const c = val[j];
        if (str) {
          if (c === "\\" && j + 1 < val.length) j++;
          else if (c === str) str = null;
        } else if (c === '"' || c === "'") {
          str = c;
        } else if (c === "(") {
          depth++;
        } else if (c === ")") {
          depth--;
        }
        j++;
      }
      out += maskKeepNewlines(val.slice(i, j));
      i = j - 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function walkCssRules(css, onRule) {
  const clean = stripCssComments(css);
  const stack = [];
  let headerStart = 0;
  let inStr = null;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inStr) {
      if (ch === "\\" && i + 1 < clean.length) i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      continue;
    }
    if (ch === ";" && stack.length === 0) {
      headerStart = i + 1;
    } else if (ch === "{") {
      if (stack.length > 0) stack[stack.length - 1].hasNested = true;
      stack.push({
        header: clean.slice(headerStart, i),
        openIdx: i,
        hasNested: false,
      });
      headerStart = i + 1;
    } else if (ch === "}") {
      const frame = stack.pop();
      if (frame && !frame.hasNested) {
        onRule({
          selector: frame.header.trim(),
          body: clean.slice(frame.openIdx + 1, i),
          bodyOffset: frame.openIdx + 1,
        });
      }
      headerStart = i + 1;
    }
  }
}

function splitCssDeclarations(text, baseOffset) {
  const decls = [];
  let start = 0;
  let depth = 0;
  let inStr = null;
  for (let i = 0; i <= text.length; i++) {
    const ch = i < text.length ? text[i] : ";";
    if (i < text.length) {
      if (inStr) {
        if (ch === "\\" && i + 1 < text.length) i++;
        else if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
        continue;
      }
      if (ch === "(") {
        depth++;
        continue;
      }
      if (ch === ")" && depth > 0) {
        depth--;
        continue;
      }
    }
    if (ch === ";" && depth === 0) {
      const seg = text.slice(start, i);
      const colonIdx = findColonOutside(seg);
      if (colonIdx !== -1) {
        const prop = seg.slice(0, colonIdx).trim().toLowerCase();
        const val = seg.slice(colonIdx + 1);
        decls.push({ prop, val, valOffset: baseOffset + start + colonIdx + 1 });
      }
      start = i + 1;
    }
  }
  return decls;
}

function findColonOutside(seg) {
  let depth = 0;
  let inStr = null;
  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i];
    if (inStr) {
      if (ch === "\\" && i + 1 < seg.length) i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    else if (ch === ":" && depth === 0) return i;
  }
  return -1;
}

function selectorTargetsRoot(selector) {
  if (!selector || selector.startsWith("@")) return false;
  for (const part of selector.split(",")) {
    const subject = part.trim().split(/[\s>+~]+/).pop() || "";
    if (/^(?:(?:html|body)(?![-\w])|:root(?![-\w]))/i.test(subject)) {
      return true;
    }
  }
  return false;
}

function isFullPercentValue(val) {
  const clean = val.replace(/!\s*important\b/gi, "").trim();
  return /^(?:100(?:\.0+)?%|calc\(\s*100(?:\.0+)?%\s*\))$/i.test(clean);
}

function checkHardcodedColors(rawVal, valOffset, locationLabel, src, ctx) {
  const masked = maskCssStringsAndUrls(rawVal);
  const fnOrHexRe = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\s*\(/gi;
  let m;
  while ((m = fnOrHexRe.exec(masked)) !== null) {
    ctx.errors.push(
      `line ${lineAt(src, valOffset + m.index)}: hardcoded color "${m[0]}" in ${locationLabel}; use T3 CSS variables var(--*)`
    );
  }
  const wordRe = /(?:^|[^-\w])([a-zA-Z]+)(?![-\w])/g;
  while ((m = wordRe.exec(masked)) !== null) {
    const word = m[1].toLowerCase();
    if (NAMED_COLORS.has(word)) {
      const wordIdx = m.index + (m[0].length - m[1].length);
      ctx.errors.push(
        `line ${lineAt(src, valOffset + wordIdx)}: hardcoded color "${m[1]}" in ${locationLabel}; use T3 CSS variables var(--*)`
      );
    }
  }
}

function lintCssDeclarations(decls, locationLabel, selector, tagName, src, ctx) {
  const isRootTarget = selector !== null ? selectorTargetsRoot(selector) : tagName === "html" || tagName === "body";
  for (const d of decls) {
    const vhRe = /(?:^|[^\w-])((?:\d+(?:\.\d+)?|\.\d+)(?:d|s|l)?vh)\b/gi;
    let vm;
    while ((vm = vhRe.exec(d.val)) !== null) {
      const unitIdx = vm.index + (vm[0].length - vm[1].length);
      ctx.errors.push(
        `line ${lineAt(src, d.valOffset + unitIdx)}: viewport height unit "${vm[1]}" forbidden in T3 html_render (causes iframe resize loops)`
      );
    }
    if (isRootTarget && d.prop === "height" && isFullPercentValue(d.val)) {
      ctx.errors.push(`line ${lineAt(src, d.valOffset)}: height: 100% on html/body forbidden in T3 html_render`);
    }
    checkHardcodedColors(d.val, d.valOffset, locationLabel, src, ctx);
  }
}

const URL_ATTRS = new Set(["src", "href", "srcset", "poster", "data", "action", "formaction", "xlink:href"]);
const FORBIDDEN_EMBED_TAGS = new Set(["iframe", "object", "embed"]);

function isExternalUrl(raw) {
  const val = String(raw || "").trim();
  if (!val || val.startsWith("#") || /^data:/i.test(val)) return false;
  return /^(?:https?:)?\/\//i.test(val);
}

function checkTagAttrsForExternalUrls(tagName, rawAttrs, attrsOffset, src, ctx) {
  if (FORBIDDEN_EMBED_TAGS.has(tagName)) {
    ctx.errors.push(`line ${lineAt(src, attrsOffset)}: embedded <${tagName}> forbidden (must be self-contained)`);
  }
  const attrRe = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let am;
  while ((am = attrRe.exec(rawAttrs)) !== null) {
    const attrName = am[1].toLowerCase();
    if (!URL_ATTRS.has(attrName)) continue;
    const rawVal = am[2] ?? am[3] ?? am[4] ?? "";
    const candidates =
      attrName === "srcset"
        ? rawVal.split(",").map((part) => part.trim().split(/\s+/)[0] || "")
        : [rawVal];
    for (const urlCandidate of candidates) {
      if (!isExternalUrl(urlCandidate)) continue;
      const errOffset = attrsOffset + am.index;
      if (tagName === "link" && attrName === "href") {
        ctx.errors.push(`line ${lineAt(src, errOffset)}: external <link> URL forbidden (T3 offline/fake-IP safety)`);
      } else if (tagName === "script" && attrName === "src") {
        ctx.errors.push(`line ${lineAt(src, errOffset)}: external <script src> URL forbidden (must be self-contained)`);
      } else {
        ctx.errors.push(`line ${lineAt(src, errOffset)}: external <${tagName} ${attrName}> URL forbidden (must be self-contained)`);
      }
      break;
    }
  }
}

function checkCssExternalUrls(cssText, cssOffset, src, ctx) {
  const clean = stripCssComments(cssText);
  const importRe = /@import\s+(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^\s;)]+))/gi;
  let m;
  while ((m = importRe.exec(clean)) !== null) {
    const target = m[1] ?? m[2] ?? m[3] ?? "";
    if (isExternalUrl(target)) {
      ctx.errors.push(`line ${lineAt(src, cssOffset + m.index)}: external CSS @import URL forbidden`);
    }
  }
  const urlRe = /\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;
  while ((m = urlRe.exec(clean)) !== null) {
    const target = m[1] ?? m[2] ?? m[3] ?? "";
    if (isExternalUrl(target)) {
      ctx.errors.push(`line ${lineAt(src, cssOffset + m.index)}: external CSS url() forbidden`);
    }
  }
}

function lintScriptBody(js, jsOffset, src, ctx) {
  // Separate code from string/template literals while skipping JS comments
  let codeOnly = "";
  const strings = [];
  for (let i = 0; i < js.length; i++) {
    const ch = js[i];
    if (ch === "/" && js[i + 1] === "/") {
      const nl = js.indexOf("\n", i + 2);
      const end = nl === -1 ? js.length : nl;
      codeOnly += maskKeepNewlines(js.slice(i, end));
      i = end - 1;
      continue;
    }
    if (ch === "/" && js[i + 1] === "*") {
      const close = js.indexOf("*/", i + 2);
      const end = close === -1 ? js.length : close + 2;
      codeOnly += maskKeepNewlines(js.slice(i, end));
      i = end - 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      const start = i + 1;
      let j = start;
      while (j < js.length) {
        if (js[j] === "\\" && j + 1 < js.length) {
          j += 2;
          continue;
        }
        if (js[j] === quote) break;
        j++;
      }
      strings.push({ text: js.slice(start, j), offset: jsOffset + start });
      codeOnly += maskKeepNewlines(js.slice(i, Math.min(js.length, j + 1)));
      i = j;
      continue;
    }
    codeOnly += ch;
  }

  const netPatterns = [
    { re: /\bfetch\s*\(/g, msg: 'external network call "fetch(" forbidden in <script> (must be self-contained)' },
    { re: /\bXMLHttpRequest\b/g, msg: 'external network API "XMLHttpRequest" forbidden in <script> (must be self-contained)' },
    { re: /\bimport\s*\(/g, msg: 'dynamic "import(" forbidden in <script> (must be self-contained)' },
  ];
  for (const p of netPatterns) {
    let m;
    while ((m = p.re.exec(codeOnly)) !== null) {
      ctx.errors.push(`line ${lineAt(src, jsOffset + m.index)}: ${p.msg}`);
    }
  }

  const strUrlRe = /(?:https?:\/\/|(?:^|[^:\w/])\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  for (const s of strings) {
    let m;
    while ((m = strUrlRe.exec(s.text)) !== null) {
      ctx.errors.push(`line ${lineAt(src, s.offset + m.index)}: external URL in <script> string forbidden (must be self-contained)`);
    }
  }
}

function lintSource(src, ctx) {
  // Extract CSS/script blocks outside HTML comments
  const noComments = stripHtmlComments(src);
  const blockRe = new RegExp(`<(style|script)\\b${ATTR_SRC}>([\\s\\S]*?)<\\/\\1>`, "gi");
  let htmlOnly = "";
  let last = 0;
  let bm;
  while ((bm = blockRe.exec(noComments)) !== null) {
    htmlOnly += noComments.slice(last, bm.index);
    htmlOnly += maskKeepNewlines(bm[0]);
    last = bm.index + bm[0].length;
    const blockTag = bm[1].toLowerCase();
    const rawBlockAttrs = bm[2] || "";
    const blockAttrsOffset = bm.index + 1 + bm[1].length;
    const bodyOffset = blockAttrsOffset + rawBlockAttrs.length + 1;
    if (blockTag === "style") {
      checkCssExternalUrls(bm[3], bodyOffset, src, ctx);
      walkCssRules(bm[3], (rule) => {
        const decls = splitCssDeclarations(rule.body, bodyOffset + rule.bodyOffset);
        lintCssDeclarations(decls, "<style>", rule.selector, null, src, ctx);
      });
    } else if (blockTag === "script") {
      checkTagAttrsForExternalUrls("script", rawBlockAttrs, blockAttrsOffset, src, ctx);
      lintScriptBody(bm[3], bodyOffset, src, ctx);
    }
  }
  htmlOnly += noComments.slice(last);

  // HTML/SVG tags: Gate 3 URL attributes/embeds + inline style= attributes (Gates 1, 2, 3, 4)
  const tagRe = new RegExp(`<([a-zA-Z][\\w:-]*)\\b(${ATTR_SRC})\\/?>`, "g");
  let tm;
  while ((tm = tagRe.exec(htmlOnly)) !== null) {
    const tagName = tm[1].toLowerCase();
    const rawAttrs = tm[2] || "";
    const attrsOffset = tm.index + 1 + tm[1].length;
    checkTagAttrsForExternalUrls(tagName, rawAttrs, attrsOffset, src, ctx);
    const styleAttrRe = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
    let sm;
    while ((sm = styleAttrRe.exec(rawAttrs)) !== null) {
      const val = sm[1] ?? sm[2] ?? sm[3] ?? "";
      const quoteAdjust = sm[1] !== undefined || sm[2] !== undefined ? 1 : 0;
      const valOffset = attrsOffset + sm.index + sm[0].indexOf("=") + 1;
      const eqTail = sm[0].slice(sm[0].indexOf("=") + 1);
      const leadSpace = eqTail.length - eqTail.trimStart().length;
      const exactOffset = valOffset + leadSpace + quoteAdjust;
      checkCssExternalUrls(val, exactOffset, src, ctx);
      const decls = splitCssDeclarations(val, exactOffset);
      lintCssDeclarations(decls, "style attribute", null, tagName, src, ctx);
    }
  }

  // Raw <svg> viewBox (Gate 5) + SVG fill/stroke/stop-color hardcoded colors (Gate 4)
  const rawSvgRe = new RegExp(`<svg\\b${ATTR_SRC}\\/?>`, "gi");
  let m;
  while ((m = rawSvgRe.exec(htmlOnly)) !== null) {
    if (!/\bviewBox\s*=/i.test(m[1])) {
      ctx.errors.push(`line ${lineAt(src, m.index)}: raw <svg> missing viewBox attribute`);
    }
  }

  const svgBlockRe = new RegExp(`<svg\\b${ATTR_SRC}>([\\s\\S]*?)<\\/svg>`, "gi");
  let svgMatch;
  while ((svgMatch = svgBlockRe.exec(htmlOnly)) !== null) {
    const svgSlice = svgMatch[0];
    const svgBase = svgMatch.index;
    const innerTagRe = new RegExp(`<([a-zA-Z][\\w:-]*)\\b(${ATTR_SRC})\\/?>`, "g");
    let itm;
    while ((itm = innerTagRe.exec(svgSlice)) !== null) {
      const rawAttrs = itm[2] || "";
      const attrsOffset = svgBase + itm.index + 1 + itm[1].length;
      const paintRe = /\b(fill|stroke|stop-color)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
      let pm;
      while ((pm = paintRe.exec(rawAttrs)) !== null) {
        const attrName = pm[1].toLowerCase();
        const val = pm[2] ?? pm[3] ?? pm[4] ?? "";
        const quoteAdjust = pm[2] !== undefined || pm[3] !== undefined ? 1 : 0;
        const eqTail = pm[0].slice(pm[0].indexOf("=") + 1);
        const leadSpace = eqTail.length - eqTail.trimStart().length;
        const valOffset = attrsOffset + pm.index + pm[0].indexOf("=") + 1 + leadSpace + quoteAdjust;
        checkHardcodedColors(val, valOffset, `SVG ${attrName} attribute`, src, ctx);
      }
    }
  }
}

function validateStrictContainers(inner, innerOffset, src, ctx) {
  const containerRules = [
    ["ib-kpis", ["ib-kpi"]],
    ["ib-bars", ["ib-bar"]],
    ["ib-trend", ["ib-point"]],
    ["ib-flow", ["ib-node", "ib-edge"]],
    ["ib-lanes", ["ib-lane"]],
    ["ib-stepper", ["ib-stage"]],
    ["ib-picker", ["ib-option"]],
  ];
  for (const [container, allowed] of containerRules) {
    const containerRe = new RegExp(`<${container}\\b${ATTR_SRC}>([\\s\\S]*?)<\\/${container}>`, "g");
    let cm;
    while ((cm = containerRe.exec(inner)) !== null) {
      const prefixLen = 1 + container.length + (cm[1] || "").length + 1;
      const bodyOffset = innerOffset + cm.index + prefixLen;
      let rest = cm[2];
      for (const child of allowed) {
        const childRe = new RegExp(`<${child}\\b${ATTR_SRC}(?:\\/>|>([\\s\\S]*?)<\\/${child}>)`, "g");
        rest = rest.replace(childRe, (full, attrsRaw, childBody, matchIdx) => {
          if (child === "ib-lane" && childBody !== undefined) {
            const laneOffset = bodyOffset + matchIdx + 1 + child.length + (attrsRaw || "").length + 1;
            const stepRe = new RegExp(`<ib-step\\b${ATTR_SRC}(?:\\/>|>([\\s\\S]*?)<\\/ib-step>)`, "g");
            const laneRest = childBody.replace(stepRe, maskKeepNewlines);
            for (const stray of laneRest.matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
              ctx.errors.push(`line ${lineAt(src, laneOffset + stray.index)} <ib-lane>: unknown or misplaced ${stray[0]}> tag`);
            }
          } else if (child === "ib-option" && childBody !== undefined) {
            const optOffset = bodyOffset + matchIdx + 1 + child.length + (attrsRaw || "").length + 1;
            const previewRe = new RegExp(`<ib-preview\\b${ATTR_SRC}>([\\s\\S]*?)<\\/ib-preview>`, "g");
            const optRest = childBody.replace(previewRe, (pFull, pAttrs, pBody, pIdx) => {
              const pOffset = optOffset + pIdx + 1 + "ib-preview".length + (pAttrs || "").length + 1;
              for (const stray of (pBody || "").matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
                ctx.errors.push(`line ${lineAt(src, pOffset + stray.index)} <ib-preview>: unknown or misplaced ${stray[0]}> tag`);
              }
              return maskKeepNewlines(pFull);
            });
            for (const stray of optRest.matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
              ctx.errors.push(`line ${lineAt(src, optOffset + stray.index)} <ib-option>: unknown or misplaced ${stray[0]}> tag`);
            }
          } else if (child !== "ib-stage" && childBody !== undefined) {
            const childOffset = bodyOffset + matchIdx + 1 + child.length + (attrsRaw || "").length + 1;
            for (const stray of childBody.matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
              ctx.errors.push(`line ${lineAt(src, childOffset + stray.index)} <${child}>: unknown or misplaced ${stray[0]}> tag`);
            }
          }
          return maskKeepNewlines(full);
        });
      }
      for (const stray of rest.matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
        ctx.errors.push(`line ${lineAt(src, bodyOffset + stray.index)} <${container}>: unknown or misplaced ${stray[0]}> tag`);
      }
    }
  }

  const figRe = new RegExp(`<ib-figure\\b${ATTR_SRC}(?:\\/>|>([\\s\\S]*?)<\\/ib-figure>)`, "g");
  let fm;
  while ((fm = figRe.exec(inner)) !== null) {
    if (fm[2] === undefined) continue;
    const prefixLen = 1 + "ib-figure".length + (fm[1] || "").length + 1;
    const bodyOffset = innerOffset + fm.index + prefixLen;
    const previewRe = new RegExp(`<ib-preview\\b${ATTR_SRC}>([\\s\\S]*?)<\\/ib-preview>`, "g");
    const figRest = fm[2].replace(previewRe, (pFull, pAttrs, pBody, pIdx) => {
      const pOffset = bodyOffset + pIdx + 1 + "ib-preview".length + (pAttrs || "").length + 1;
      for (const stray of (pBody || "").matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
        ctx.errors.push(`line ${lineAt(src, pOffset + stray.index)} <ib-preview>: unknown or misplaced ${stray[0]}> tag`);
      }
      return maskKeepNewlines(pFull);
    });
    for (const stray of figRest.matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
      ctx.errors.push(`line ${lineAt(src, bodyOffset + stray.index)} <ib-figure>: unknown or misplaced ${stray[0]}> tag`);
    }
  }
}

const BLOCK_HANDLERS = {
  "ib-kpis": renderKpis,
  "ib-bars": renderBars,
  "ib-flow": renderFlow,
  "ib-lanes": renderLanes,
  "ib-stepper": renderStepper,
  "ib-trend": renderTrend,
  "ib-picker": renderPicker,
  "ib-figure": renderFigure,
  "ib-details": renderDetails,
};

function findBalancedClose(text, tag, fromIdx) {
  const re = new RegExp(`<!--[\\s\\S]*?-->|<(\\/?)(${tag})(?=[\\s/>])${ATTR_SRC}(\\/?)>`, "g");
  re.lastIndex = fromIdx;
  let depth = 1;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[2] === undefined) continue;
    const isClose = m[1] === "/";
    const isSelf = m[4] === "/";
    if (isClose) {
      depth -= 1;
      if (depth === 0) {
        return { bodyEnd: m.index, closeEnd: m.index + m[0].length };
      }
    } else if (!isSelf) {
      depth += 1;
    }
  }
  return null;
}

// Expand <ib-*> blocks at a single nesting level (recursing into <ib-section> and <ib-grid>),
// then report any remaining unknown or misplaced <ib-*> tags with their exact source line.
function expandBlocks(text, baseOffset, src, ctx) {
  const unexpanded = text;
  const edits = [];
  const openRe = new RegExp(
    `<!--[\\s\\S]*?-->|<(ib-(?:kpis|bars|flow|lanes|stepper|trend|picker|figure|details|section|grid))(?=[\\s/>])${ATTR_SRC}(\\/?)>`,
    "g"
  );
  let out = "";
  let cursor = 0;
  let m;
  while ((m = openRe.exec(text)) !== null) {
    if (m[1] === undefined) continue;
    const tag = m[1];
    const rawAttrs = m[2] || "";
    const isSelfClosing = m[3] === "/";
    const blockStart = m.index;
    const openEnd = m.index + m[0].length;

    let body = "";
    let bodyRelOffset = openEnd;
    let blockEnd = openEnd;

    if (isSelfClosing) {
      if (tag !== "ib-figure") {
        openRe.lastIndex = openEnd;
        continue;
      }
    } else if (tag === "ib-section" || tag === "ib-grid" || tag === "ib-details") {
      const close = findBalancedClose(text, tag, openEnd);
      if (!close) {
        openRe.lastIndex = openEnd;
        continue;
      }
      body = text.slice(openEnd, close.bodyEnd);
      blockEnd = close.closeEnd;
    } else {
      const closeRe = new RegExp(`<\\/${tag}>`, "g");
      closeRe.lastIndex = openEnd;
      const cm = closeRe.exec(text);
      if (!cm) {
        openRe.lastIndex = openEnd;
        continue;
      }
      body = text.slice(openEnd, cm.index);
      blockEnd = cm.index + cm[0].length;
    }

    out += text.slice(cursor, blockStart);
    const outStart = out.length;
    const attrs = parseAttrs(rawAttrs);
    let rendered = "";
    let handledByRecursion = false;
    if (tag === "ib-section") {
      rendered = renderSection(attrs, body, baseOffset + blockStart, src, ctx, baseOffset + bodyRelOffset);
      handledByRecursion = true;
    } else if (tag === "ib-grid") {
      const cls = attrs.cols === "2" || !attrs.cols ? "ib-grid-2" : "ib-stack";
      rendered = `<div class="${cls}">${expandBlocks(body, baseOffset + bodyRelOffset, src, ctx)}</div>`;
      handledByRecursion = true;
    } else if (tag === "ib-details" || tag === "ib-stepper") {
      rendered = BLOCK_HANDLERS[tag](attrs, body, baseOffset + blockStart, src, ctx, baseOffset + bodyRelOffset);
      handledByRecursion = true;
    } else {
      rendered = BLOCK_HANDLERS[tag](attrs, body, baseOffset + blockStart, src, ctx, baseOffset + bodyRelOffset);
    }

    const bodyOld = bodyRelOffset - blockStart;
    const bodyNew = !handledByRecursion && body.trim() && rendered.split(body).length === 2 ? rendered.indexOf(body) : -1;
    edits.push({
      start: outStart,
      oldLen: blockEnd - blockStart,
      newLen: rendered.length,
      bodyOld,
      bodyNew,
      bodyLen: body.length,
      handledByRecursion,
    });
    out += rendered;
    cursor = blockEnd;
    openRe.lastIndex = blockEnd;
  }
  out += text.slice(cursor);

  // A stray inside a block's generated output (a stage or option body) is found again in the
  // source block by order of appearance. Containers and recursive wrappers already report their
  // own strays, so a tag already reported on the same line is not reported twice.
  const strayCount = new Map();
  for (const stray of stripHtmlComments(out).matchAll(/<\/?ib-[a-z0-9-]+/gi)) {
    let { at, block } = mapToUnexpanded(stray.index, edits);
    if (block !== undefined) {
      if (edits[block].handledByRecursion) continue;
      const blockStart = mapToUnexpanded(edits[block].start, edits, block).at ?? 0;
      const key = `${block}:${stray[0]}`;
      const nth = strayCount.get(key) ?? 0;
      strayCount.set(key, nth + 1);
      at = blockStart - 1;
      for (let i = 0; i <= nth && at !== -1; i++) at = unexpanded.indexOf(stray[0], at + 1);
      if (at === -1) at = blockStart;
    }
    const line = lineAt(src, baseOffset + at);
    if (ctx.errors.some((e) => e.startsWith(`line ${line} `) && e.includes(`${stray[0]}>`))) continue;
    ctx.errors.push(`line ${line}: unknown or misplaced ${stray[0]}> tag`);
  }

  return out;
}

function mapToUnexpanded(index, edits, upto = edits.length) {
  let x = index;
  for (let k = upto - 1; k >= 0; k--) {
    const e = edits[k];
    if (x < e.start) continue;
    if (x >= e.start + e.newLen) {
      x += e.oldLen - e.newLen;
      continue;
    }
    const rel = x - e.start;
    if (e.bodyNew < 0 || rel < e.bodyNew || rel >= e.bodyNew + e.bodyLen) return { block: k };
    x = e.start + e.bodyOld + (rel - e.bodyNew);
  }
  return { at: x };
}

export function compileSource(rawSrc, options = {}) {
  const src = encodeBracketsInAttrValues(rawSrc);
  const standalone = Boolean(options.standalone);
  const theme = options.theme ?? "auto";
  const webmcp = Boolean(options.webmcp);
  const ctx = {
    errors: [],
    warnings: [],
    stageFocusChecks: [],
    baseDir: options.baseDir || null,
    lang: "en",
    inlinedImageBytes: 0,
    hasStepper: false,
    hasPicker: false,
    hasArena: false,
    arenaCount: 0,
    stats: {
      srcLines: src.split("\n").length,
      figures: 0,
      interactive: 0,
    },
  };
  if (!VALID_THEMES.has(theme)) {
    ctx.errors.push(`invalid theme "${theme}" (expected auto, dark or light)`);
  }
  if (webmcp && !standalone) {
    ctx.errors.push("--webmcp requires standalone mode");
  }

  let title = "Inline Brief";
  let lang = "en";
  let inner = src;
  let innerOffset = 0;

  const pageRe = new RegExp(`<ib-page\\b${ATTR_SRC}>([\\s\\S]*?)<\\/ib-page>`, "i");
  const pageMatch = pageRe.exec(src);
  if (pageMatch) {
    const before = stripHtmlComments(src.slice(0, pageMatch.index));
    const after = stripHtmlComments(src.slice(pageMatch.index + pageMatch[0].length));
    if (before.trim()) {
      const idx = before.search(/\S/);
      ctx.errors.push(`line ${lineAt(src, idx)}: unexpected content outside <ib-page>`);
    }
    if (after.trim()) {
      const idx = pageMatch.index + pageMatch[0].length + after.search(/\S/);
      ctx.errors.push(`line ${lineAt(src, idx)}: unexpected content outside <ib-page>`);
    }
    const attrs = parseAttrs(pageMatch[1]);
    title = attrs.title || title;
    lang = attrs.lang || lang;
    ctx.lang = lang;
    inner = pageMatch[2];
    innerOffset = pageMatch.index + 1 + "ib-page".length + (pageMatch[1] || "").length + 1;
  } else {
    const nonComment = stripHtmlComments(src);
    if (nonComment.trim()) {
      const idx = nonComment.search(/\S/);
      ctx.errors.push(`line ${lineAt(src, idx)}: content outside <ib-page> is forbidden (wrap the brief in <ib-page>...</ib-page>)`);
    }
  }

  // Extract optional custom <style> inside source so we can append it cleanly
  const customStyles = [];
  inner = inner.replace(new RegExp(`<style\\b${ATTR_SRC}>([\\s\\S]*?)<\\/style>`, "gi"), (full, rawAttrs, css) => {
    customStyles.push({ text: css });
    return maskKeepNewlines(full);
  });

  lintSource(src, ctx);
  validateStrictContainers(inner, innerOffset, src, ctx);
  inner = expandBlocks(inner, innerOffset, src, ctx);

  // Warn on dangling focus keys in <ib-stage> and .ib-ref
  const allFocusKeys = new Set();
  const nonRefFocusKeys = new Set();
  const focusElRe = new RegExp(`<([a-zA-Z][\\w:-]*)\\b(${ATTR_SRC})>`, "g");
  let fm;
  while ((fm = focusElRe.exec(inner)) !== null) {
    const attrs = parseAttrs(fm[2] || "");
    if (!attrs["data-focus"]) continue;
    const keys = parseFocusKeys(attrs["data-focus"]);
    const isRef = /\bib-ref\b/.test(attrs.class || "");
    for (const k of keys) {
      allFocusKeys.add(k);
      if (!isRef) nonRefFocusKeys.add(k);
    }
  }
  for (const check of ctx.stageFocusChecks) {
    for (const k of check.keys) {
      if (!allFocusKeys.has(k)) {
        ctx.warnings.push(`line ${check.line} <ib-stage>: dangling focus key "${k}" matches no element`);
      }
    }
  }
  const refRe = new RegExp(`<([a-zA-Z][\\w:-]*)\\b(${ATTR_SRC})>`, "g");
  let rm;
  while ((rm = refRe.exec(src)) !== null) {
    const attrs = parseAttrs(rm[2] || "");
    if (!attrs["data-focus"] || !/\bib-ref\b/.test(attrs.class || "")) continue;
    for (const k of parseFocusKeys(attrs["data-focus"])) {
      if (!nonRefFocusKeys.has(k)) {
        ctx.warnings.push(`line ${lineAt(src, rm.index)} .ib-ref: dangling focus key "${k}" matches no target element`);
      }
    }
  }
  if (ctx.inlinedImageBytes > MAX_TOTAL_IMAGE_BYTES) {
    ctx.errors.push(
      `total inlined images ${(ctx.inlinedImageBytes / (1024 * 1024)).toFixed(2)} MiB raw (~${((ctx.inlinedImageBytes * 4) / (3 * 1024 * 1024)).toFixed(2)} MiB base64) exceed the 6 MiB page budget; resize or convert thumbnails to WebP (<= 640px wide)`
    );
  } else if (ctx.inlinedImageBytes > WARN_TOTAL_IMAGE_BYTES) {
    ctx.warnings.push(
      `total inlined images ${(ctx.inlinedImageBytes / (1024 * 1024)).toFixed(2)} MiB raw (~${((ctx.inlinedImageBytes * 4) / (3 * 1024 * 1024)).toFixed(2)} MiB base64) may slow inline preview; consider resizing thumbnails to WebP <= 640px`
    );
  }

  const hasStepper = Boolean(ctx.hasStepper);
  const hasPicker = Boolean(ctx.hasPicker);
  const hasArena = Boolean(ctx.hasArena);
  delete ctx.stageFocusChecks;
  delete ctx.baseDir;
  delete ctx.lang;
  delete ctx.inlinedImageBytes;
  delete ctx.hasStepper;
  delete ctx.hasPicker;
  delete ctx.hasArena;
  delete ctx.arenaCount;

  const baseCss = readFileSync(resolve(KIT_DIR, "base.css"), "utf8");
  const standaloneCss = standalone ? readFileSync(resolve(KIT_DIR, "standalone.css"), "utf8") : "";
  const runtimeJs = assembleRuntime({ hasStepper, hasPicker, hasArena, standalone });
  const webmcpJs = webmcp ? readFileSync(resolve(KIT_DIR, "webmcp.js"), "utf8") : "";
  const htmlThemeAttr = standalone && theme !== "auto" && VALID_THEMES.has(theme) ? ` data-theme="${theme}"` : "";
  const isZh = /^zh\b/i.test(lang);
  const lightLabel = isZh ? "浅色" : "Light";
  const darkLabel = isZh ? "深色" : "Dark";
  const themeAria = isZh ? "切换深浅色主题" : "Toggle color theme";
  const initThemeLabel = theme === "dark" ? lightLabel : theme === "light" ? darkLabel : isZh ? "主题" : "Theme";
  const bodyHtml = standalone
    ? `<main class="ib-standalone-shell">
<header class="ib-standalone-bar">
  <h1 class="ib-standalone-title">${escHtml(title)}</h1>
  <button type="button" class="ib-btn ib-theme-toggle" data-act="theme" data-light-label="${lightLabel}" data-dark-label="${darkLabel}" aria-label="${themeAria}">${initThemeLabel}</button>
</header>
<div class="ib-stack">
${inner.trim()}
</div>
</main>`
    : `<div class="ib-stack">
${inner.trim()}
</div>`;

  const html = `<!DOCTYPE html>
<html lang="${escHtml(lang)}"${htmlThemeAttr}>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="generator" content="inline-brief ${escHtml(VERSION)}" />
<title>${escHtml(title)}</title>
<style>
${standalone ? `${standaloneCss.trim()}\n\n` : ""}${baseCss.trim()}
${customStyles.map((c) => `\n/* Page-specific styles */\n${c.text.trim()}`).join("\n")}
</style>
</head>
<body>
${bodyHtml}
<script>
${runtimeJs.trim()}${webmcp ? `\n${webmcpJs.trim()}` : ""}
</script>
</body>
</html>
`;

  ctx.stats.outBytes = Buffer.byteLength(html, "utf8");
  return { html, ...ctx };
}

function main() {
  const args = process.argv.slice(2);
  const usage = "Usage: inline-brief <input.src.html> [output.html] [--check] [--standalone [--theme auto|dark|light] [--webmcp]]";
  if (args.includes("--version")) {
    console.log(VERSION);
    process.exit(0);
  }
  if (args.includes("--help")) {
    console.log(usage);
    process.exit(0);
  }
  let checkOnly = false;
  let standalone = false;
  let theme = "auto";
  let themeExplicit = false;
  let webmcp = false;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--check") {
      checkOnly = true;
    } else if (a === "--standalone") {
      standalone = true;
    } else if (a === "--webmcp") {
      webmcp = true;
    } else if (a === "--theme" || a.startsWith("--theme=")) {
      themeExplicit = true;
      theme = a === "--theme" ? args[++i] : a.slice("--theme=".length);
      if (!theme || !VALID_THEMES.has(theme)) {
        console.error(`ERROR invalid --theme value ${JSON.stringify(theme ?? "")}; expected auto, dark or light.`);
        console.error(usage);
        process.exit(2);
      }
    } else if (a.startsWith("--")) {
      console.error(`ERROR unknown option: ${a}`);
      console.error(usage);
      process.exit(2);
    } else {
      positional.push(a);
    }
  }
  if (themeExplicit && !standalone) {
    console.error("ERROR --theme requires --standalone.");
    console.error(usage);
    process.exit(2);
  }
  if (webmcp && !standalone) {
    console.error("ERROR --webmcp requires --standalone.");
    console.error(usage);
    process.exit(2);
  }
  if (!positional.length || positional.length > 2) {
    console.error(usage);
    process.exit(2);
  }
  const inputPath = resolve(positional[0]);
  const outputPath = positional[1]
    ? resolve(positional[1])
    : inputPath.replace(/\.src\.html$/i, ".html");

  let src;
  try {
    src = readFileSync(inputPath, "utf8");
  } catch (err) {
    console.error(`ERROR cannot read ${inputPath}: ${err.code ?? err.message}`);
    process.exit(2);
  }
  const res = compileSource(src, { baseDir: dirname(inputPath), standalone, theme, webmcp });

  for (const w of res.warnings) console.warn(`WARN  ${w}`);
  for (const e of res.errors) console.error(`ERROR ${e}`);

  if (res.errors.length > 0) {
    console.error(`FAIL  ${res.errors.length} error(s), ${res.warnings.length} warning(s) — output not written.`);
    process.exit(1);
  }

  if (!checkOnly) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, res.html, "utf8");
  }

  console.log(
    `OK    ${res.stats.figures} figure(s) · ${res.stats.interactive} interactive · ${res.stats.srcLines} src lines → ${(res.stats.outBytes / 1024).toFixed(1)} KiB${checkOnly ? " (check only)" : ` → ${outputPath}`}`
  );
}

function isCliEntry() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isCliEntry()) {
  main();
}
