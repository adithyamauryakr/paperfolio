// Shared settings model. Classic script: exposes globalThis.AXR.
(() => {
  const AXR = (globalThis.AXR ||= {});

  AXR.DEFAULTS = Object.freeze({
    enabled: true,          // reader styling on arXiv pages
    theme: "light",         // light | sepia | dark | auto
    font: "libertinus",     // key of AXR.FONTS
    fontSize: 19,           // px, before per-font optical scale
    lineHeight: 1.65,
    width: 740,             // px, measure of one text column
    columns: 1,             // 1 | 2
    justify: true,          // justified + hyphenated text
    accent: "crimson",      // key of AXR.ACCENTS
    hoverCards: true,       // reference pop-ups
    showToc: true,          // contents sidebar on HTML papers
    pdfViewer: true,        // open arxiv.org/pdf/* in the built-in reader
    journals: true,         // offer the reader on journal / preprint article pages
    autoOpen: false,        // open the reader automatically on those pages
    sites: {},              // per-site override of autoOpen: { "www.nature.com": true }
    s2ApiKey: ""            // optional Semantic Scholar API key
  });

  AXR.FONTS = {
    libertinus: {
      label: "Libertinus Serif",
      note: "Linux Libertine, modernised",
      stack: "'Libertinus Serif', 'Linux Libertine O', 'Linux Libertine', Georgia, serif",
      display: "'Libertinus Serif Display', 'Libertinus Serif', Georgia, serif",
      scale: 1.04
    },
    cmu: {
      label: "Computer Modern",
      note: "The classic LaTeX look",
      stack: "'CMU Serif', 'Latin Modern Roman', Georgia, serif",
      display: "'CMU Serif', Georgia, serif",
      scale: 1.0
    },
    garamond: {
      label: "EB Garamond",
      note: "Old-style, bookish",
      stack: "'EB Garamond', Garamond, Georgia, serif",
      display: "'EB Garamond', Garamond, Georgia, serif",
      scale: 1.1
    },
    "libertinus-sans": {
      label: "Libertinus Sans",
      note: "Libertine's humanist sans",
      stack: "'Libertinus Sans', 'Linux Biolinum O', system-ui, sans-serif",
      display: "'Libertinus Serif Display', 'Libertinus Serif', serif",
      scale: 1.03
    },
    inter: {
      label: "Inter",
      note: "Clean modern sans",
      stack: "'Inter Variable', Inter, system-ui, sans-serif",
      display: "'Inter Variable', Inter, system-ui, sans-serif",
      scale: 0.9
    }
  };

  // [light/sepia accent, dark accent]
  AXR.ACCENTS = {
    crimson: ["#b4232a", "#f47c7c"],
    blue: ["#2457d6", "#7aa7ff"],
    teal: ["#0d7468", "#4fd1bf"],
    violet: ["#6d3fd6", "#b59cff"],
    amber: ["#a85b06", "#f5b74e"],
    ink: ["#2b2f36", "#d7dae0"]
  };

  const KEY = "axrSettings";
  const hasChrome = typeof chrome !== "undefined" && chrome.storage;

  AXR.loadSettings = async () => {
    if (!hasChrome) return { ...AXR.DEFAULTS };
    const got = await chrome.storage.sync.get(KEY);
    return { ...AXR.DEFAULTS, ...(got[KEY] || {}) };
  };

  AXR.saveSettings = async (patch) => {
    const next = { ...(await AXR.loadSettings()), ...patch };
    if (hasChrome) await chrome.storage.sync.set({ [KEY]: next });
    return next;
  };

  AXR.onSettings = (cb) => {
    if (!hasChrome) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "sync" && changes[KEY]) cb({ ...AXR.DEFAULTS, ...(changes[KEY].newValue || {}) });
    });
  };

  const darkQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
  AXR.resolveTheme = (s) => (s.theme === "auto" ? (darkQuery?.matches ? "dark" : "light") : s.theme);

  // Should the journal reader open by itself on this host?
  AXR.autoOpenFor = (s, host) => {
    const v = s.sites?.[host];
    return typeof v === "boolean" ? v : !!s.autoOpen;
  };

  // Writes data-attributes + CSS variables on the root element. All page styles key off these.
  AXR.applySettings = (s, root = document.documentElement) => {
    const theme = AXR.resolveTheme(s);
    const font = AXR.FONTS[s.font] || AXR.FONTS.libertinus;
    const accent = AXR.ACCENTS[s.accent] || AXR.ACCENTS.crimson;
    root.dataset.axrTheme = theme;
    root.dataset.axrFont = s.font;
    root.dataset.axrCols = String(s.columns);
    root.dataset.axrJustify = s.justify ? "1" : "0";
    const st = root.style;
    st.setProperty("--axr-font", font.stack);
    st.setProperty("--axr-font-display", font.display);
    st.setProperty("--axr-size", (s.fontSize * font.scale).toFixed(2) + "px");
    st.setProperty("--axr-lh", String(s.lineHeight));
    st.setProperty("--axr-measure", s.width + "px");
    st.setProperty("--axr-accent", theme === "dark" ? accent[1] : accent[0]);
    return theme;
  };

  // Re-apply when the OS theme flips and the user picked "auto".
  AXR.watchSystemTheme = (getSettings, root) => {
    darkQuery?.addEventListener("change", () => {
      const s = getSettings();
      if (s && s.theme === "auto") AXR.applySettings(s, root);
    });
  };
})();
