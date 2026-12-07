import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileSource } from "../skills/inline-brief/scripts/compile.mjs";
import { loadPage } from "./support.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMPILER = resolve(ROOT, "skills/inline-brief/scripts/compile.mjs");

const TRIAGE_SRC = `<ib-page title="WebMCP Triage Test" lang="en">
  <ib-picker title="Pick candidates" mode="triage" cols="2">
    <ib-option id="A" title="Alpha" group="Core" sub="Option A"></ib-option>
    <ib-option id="B" title="Beta" group="Core" sub="Option B"></ib-option>
    <ib-option id="C" title="Gamma" group="Extra" sub="Option C"></ib-option>
  </ib-picker>
</ib-page>`;

const SINGLE_SRC = `<ib-page title="WebMCP Single Test" lang="en">
  <ib-picker title="Choose one" mode="single" cols="2">
    <ib-option id="X" title="First" sub="Option X"></ib-option>
    <ib-option id="Y" title="Second" sub="Option Y"></ib-option>
  </ib-picker>
</ib-page>`;

function runCompiledInVm(html, { withModelContext = true } = {}) {
  const registered = new Map();
  let waitForToolsCalled = false;
  const win = { matchMedia: () => ({ matches: false }) };

  const vmProxy = {
    runInNewContext(js, env) {
      env.window = win;
      env.AbortController = AbortController;
      env.CustomEvent = class CustomEvent {
        constructor(type, init = {}) {
          this.type = type;
          this.detail = init.detail;
        }
      };
      win.document = env.document;
      if (withModelContext && !env.document.modelContext) {
        env.document.modelContext = {
          async registerTool(def, opts) {
            assert.equal(typeof def.name, "string");
            assert.equal(typeof def.description, "string");
            assert.equal(typeof def.inputSchema, "object");
            assert.equal(typeof def.execute, "function");
            registered.set(def.name, { def, signal: opts?.signal });
            if (opts?.signal) {
              opts.signal.addEventListener("abort", () => registered.delete(def.name), { once: true });
            }
          },
          waitForToolsUntil(promise) {
            waitForToolsCalled = true;
            return Promise.resolve(promise);
          },
        };
      }
      return vm.runInNewContext(js, env);
    },
  };

  const page = loadPage(html, vmProxy);

  async function invoke(name, args = {}) {
    const entry = registered.get(name);
    assert.ok(entry, `tool "${name}" must be registered`);
    const res = await entry.def.execute(args, { signal: new AbortController().signal });
    assert.ok(Array.isArray(res.content) && res.content[0]?.type === "text");
    return JSON.parse(res.content[0].text);
  }

  return {
    doc: page.doc,
    win,
    page,
    registered,
    invoke,
    get waitForToolsCalled() {
      return waitForToolsCalled;
    },
  };
}

test("webmcp compiler contract: requires --standalone, isolates simulator UI, zero external URLs", () => {
  const bad = compileSource(TRIAGE_SRC, { webmcp: true });
  assert.ok(bad.errors.some((e) => e.includes("--webmcp requires standalone")));

  const plain = compileSource(TRIAGE_SRC, { standalone: true });
  assert.equal(plain.errors.length, 0);
  assert.ok(!plain.html.includes("document.modelContext"), "plain --standalone must not emit webmcp.js");

  const res = compileSource(TRIAGE_SRC, { standalone: true, webmcp: true });
  assert.equal(res.errors.length, 0);
  assert.ok(res.html.includes("document.modelContext"), "must emit W3C document.modelContext registration");
  assert.ok(!res.html.includes("wmcp-console"), "ordinary --webmcp output must not include demo simulator UI");
  assert.ok(!/https?:\/\//i.test(res.html), "must remain zero external URLs");
});

test("webmcp CLI: --webmcp without --standalone exits 2; --standalone --webmcp succeeds", () => {
  const dir = mkdtempSync(join(tmpdir(), "ib-webmcp-"));
  try {
    const srcPath = join(dir, "sample.src.html");
    const outPath = join(dir, "sample.html");
    writeFileSync(srcPath, TRIAGE_SRC, "utf8");

    const fail = spawnSync(process.execPath, [COMPILER, srcPath, outPath, "--webmcp"], { encoding: "utf8" });
    assert.equal(fail.status, 2);
    assert.match(fail.stderr, /--webmcp requires --standalone/);

    const ok = spawnSync(process.execPath, [COMPILER, srcPath, outPath, "--standalone", "--webmcp"], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stderr);
    const out = readFileSync(outPath, "utf8");
    assert.ok(out.includes("get_picker_state"));
    assert.ok(!out.includes("wmcp-console"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("webmcp runtime: registers W3C tools, enforces Human Priority Lock, supports untouched propose & AbortSignal teardown", async () => {
  const { html } = compileSource(TRIAGE_SRC, { standalone: true, webmcp: true });
  const env = runCompiledInVm(html, { withModelContext: true });
  await env.win.__inlineBriefWebMCP.ready;

  assert.equal(env.win.__inlineBriefWebMCP.registered, true);
  assert.equal(env.waitForToolsCalled, true);
  assert.deepEqual([...env.registered.keys()], ["get_picker_state", "propose_decision", "set_picker_filter"]);
  assert.equal(env.registered.get("get_picker_state").def.annotations.readOnlyHint, true);

  // 1) Human clicks Shortlist on A and adds a note on C
  const cardA = env.doc.querySelector('.ib-opt[data-opt-id="A"]');
  const cardB = env.doc.querySelector('.ib-opt[data-opt-id="B"]');
  const cardC = env.doc.querySelector('.ib-opt[data-opt-id="C"]');
  await env.page.click(cardA.querySelector('[data-pick-act="like"]'));
  const noteC = cardC.querySelector("[data-pick-note]");
  noteC.value = "keep for phase 2";
  await env.page.dispatch(noteC, "input");

  // 2) Agent reads state via get_picker_state
  const state1 = await env.invoke("get_picker_state");
  assert.equal(state1.ok, true);
  const optA = state1.options.find((o) => o.id === "A");
  const optB = state1.options.find((o) => o.id === "B");
  const optC = state1.options.find((o) => o.id === "C");
  assert.equal(optA.decision, "like");
  assert.equal(optA.humanLocked, true);
  assert.equal(optA.author, "human");
  assert.equal(optB.humanLocked, false);
  assert.equal(optC.humanLocked, true);
  assert.equal(optC.note, "keep for phase 2");

  // 3) Agent attempts to overwrite human-picked A -> BLOCKED by Human Priority Lock
  const blockedA = await env.invoke("propose_decision", { optionId: "A", decision: "skip", note: "agent override" });
  assert.equal(blockedA.ok, false);
  assert.equal(blockedA.blocked, true);
  assert.equal(blockedA.reason, "human_locked");
  assert.equal(blockedA.humanDecision, "like");
  assert.ok(cardA.classList.contains("is-liked"), "DOM must keep human Shortlist intact");
  assert.ok(!cardA.classList.contains("is-skipped"));

  // 4) Agent attempts to overwrite human-annotated C -> ALSO BLOCKED
  const blockedC = await env.invoke("propose_decision", { optionId: "C", decision: "skip" });
  assert.equal(blockedC.ok, false);
  assert.equal(blockedC.blocked, true);
  assert.equal(blockedC.reason, "human_locked");

  // 5) Agent proposes on untouched B -> SUCCEEDS and marks author=agent
  const appliedB = await env.invoke("propose_decision", { optionId: "B", decision: "like", note: "low risk win" });
  assert.equal(appliedB.ok, true);
  assert.equal(appliedB.blocked, false);
  assert.equal(appliedB.author, "agent");
  assert.ok(cardB.classList.contains("is-liked"));
  assert.ok(cardB.classList.contains("is-agent-proposed"));
  assert.equal(cardB.getAttribute("data-ib-author"), "agent");

  // 6) Human clicks Skip on B -> human takes over and locks B against further agent writes
  await env.page.click(cardB.querySelector('[data-pick-act="skip"]'));
  assert.ok(cardB.classList.contains("is-skipped"));
  assert.ok(!cardB.classList.contains("is-agent-proposed"));
  const blockedB = await env.invoke("propose_decision", { optionId: "B", decision: "like" });
  assert.equal(blockedB.blocked, true);
  assert.equal(blockedB.reason, "human_locked");

  // 7) Filter tool works
  const filt = await env.invoke("set_picker_filter", { group: "Core" });
  assert.equal(filt.ok, true);
  assert.equal(filt.visibleCount, 2);

  // 8) AbortSignal teardown unregisters all tools cleanly
  env.win.__inlineBriefWebMCP.unregister();
  assert.equal(env.registered.size, 0);
});

test("webmcp runtime: single-select mode blocks agent from displacing a human-locked option", async () => {
  const { html } = compileSource(SINGLE_SRC, { standalone: true, webmcp: true });
  const env = runCompiledInVm(html, { withModelContext: true });
  await env.win.__inlineBriefWebMCP.ready;

  const cardX = env.doc.querySelector('.ib-opt[data-opt-id="X"]');
  await env.page.click(cardX.querySelector('[data-pick-act="select"]'));

  const res = await env.invoke("propose_decision", { optionId: "Y", decision: "select" });
  assert.equal(res.ok, false);
  assert.equal(res.blocked, true);
  assert.equal(res.reason, "human_locked");
  assert.equal(res.lockedOptionId, "X");
  assert.ok(cardX.classList.contains("is-selected"), "human selection X must remain selected");
});

test("webmcp runtime: degrades silently when document.modelContext is absent", () => {
  const { html } = compileSource(TRIAGE_SRC, { standalone: true, webmcp: true });
  const env = runCompiledInVm(html, { withModelContext: false });
  assert.equal(env.win.__inlineBriefWebMCP.registered, false);
  assert.equal(env.win.__inlineBriefWebMCP.reason, "no_model_context");
});
