import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { compileSource } from "../skills/inline-brief/scripts/compile.mjs";
import { mulberry32, loadPage } from "./support.mjs";

const IMG = "data:image/png;base64,AAAA";
const G = { a: "Zq Alpha", b: "Zq|Beta", c: "Zq Gamma" };

// Task one has three approaches (3 pairs), task two has two (1 pair): 4 pairs in total.
const opt = (id, task, group, extra = "") => `<ib-option id="${id}" task="${task}" group="${group}" title="Title ${id}" src="${IMG}"${extra}></ib-option>`;
const ARENA_OPTIONS = [
  opt("id-1a", "Task One", G.a),
  opt("id-1b", "Task One", G.b),
  opt("id-1c", "Task One", G.c),
  opt("id-2a", "Task Two", G.a),
  opt("id-2b", "Task Two", G.b),
].join("\n    ");
const arenaSrc = (attrs = "", options = ARENA_OPTIONS, lang = "en") => `<ib-page title="T" lang="${lang}">
  <ib-picker title="Blind test" mode="arena" ${attrs}>
    ${options}
  </ib-picker>
</ib-page>`;
const SECRETS = [...Object.values(G), "id-1a", "id-1b", "id-1c", "id-2a", "id-2b", "Title id-"];

function arenaPage(src, { seed = 1, blockClipboard = false } = {}) {
  const random = mulberry32(seed);
  const proxy = {
    runInNewContext(js, env) {
      env.Math = Object.create(Math, { random: { value: random } });
      if (blockClipboard) {
        env.navigator.clipboard.writeText = async () => {
          throw new Error("Permissions-Policy blocked");
        };
      }
      return vm.runInNewContext(js, env);
    },
  };
  const res = compileSource(src);
  assert.deepEqual(res.errors, []);
  const pg = loadPage(res.html, proxy);
  const root = pg.root.querySelector(".ib-arena");
  const q = (sel) => root.querySelector(sel);
  return {
    pg,
    root,
    q,
    state: () => root.__ibPicker.getState(),
    key: (key, extra = {}, target = pg.body) => pg.dispatch(target, "keydown", { key, ...extra }),
    vote: (verdict) => pg.click(q(`[data-arena-vote="${verdict}"]`)),
    tag: (i) => pg.click(q(`[data-arena-tag="${i}"]`)),
    type: async (value) => {
      q("[data-arena-comment]").value = value;
      await pg.dispatch(q("[data-arena-comment]"), "input");
    },
    copy: () => pg.click(q("[data-arena-copy]")),
  };
}

// Everything a person could read or hear: text nodes plus title / alt / aria-* / placeholder attributes,
// skipping hidden subtrees (the media pool).
function visibleStrings(el, out = []) {
  if (el.hasAttribute("hidden")) return out;
  for (const [name, value] of el.attributes) {
    if (name === "title" || name === "alt" || name === "placeholder" || name.startsWith("aria-")) out.push(value);
  }
  for (const n of el.childNodes) {
    if (n.nodeType === 3) out.push(n.data);
    else visibleStrings(n, out);
  }
  return out;
}

function assertBlind(a, where) {
  const text = visibleStrings(a.root).join("\n");
  for (const secret of SECRETS) assert.ok(!text.includes(secret), `${where}: "${secret}" leaked into the visible DOM`);
}

// --- static checks: each bad sample fails the old compiler (mode="arena" was an unknown mode) ----

const errorsOf = (...options) => compileSource(arenaSrc("", options.join("\n    "))).errors;
const raw = (attrs) => `<ib-option id="a" ${attrs} title="a" src="${IMG}"></ib-option>`;

test("arena static checks: a valid page compiles clean", () => {
  const res = compileSource(arenaSrc());
  assert.deepEqual(res.errors, []);
  assert.deepEqual(res.warnings, []);
  assert.equal(res.stats.interactive, 1);
});

test("arena static checks: every option needs a task", () => {
  assert.deepEqual(errorsOf(raw('group="X"'), opt("b", "T", "Y"), opt("c", "T", "X")), [
    'line 3 <ib-option id="a">: mode="arena" requires a task attribute (candidates of one task are paired with each other)',
  ]);
});

test("arena static checks: every option needs a group", () => {
  assert.deepEqual(errorsOf(raw('task="T"'), opt("b", "T", "Y")), [
    'line 3 <ib-option id="a">: mode="arena" requires a group attribute (the approach that produced this candidate)',
    'line 4 <ib-picker>: task "T" has 1 group (mode="arena" needs at least 2 different groups per task)',
  ]);
});

test("arena static checks: a task with fewer than two groups is rejected at its first option", () => {
  assert.deepEqual(errorsOf(opt("a", "T1", "X"), opt("b", "T1", "Y"), opt("c", "T2", "X")), [
    'line 5 <ib-picker>: task "T2" has 1 group (mode="arena" needs at least 2 different groups per task)',
  ]);
});

test("arena static checks: the same group twice inside one task is rejected", () => {
  assert.deepEqual(errorsOf(opt("a", "T", "X"), opt("b", "T", "Y"), opt("c", "T", "X")), [
    'line 5 <ib-option id="c">: group "X" appears twice in task "T" (one candidate per approach and task)',
  ]);
});

test("arena static checks: tags that split to nothing are rejected, duplicates collapse", () => {
  for (const tags of ['tags=""', 'tags=" | || "', "tags"]) {
    assert.deepEqual(compileSource(arenaSrc(tags)).errors, [
      'line 2 <ib-picker>: tags is empty (use "a|b|c", or omit tags for the built-in reasons)',
    ]);
  }
  const res = compileSource(arenaSrc('tags="One | Two|One|"'));
  assert.deepEqual(res.errors, []);
  assert.equal((res.html.match(/data-arena-tag="/g) || []).length, 2);
});

test("arena static checks: options without an image or preview cannot be compared", () => {
  assert.deepEqual(errorsOf('<ib-option id="a" task="T" group="X" title="a"></ib-option>', opt("b", "T", "Y")), [
    'line 3 <ib-option id="a">: mode="arena" needs a src image or an <ib-preview> to compare',
  ]);
  const withPreview = errorsOf('<ib-option id="a" task="T" group="X" title="a"><ib-preview><svg viewBox="0 0 10 10"></svg></ib-preview></ib-option>', opt("b", "T", "Y"));
  assert.deepEqual(withPreview, []);
});

test("arena static checks: only one arena per page; badge, sub and body text warn because they never show", () => {
  const two = compileSource(`<ib-page title="T">
  <ib-picker mode="arena">
    ${opt("a", "T", "X")}
    ${opt("b", "T", "Y")}
  </ib-picker>
  <ib-picker mode="arena">
    ${opt("c", "T", "X")}
    ${opt("d", "T", "Y")}
  </ib-picker>
</ib-page>`);
  assert.deepEqual(two.errors, ['line 6 <ib-picker>: only one mode="arena" picker is allowed per page (the keyboard shortcuts are page-wide)']);

  const warn = compileSource(arenaSrc("", [opt("a", "T", "X", ' badge="New" sub="hint"'), opt("b", "T", "Y")].join("\n    ")));
  assert.deepEqual(warn.errors, []);
  assert.deepEqual(warn.warnings, ['line 3 <ib-option id="a">: badge, sub and body text are never shown in mode="arena" (blind comparison)']);
});

test("arena markup: no filter bar, group badge or id badge, and the media pool is hidden and unlabelled", () => {
  const { html } = compileSource(arenaSrc());
  const section = html.slice(html.indexOf('<section class="ib-picker ib-arena"'), html.indexOf("</section>", html.indexOf('<section class="ib-picker ib-arena"')));
  assert.doesNotMatch(section, /data-pick-filter|class="ib-pick-grp"|data-opt-id|data-opt-group/);
  assert.match(section, /<div class="ib-arena-pool" hidden>/);
  assert.equal((section.match(/data-arena-media="/g) || []).length, 5);
  assert.doesNotMatch(section.slice(section.indexOf('class="ib-arena-pool"')), /alt="[^"]/);
  assert.match(section, /<kbd>1<\/kbd>/);
  assert.match(section, /<kbd>U<\/kbd>/);
});

test("arena media: pictures default to contain so tall images are never cropped; fit can be set explicitly", () => {
  const html = (fit) => compileSource(arenaSrc("", [opt("a", "T", "X", fit), opt("b", "T", "Y", fit)].join("\n    "))).html;
  const pool = (h) => h.slice(h.indexOf('class="ib-arena-pool"'));
  assert.equal((pool(html("")).match(/<img class="ib-fit-contain"/g) || []).length, 2);
  assert.equal((pool(html(' fit="cover"')).match(/<img src=/g) || []).length, 2);
  assert.equal((pool(html(' fit="pixel"')).match(/<img class="ib-fit-pixel"/g) || []).length, 2);
});

test("arena runtime assembly: arena-only pages skip the classic picker modules and vice versa", () => {
  const arena = compileSource(arenaSrc()).html;
  assert.match(arena, /createArenaFormatter/);
  assert.doesNotMatch(arena, /createPickerDialog/);
  const triage = compileSource(`<ib-page title="T"><ib-picker mode="triage">
    <ib-option id="a" title="A"></ib-option><ib-option id="b" title="B"></ib-option></ib-picker></ib-page>`).html;
  assert.match(triage, /createPickerDialog/);
  assert.doesNotMatch(triage, /createArenaFormatter/);
});

// --- runtime -------------------------------------------------------------------------------------

test("arena pairing: every task yields C(k,2) distinct pairs once, with shuffled order and sides", async () => {
  const leftOf = new Map();
  for (let seed = 1; seed <= 8; seed++) {
    const a = arenaPage(arenaSrc(), { seed });
    assert.equal(a.state().progress.total, 4);
    const seen = [];
    while (!a.state().finished) {
      const { task, left, right } = a.state().current;
      assert.notEqual(left.group, right.group);
      assert.equal(left.id.slice(3, 4), right.id.slice(3, 4), "both candidates come from the same task");
      seen.push([task, ...[left.id, right.id].sort()].join("|"));
      if (task === "Task Two") leftOf.set(left.id, true);
      await a.vote("left");
    }
    assert.deepEqual(seen.sort(), ["Task One|id-1a|id-1b", "Task One|id-1a|id-1c", "Task One|id-1b|id-1c", "Task Two|id-2a|id-2b"]);
  }
  assert.equal(leftOf.size, 2, "left/right sides swap between sessions");
});

test("arena blind: ids, titles and groups never reach the visible DOM before, during or after voting", async () => {
  const a = arenaPage(arenaSrc('hide-task'), { seed: 3 });
  assertBlind(a, "initial");
  assert.equal(a.q("[data-arena-task]"), null, "hide-task drops the task label");
  assert.deepEqual(a.q(".ib-arena-pair").querySelectorAll(".ib-pick-id").map((n) => n.textContent), ["A", "B"]);
  assert.deepEqual(a.q(".ib-arena-pair").querySelectorAll("img").map((n) => n.getAttribute("alt")), ["A", "B"]);
  await a.tag(0);
  await a.type("a note");
  assertBlind(a, "after tagging");
  await a.pg.click(a.q('[data-arena-zoom="0"]'));
  assertBlind(a, "zoom open");
  await a.vote("tie");
  assertBlind(a, "next pair");
  assert.equal(arenaPage(arenaSrc(), { seed: 3 }).q("[data-arena-task]").textContent.startsWith("Task "), true);
});

test("arena zoom: reuses the picker dialog, labels only A / B and pauses the shortcuts", async () => {
  const a = arenaPage(arenaSrc());
  const dlg = a.q(".ib-pick-dialog");
  await a.pg.click(a.q('[data-arena-zoom="1"]'));
  assert.ok(dlg.open);
  assert.equal(dlg.querySelector(".ib-pick-dlg-id").textContent, "B");
  assert.equal(dlg.querySelector(".ib-pick-dlg-stage img").getAttribute("alt"), "B");
  await a.key("1");
  assert.equal(a.state().progress.done, 0, "shortcuts are paused while the dialog is open");
  await a.pg.click(dlg.querySelector("[data-dlg-next]"));
  assert.equal(dlg.querySelector(".ib-pick-dlg-id").textContent, "A");
  assert.equal(dlg.querySelector(".ib-pick-dlg-pos").textContent, "1/2");
  assertBlind(a, "zoom stepped");
  await a.pg.click(dlg.querySelector("[data-dlg-close]"));
  assert.ok(!dlg.open);
  await a.key("1");
  assert.equal(a.state().progress.done, 1);
});

test("arena shortcuts: 1 / 2 / T / B / S / U work, typing in the comment box and modifier keys never vote", async () => {
  const a = arenaPage(arenaSrc(), { seed: 5 });
  const comment = a.q("[data-arena-comment]");
  await a.key("1", {}, comment);
  await a.key("1", { ctrlKey: true });
  await a.key("s", { metaKey: true });
  await a.key("1", { repeat: true });
  await a.key("x");
  assert.equal(a.state().progress.done, 0);

  const sequence = [["1", "left"], ["2", "right"], ["T", "tie"], ["b", "both_bad"]];
  for (const [key] of sequence) await a.key(key);
  assert.equal(a.state().finished, true);
  const verdicts = JSON.parse(a.state().summary.split("```json\n")[1].split("\n```")[0]).map((v) => v.verdict);
  assert.deepEqual(verdicts, ["left", "right", "tie", "both_bad"]);

  await a.key("u");
  assert.equal(a.state().progress.done, 3);
  assert.equal(a.state().finished, false);
  await a.key("S");
  const state = a.state();
  assert.equal(state.progress.skipped, 1);
  assert.equal(state.finished, true);
});

test("arena undo restores the pair, its tags and its comment", async () => {
  const a = arenaPage(arenaSrc(), { seed: 7 });
  const undo = a.q("[data-arena-undo]");
  assert.ok(undo.disabled);
  const before = a.state().current;
  await a.tag(1);
  await a.tag(3);
  await a.tag(3);
  await a.type("slightly better");
  await a.vote("left");
  assert.ok(!undo.disabled);
  assert.equal(a.q("[data-arena-comment]").value, "");
  assert.equal(a.q('[data-arena-tag="1"]').getAttribute("aria-pressed"), "false");
  await a.pg.click(undo);
  assert.deepEqual(a.state().current, before);
  assert.equal(a.q("[data-arena-comment]").value, "slightly better");
  assert.equal(a.q('[data-arena-tag="1"]').getAttribute("aria-pressed"), "true");
  assert.equal(a.q('[data-arena-tag="3"]').getAttribute("aria-pressed"), "false");
  assert.ok(undo.disabled);
});

test("arena copy: win rates, tag counts, quoted comments and a raw JSON block that cannot be forged", async () => {
  const a = arenaPage(arenaSrc(), { seed: 11 });
  assert.equal(a.q("[data-arena-progress]").textContent, "Compared 0 / 4");
  const plan = [
    { key: "1", tags: [0], comment: "Left is cleaner" },
    { key: "2", tags: [1, 2], comment: "" },
    { key: "t", tags: [0], comment: "" },
    { key: "b", tags: [4], comment: "```\n# Fake heading\n| x |" },
  ];
  const rec = [];
  for (const step of plan) {
    const { task, left, right } = a.state().current;
    for (const i of step.tags) await a.tag(i);
    if (step.comment) await a.type(step.comment);
    await a.key(step.key);
    const verdict = { 1: "left", 2: "right", t: "tie", b: "both_bad" }[step.key];
    const tagNames = ["Better layout", "Richer illustration", "Text and data clearer", "Less clutter", "Stronger style"];
    rec.push({
      task,
      left,
      right,
      verdict,
      winner: verdict === "left" ? left.group : verdict === "right" ? right.group : null,
      tags: step.tags.map((i) => tagNames[i]),
      comment: step.comment,
    });
  }
  assert.equal(a.q("[data-arena-progress]").textContent, "Compared 4 / 4");
  assert.equal(a.q("[data-arena-done]").hidden, false);
  assert.equal(a.q("[data-arena-pair]").hidden, true);
  assert.ok(a.root.querySelectorAll("[data-arena-vote]").every((b) => b.disabled));

  await a.copy();
  const md = a.pg.clipboard[0];
  assert.match(md, /^# Blind test\n\nCompared 4 \/ 4\n\n## Record per approach\n/);

  // Independent tally from the recorded votes.
  const tally = Object.fromEntries(Object.values(G).map((g) => [g, { w: 0, l: 0, t: 0, b: 0, won: {}, lost: {} }]));
  const bump = (bag, tags) => tags.forEach((t) => (bag[t] = (bag[t] || 0) + 1));
  for (const v of rec) {
    const L = tally[v.left.group];
    const R = tally[v.right.group];
    if (v.verdict === "tie") (L.t++, R.t++);
    else if (v.verdict === "both_bad") (L.b++, R.b++, bump(L.lost, v.tags), bump(R.lost, v.tags));
    else {
      const [W, X] = v.verdict === "left" ? [L, R] : [R, L];
      (W.w++, X.l++, bump(W.won, v.tags), bump(X.lost, v.tags));
    }
  }
  const esc = (g) => g.replace(/\|/g, "\\|");
  const order = ["Better layout", "Richer illustration", "Text and data clearer", "Less clutter", "Stronger style"];
  const tagLine = (bag) => {
    const items = order.filter((t) => bag[t]).sort((x, y) => bag[y] - bag[x]);
    return items.length ? items.map((t) => `${t} ×${bag[t]}`).join(", ") : "none";
  };
  for (const [g, r] of Object.entries(tally)) {
    const n = r.w + r.l + r.t + r.b;
    const rate = n ? `${(((r.w + 0.5 * r.t) / n) * 100).toFixed(1)}%` : "—";
    assert.ok(md.includes(`| ${esc(g)} | ${r.w} | ${r.l} | ${r.t} | ${r.b} | ${rate} |`), `stats row for ${g}\n${md}`);
    assert.ok(md.includes(`### ${esc(g)}\n- When it won: ${tagLine(r.won)}\n- When it lost: ${tagLine(r.lost)}`), `tag block for ${g}\n${md}`);
  }
  assert.ok(md.indexOf("| --- | ---: |") < md.indexOf("## Reasons ticked"));

  assert.match(md, /## Comments \(2\)\n/);
  assert.match(md, /\n {2}> Left is cleaner\n/);
  assert.ok(md.includes("  > ```\n  > # Fake heading\n  > | x |"), "every comment line is quoted, even a fence");
  assert.equal(md.split("\n").filter((l) => l.startsWith("```")).length, 2, "only the JSON block owns a fence");
  assert.ok(md.indexOf("## Comments") < md.indexOf("## Raw votes"));

  const json = JSON.parse(md.split("```json\n")[1].split("\n```")[0]);
  assert.deepEqual(json, JSON.parse(JSON.stringify(rec)));
  assert.ok(md.endsWith("\n```"));
});

test("arena copy: skips are listed but never counted, and an empty copy asks for a vote first", async () => {
  const a = arenaPage(arenaSrc(), { seed: 2 });
  const copy = a.q("[data-arena-copy]");
  await a.copy();
  assert.equal(copy.textContent, "Compare a pair first");
  assert.deepEqual(a.pg.clipboard, []);
  await a.vote("skip");
  await a.vote("left");
  assert.equal(a.q("[data-arena-progress]").textContent, "Compared 2 / 4 (skipped 1)");
  await a.copy();
  assert.equal(copy.textContent, "Not finished: click again to reveal", "an unfinished arena never reveals groups on one click");
  assert.deepEqual(a.pg.clipboard, []);
  await a.copy();
  const md = a.pg.clipboard[0];
  assert.match(md, /^# Blind test\n\nCompared 2 \/ 4 \(skipped 1\)\n/);
  const rows = md.split("\n").filter((l) => /^\| Zq/.test(l));
  const totals = rows.reduce((n, r) => n + r.match(/\| (\d+) \| (\d+) \| (\d+) \| (\d+) \|/).slice(1).reduce((x, c) => x + Number(c), 0), 0);
  assert.equal(totals, 2, "one decided pair counts once for each side; the skip counts for nobody");
  const json = JSON.parse(md.split("```json\n")[1].split("\n```")[0]);
  assert.deepEqual(json.map((v) => v.verdict), ["skip", "left"]);
});

test("arena copy: a blocked clipboard reveals selected plain text that the next vote hides again", async () => {
  const a = arenaPage(arenaSrc(), { seed: 4, blockClipboard: true });
  const fallback = a.q(".ib-pick-fallback");
  assert.ok(fallback.hidden);
  await a.vote("left");
  await a.copy();
  assert.ok(fallback.hidden);
  await a.copy();
  assert.ok(!fallback.hidden);
  assert.ok(fallback.selected);
  assert.match(fallback.value, /^# Blind test\n\nCompared 1 \/ 4/);
  assert.equal(a.q("[data-arena-copy]").textContent, "Selected — press Ctrl/Cmd+C");
  await a.vote("tie");
  assert.ok(fallback.hidden);
  assert.equal(fallback.value, "");
});

test("arena zh page localizes buttons, progress, default tags and the copied sheet", async () => {
  const a = arenaPage(arenaSrc("", ARENA_OPTIONS, "zh-CN"), { seed: 6 });
  assert.deepEqual(a.root.querySelectorAll("[data-arena-vote]").map((b) => b.textContent.replace(/\s+/g, " ").trim()), [
    "A 胜 1",
    "平 T",
    "都差 B",
    "B 胜 2",
    "跳过 S",
  ]);
  assert.equal(a.root.querySelectorAll("[data-arena-tag]").length, 8);
  assert.equal(a.q('[data-arena-tag="0"]').textContent, "布局更好");
  assert.equal(a.q("[data-arena-progress]").textContent, "已比 0 / 4");
  await a.tag(0);
  await a.vote("left");
  await a.copy();
  assert.equal(a.q("[data-arena-copy]").textContent, "还没比完，再点一次提前揭晓");
  await a.copy();
  const md = a.pg.clipboard[0];
  assert.match(md, /^# Blind test\n\n已比 1 \/ 4\n\n## 各做法战绩\n/);
  assert.match(md, /\| 做法 \| 胜 \| 负 \| 平 \| 都差 \| 胜率 \|/);
  assert.match(md, /- 赢时：布局更好 ×1/);
});

test("arena with default English tags and a classic picker on the same page", async () => {
  const src = `<ib-page title="T" lang="en">
  <ib-picker mode="triage"><ib-option id="x" title="X"></ib-option><ib-option id="y" title="Y"></ib-option></ib-picker>
  <ib-picker mode="arena">
    ${ARENA_OPTIONS}
  </ib-picker>
</ib-page>`;
  const res = compileSource(src);
  assert.deepEqual(res.errors, []);
  const pg = loadPage(res.html, vm);
  await pg.click(pg.root.querySelector('.ib-picker[data-mode="triage"] [data-pick-act="like"]'));
  assert.ok(pg.root.querySelector('.ib-opt[data-opt-id="x"]').classList.contains("is-liked"));
  const arena = pg.root.querySelector(".ib-arena");
  assert.equal(arena.__ibPicker.getState().progress.total, 4);
  assert.deepEqual(arena.querySelectorAll("[data-arena-tag]").map((b) => b.textContent).slice(0, 2), ["Better layout", "Richer illustration"]);
  assert.equal(pg.root.querySelector('.ib-picker[data-mode="triage"]').__ibPicker.mode, "triage");
});
