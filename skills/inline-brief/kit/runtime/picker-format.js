/**
 * Pure formatting and clipboard helpers for <ib-picker>.
 */

function createPickerFormatter(root, cards, state, notes, cfg) {
  const {
    mode,
    isReview,
    reviewText,
    likePrefix,
    skipPrefix,
    selectPrefix,
    notePrefix,
    noteOpen,
    noteClose,
    itemSep,
    groupSep,
    getOverallNote,
  } = cfg;

  const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const quote = (text, indent) =>
    text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => (l.trimEnd() ? `${indent}> ${l.trimEnd()}` : `${indent}>`))
      .join("\n");

  function formatLabel(card) {
    const id = card.dataset.optId || "";
    const title = card.dataset.optTitle || "";
    const base = title ? `${id} ${title}` : id;
    const note = (notes.get(id) || "").trim();
    return note ? `${base}${noteOpen}${note}${noteClose}` : base;
  }

  function reviewGroups() {
    const groups = { revise: [], drop: [], approve: [], notes: [] };
    for (const c of cards) {
      const id = c.dataset.optId || "";
      const note = (notes.get(id) || "").trim();
      const key = state.get(id) || (note ? "notes" : null);
      if (!key) continue;
      const title = oneLine(c.dataset.optTitle);
      const head = `- ${title ? `${oneLine(id)} ${title}` : oneLine(id)}`;
      groups[key].push(note ? `${head}\n${quote(note, "  ")}` : head);
    }
    return groups;
  }

  function formatReview() {
    const groups = reviewGroups();
    const blocks = [];
    const overall = getOverallNote().trim();
    if (overall) blocks.push(`## ${reviewText.overall}\n${quote(overall, "")}`);
    for (const key of ["revise", "drop", "approve", "notes"]) {
      const items = groups[key];
      if (items.length) {
        blocks.push(
          `## ${reviewText[key]}${reviewText.countOpen}${items.length}${reviewText.countClose}\n${items.join("\n")}`
        );
      }
    }
    if (!blocks.length) return "";
    if (oneLine(reviewText.title)) blocks.unshift(`# ${oneLine(reviewText.title)}`);
    return blocks.join("\n\n");
  }

  function formatReviewCounts() {
    const groups = reviewGroups();
    const parts = ["approve", "revise", "drop"]
      .filter((key) => groups[key].length)
      .map((key) => `${reviewText[key]} ${groups[key].length}`);
    if (groups.notes.length) parts.push(`${reviewText.noteCount} ${groups.notes.length}`);
    if (getOverallNote().trim()) parts.push(reviewText.overallSet);
    if (!parts.length) return "";
    const pending = cards.length - groups.approve.length - groups.revise.length - groups.drop.length;
    if (pending > 0) parts.push(`${reviewText.pending} ${pending}`);
    return parts.join(" · ");
  }

  function formatSummary() {
    if (isReview) return formatReview();
    const liked = [];
    const skipped = [];
    const selected = [];
    const standaloneNotes = [];
    for (const c of cards) {
      const id = c.dataset.optId || "";
      const st = state.get(id);
      const note = (notes.get(id) || "").trim();
      if (st === "like") liked.push(formatLabel(c));
      else if (st === "skip") skipped.push(formatLabel(c));
      else if (st === "select") selected.push(formatLabel(c));
      else if (note) standaloneNotes.push(formatLabel(c));
    }
    const parts = [];
    if (mode === "triage") {
      if (liked.length) parts.push(`${likePrefix}${liked.join(itemSep)}`);
      if (skipped.length) parts.push(`${skipPrefix}${skipped.join(itemSep)}`);
    } else if (selected.length) {
      parts.push(`${selectPrefix}${selected.join(itemSep)}`);
    }
    if (standaloneNotes.length) {
      parts.push(`${notePrefix}${standaloneNotes.join(itemSep)}`);
    }
    return parts.join(groupSep);
  }

  return {
    formatSummary,
    formatDisplaySummary() {
      const text = formatSummary();
      return { text, display: isReview ? formatReviewCounts() : text };
    },
  };
}

async function copyPickerText(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document.createElement === "function" && typeof document.execCommand === "function" && document.body) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = Boolean(document.execCommand("copy"));
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}
