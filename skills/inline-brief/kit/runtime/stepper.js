/**
 * Interactive stepper widgets (isolated per-instance state, coordinated via focusCtrl).
 */

(() => {
  document.querySelectorAll(".ib-stepper").forEach((root) => {
    const stages = Array.from(root.querySelectorAll(".ib-stage-data"));
    if (!stages.length) return;
    const titleEl = root.querySelector(".ib-stage-title");
    const bodyEl = root.querySelector(".ib-stage-body");
    const dots = Array.from(root.querySelectorAll(".ib-dot"));
    const prevBtn = root.querySelector('[data-act="prev"]');
    const nextBtn = root.querySelector('[data-act="next"]');
    const playBtn = root.querySelector('[data-act="play"]');
    const resetBtn = root.querySelector('[data-act="reset"]');

    const dotsRoving = createRovingGroup(dots, { orientation: "horizontal", loop: true });

    const state = {
      idx: 0,
      timer: null,
      pinnedKeys: null,
      stopPlay,
    };
    focusCtrl.registerStepper(state);

    function stopPlay() {
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
      if (playBtn) {
        playBtn.setAttribute("aria-pressed", "false");
        playBtn.textContent = "▶ Play";
      }
    }

    function show(nextIdx, syncFocus = true) {
      state.idx = (nextIdx + stages.length) % stages.length;
      const st = stages[state.idx];
      if (titleEl) titleEl.textContent = `${state.idx + 1}/${stages.length} · ${st.dataset.title || ""}`;
      if (bodyEl) bodyEl.innerHTML = st.innerHTML;
      dots.forEach((d, i) => d.classList.toggle("is-active", i === state.idx));
      dotsRoving.setActive(state.idx);
      if (syncFocus) {
        const keys = focusCtrl.parseKeys(st.dataset.stageFocus);
        state.pinnedKeys = keys.length ? keys : null;
        focusCtrl.setActiveStepper(state);
      }
    }

    dots.forEach((d, i) =>
      d.addEventListener("click", () => {
        focusCtrl.stopOtherPlayers(null);
        show(i, true);
      })
    );
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        focusCtrl.stopOtherPlayers(null);
        show(state.idx - 1, true);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        focusCtrl.stopOtherPlayers(null);
        show(state.idx + 1, true);
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        stopPlay();
        state.pinnedKeys = null;
        focusCtrl.clearStepperIfActive(state);
        show(0, false);
      });
    }
    if (playBtn) {
      playBtn.addEventListener("click", () => {
        if (state.timer) {
          stopPlay();
          return;
        }
        focusCtrl.stopOtherPlayers(state);
        playBtn.setAttribute("aria-pressed", "true");
        playBtn.textContent = "❚❚ Pause";
        show(state.idx, true);
        state.timer = setInterval(() => show(state.idx + 1, true), 2200);
      });
    }

    // Initialize first stage text without dimming overview on initial render
    show(0, false);
  });
})();
