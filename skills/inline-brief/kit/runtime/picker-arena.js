/**
 * <ib-picker mode="arena">: blind pairwise comparison. One pair at a time, labelled only A / B;
 * candidate metadata stays in memory and never reaches the visible DOM.
 */

(() => {
  document.querySelectorAll(".ib-picker").forEach((root) => {
    if (root.dataset.mode !== "arena") return;
    let cfg = null;
    try {
      cfg = JSON.parse(root.dataset.arena || "");
    } catch {
      return;
    }
    const { options, tags, ui } = cfg;
    const pool = Array.from(root.querySelectorAll("[data-arena-media]"));
    const views = [0, 1].map((k) => root.querySelector(`[data-arena-view="${k}"]`));
    const taskEl = root.querySelector("[data-arena-task]");
    const pairEl = root.querySelector("[data-arena-pair]");
    const doneEl = root.querySelector("[data-arena-done]");
    const voteBtns = Array.from(root.querySelectorAll("[data-arena-vote]"));
    const tagBtns = Array.from(root.querySelectorAll("[data-arena-tag]"));
    const commentEl = root.querySelector("[data-arena-comment]");
    const progressEl = root.querySelector("[data-arena-progress]");
    const undoBtn = root.querySelector("[data-arena-undo]");
    const copyBtn = root.querySelector("[data-arena-copy]");
    const fallbackEl = root.querySelector(".ib-pick-fallback");
    const dialog = root.querySelector(".ib-pick-dialog");
    const fmt = createArenaFormatter(cfg);
    const copyDefault = copyBtn.textContent;

    // Every pair of candidates from different groups inside one task, in random order and sides.
    const shuffle = (list) => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    };
    const byTask = new Map();
    options.forEach((o, i) => byTask.set(o.task, (byTask.get(o.task) || []).concat(i)));
    const pairs = [];
    for (const ids of byTask.values()) {
      for (let x = 0; x < ids.length; x++) {
        for (let y = x + 1; y < ids.length; y++) {
          if (options[ids[x]].group !== options[ids[y]].group) pairs.push(shuffle([ids[x], ids[y]]));
        }
      }
    }
    shuffle(pairs);

    const votes = [];
    let picked = new Set();
    let zoomSide = null;
    const current = () => pairs[votes.length] || null;
    const side = (i) => ({ id: options[i].id, group: options[i].group });

    const pairSides = () => {
      const [l, r] = current();
      return { task: options[l].task, left: side(l), right: side(r) };
    };

    function emit(type, detail) {
      if (typeof CustomEvent !== "function" || typeof root.dispatchEvent !== "function") return;
      try {
        root.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
      } catch {
        // Minimal test DOMs may lack a full EventTarget
      }
    }

    function mediaInto(el, optionIndex, label) {
      el.innerHTML = pool[optionIndex].innerHTML;
      el.querySelectorAll("img").forEach((img) => img.setAttribute("alt", label));
    }

    function syncTags() {
      tagBtns.forEach((b) => {
        const on = picked.has(Number(b.dataset.arenaTag));
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.disabled = !current();
      });
    }

    function render() {
      const pair = current();
      const done = !pair;
      pairEl.hidden = done;
      doneEl.hidden = !done;
      commentEl.hidden = done;
      voteBtns.forEach((b) => {
        b.disabled = done;
      });
      syncTags();
      if (!done) {
        if (taskEl) taskEl.textContent = options[pair[0]].task;
        mediaInto(views[0], pair[0], "A");
        mediaInto(views[1], pair[1], "B");
      }
      const skipped = votes.filter((v) => v.verdict === "skip").length;
      progressEl.textContent = fmt.progressLine(votes.length, pairs.length, skipped);
      undoBtn.disabled = !votes.length;
      if (fallbackEl) {
        fallbackEl.hidden = true;
        fallbackEl.value = "";
      }
    }

    function vote(verdict) {
      if (!current()) return;
      votes.push({
        ...pairSides(),
        verdict,
        tags: tags.filter((_, i) => picked.has(i)),
        comment: commentEl.value.trim(),
      });
      picked = new Set();
      commentEl.value = "";
      render();
      emit("ib:picker-change", { source: "human", done: votes.length, total: pairs.length });
    }

    function undo() {
      const last = votes.pop();
      if (!last) return;
      picked = new Set(last.tags.map((t) => tags.indexOf(t)));
      commentEl.value = last.comment;
      render();
      emit("ib:picker-change", { source: "human", done: votes.length, total: pairs.length });
    }

    voteBtns.forEach((b) => b.addEventListener("click", () => vote(b.dataset.arenaVote)));
    tagBtns.forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.arenaTag);
        if (picked.has(i)) picked.delete(i);
        else picked.add(i);
        syncTags();
      })
    );
    undoBtn.addEventListener("click", undo);

    // Shortcuts: 1 / 2 pick a side, T tie, B both bad, S skip, U undo. Typing in a field never votes.
    const KEYS = { 1: "left", 2: "right", t: "tie", b: "both_bad", s: "skip" };
    document.addEventListener("keydown", (e) => {
      if (!e || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (dialog && dialog.open)) return;
      const tag = String((e.target && (e.target.tagName || e.target.tag)) || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
      const key = String(e.key || "").toLowerCase();
      if (key === "u") {
        if (e.preventDefault) e.preventDefault();
        undo();
      } else if (Object.hasOwn(KEYS, key)) {
        if (e.preventDefault) e.preventDefault();
        vote(KEYS[key]);
      }
    });

    // Zoom reuses the picker dialog; it only ever shows the A / B label and the media.
    const q = (sel) => (dialog ? dialog.querySelector(sel) : null);
    const stageEl = q(".ib-pick-dlg-stage");
    const recovery = dialog ? createFocusRecovery(dialog, { onClose: () => (zoomSide = null) }) : null;
    function renderZoom() {
      const pair = current();
      if (!pair || zoomSide === null) return;
      const label = zoomSide ? "B" : "A";
      q(".ib-pick-dlg-id").textContent = label;
      q(".ib-pick-dlg-pos").textContent = `${zoomSide + 1}/2`;
      mediaInto(stageEl, pair[zoomSide], label);
    }
    function openZoom(k, trigger) {
      zoomSide = k;
      renderZoom();
      recovery.open(trigger);
    }
    const stepZoom = () => {
      zoomSide = 1 - zoomSide;
      renderZoom();
    };
    if (dialog) {
      q("[data-dlg-prev]").addEventListener("click", stepZoom);
      q("[data-dlg-next]").addEventListener("click", stepZoom);
      q("[data-dlg-close]").addEventListener("click", () => recovery.close());
      dialog.addEventListener("keydown", (e) => {
        if (!e || e.defaultPrevented || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        if (e.preventDefault) e.preventDefault();
        stepZoom();
      });
      root.querySelectorAll("[data-arena-zoom]").forEach((el) => {
        el.addEventListener("click", () => {
          const btn = root.querySelector(`button[data-arena-zoom="${el.dataset.arenaZoom}"]`);
          openZoom(Number(el.dataset.arenaZoom), btn || el);
        });
      });
    }

    // Copying reveals the groups behind every judged pair, so an unfinished arena asks for a second click.
    let resetTimer = null;
    let revealArmed = false;
    const flash = (label) => {
      copyBtn.textContent = label;
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyBtn.textContent = copyDefault;
        resetTimer = null;
        revealArmed = false;
      }, 1600);
    };
    copyBtn.addEventListener("click", async () => {
      const text = fmt.formatMarkdown(votes, pairs.length);
      if (!text) {
        flash(ui.emptyCopy);
        return;
      }
      if (current() && !revealArmed) {
        flash(ui.earlyCopy);
        revealArmed = true;
        return;
      }
      revealArmed = false;
      if (await copyPickerText(text)) {
        if (fallbackEl) fallbackEl.hidden = true;
        flash(ui.copied);
        return;
      }
      if (fallbackEl) {
        fallbackEl.value = text;
        fallbackEl.hidden = false;
        if (typeof fallbackEl.focus === "function") fallbackEl.focus();
        if (typeof fallbackEl.select === "function") fallbackEl.select();
      }
      flash(ui.fallback);
    });

    root.__ibPicker = {
      mode: "arena",
      decisions: [],
      getState() {
        const pair = current();
        return {
          mode: "arena",
          progress: {
            done: votes.length,
            total: pairs.length,
            skipped: votes.filter((v) => v.verdict === "skip").length,
          },
          finished: !pair,
          current: pair ? pairSides() : null,
          groups: fmt.stats(votes).map(({ wonTags, lostTags, ...row }) => row),
          summary: fmt.formatMarkdown(votes, pairs.length),
        };
      },
      propose: () => ({
        ok: false,
        blocked: false,
        error: "arena_blind_only",
        message: "mode=arena is a blind comparison: only the human can vote, agents cannot propose decisions.",
      }),
      setFilter: () => ({ ok: false, error: "no_filter", message: "mode=arena has no group filter (groups stay hidden)." }),
      isHumanLocked: () => false,
    };

    render();
  });
})();
