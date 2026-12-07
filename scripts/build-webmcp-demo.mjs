#!/usr/bin/env node
// Repository tooling (not published inside skills/): builds docs/webmcp-demo.html from
// docs/webmcp-demo.src.html compiled with `--standalone --webmcp`, adding ONLY to this public
// demo page a non-clobbering W3C WebMCP demo shim and the right-side Agent Console.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileSource } from "../skills/inline-brief/scripts/compile.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_PATH = resolve(ROOT, "docs/webmcp-demo.src.html");
const OUT_PATH = resolve(ROOT, "docs/webmcp-demo.html");

const src = readFileSync(SRC_PATH, "utf8");
const compiled = compileSource(src, {
  baseDir: dirname(SRC_PATH),
  standalone: true,
  theme: "auto",
  webmcp: true,
});

if (compiled.errors.length > 0) {
  for (const e of compiled.errors) console.error("ERROR", e);
  process.exit(1);
}

const DEMO_CSS = `
/* Public WebMCP Demo layout & console (demo wrapper only; never emitted by --webmcp itself) */
.ib-standalone-shell {
  max-width: 1180px;
}
.wmcp-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr);
  gap: 16px;
  align-items: start;
}
.wmcp-console {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius, 10px);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: sticky;
  top: 14px;
}
.wmcp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.wmcp-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--foreground);
}
.wmcp-badge {
  font-size: 11px;
  font-family: var(--font-mono);
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--secondary);
  color: var(--muted-foreground);
}
.wmcp-badge.is-native {
  border-color: var(--success);
  color: var(--success);
}
.wmcp-badge.is-shim {
  border-color: var(--info);
  color: var(--info);
}
.wmcp-sub {
  margin: 0;
  font-size: 12px;
  color: var(--muted-foreground);
  line-height: 1.45;
}
.wmcp-steps {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.wmcp-step-btn {
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--secondary);
  color: var(--foreground);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.wmcp-step-btn:hover {
  border-color: var(--info);
}
.wmcp-step-btn.is-warn:hover {
  border-color: var(--warning);
}
.wmcp-step-tag {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  color: var(--muted-foreground);
  flex-shrink: 0;
}
.wmcp-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.wmcp-form label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: var(--muted-foreground);
}
.wmcp-form .wmcp-full {
  grid-column: 1 / -1;
}
.wmcp-form select,
.wmcp-form input {
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--input, var(--border));
  background: var(--background);
  color: var(--foreground);
  font-size: 12px;
  font-family: inherit;
}
.wmcp-run-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.wmcp-log-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--muted-foreground);
  padding-top: 8px;
  border-top: 1px solid var(--border);
}
.wmcp-log {
  margin: 0;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--code-background, var(--secondary));
  color: var(--code-foreground, var(--foreground));
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.45;
  max-height: 280px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.wmcp-tools-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.wmcp-tool-chip {
  font-family: var(--font-mono);
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--accent-surface, var(--secondary));
  color: var(--accent-surface-foreground, var(--info));
  border: 1px solid var(--border);
}
.wmcp-guide {
  border-top: 1px solid var(--border);
  padding-top: 8px;
  font-size: 11.5px;
  color: var(--muted-foreground);
}
.wmcp-guide summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--foreground);
}
.wmcp-guide pre {
  margin: 6px 0;
  padding: 8px;
  border-radius: 6px;
  background: var(--code-background, var(--secondary));
  color: var(--code-foreground, var(--foreground));
  font-family: var(--font-mono);
  font-size: 10.5px;
  overflow-x: auto;
}
.ib-opt[data-ib-author="agent"]::after {
  content: "Agent proposal";
  display: inline-block;
  margin-top: 6px;
  font-size: 10.5px;
  font-family: var(--font-mono);
  color: var(--info);
}
.ib-opt[data-ib-author="human"]::after {
  content: "Human locked";
  display: inline-block;
  margin-top: 6px;
  font-size: 10.5px;
  font-family: var(--font-mono);
  color: var(--success);
}
@media (max-width: 860px) {
  .wmcp-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .wmcp-console {
    position: static;
  }
}
`;

// Runs BEFORE the compiled runtime+webmcp script so the demo can observe a real native/extension
// document.modelContext if present, or supply a W3C-signature-compliant local shim for any browser.
const DEMO_PRE_SCRIPT = `(() => {
  const registry = new Map();
  const nativeHost =
    typeof document !== "undefined" &&
    document.modelContext &&
    typeof document.modelContext.registerTool === "function";

  function trackTool(def, opts) {
    registry.set(def.name, def);
    if (opts && opts.signal) {
      if (opts.signal.aborted) {
        registry.delete(def.name);
        return;
      }
      opts.signal.addEventListener("abort", () => registry.delete(def.name), { once: true });
    }
  }

  if (nativeHost) {
    const origRegister = document.modelContext.registerTool.bind(document.modelContext);
    document.modelContext.registerTool = function wrappedRegisterTool(def, opts) {
      trackTool(def, opts);
      return origRegister(def, opts);
    };
  } else {
    const shim = {
      async registerTool(def, opts) {
        if (!def || typeof def.name !== "string" || typeof def.execute !== "function") {
          throw new TypeError("Invalid WebMCP tool definition");
        }
        trackTool(def, opts);
      },
      waitForToolsUntil(promise) {
        return Promise.resolve(promise);
      },
      listTools() {
        return Array.from(registry.values()).map(({ name, description, inputSchema, annotations }) => ({
          name,
          description,
          inputSchema,
          annotations,
        }));
      },
      async executeTool(name, args, opts) {
        const def = registry.get(name);
        if (!def) throw new Error("Unknown WebMCP tool: " + name);
        const signal = opts && opts.signal ? opts.signal : new AbortController().signal;
        return def.execute(args || {}, { signal });
      },
    };
    try {
      Object.defineProperty(document, "modelContext", {
        value: shim,
        configurable: true,
        writable: true,
      });
    } catch {
      document.modelContext = shim;
    }
  }

  window.__webmcpDemoHost = {
    mode: nativeHost ? "native" : "shim",
    listTools: () =>
      Array.from(registry.values()).map(({ name, description, inputSchema, annotations }) => ({
        name,
        description,
        inputSchema,
        annotations,
      })),
    async invoke(name, args) {
      const def = registry.get(name);
      if (!def) throw new Error("Tool not registered: " + name);
      return def.execute(args || {}, { signal: new AbortController().signal });
    },
  };
})();`;

const DEMO_CONSOLE_HTML = `<aside class="wmcp-console" aria-label="WebMCP Agent Simulator">
  <div class="wmcp-head">
    <h2 class="wmcp-title">WebMCP Agent Console</h2>
    <span class="wmcp-badge" id="wmcp-host-badge">Checking host...</span>
  </div>
  <p class="wmcp-sub">Calls the exact W3C <code>document.modelContext</code> tools registered by <code>--standalone --webmcp</code>. Mark any card on the left first, then test Step 3 to trigger the Human Priority Lock.</p>
  <div class="wmcp-tools-list" id="wmcp-tools-list"></div>

  <div class="wmcp-steps">
    <button type="button" class="wmcp-step-btn" id="wmcp-btn-read">
      <span>1. Agent reads picker state</span>
      <span class="wmcp-step-tag">get_picker_state</span>
    </button>
    <button type="button" class="wmcp-step-btn" id="wmcp-btn-propose">
      <span>2. Agent proposes on an untouched card</span>
      <span class="wmcp-step-tag">propose_decision</span>
    </button>
    <button type="button" class="wmcp-step-btn is-warn" id="wmcp-btn-conflict">
      <span>3. Agent tries overwriting your locked card</span>
      <span class="wmcp-step-tag">human_locked</span>
    </button>
  </div>

  <form class="wmcp-form" id="wmcp-manual-form">
    <label>Option
      <select id="wmcp-opt">
        <option value="A">A · Edge Cache</option>
        <option value="B">B · Drop Polling</option>
        <option value="C">C · Schema Gate</option>
        <option value="D">D · Auto-Merge Majors</option>
      </select>
    </label>
    <label>Decision
      <select id="wmcp-dec">
        <option value="like">like (Shortlist)</option>
        <option value="skip">skip (Skip)</option>
        <option value="clear">clear (Clear proposal)</option>
      </select>
    </label>
    <label class="wmcp-full">Agent note
      <input type="text" id="wmcp-note" value="Suggested by WebMCP agent after checking blast radius" />
    </label>
    <div class="wmcp-full wmcp-run-row">
      <button type="submit" class="ib-btn" id="wmcp-btn-custom">Run propose_decision</button>
    </div>
  </form>

  <div class="wmcp-log-head">
    <span>Wire payload (request &rarr; W3C response)</span>
    <span id="wmcp-last-status">Idle</span>
  </div>
  <pre class="wmcp-log" id="wmcp-log" aria-live="polite">Click any step above to call a registered WebMCP tool.</pre>

  <details class="wmcp-guide">
    <summary>Connect a real MCP client (Claude Desktop / Chrome)</summary>
    <p><strong>Honest prerequisite:</strong> An offline single-file HTML page with zero external scripts cannot be auto-discovered by <code>@mcp-b/webmcp-local-relay</code> on its own. To connect a real MCP client to a <code>--standalone --webmcp</code> page, use one of two paths:</p>
    <ol>
      <li><strong>Browser-native or extension host:</strong> Open the page in Chrome 149+ with WebMCP enabled, or install the MCP-B browser extension (which injects <code>document.modelContext</code> before page scripts run).</li>
      <li><strong>Hosted page + local relay:</strong> Serve the page over HTTP/HTTPS with <code>@mcp-b/global</code> and <code>@mcp-b/webmcp-local-relay</code>'s <code>embed.js</code>, then add the relay to <code>claude_desktop_config.json</code>:</li>
    </ol>
<pre>{
  "mcpServers": {
    "webmcp-local-relay": {
      "command": "npx",
      "args": ["-y", "@mcp-b/webmcp-local-relay@latest"]
    }
  }
}</pre>
  </details>
</aside>`;

const DEMO_POST_SCRIPT = `(() => {
  const host = window.__webmcpDemoHost;
  if (!host) return;
  const badge = document.getElementById("wmcp-host-badge");
  const toolsEl = document.getElementById("wmcp-tools-list");
  const logEl = document.getElementById("wmcp-log");
  const statusEl = document.getElementById("wmcp-last-status");

  if (badge) {
    badge.textContent = host.mode === "native" ? "Native / Extension WebMCP" : "Demo W3C Shim (0-setup)";
    badge.classList.add(host.mode === "native" ? "is-native" : "is-shim");
  }
  if (toolsEl) {
    toolsEl.innerHTML = host
      .listTools()
      .map((t) => '<span class="wmcp-tool-chip">' + t.name + "</span>")
      .join("");
  }

  function parseToolPayload(res) {
    const text = res && res.content && res.content[0] ? res.content[0].text : "";
    try { return JSON.parse(text); } catch { return { raw: text }; }
  }

  async function runAndLog(tool, args) {
    const res = await host.invoke(tool, args);
    const parsed = parseToolPayload(res);
    if (statusEl) {
      statusEl.textContent = parsed.blocked ? "BLOCKED (human_locked)" : parsed.ok ? "OK" : "ERROR";
    }
    if (logEl) {
      logEl.textContent =
        "-> " + tool + "(" + JSON.stringify(args) + ")\\n\\n" + JSON.stringify(parsed, null, 2);
    }
    return parsed;
  }

  document.getElementById("wmcp-btn-read")?.addEventListener("click", () => {
    runAndLog("get_picker_state", {});
  });

  document.getElementById("wmcp-btn-propose")?.addEventListener("click", async () => {
    const snap = parseToolPayload(await host.invoke("get_picker_state", {}));
    const untouched = (snap.options || []).find((o) => !o.humanLocked && !o.decision);
    const target = untouched || (snap.options || []).find((o) => !o.humanLocked);
    if (!target) {
      if (statusEl) statusEl.textContent = "ALL LOCKED";
      if (logEl) logEl.textContent = "Every option is currently human-locked. Clear one card on the left to let the agent propose.";
      return;
    }
    await runAndLog("propose_decision", {
      optionId: target.id,
      decision: target.id === "D" ? "skip" : "like",
      note: target.id === "D" ? "Agent flagged high regression risk" : "Agent shortlisted low-risk win",
    });
  });

  document.getElementById("wmcp-btn-conflict")?.addEventListener("click", async () => {
    const snap = parseToolPayload(await host.invoke("get_picker_state", {}));
    const locked = (snap.options || []).find((o) => o.humanLocked);
    if (!locked) {
      if (statusEl) statusEl.textContent = "PICK FIRST";
      if (logEl) logEl.textContent = "Click Shortlist or Skip on any card on the left first so you hold a Human Priority Lock, then click Step 3 again.";
      return;
    }
    const opposite = locked.decision === "skip" ? "like" : "skip";
    await runAndLog("propose_decision", {
      optionId: locked.id,
      decision: opposite,
      note: "Agent attempted to override human choice",
    });
  });

  document.getElementById("wmcp-manual-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const optionId = document.getElementById("wmcp-opt")?.value || "A";
    const decision = document.getElementById("wmcp-dec")?.value || "like";
    const note = document.getElementById("wmcp-note")?.value || "";
    runAndLog("propose_decision", { optionId, decision, note });
  });
})();`;

let html = compiled.html;
html = html.replace("</style>", `${DEMO_CSS.trim()}\n</style>`);
html = html.replace(
  '<div class="ib-stack">',
  '<div class="wmcp-layout">\n<div class="ib-stack">'
);
html = html.replace(
  "</div>\n</main>",
  `</div>\n${DEMO_CONSOLE_HTML}\n</div>\n</main>`
);
html = html.replace(
  "<script>\n",
  `<script>\n${DEMO_PRE_SCRIPT}\n</script>\n<script>\n`
);
html = html.replace(
  "</script>\n</body>",
  `</script>\n<script>\n${DEMO_POST_SCRIPT}\n</script>\n</body>`
);

writeFileSync(OUT_PATH, html, "utf8");
console.log(`OK    built ${OUT_PATH} (${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KiB)`);
