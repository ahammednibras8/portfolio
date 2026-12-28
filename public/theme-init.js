(() => {
  const storageKey = "portfolio-appearance";
  const root = document.documentElement;
  const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
  let preference = "system";

  const updateBrowserColor = () => {
    const meta = document.querySelector("[data-theme-color]");
    if (!(meta instanceof HTMLMetaElement)) return;

    meta.content =
      preference === "system"
        ? colorScheme.matches
          ? "#19181b"
          : "#f3f1ed"
        : preference === "dark"
          ? "#19181b"
          : "#f3f1ed";
  };

  const applyTheme = (value) => {
    preference = value;

    if (value === "system") {
      delete root.dataset.theme;
      root.style.removeProperty("color-scheme");
    } else {
      root.dataset.theme = value;
      root.style.colorScheme = value;
    }

    updateBrowserColor();
  };

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "light" || saved === "dark") applyTheme(saved);
  } catch {
    // Keep the CSS system preference when browser storage is unavailable.
  }

  updateBrowserColor();
  colorScheme.addEventListener("change", () => {
    if (preference === "system") updateBrowserColor();
  });

  const revealControl = () => {
    const control = document.querySelector("[data-theme-control]");
    if (!(control instanceof HTMLSelectElement)) return;

    control.value = preference;
    const picker = control.closest("[data-theme-picker]");
    if (picker instanceof HTMLElement) picker.hidden = false;
    control.addEventListener("change", () => {
      const value = control.value;
      if (value !== "system" && value !== "light" && value !== "dark") return;

      applyTheme(value);
      try {
        if (value === "system") localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, value);
      } catch {
        // The selection still applies for this page.
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", revealControl, {
      once: true,
    });
  } else {
    revealControl();
  }
})();
