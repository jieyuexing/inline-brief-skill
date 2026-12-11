(() => {
  // Standard W3C WebMCP registration (emitted only with --standalone --webmcp).
  // Registers <ib-picker> read/write tools on document.modelContext when the host provides it.
  // Never clobbers document.modelContext, loads zero external scripts, and enforces the Human Priority Lock.
  const mc = typeof document !== "undefined" ? document.modelContext : null;
  if (!mc || typeof mc.registerTool !== "function") {
    if (typeof window !== "undefined") {
      window.__inlineBriefWebMCP = { registered: false, reason: "no_model_context", tools: [] };
    }
    return;
  }

  const pickers = Array.from(document.querySelectorAll(".ib-picker"))
    .map((el) => el.__ibPicker)
    .filter(Boolean);
  if (!pickers.length) {
    if (typeof window !== "undefined") {
      window.__inlineBriefWebMCP = { registered: false, reason: "no_picker", tools: [] };
    }
    return;
  }

  const ac = new AbortController();
  const multiPicker = pickers.length > 1;
  const pickAt = (args) => {
    const idx = multiPicker && Number.isInteger(args && args.pickerIndex) ? args.pickerIndex : 0;
    return pickers[idx] || null;
  };
  const pickerIndexProp = multiPicker
    ? { pickerIndex: { type: "integer", description: `Zero-based picker index (0..${pickers.length - 1}, default 0)` } }
    : {};
  // Union of every picker's decisions (kit/runtime/picker.js owns the per-mode lists), with "clear" last.
  const decisionEnum = [...new Set(pickers.flatMap((p) => p.decisions.filter((d) => d !== "clear"))), "clear"];

  const wrapJson = (payload) => ({
    content: [{ type: "text", text: JSON.stringify(payload) }],
  });

  const defs = [
    {
      name: "get_picker_state",
      description:
        "Read current human and agent selections, notes, active filter, and human-locked option flags from the inline-brief picker. Review-mode pickers also return the human-only overallNote and a Markdown review sheet as summary. Arena-mode pickers return the blind-comparison progress, the per-approach record and the Markdown results as summary.",
      inputSchema: {
        type: "object",
        properties: { ...pickerIndexProp },
      },
      annotations: { readOnlyHint: true },
      async execute(args, ctx) {
        if (ctx && ctx.signal && ctx.signal.aborted) throw new Error("aborted");
        const ctrl = pickAt(args);
        if (!ctrl) return wrapJson({ ok: false, error: "invalid_picker_index" });
        return wrapJson({ ok: true, ...ctrl.getState() });
      },
    },
    {
      name: "propose_decision",
      description:
        "Propose a decision or short note for an option in the picker (review mode: approve, revise or drop). Respects the Human Priority Lock: options already marked or annotated by the human cannot be overwritten and return blocked=true with reason='human_locked'. The review-mode overall note is human-only and cannot be proposed. Arena-mode (blind comparison) pickers reject every proposal: only the human votes.",
      inputSchema: {
        type: "object",
        properties: {
          ...pickerIndexProp,
          optionId: { type: "string", description: "Option id shown on the card badge (e.g. 'A', 'B')" },
          decision: {
            type: "string",
            enum: decisionEnum,
            description: "Proposed decision state, or 'clear' to clear an agent proposal",
          },
          note: { type: "string", description: "Optional short rationale or note attached to the option" },
        },
        required: ["optionId"],
      },
      annotations: { readOnlyHint: false },
      async execute(args, ctx) {
        if (ctx && ctx.signal && ctx.signal.aborted) throw new Error("aborted");
        const ctrl = pickAt(args);
        if (!ctrl) return wrapJson({ ok: false, error: "invalid_picker_index" });
        return wrapJson(ctrl.propose(args || {}));
      },
    },
    {
      name: "set_picker_filter",
      description: "Filter visible picker cards by group name, or pass '__all__' to show every option.",
      inputSchema: {
        type: "object",
        properties: {
          ...pickerIndexProp,
          group: { type: "string", description: "Group filter value, or '__all__'" },
        },
        required: ["group"],
      },
      annotations: { readOnlyHint: false },
      async execute(args, ctx) {
        if (ctx && ctx.signal && ctx.signal.aborted) throw new Error("aborted");
        const ctrl = pickAt(args);
        if (!ctrl) return wrapJson({ ok: false, error: "invalid_picker_index" });
        return wrapJson(ctrl.setFilter(args ? args.group : "__all__"));
      },
    },
  ];

  const regPromise = Promise.all(defs.map((def) => Promise.resolve(mc.registerTool(def, { signal: ac.signal }))));
  if (typeof mc.waitForToolsUntil === "function") {
    try {
      mc.waitForToolsUntil(regPromise);
    } catch {
      // Ignore host-specific waitForToolsUntil rejection
    }
  }
  if (typeof window !== "undefined") {
    window.__inlineBriefWebMCP = {
      registered: true,
      ready: regPromise,
      tools: defs.map((d) => d.name),
      unregister: () => ac.abort(),
    };
  }
})();
