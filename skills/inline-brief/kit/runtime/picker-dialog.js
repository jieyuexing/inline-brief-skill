/**
 * Zoom & A/B compare <dialog> controller for <ib-picker>.
 */

function createPickerDialog(dialog, cards, opts) {
  const { state, notes, applyAction, setNote } = opts;
  const dialogState = {
    activeCard: null,
    idEl: dialog ? dialog.querySelector(".ib-pick-dlg-id") : null,
    titleEl: dialog ? dialog.querySelector(".ib-pick-dlg-name") : null,
    posEl: dialog ? dialog.querySelector(".ib-pick-dlg-pos") : null,
    stageEl: dialog ? dialog.querySelector(".ib-pick-dlg-stage") : null,
    descEl: dialog ? dialog.querySelector(".ib-pick-dlg-desc") : null,
    noteEl: dialog ? dialog.querySelector("[data-dlg-note]") : null,
    prevBtn: dialog ? dialog.querySelector("[data-dlg-prev]") : null,
    nextBtn: dialog ? dialog.querySelector("[data-dlg-next]") : null,
    closeBtn: dialog ? dialog.querySelector("[data-dlg-close]") : null,
    actBtns: dialog ? Array.from(dialog.querySelectorAll("[data-dlg-act]")) : [],
  };

  const recovery = dialog
    ? createFocusRecovery(dialog, {
        onClose: () => {
          dialogState.activeCard = null;
        },
      })
    : null;

  if (dialog && dialogState.actBtns.length) {
    createRovingGroup(dialogState.actBtns, { orientation: "horizontal", loop: true });
  }

  function visibleMediaCards() {
    return cards.filter((c) => !c.hidden && c.querySelector(".ib-pick-media"));
  }

  function syncControls() {
    const card = dialogState.activeCard;
    if (!card) return;
    const id = card.dataset.optId || "";
    const st = state.get(id) || null;
    dialogState.actBtns.forEach((btn) => {
      const act = btn.dataset.dlgAct;
      const on = st === act;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle(`is-active-${act}`, on);
    });
    if (dialogState.noteEl) {
      const val = notes.get(id) || "";
      if (dialogState.noteEl.value !== val) dialogState.noteEl.value = val;
    }
  }

  function renderStageMedia(card) {
    if (!dialogState.stageEl) return;
    const img = card.querySelector(".ib-pick-media img");
    const preview = card.querySelector(".ib-pick-preview");
    if (img) {
      const isPixel = img.classList.contains("ib-fit-pixel");
      dialogState.stageEl.innerHTML = "";
      if (typeof document.createElement === "function" && typeof dialogState.stageEl.appendChild === "function") {
        const clone = document.createElement("img");
        clone.src = img.getAttribute("src") || "";
        clone.alt = img.getAttribute("alt") || "";
        if (isPixel) clone.className = "ib-fit-pixel";
        dialogState.stageEl.appendChild(clone);
      } else {
        dialogState.stageEl.innerHTML = `<img src="${img.getAttribute("src") || ""}" alt="${img.getAttribute("alt") || ""}"${isPixel ? ' class="ib-fit-pixel"' : ""} />`;
      }
    } else if (preview) {
      dialogState.stageEl.innerHTML = preview.innerHTML;
    } else {
      dialogState.stageEl.innerHTML = "";
    }
  }

  function showCard(card, triggerEl) {
    if (!dialog || !card) return;
    const list = visibleMediaCards();
    const idx = Math.max(0, list.indexOf(card));
    dialogState.activeCard = card;
    if (dialogState.idEl) dialogState.idEl.textContent = card.dataset.optId || "";
    if (dialogState.titleEl) dialogState.titleEl.textContent = card.dataset.optTitle || "";
    if (dialogState.posEl) dialogState.posEl.textContent = list.length ? `${idx + 1}/${list.length}` : "";
    renderStageMedia(card);
    if (dialogState.descEl) {
      const sub = card.querySelector(".ib-pick-sub");
      dialogState.descEl.textContent = sub ? sub.textContent : "";
    }
    syncControls();
    recovery.open(triggerEl);
  }

  function stepDialog(delta) {
    const list = visibleMediaCards();
    if (!list.length || !dialogState.activeCard) return;
    const cur = list.indexOf(dialogState.activeCard);
    const next = list[(cur + delta + list.length) % list.length];
    showCard(next);
  }

  if (dialog) {
    if (dialogState.prevBtn) dialogState.prevBtn.addEventListener("click", () => stepDialog(-1));
    if (dialogState.nextBtn) dialogState.nextBtn.addEventListener("click", () => stepDialog(1));
    if (dialogState.closeBtn) dialogState.closeBtn.addEventListener("click", () => recovery.close());
    dialog.addEventListener("keydown", (e) => {
      if (!e || e.defaultPrevented) return;
      const tag = String((e.target && (e.target.tagName || e.target.tag)) || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        if (typeof e.preventDefault === "function") e.preventDefault();
        stepDialog(-1);
      } else if (e.key === "ArrowRight") {
        if (typeof e.preventDefault === "function") e.preventDefault();
        stepDialog(1);
      }
    });
    dialogState.actBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (dialogState.activeCard) applyAction(dialogState.activeCard, btn.dataset.dlgAct);
      });
    });
    if (dialogState.noteEl) {
      dialogState.noteEl.addEventListener("input", () => {
        if (dialogState.activeCard) setNote(dialogState.activeCard, dialogState.noteEl.value);
      });
    }
  }

  return {
    showCard,
    syncControls,
    getActiveCard: () => dialogState.activeCard,
    syncNoteIfActive(card, text) {
      if (dialogState.activeCard === card && dialogState.noteEl && dialogState.noteEl.value !== text) {
        dialogState.noteEl.value = text;
      }
    },
  };
}
