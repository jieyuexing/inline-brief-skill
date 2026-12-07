"""Headless Chromium E2E check for `--standalone --webmcp` and `docs/webmcp-demo.html`.

Verifies two targets in real Chromium (Playwright):
  1. Pure `--standalone --webmcp` compiled HTML with an injected W3C `document.modelContext` host:
     - zero simulator UI leakage
     - Human marks option A + adds note -> `get_picker_state` reflects live DOM & `humanLocked: true`
     - Agent `propose_decision` on untouched option B succeeds and updates DOM (`data-ib-author="agent"`)
     - Agent `propose_decision` on human-locked option A is rejected (`blocked: true, reason: "human_locked"`) and DOM stays intact
  2. Public 5-second demo `docs/webmcp-demo.html` (1280x900 dark/light + 390x844 dark):
     - zero page/console errors, zero horizontal overflow on 390px mobile
     - full interactive walkthrough via real clicks (Human shortlist A -> Step 1 Read -> Step 2 Agent propose B -> Step 3 Human Priority Lock blocks overwrite of A)
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
COMPILER = ROOT / "skills/inline-brief/scripts/compile.mjs"
DEMO_SRC = ROOT / "docs/webmcp-demo.src.html"
DEMO_HTML = ROOT / "docs/webmcp-demo.html"
ORIGIN = "http://inline-brief-webmcp.test/"

HOST_INJECT = """(() => {
  const tools = new Map();
  let waited = false;
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: {
      async registerTool(def, opts) {
        tools.set(def.name, def);
        if (opts && opts.signal) {
          opts.signal.addEventListener("abort", () => tools.delete(def.name), { once: true });
        }
      },
      waitForToolsUntil(p) { waited = true; return Promise.resolve(p); },
      listTools() { return Array.from(tools.keys()); },
      async executeTool(name, args) {
        const def = tools.get(name);
        if (!def) throw new Error("missing tool " + name);
        return def.execute(args || {}, { signal: new AbortController().signal });
      },
      wasWaited() { return waited; },
    },
  });
})();"""


def assert_check(failed, label, ok, detail=""):
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{'  ' + detail if detail else ''}", flush=True)
    if not ok:
        failed.append(label)


def test_pure_webmcp_output(browser, failed):
    print("[pure --standalone --webmcp + host document.modelContext]", flush=True)
    with tempfile.TemporaryDirectory() as td:
        out_path = Path(td) / "pure-webmcp.html"
        proc = subprocess.run(
            ["node", str(COMPILER), str(DEMO_SRC), str(out_path), "--standalone", "--webmcp"],
            capture_output=True,
            text=True,
            check=False,
        )
        assert_check(failed, "compile --standalone --webmcp exits 0", proc.returncode == 0, proc.stderr.strip())
        html = out_path.read_text(encoding="utf-8")
        assert_check(failed, "pure output contains no demo simulator console", "wmcp-console" not in html)

        page = browser.new_page(viewport={"width": 900, "height": 900}, color_scheme="dark")
        errors = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: m.type == "error" and errors.append(f"console.error: {m.text}"))
        page.add_init_script(HOST_INJECT)
        page.route(ORIGIN + "**", lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=html))
        page.goto(ORIGIN + "pure-webmcp.html", wait_until="load")

        tools = page.evaluate("document.modelContext.listTools()")
        assert_check(failed, "registers 3 W3C tools on document.modelContext", tools == ["get_picker_state", "propose_decision", "set_picker_filter"], str(tools))
        assert_check(failed, "calls waitForToolsUntil", page.evaluate("document.modelContext.wasWaited()"))

        # Human marks A and adds note
        card_a = page.locator('.ib-opt[data-opt-id="A"]')
        card_a.locator('[data-pick-act="like"]').click()
        card_a.locator("[data-pick-note]").fill("human confirmed")

        # Agent reads live state
        snap = page.evaluate("""async () => {
          const r = await document.modelContext.executeTool("get_picker_state", {});
          return JSON.parse(r.content[0].text);
        }""")
        opt_a = next(o for o in snap["options"] if o["id"] == "A")
        assert_check(failed, "get_picker_state reflects human pick & lock", opt_a["decision"] == "like" and opt_a["humanLocked"] is True and opt_a["note"] == "human confirmed", json.dumps(opt_a))

        # Agent proposes on untouched B -> allowed
        res_b = page.evaluate("""async () => {
          const r = await document.modelContext.executeTool("propose_decision", { optionId: "B", decision: "skip", note: "proxy risk" });
          return JSON.parse(r.content[0].text);
        }""")
        card_b = page.locator('.ib-opt[data-opt-id="B"]')
        assert_check(failed, "agent propose on untouched B succeeds and updates DOM", res_b["ok"] is True and "is-skipped" in card_b.get_attribute("class") and card_b.get_attribute("data-ib-author") == "agent", json.dumps(res_b))

        # Agent attempts to overwrite human-locked A -> BLOCKED
        res_a = page.evaluate("""async () => {
          const r = await document.modelContext.executeTool("propose_decision", { optionId: "A", decision: "skip", note: "hijack" });
          return JSON.parse(r.content[0].text);
        }""")
        assert_check(
            failed,
            "Human Priority Lock blocks overwrite of A and keeps DOM intact",
            res_a["ok"] is False and res_a["blocked"] is True and res_a["reason"] == "human_locked"
            and "is-liked" in card_a.get_attribute("class")
            and card_a.locator("[data-pick-note]").input_value() == "human confirmed",
            json.dumps(res_a),
        )
        assert_check(failed, "zero console/page errors", not errors, "; ".join(errors))
        page.close()


def test_public_demo_page(browser, failed):
    html = DEMO_HTML.read_text(encoding="utf-8")
    for width, height, scheme in [(1280, 900, "dark"), (1280, 900, "light"), (390, 844, "dark")]:
        print(f"[docs/webmcp-demo.html {width}px {scheme}]", flush=True)
        page = browser.new_page(viewport={"width": width, "height": height}, color_scheme=scheme)
        errors = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: m.type == "error" and errors.append(f"console.error: {m.text}"))
        page.route(ORIGIN + "**", lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=html))
        page.goto(ORIGIN + "webmcp-demo.html", wait_until="load")

        # Human marks A
        card_a = page.locator('.ib-opt[data-opt-id="A"]')
        card_a.locator('[data-pick-act="like"]').click()

        # Step 1: Read state
        page.locator("#wmcp-btn-read").click()
        log1 = page.locator("#wmcp-log").inner_text()
        assert_check(failed, "Step 1 reads humanLocked state", '"humanLocked": true' in log1 and '"id": "A"' in log1)

        # Step 2: Agent proposes on untouched B
        page.locator("#wmcp-btn-propose").click()
        card_b = page.locator('.ib-opt[data-opt-id="B"]')
        assert_check(failed, "Step 2 agent proposes on untouched B", card_b.get_attribute("data-ib-author") == "agent" and "is-liked" in card_b.get_attribute("class"))

        # Step 3: Agent attempts overwrite of human-locked A -> blocked
        page.locator("#wmcp-btn-conflict").click()
        status = page.locator("#wmcp-last-status").inner_text()
        log3 = page.locator("#wmcp-log").inner_text()
        assert_check(failed, "Step 3 blocked by Human Priority Lock", "BLOCKED" in status and '"reason": "human_locked"' in log3 and "is-liked" in card_a.get_attribute("class"), status)

        if width < 560:
            sw = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert_check(failed, "no mobile horizontal overflow", sw[0] <= sw[1], f"{sw[0]}/{sw[1]}")

        assert_check(failed, "no console/page errors", not errors, "; ".join(errors))
        page.close()


def main():
    failed = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        test_pure_webmcp_output(browser, failed)
        test_public_demo_page(browser, failed)
        browser.close()
    print(f"\n{len(failed)} failed: {', '.join(failed)}" if failed else "\nall WebMCP browser E2E checks passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
