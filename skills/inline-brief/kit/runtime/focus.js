/**
 * Delegated [data-focus] hover/click cross-highlighting and shared stepper coordinator.
 */

const focusCtrl = (() => {
  const focusables = () => Array.from(document.querySelectorAll("[data-focus]"));
  let userPinnedKeys = null;
  let activeStepper = null;
  let hoveredEl = null;
  const steppers = [];

  function parseKeys(val) {
    return (val || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function currentPinnedKeys() {
    return userPinnedKeys ?? (activeStepper ? activeStepper.pinnedKeys : null);
  }

  function applyFocus(keys) {
    const els = focusables();
    if (!keys || keys.length === 0) {
      els.forEach((el) => {
        el.classList.remove("ib-lit", "ib-dim");
      });
      return;
    }
    const set = new Set(keys);
    els.forEach((el) => {
      const elKeys = parseKeys(el.getAttribute("data-focus"));
      const match = elKeys.some((k) => set.has(k));
      el.classList.toggle("ib-lit", match);
      el.classList.toggle("ib-dim", !match);
    });
  }

  function stopOtherPlayers(except) {
    for (const s of steppers) {
      if (s !== except) s.stopPlay();
    }
  }

  const CLICK_IGNORE =
    ".ib-stepper-btns, .ib-pick-actions, .ib-pick-filters, .ib-pick-bar-btns, .ib-pick-note-wrap, .ib-pick-overall-wrap, .ib-pick-zoom, .ib-pick-preview, .ib-pick-dialog, .ib-pick-fallback, .ib-theme-toggle";

  // Delegated hover & click cross-highlighting (keeps dynamic .ib-ref elements active)
  document.addEventListener("mouseover", (e) => {
    const el = e.target && e.target.closest ? e.target.closest("[data-focus]") : null;
    if (el === hoveredEl) return;
    hoveredEl = el;
    if (!el) {
      applyFocus(currentPinnedKeys());
      return;
    }
    const keys = parseKeys(el.getAttribute("data-focus"));
    if (keys.length) applyFocus(keys);
  });

  document.addEventListener("mouseout", (e) => {
    if (!hoveredEl) return;
    const next = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest("[data-focus]") : null;
    if (next === hoveredEl) return;
    hoveredEl = null;
    applyFocus(currentPinnedKeys());
  });

  document.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest(CLICK_IGNORE)) return;
    const el = e.target && e.target.closest ? e.target.closest("[data-focus]") : null;
    if (!el) return;
    const keys = parseKeys(el.getAttribute("data-focus"));
    if (!keys.length) return;
    const prev = currentPinnedKeys();
    const same = prev && prev.join(",") === keys.join(",");
    stopOtherPlayers(null);
    activeStepper = null;
    userPinnedKeys = same ? null : keys;
    applyFocus(currentPinnedKeys());
  });

  return {
    parseKeys,
    applyFocus,
    currentPinnedKeys,
    stopOtherPlayers,
    registerStepper(s) {
      steppers.push(s);
    },
    setActiveStepper(s) {
      activeStepper = s;
      userPinnedKeys = null;
      applyFocus(currentPinnedKeys());
    },
    clearStepperIfActive(s) {
      if (activeStepper === s) {
        activeStepper = null;
        userPinnedKeys = null;
      }
      applyFocus(currentPinnedKeys());
    },
  };
})();
