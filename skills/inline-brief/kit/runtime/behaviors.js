/**
 * Zero-dependency UI behavior primitives inspired by @ui-sdk/core:
 * - createStore: minimal reactive state container
 * - createRovingGroup: roving tabindex + arrow/Home/End keyboard navigation
 * - createFocusRecovery: modal dialog opener tracking + safe focus restoration
 */

function createStore(initial) {
  let value = initial;
  const listeners = new Set();

  return {
    get() {
      return value;
    },
    set(next) {
      if (Object.is(value, next)) return;
      value = next;
      for (const fn of Array.from(listeners)) fn(value);
    },
    update(updater) {
      this.set(typeof updater === "function" ? updater(value) : updater);
    },
    subscribe(fn) {
      if (typeof fn !== "function") return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function createRovingGroup(elements, options = {}) {
  const items = Array.from(elements || []).filter(Boolean);
  const orientation = options.orientation || "horizontal";
  const loop = options.loop !== false;
  const onActivate = typeof options.onActivate === "function" ? options.onActivate : null;

  if (!items.length) {
    return {
      getActiveIndex: () => -1,
      setActive: () => {},
      sync: () => {},
      destroy: () => {},
    };
  }

  const isDisabled = (el) =>
    Boolean(
      el.hidden ||
        el.disabled ||
        (typeof el.getAttribute === "function" && el.getAttribute("aria-disabled") === "true")
    );

  const findInitial = () => {
    const idx = items.findIndex(
      (el) =>
        !isDisabled(el) &&
        ((el.classList && el.classList.contains("is-active")) ||
          (typeof el.getAttribute === "function" &&
            (el.getAttribute("aria-pressed") === "true" || el.getAttribute("tabindex") === "0")))
    );
    if (idx >= 0) return idx;
    const firstEnabled = items.findIndex((el) => !isDisabled(el));
    return firstEnabled >= 0 ? firstEnabled : 0;
  };

  let activeIdx = findInitial();

  function applyTabIndex(idx) {
    activeIdx = idx;
    items.forEach((el, i) => {
      if (typeof el.setAttribute === "function") {
        el.setAttribute("tabindex", i === activeIdx ? "0" : "-1");
      }
    });
  }

  function findNext(startIdx, delta) {
    const len = items.length;
    for (let step = 1; step <= len; step++) {
      const raw = startIdx + delta * step;
      if (!loop && (raw < 0 || raw >= len)) return -1;
      const idx = ((raw % len) + len) % len;
      if (!isDisabled(items[idx])) return idx;
    }
    return -1;
  }

  function findEdge(fromEnd) {
    const start = fromEnd ? items.length - 1 : 0;
    const step = fromEnd ? -1 : 1;
    for (let i = start; i >= 0 && i < items.length; i += step) {
      if (!isDisabled(items[i])) return i;
    }
    return -1;
  }

  function moveTo(nextIdx) {
    if (nextIdx < 0 || nextIdx >= items.length) return;
    applyTabIndex(nextIdx);
    const el = items[nextIdx];
    if (typeof el.focus === "function") el.focus();
  }

  function isEditableNode(node) {
    if (!node) return false;
    const tag = String(node.tagName || node.tag || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(node.isContentEditable);
  }

  const prevKeys =
    orientation === "vertical" ? ["ArrowUp"] : orientation === "both" ? ["ArrowLeft", "ArrowUp"] : ["ArrowLeft"];
  const nextKeys =
    orientation === "vertical" ? ["ArrowDown"] : orientation === "both" ? ["ArrowRight", "ArrowDown"] : ["ArrowRight"];

  const cleanups = [];
  items.forEach((el, idx) => {
    const onFocus = () => {
      if (!isDisabled(el)) applyTabIndex(idx);
    };
    const onKeyDown = (e) => {
      if (!e || e.isComposing) return;
      const target = e.target || (typeof document !== "undefined" ? document.activeElement : null);
      if (isEditableNode(target)) return;
      const key = e.key;
      if (!key) return;
      let nextIdx = -1;
      if (nextKeys.includes(key)) nextIdx = findNext(idx, 1);
      else if (prevKeys.includes(key)) nextIdx = findNext(idx, -1);
      else if (key === "Home") nextIdx = findEdge(false);
      else if (key === "End") nextIdx = findEdge(true);
      else if ((key === "Enter" || key === " ") && onActivate) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof e.stopPropagation === "function") e.stopPropagation();
        onActivate(el, idx);
        return;
      } else {
        return;
      }
      if (typeof e.preventDefault === "function") e.preventDefault();
      if (typeof e.stopPropagation === "function") e.stopPropagation();
      if (nextIdx >= 0) moveTo(nextIdx);
    };
    if (typeof el.addEventListener === "function") {
      el.addEventListener("focus", onFocus);
      el.addEventListener("keydown", onKeyDown);
      cleanups.push(() => {
        if (typeof el.removeEventListener === "function") {
          el.removeEventListener("focus", onFocus);
          el.removeEventListener("keydown", onKeyDown);
        }
      });
    }
  });

  applyTabIndex(activeIdx);

  return {
    getActiveIndex: () => activeIdx,
    setActive(idx) {
      if (idx >= 0 && idx < items.length && !isDisabled(items[idx])) applyTabIndex(idx);
    },
    sync: () => applyTabIndex(activeIdx),
    destroy: () => cleanups.forEach((fn) => fn()),
  };
}

function createFocusRecovery(dialogEl, options = {}) {
  const onClose = typeof options.onClose === "function" ? options.onClose : null;
  let opener = null;
  let isOpen = false;

  const isFocusableVisible = (el) =>
    Boolean(el && !el.hidden && !el.disabled && el.isConnected !== false && typeof el.focus === "function");

  function findDialogFocusTarget() {
    if (!dialogEl) return null;
    if (typeof dialogEl.querySelector === "function") {
      const auto = dialogEl.querySelector("[autofocus]");
      if (isFocusableVisible(auto)) return auto;
      const prevBtn = dialogEl.querySelector("[data-dlg-prev]");
      if (isFocusableVisible(prevBtn)) return prevBtn;
      const closeBtn = dialogEl.querySelector("[data-dlg-close]");
      if (isFocusableVisible(closeBtn)) return closeBtn;
    }
    if (typeof dialogEl.querySelectorAll === "function") {
      for (const tag of ["button", "input", "textarea", "select"]) {
        for (const el of dialogEl.querySelectorAll(tag)) {
          if (isFocusableVisible(el)) return el;
        }
      }
    }
    return null;
  }

  function ensureDialogFocus() {
    if (!dialogEl) return;
    const active = typeof document !== "undefined" ? document.activeElement : null;
    let cur = active;
    while (cur) {
      if (cur === dialogEl) return;
      cur = cur.parentNode || cur.parent || null;
    }
    const target = findDialogFocusTarget();
    if (target) {
      target.focus();
      return;
    }
    if (typeof dialogEl.focus === "function") dialogEl.focus();
  }

  function handleClosed() {
    if (!isOpen && !opener) return;
    isOpen = false;
    const target = opener;
    opener = null;
    if (onClose) onClose();
    if (isFocusableVisible(target)) {
      target.focus();
    }
  }

  function open(triggerEl) {
    if (!dialogEl) return;
    if (!isOpen && !dialogEl.open) {
      const active = typeof document !== "undefined" ? document.activeElement : null;
      const body = typeof document !== "undefined" ? document.body : null;
      opener = triggerEl || (active && active !== body ? active : null);
      isOpen = true;
    }
    if (!dialogEl.open) {
      if (typeof dialogEl.showModal === "function") dialogEl.showModal();
      else {
        dialogEl.open = true;
        if (typeof dialogEl.setAttribute === "function") dialogEl.setAttribute("open", "");
      }
      ensureDialogFocus();
    }
  }

  function close() {
    if (!dialogEl) return;
    if (dialogEl.open) {
      if (typeof dialogEl.close === "function") dialogEl.close();
      else {
        dialogEl.open = false;
        if (typeof dialogEl.removeAttribute === "function") dialogEl.removeAttribute("open");
      }
    }
    handleClosed();
  }

  if (dialogEl && typeof dialogEl.addEventListener === "function") {
    dialogEl.addEventListener("close", handleClosed);
    dialogEl.addEventListener("cancel", (e) => {
      if (typeof e.preventDefault === "function") e.preventDefault();
      close();
    });
    dialogEl.addEventListener("click", (e) => {
      if (e && e.target === dialogEl) close();
    });
    dialogEl.addEventListener("keydown", (e) => {
      if (!e || e.isComposing) return;
      if (e.key === "Escape" && (dialogEl.open || isOpen)) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        close();
      }
    });
  }

  return {
    open,
    close,
    getOpener: () => opener,
    isOpen: () => isOpen || Boolean(dialogEl && dialogEl.open),
  };
}
