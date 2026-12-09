import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { assembleRuntime, compileSource } from "../skills/inline-brief/scripts/compile.mjs";
import { loadPage } from "./support.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME_DIR = join(ROOT, "skills/inline-brief/kit/runtime");

function loadBehaviors() {
  const src = readFileSync(join(RUNTIME_DIR, "behaviors.js"), "utf8");
  const ctx = {
    document: { activeElement: null, body: null },
  };
  vm.runInNewContext(`${src}\nthis.__exports = { createStore, createRovingGroup, createFocusRecovery };`, ctx);
  return ctx.__exports;
}

async function sendKey(pg, target, key, extra = {}) {
  const state = { defaultPrevented: false, propagationStopped: false };
  const ev = {
    type: "keydown",
    target,
    key,
    get defaultPrevented() {
      return state.defaultPrevented;
    },
    preventDefault() {
      state.defaultPrevented = true;
    },
    stopPropagation() {
      state.propagationStopped = true;
    },
    ...extra,
  };
  for (let n = target; n; n = n.parentNode) {
    for (const fn of n.listeners?.keydown || []) await fn(ev);
    if (state.propagationStopped) break;
  }
  if (!state.propagationStopped) {
    for (const fn of pg.doc.listeners.keydown || []) await fn(ev);
  }
  return state;
}

test("kit/runtime size guard: every runtime module stays <= 450 lines", () => {
  const files = readdirSync(RUNTIME_DIR).filter((f) => f.endsWith(".js"));
  assert.ok(files.length >= 6, "expected modular runtime files");
  for (const file of files) {
    const lines = readFileSync(join(RUNTIME_DIR, file), "utf8").split(/\r?\n/).length;
    assert.ok(lines <= 450, `${file} has ${lines} lines (must be <= 450)`);
  }
  const assembled = assembleRuntime();
  assert.match(assembled, /^\(\(\) => \{/);
  assert.match(assembled, /\}\)\(\);\s*$/);
});

test("behaviors primitive: createStore deduplicates equal updates and unsubscribes cleanly", () => {
  const { createStore } = loadBehaviors();
  const store = createStore("all");
  const seen = [];
  const off = store.subscribe((v) => seen.push(v));
  assert.equal(store.get(), "all");
  store.set("all");
  assert.deepEqual(seen, []);
  store.set("core");
  store.update((prev) => `${prev}-2`);
  assert.deepEqual(seen, ["core", "core-2"]);
  off();
  store.set("other");
  assert.deepEqual(seen, ["core", "core-2"]);
});

test("behaviors primitive: createRovingGroup handles orientation, loop=false, onActivate and editable guard", () => {
  const { createRovingGroup } = loadBehaviors();
  const mkBtn = (tag = "button") => {
    const listeners = {};
    const attrs = {};
    return {
      tagName: tag.toUpperCase(),
      hidden: false,
      disabled: false,
      focused: false,
      listeners,
      getAttribute: (k) => attrs[k] ?? null,
      setAttribute: (k, v) => { attrs[k] = String(v); },
      addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
      focus() { this.focused = true; },
      fire(type, ev) { for (const fn of listeners[type] || []) fn({ target: this, ...ev }); },
    };
  };

  const b1 = mkBtn();
  const b2 = mkBtn();
  const b3 = mkBtn();
  const activated = [];
  createRovingGroup([b1, b2, b3], {
    orientation: "vertical",
    loop: false,
    onActivate: (el, idx) => activated.push(idx),
  });
  assert.equal(b1.getAttribute("tabindex"), "0");
  assert.equal(b2.getAttribute("tabindex"), "-1");
  b1.fire("keydown", { key: "ArrowUp", preventDefault() {}, stopPropagation() {} });
  assert.equal(b1.getAttribute("tabindex"), "0", "loop=false does not wrap from first item");
  b1.fire("keydown", { key: "ArrowDown", preventDefault() {}, stopPropagation() {} });
  assert.equal(b2.getAttribute("tabindex"), "0");
  assert.equal(b2.focused, true);
  b2.fire("keydown", { key: "End", preventDefault() {}, stopPropagation() {} });
  assert.equal(b3.getAttribute("tabindex"), "0");
  b3.fire("keydown", { key: "Enter", preventDefault() {}, stopPropagation() {} });
  assert.deepEqual(activated, [2]);

  // Editable target is never hijacked
  const ta = mkBtn("textarea");
  createRovingGroup([ta, b1], { orientation: "horizontal", loop: true });
  let prevented = false;
  ta.fire("keydown", { key: "ArrowRight", preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, false);
  assert.equal(b1.focused, false);
});

test("runtime roving navigation: works on picker filters, card actions, dialog actions and stepper dots without stealing textarea keys", async () => {
  const src = `<ib-page title="Keyboard Nav" lang="en">
  <ib-kpis><ib-kpi label="Metric" value="1" focus="k1"/></ib-kpis>
  <ib-stepper title="Walk">
    <ib-stage title="One" focus="k1">First</ib-stage>
    <ib-stage title="Two" focus="k1">Second</ib-stage>
    <ib-stage title="Three" focus="k1">Third</ib-stage>
  </ib-stepper>
  <ib-picker title="Choices" mode="triage">
    <ib-option id="A" title="Alpha" group="G1" src="data:image/png;base64,AAAA">First</ib-option>
    <ib-option id="B" title="Beta" group="G2" src="data:image/png;base64,BBBB">Second</ib-option>
  </ib-picker>
</ib-page>`;
  const res = compileSource(src);
  assert.deepEqual(res.errors, []);
  const pg = loadPage(res.html, vm);

  // Stepper dots roving
  const dots = pg.root.querySelectorAll(".ib-dot");
  assert.equal(dots[0].getAttribute("tabindex"), "0");
  assert.equal(dots[1].getAttribute("tabindex"), "-1");
  dots[0].focus();
  await sendKey(pg, dots[0], "ArrowRight");
  assert.equal(pg.doc.activeElement, dots[1]);
  assert.equal(dots[1].getAttribute("tabindex"), "0");
  assert.equal(dots[0].getAttribute("tabindex"), "-1");
  await sendKey(pg, dots[1], "End");
  assert.equal(pg.doc.activeElement, dots[2]);
  await sendKey(pg, dots[2], "ArrowRight");
  assert.equal(pg.doc.activeElement, dots[0], "wraps around from last to first");
  await sendKey(pg, dots[0], "ArrowLeft");
  assert.equal(pg.doc.activeElement, dots[2], "wraps around from first to last");
  await sendKey(pg, dots[2], "Home");
  assert.equal(pg.doc.activeElement, dots[0]);

  // Picker filter pills roving
  const pills = pg.root.querySelectorAll(".ib-pick-pill");
  assert.equal(pills.length, 3);
  assert.equal(pills[0].getAttribute("tabindex"), "0");
  pills[0].focus();
  await sendKey(pg, pills[0], "ArrowRight");
  assert.equal(pg.doc.activeElement, pills[1]);
  assert.equal(pills[1].getAttribute("tabindex"), "0");
  await sendKey(pg, pills[1], "ArrowLeft");
  assert.equal(pg.doc.activeElement, pills[0]);

  // Card action buttons roving
  const cardA = pg.root.querySelector('.ib-opt[data-opt-id="A"]');
  const acts = cardA.querySelectorAll("[data-pick-act]");
  assert.equal(acts[0].getAttribute("tabindex"), "0");
  assert.equal(acts[1].getAttribute("tabindex"), "-1");
  acts[0].focus();
  await sendKey(pg, acts[0], "ArrowRight");
  assert.equal(pg.doc.activeElement, acts[1]);
  assert.equal(acts[1].getAttribute("tabindex"), "0");

  // Input/textarea keydown must not be hijacked
  const noteInput = cardA.querySelector("[data-pick-note]");
  noteInput.focus();
  const noteKey = await sendKey(pg, noteInput, "ArrowRight");
  assert.equal(noteKey.defaultPrevented, false);
  assert.equal(pg.doc.activeElement, noteInput);

  // Dialog action buttons roving must NOT page the dialog
  const zoomBtnA = cardA.querySelector("button[data-pick-zoom]");
  await pg.click(zoomBtnA);
  const dlg = pg.root.querySelector(".ib-pick-dialog");
  const dlgBtns = dlg.querySelectorAll("[data-dlg-act]");
  dlgBtns[0].focus();
  await sendKey(pg, dlgBtns[0], "ArrowRight");
  assert.equal(pg.doc.activeElement, dlgBtns[1]);
  assert.equal(dlg.querySelector(".ib-pick-dlg-id").textContent, "A", "arrow on dialog action buttons must not page cards");
});

test("runtime focus recovery: restores opener focus on close button, backdrop click, Escape and close event, and preserves opener across dialog paging", async () => {
  const src = `<ib-page title="Focus Recovery" lang="en">
  <ib-picker title="Review" mode="review">
    <ib-option id="01" title="One" src="data:image/png;base64,AAAA">First</ib-option>
    <ib-option id="02" title="Two" src="data:image/png;base64,BBBB">Second</ib-option>
  </ib-picker>
</ib-page>`;
  const res = compileSource(src);
  assert.deepEqual(res.errors, []);
  const pg = loadPage(res.html, vm);

  const picker = pg.root.querySelector(".ib-picker");
  const card1 = picker.querySelector('.ib-opt[data-opt-id="01"]');
  const card2 = picker.querySelector('.ib-opt[data-opt-id="02"]');
  const zoom1 = card1.querySelector("button[data-pick-zoom]");
  const zoom2 = card2.querySelector("button[data-pick-zoom]");
  const dlg = picker.querySelector(".ib-pick-dialog");

  // 1) Close button restores focus to zoom1 even after paging to card 02
  zoom1.focus();
  await pg.click(zoom1);
  assert.equal(dlg.open, true);
  assert.notEqual(pg.doc.activeElement, zoom1, "focus moves inside dialog on open");
  await pg.click(dlg.querySelector("[data-dlg-next]"));
  assert.equal(dlg.querySelector(".ib-pick-dlg-id").textContent, "02");
  await pg.click(dlg.querySelector("[data-dlg-close]"));
  assert.equal(dlg.open, false);
  assert.equal(pg.doc.activeElement, zoom1);

  // Ensure activeCard was cleared: clicking dialog action now must not mutate card 02
  await pg.click(dlg.querySelector('[data-dlg-act="approve"]'));
  assert.equal(card2.classList.contains("is-approved"), false);

  // 2) Backdrop click restores focus to zoom2
  zoom2.focus();
  await pg.click(zoom2);
  assert.equal(dlg.open, true);
  await pg.dispatch(dlg, "click");
  assert.equal(dlg.open, false);
  assert.equal(pg.doc.activeElement, zoom2);
  await pg.click(dlg.querySelector('[data-dlg-act="revise"]'));
  assert.equal(card2.classList.contains("is-revised"), false);

  // 3) Escape keydown closes dialog and restores focus
  zoom1.focus();
  await pg.click(zoom1);
  assert.equal(dlg.open, true);
  await sendKey(pg, dlg, "Escape");
  assert.equal(dlg.open, false);
  assert.equal(pg.doc.activeElement, zoom1);

  // 4) Native close event clears activeCard and restores focus
  zoom2.focus();
  await pg.click(zoom2);
  assert.equal(dlg.open, true);
  dlg.close();
  await pg.dispatch(dlg, "close");
  assert.equal(pg.doc.activeElement, zoom2);
  await pg.click(dlg.querySelector('[data-dlg-act="drop"]'));
  assert.equal(card2.classList.contains("is-dropped"), false);
});

test("runtime boundary & isolation: media-less picker, multiple pickers, and multiple steppers stay isolated", async () => {
  const src = `<ib-page title="Isolation" lang="en">
  <ib-kpis><ib-kpi label="A" value="1" focus="a"/><ib-kpi label="B" value="2" focus="b"/></ib-kpis>
  <ib-stepper title="S1">
    <ib-stage title="1" focus="a">A</ib-stage>
    <ib-stage title="2" focus="b">B</ib-stage>
  </ib-stepper>
  <ib-stepper title="S2">
    <ib-stage title="1" focus="b">B</ib-stage>
    <ib-stage title="2" focus="a">A</ib-stage>
  </ib-stepper>
  <ib-picker title="NoMedia" mode="single">
    <ib-option id="X" title="First">One</ib-option>
    <ib-option id="Y" title="Second">Two</ib-option>
  </ib-picker>
  <ib-picker title="Multi" mode="multi">
    <ib-option id="M1" title="One">One</ib-option>
    <ib-option id="M2" title="Two">Two</ib-option>
  </ib-picker>
</ib-page>`;
  const res = compileSource(src);
  assert.deepEqual(res.errors, []);
  const pg = loadPage(res.html, vm);

  const steppers = pg.root.querySelectorAll(".ib-stepper");
  await pg.click(steppers[0].querySelector('[data-act="play"]'));
  assert.equal(pg.intervals().length, 1);
  await pg.click(steppers[1].querySelector('[data-act="play"]'));
  assert.equal(pg.intervals().length, 1, "stepper 2 stops stepper 1 interval");
  assert.equal(steppers[0].querySelector('[data-act="play"]').getAttribute("aria-pressed"), "false");
  assert.equal(steppers[1].querySelector('[data-act="play"]').getAttribute("aria-pressed"), "true");

  const pickers = pg.root.querySelectorAll(".ib-picker");
  assert.equal(pickers[0].querySelector(".ib-pick-dialog"), null, "media-less picker omits dialog without error");
  await pg.click(pickers[0].querySelector('.ib-opt[data-opt-id="X"] [data-pick-act="select"]'));
  await pg.click(pickers[1].querySelector('.ib-opt[data-opt-id="M1"] [data-pick-act="select"]'));
  assert.equal(pickers[0].__ibPicker.getState().summary, "Selected: X First");
  assert.equal(pickers[1].__ibPicker.getState().summary, "Selected: M1 One");
});

test("selective runtime assembly: non-picker/non-stepper/non-standalone pages omit unused runtime modules", () => {
  const scriptOf = (html) => (html.match(/<script>([\s\S]*?)<\/script>/) || ["", ""])[1];

  const plainRes = compileSource(`<ib-page title="Plain" lang="en"><ib-kpis><ib-kpi label="A" value="1"/></ib-kpis></ib-page>`);
  assert.deepEqual(plainRes.errors, []);
  const plainJs = scriptOf(plainRes.html);
  assert.equal(plainJs.includes("__ibPicker"), false, "plain page omits picker runtime");
  assert.equal(plainJs.includes(".ib-stage-data"), false, "plain page omits stepper runtime");
  assert.equal(plainJs.includes("createRovingGroup"), false, "plain page omits behaviors primitive");
  assert.equal(plainJs.includes('[data-act="theme"]'), false, "non-standalone page omits theme toggle");

  const stepRes = compileSource(`<ib-page title="Step" lang="en"><ib-stepper title="S"><ib-stage title="1">A</ib-stage></ib-stepper></ib-page>`);
  assert.deepEqual(stepRes.errors, []);
  const stepJs = scriptOf(stepRes.html);
  assert.equal(stepJs.includes("createRovingGroup"), true, "stepper page includes behaviors primitive");
  assert.equal(stepJs.includes("__ibPicker"), false, "stepper-only page omits picker runtime");

  const standRes = compileSource(`<ib-page title="Stand" lang="en"><ib-kpis><ib-kpi label="A" value="1"/></ib-kpis></ib-page>`, { standalone: true });
  assert.deepEqual(standRes.errors, []);
  const standJs = scriptOf(standRes.html);
  assert.equal(standJs.includes('[data-act="theme"]'), true, "standalone page includes theme toggle");
  assert.equal(standJs.includes("__ibPicker"), false, "standalone plain page still omits picker runtime");
});
