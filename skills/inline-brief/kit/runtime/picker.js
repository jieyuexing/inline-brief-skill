/**
 * Interactive visual picker widgets (isolated per-instance state, roving nav & modal focus recovery).
 */

(() => {
  const MODE_ACTS = {
    triage: ["like", "skip"],
    multi: ["select"],
    single: ["select"],
    review: ["approve", "revise", "drop"],
  };

  document.querySelectorAll(".ib-picker").forEach((root) => {
    if (root.dataset.mode === "arena") return; // picker-arena.js owns the blind comparison board
    const mode = MODE_ACTS[root.dataset.mode] ? root.dataset.mode : "triage";
    const decisions = MODE_ACTS[mode].concat("clear");
    const isReview = mode === "review";
    const cards = Array.from(root.querySelectorAll(".ib-opt"));
    if (!cards.length) return;

    const pills = Array.from(root.querySelectorAll(".ib-pick-pill"));
    const sumEl = root.querySelector(".ib-pick-summary");
    const copyBtn = root.querySelector("[data-pick-copy]");
    const clearBtn = root.querySelector("[data-pick-clear]");
    const fallbackEl = root.querySelector(".ib-pick-fallback");
    const dialog = root.querySelector(".ib-pick-dialog");
    const overallEl = root.querySelector("[data-pick-overall]");

    let overallNote = "";
    let reviewText = {};
    try {
      reviewText = JSON.parse(root.dataset.reviewText || "{}");
    } catch {
      reviewText = {};
    }

    const state = new Map();
    const notes = new Map();
    const humanTouched = new Set();
    const agentProposed = new Set();

    const emptyText = root.dataset.emptyText || "Click cards above to mark your choices.";
    const copyDefault = copyBtn ? copyBtn.textContent : "Copy selection";
    const copiedLabel = root.dataset.copiedLabel || "Copied";
    const copyFallbackLabel = root.dataset.copyFallbackLabel || "Selected — press Ctrl/Cmd+C";
    const copyEmptyLabel = root.dataset.copyEmptyLabel || "Pick a card first";

    const fmt = createPickerFormatter(root, cards, state, notes, {
      mode,
      isReview,
      reviewText,
      likePrefix: root.dataset.likePrefix || "Shortlist: ",
      skipPrefix: root.dataset.skipPrefix || "Skip: ",
      selectPrefix: root.dataset.selectPrefix || "Selected: ",
      notePrefix: root.dataset.notePrefix || "Notes: ",
      noteOpen: root.dataset.noteOpen || " (",
      noteClose: root.dataset.noteClose || ")",
      itemSep: root.dataset.itemSep || ", ",
      groupSep: root.dataset.groupSep || " | ",
      getOverallNote: () => overallNote,
    });

    const filterStore = createStore("__all__");
    const summaryStore = createStore(null);

    const pillsRoving = createRovingGroup(pills, { orientation: "horizontal", loop: true });
    cards.forEach((card) => {
      createRovingGroup(Array.from(card.querySelectorAll("[data-pick-act]")), { orientation: "horizontal", loop: true });
    });

    filterStore.subscribe((grp) => {
      pills.forEach((p, idx) => {
        const on = (p.dataset.pickFilter || "__all__") === grp;
        p.classList.toggle("is-active", on);
        p.setAttribute("aria-pressed", on ? "true" : "false");
        if (on) pillsRoving.setActive(idx);
      });
      cards.forEach((c) => {
        c.hidden = grp !== "__all__" && (c.dataset.optGroup || "") !== grp;
      });
    });

    summaryStore.subscribe((snap) => {
      if (!snap) return;
      const { text, display } = snap;
      if (sumEl) {
        sumEl.textContent = display || emptyText;
        sumEl.classList.toggle("is-empty", !text);
      }
      if (clearBtn) {
        clearBtn.hidden = !text;
      }
      if (fallbackEl) {
        if (!text) {
          fallbackEl.hidden = true;
          fallbackEl.value = "";
        } else if (!fallbackEl.hidden) {
          fallbackEl.value = text;
        }
      }
    });

    function renderSummary() {
      summaryStore.set(fmt.formatDisplaySummary());
    }

    function isHumanLocked(id) {
      if (!humanTouched.has(id)) return false;
      return state.has(id) || Boolean((notes.get(id) || "").trim());
    }

    function cardAuthor(id) {
      if (isHumanLocked(id)) return "human";
      if (agentProposed.has(id) && (state.has(id) || Boolean((notes.get(id) || "").trim()))) return "agent";
      return "none";
    }

    function syncCardDom(card) {
      const id = card.dataset.optId || "";
      const st = state.get(id) || null;
      const author = cardAuthor(id);
      card.classList.toggle("is-liked", st === "like");
      card.classList.toggle("is-skipped", st === "skip");
      card.classList.toggle("is-selected", st === "select");
      card.classList.toggle("is-approved", st === "approve");
      card.classList.toggle("is-revised", st === "revise");
      card.classList.toggle("is-dropped", st === "drop");
      card.classList.toggle("is-human-locked", author === "human");
      card.classList.toggle("is-agent-proposed", author === "agent");
      if (author === "none") {
        if (typeof card.removeAttribute === "function") card.removeAttribute("data-ib-author");
        else if (typeof card.setAttribute === "function") card.setAttribute("data-ib-author", "");
      } else if (typeof card.setAttribute === "function") {
        card.setAttribute("data-ib-author", author);
      }
      card.querySelectorAll("[data-pick-act]").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.pickAct === st ? "true" : "false");
      });
      const noteInput = card.querySelector("[data-pick-note]");
      const val = notes.get(id) || "";
      if (noteInput && noteInput.value !== val) {
        noteInput.value = val;
      }
    }

    function emitPickerEvent(type, detail) {
      if (typeof CustomEvent !== "function" || typeof root.dispatchEvent !== "function") return;
      try {
        root.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
      } catch {
        // Ignore in minimal test DOMs without full EventTarget
      }
    }

    let dlg = null;

    function applyAction(card, act) {
      const id = card.dataset.optId || "";
      const prev = state.get(id) || null;
      if (mode === "single") {
        state.clear();
        agentProposed.clear();
        if (prev !== act) {
          state.set(id, act);
          humanTouched.add(id);
        } else if (!(notes.get(id) || "").trim()) {
          humanTouched.delete(id);
        }
        cards.forEach(syncCardDom);
      } else {
        const next = prev === act ? null : act;
        agentProposed.delete(id);
        if (next) {
          state.set(id, next);
          humanTouched.add(id);
        } else {
          state.delete(id);
          if (!(notes.get(id) || "").trim()) humanTouched.delete(id);
        }
        syncCardDom(card);
      }
      renderSummary();
      if (dlg && dlg.getActiveCard()) dlg.syncControls();
      emitPickerEvent("ib:picker-change", { source: "human", optionId: id, state: state.get(id) || null });
    }

    function setNote(card, text) {
      const id = card.dataset.optId || "";
      agentProposed.delete(id);
      if (text && text.trim()) {
        notes.set(id, text);
        humanTouched.add(id);
      } else {
        notes.delete(id);
        if (!state.has(id)) humanTouched.delete(id);
      }
      syncCardDom(card);
      renderSummary();
      if (dlg) dlg.syncNoteIfActive(card, text);
      emitPickerEvent("ib:picker-change", { source: "human", optionId: id, note: notes.get(id) || "" });
    }

    dlg = createPickerDialog(dialog, cards, { state, notes, applyAction, setNote });

    function setFilter(group) {
      const grp = group || "__all__";
      const match = pills.find((p) => (p.dataset.pickFilter || "__all__") === grp);
      if (pills.length && !match) {
        return {
          ok: false,
          error: "unknown_group",
          group: grp,
          available: pills.map((p) => p.dataset.pickFilter || "__all__"),
        };
      }
      filterStore.set(grp);
      emitPickerEvent("ib:picker-change", { source: "filter", group: grp });
      return { ok: true, activeFilter: grp, visibleCount: cards.filter((c) => !c.hidden).length };
    }

    function getStateSnapshot() {
      return {
        mode,
        activeFilter: filterStore.get(),
        summary: fmt.formatSummary(),
        ...(isReview ? { overallNote: overallNote.trim() } : {}),
        options: cards.map((c) => {
          const id = c.dataset.optId || "";
          return {
            id,
            title: c.dataset.optTitle || "",
            group: c.dataset.optGroup || "",
            decision: state.get(id) || null,
            note: (notes.get(id) || "").trim(),
            author: cardAuthor(id),
            humanLocked: isHumanLocked(id),
            visible: !c.hidden,
          };
        }),
      };
    }

    function flashLockHit(targetCard) {
      if (!targetCard) return;
      targetCard.classList.add("is-lock-hit");
      if (typeof setTimeout === "function") setTimeout(() => targetCard.classList.remove("is-lock-hit"), 900);
    }

    function proposeFromAgent(args) {
      const id = String((args && args.optionId) || "").trim();
      const card = cards.find((c) => (c.dataset.optId || "") === id);
      if (!card) {
        return {
          ok: false,
          blocked: false,
          error: "unknown_option",
          optionId: id,
          availableIds: cards.map((c) => c.dataset.optId || ""),
        };
      }
      const allowed = decisions;
      const hasDecision = args && args.decision !== undefined && args.decision !== null && args.decision !== "";
      const decision = hasDecision ? String(args.decision) : undefined;
      if (decision !== undefined && !allowed.includes(decision)) {
        return { ok: false, blocked: false, error: "invalid_decision", optionId: id, decision, allowed };
      }
      const hasNote = args && typeof args.note === "string";
      if (decision === undefined && !hasNote) {
        return { ok: false, blocked: false, error: "empty_proposal", optionId: id };
      }
      if (isHumanLocked(id)) {
        flashLockHit(card);
        const detail = {
          ok: false,
          blocked: true,
          reason: "human_locked",
          optionId: id,
          humanDecision: state.get(id) || null,
          humanNote: (notes.get(id) || "").trim(),
          message: `Option ${id} was modified by the human and is locked against agent overwrite.`,
        };
        emitPickerEvent("ib:webmcp-blocked", detail);
        return detail;
      }
      if (mode === "single" && decision === "select") {
        const lockedOther = cards
          .map((c) => c.dataset.optId || "")
          .find((oid) => oid !== id && state.get(oid) === "select" && isHumanLocked(oid));
        if (lockedOther) {
          flashLockHit(cards.find((c) => (c.dataset.optId || "") === lockedOther));
          const detail = {
            ok: false,
            blocked: true,
            reason: "human_locked",
            optionId: id,
            lockedOptionId: lockedOther,
            humanDecision: state.get(lockedOther) || null,
            humanNote: (notes.get(lockedOther) || "").trim(),
            message: `Cannot select ${id} in single mode because human already locked ${lockedOther}.`,
          };
          emitPickerEvent("ib:webmcp-blocked", detail);
          return detail;
        }
        state.clear();
        agentProposed.clear();
      }
      if (decision === "clear") {
        state.delete(id);
      } else if (decision !== undefined) {
        state.set(id, decision);
      }
      if (hasNote) {
        if (args.note.trim()) notes.set(id, args.note.trim());
        else notes.delete(id);
      }
      if (state.has(id) || Boolean((notes.get(id) || "").trim())) agentProposed.add(id);
      else agentProposed.delete(id);
      if (mode === "single") cards.forEach(syncCardDom);
      else syncCardDom(card);
      renderSummary();
      if (dlg.getActiveCard()) dlg.syncControls();
      const result = {
        ok: true,
        blocked: false,
        optionId: id,
        decision: state.get(id) || null,
        note: (notes.get(id) || "").trim(),
        author: cardAuthor(id),
        summary: fmt.formatSummary(),
      };
      emitPickerEvent("ib:webmcp-applied", result);
      return result;
    }

    pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        setFilter(pill.dataset.pickFilter || "__all__");
      });
    });

    cards.forEach((card) => {
      card.querySelectorAll("[data-pick-act]").forEach((btn) => {
        btn.addEventListener("click", () => applyAction(card, btn.dataset.pickAct));
      });
      const noteInput = card.querySelector("[data-pick-note]");
      if (noteInput) {
        noteInput.addEventListener("input", () => setNote(card, noteInput.value));
      }
      card.querySelectorAll("[data-pick-zoom]").forEach((el) => {
        el.addEventListener("click", () => {
          const tag = String(el.tagName || el.tag || "").toUpperCase();
          const trigger = tag === "BUTTON" ? el : card.querySelector("button[data-pick-zoom]") || el;
          dlg.showCard(card, trigger);
        });
      });
    });

    if (overallEl) {
      overallEl.addEventListener("input", () => {
        overallNote = overallEl.value;
        renderSummary();
        emitPickerEvent("ib:picker-change", { source: "human", overallNote: overallNote.trim() });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.clear();
        notes.clear();
        overallNote = "";
        if (overallEl) overallEl.value = "";
        humanTouched.clear();
        agentProposed.clear();
        cards.forEach(syncCardDom);
        if (dlg.getActiveCard()) dlg.syncControls();
        renderSummary();
        emitPickerEvent("ib:picker-change", { source: "human", cleared: true });
      });
    }

    if (copyBtn) {
      let resetTimer = null;
      const flashLabel = (label) => {
        copyBtn.textContent = label;
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          copyBtn.textContent = copyDefault;
          resetTimer = null;
        }, 1600);
      };
      copyBtn.addEventListener("click", async () => {
        const text = fmt.formatSummary();
        if (!text) {
          flashLabel(copyEmptyLabel);
          return;
        }
        const copied = await copyPickerText(text);
        if (copied) {
          if (fallbackEl) fallbackEl.hidden = true;
          flashLabel(copiedLabel);
          return;
        }
        // Sandbox fallback: reveal and auto-select plain-text box for one-shortcut manual copy
        if (fallbackEl) {
          fallbackEl.value = text;
          fallbackEl.hidden = false;
          if (typeof fallbackEl.focus === "function") fallbackEl.focus();
          if (typeof fallbackEl.select === "function") fallbackEl.select();
        }
        flashLabel(copyFallbackLabel);
      });
    }

    root.__ibPicker = {
      mode,
      decisions,
      getState: getStateSnapshot,
      propose: proposeFromAgent,
      setFilter,
      isHumanLocked,
    };

    renderSummary();
  });
})();
