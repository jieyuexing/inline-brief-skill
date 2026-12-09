/**
 * Standalone theme toggle (only present when compiled with --standalone).
 */

(() => {
  document.querySelectorAll('[data-act="theme"]').forEach((btn) => {
    const htmlEl = document.documentElement;
    if (!htmlEl) return;
    const lightLabel = btn.dataset.lightLabel || "Light";
    const darkLabel = btn.dataset.darkLabel || "Dark";
    const currentTheme = () => {
      const explicit = htmlEl.getAttribute("data-theme");
      if (explicit === "dark" || explicit === "light") return explicit;
      return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    };
    const sync = () => {
      const cur = currentTheme();
      btn.textContent = cur === "dark" ? lightLabel : darkLabel;
      btn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
    };
    btn.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      htmlEl.setAttribute("data-theme", next);
      sync();
    });
    sync();
  });
})();
