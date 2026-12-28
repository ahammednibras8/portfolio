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
    const picker = document.querySelector("[data-theme-picker]");
    if (!picker) return;

    for (const input of picker.querySelectorAll("input")) {
      input.checked = input.value === preference;
    }
    picker.addEventListener("change", () => {
      const value = picker.querySelector("input:checked")?.value;
      if (value !== "system" && value !== "light" && value !== "dark") return;

      applyTheme(value);
      try {
        if (value === "system") localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, value);
      } catch {
        // The selection still applies for this page.
      }
    });
    picker.dataset.ready = "";
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", revealControl, {
      once: true,
    });
  } else {
    revealControl();
  }
})();
