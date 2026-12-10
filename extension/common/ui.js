// Shared UI: icons, shadow-DOM hosts, the settings panel and the reference hover card.
(() => {
  const AXR = (globalThis.AXR ||= {});

  const svg = (p, extra = "") =>
    `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
  AXR.icons = {
    type: svg('<path d="M4 20 9.5 5h1L16 20"/><path d="M6.2 14.5h7.6"/><path d="M17 11.5c.6-.9 1.5-1.3 2.4-1.3 1.6 0 2.6 1 2.6 2.6V20"/><path d="M22 15.5c-3.6 0-5.5.8-5.5 2.4 0 1.2.9 2.1 2.3 2.1 1.6 0 3.2-1.3 3.2-3.4"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
    back: svg('<path d="M15 18l-6-6 6-6"/>'),
    pdf: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>'),
    html: svg('<path d="M4 5h16v14H4z"/><path d="M4 9h16"/><path d="M8 13l-2 2 2 2M16 13l2 2-2 2"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    ext: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    jump: svg('<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>'),
    quote: svg('<path d="M7 7h4v4c0 3-1.5 5-4 6"/><path d="M14 7h4v4c0 3-1.5 5-4 6"/>'),
    zoomIn: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M8 11h6M11 8v6"/>'),
    zoomOut: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M8 11h6"/>'),
    single: svg('<rect x="7" y="3" width="10" height="18" rx="1.5"/>'),
    spread: svg('<rect x="2.5" y="4" width="8.5" height="16" rx="1.5"/><rect x="13" y="4" width="8.5" height="16" rx="1.5"/>'),
    download: svg('<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
    sidebar: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'),
    up: svg('<path d="M6 15l6-6 6 6"/>'),
    down: svg('<path d="M6 9l6 6 6-6"/>'),
    book: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>'),
    star: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>')
  };

  AXR.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const UI_CSS = () => (typeof chrome !== "undefined" && chrome.runtime?.getURL ? chrome.runtime.getURL("common/ui.css") : "../common/ui.css");

  // A shadow-DOM host that inherits the page's --axr-* variables but none of its CSS.
  AXR.shadowHost = (tag = "div", id) => {
    const host = document.createElement(tag);
    if (id) host.id = id;
    host.className = "axr-host";
    const root = host.attachShadow({ mode: "open" });
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = UI_CSS();
    root.append(link);
    return { host, root };
  };

  AXR.copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  };

  // ---------------- per-tab "show original page" ----------------
  const OFF_KEY = "axr-off";
  AXR.isTempOff = () => { try { return sessionStorage.getItem(OFF_KEY) === "1"; } catch { return false; } };
  AXR.showOriginal = () => { try { sessionStorage.setItem(OFF_KEY, "1"); } catch {} location.reload(); };
  AXR.showReaderPill = () => {
    const mount = () => {
      const { host, root } = AXR.shadowHost("div", "axr-pill-host");
      root.innerHTML += `<button class="btn solid" type="button" style="position:fixed;right:18px;bottom:18px;z-index:2147483000;box-shadow:var(--shadow);--bg:#fff;--accent:#b4232a">${AXR.icons.book}<span class="lbl">Reader view</span></button>`;
      root.querySelector("button").onclick = () => { try { sessionStorage.removeItem(OFF_KEY); } catch {} location.reload(); };
      document.documentElement.append(host);
    };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", mount, { once: true }) : mount();
  };

  // A floating "Reader view" button with a dismiss ×. Returns { remove }.
  AXR.createPill = ({ label = "Reader view", title = "", accent, onClick, onDismiss }) => {
    const { host, root } = AXR.shadowHost("div", "axr-pill-host");
    const acc = accent || "#b4232a";
    root.innerHTML += `<div class="pill" style="--accent:${AXR.esc(acc)};--bg:#fff">
      <button class="btn solid" type="button" data-act="open" title="${AXR.esc(title)}">${AXR.icons.book}<span class="lbl">${AXR.esc(label)}</span></button>
      <button class="icon-btn pill-x" type="button" data-act="x" title="Hide">${AXR.icons.close}</button></div>`;
    root.querySelector('[data-act="open"]').onclick = () => onClick?.();
    root.querySelector('[data-act="x"]').onclick = () => { host.remove(); onDismiss?.(); };
    document.documentElement.append(host);
    return { remove: () => host.remove() };
  };

  // ---------------- toast ----------------
  let toastBox = null;
  AXR.toast = (msg) => {
    if (!toastBox) {
      const { host, root } = AXR.shadowHost("div", "axr-toast-host");
      document.documentElement.append(host);
      toastBox = document.createElement("div");
      toastBox.className = "toasts";
      root.append(toastBox);
    }
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    toastBox.append(t);
    setTimeout(() => t.classList.add("out"), 1800);
    setTimeout(() => t.remove(), 2200);
  };

  // ---------------- settings panel ----------------
  // Renders into `container` (inside a shadow root or the popup). Saves on change.
  // site: hostname for the "always open on this site" switch (journal pages / popup).
  AXR.ANY_SITE = ["https://*/*", "http://*/*"];
  AXR.renderSettingsPanel = (container, { context = "page", onClose, site = null } = {}) => {
    let anySite = false;
    let s = { ...AXR.DEFAULTS };
    const el = document.createElement("div");
    el.className = "panel";
    container.append(el);

    const seg = (name, opts, val) =>
      `<div class="seg" data-name="${name}">${opts
        .map(([v, label, extra = ""]) => `<button type="button" data-v="${v}" class="${String(val) === String(v) ? "on" : ""}" ${extra}>${label}</button>`)
        .join("")}</div>`;
    const sw = (name, label, hint) =>
      `<label class="switch-row"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span><input type="checkbox" data-name="${name}" ${s[name] ? "checked" : ""}><i></i></label>`;
    const range = (name, label, min, max, step, fmt) =>
      `<div class="row"><div class="row-head"><span>${label}</span><output data-out="${name}">${fmt(s[name])}</output></div>
       <input type="range" data-name="${name}" min="${min}" max="${max}" step="${step}" value="${s[name]}"></div>`;
    const fmts = {
      fontSize: (v) => `${v}px`,
      lineHeight: (v) => Number(v).toFixed(2),
      width: (v) => `${v}px`
    };

    const render = () => {
      el.innerHTML = `
      <header class="panel-head">
        <div><div class="eyebrow">PaperFolio</div><h2>Reading settings</h2></div>
        ${onClose ? `<button class="icon-btn" data-act="close" title="Close">${AXR.icons.close}</button>` : ""}
      </header>
      <section>
        <h3>Theme</h3>
        <div class="themes">${[
          ["light", "Light"], ["sepia", "Sepia"], ["dark", "Dark"], ["auto", "Auto"]
        ].map(([v, l]) => `<button type="button" class="theme t-${v} ${s.theme === v ? "on" : ""}" data-theme="${v}"><span class="sw"><span>Aa</span></span>${l}</button>`).join("")}</div>
      </section>
      <section>
        <h3>Typeface</h3>
        <div class="fonts">${Object.entries(AXR.FONTS).map(([k, f]) =>
          `<button type="button" class="font ${s.font === k ? "on" : ""}" data-font="${k}">
             <span class="ag" style="font-family:${AXR.esc(f.stack)}">Ag</span>
             <span class="fname"><b>${f.label}</b><small>${f.note}</small></span></button>`).join("")}</div>
      </section>
      <section>
        <h3>Text</h3>
        ${range("fontSize", "Size", 14, 26, 1, fmts.fontSize)}
        ${range("lineHeight", "Line spacing", 1.3, 2.1, 0.05, fmts.lineHeight)}
        ${range("width", "Column width", 520, 1000, 10, fmts.width)}
        ${sw("justify", "Justify & hyphenate")}
      </section>
      <section>
        <h3>Layout</h3>
        ${seg("columns", [[1, `${AXR.icons.single} Single column`], [2, `${AXR.icons.spread} Two columns`]], s.columns)}
      </section>
      <section>
        <h3>Accent</h3>
        <div class="accents">${Object.entries(AXR.ACCENTS).map(([k, c]) =>
          `<button type="button" class="dot ${s.accent === k ? "on" : ""}" data-accent="${k}" title="${k}" style="--c:${c[0]}"></button>`).join("")}</div>
      </section>
      <section>
        <h3>Features</h3>
        ${sw("hoverCards", "Reference pop-ups", "Hover a citation to see the paper and links")}
        ${sw("showToc", "Contents sidebar", "On HTML papers")}
        ${sw("pdfViewer", "Open PDFs in the reader", "arxiv.org/pdf links open in the styled viewer")}
        ${sw("enabled", "Restyle arXiv pages", "Turn off to see the original pages")}
      </section>
      <section>
        <h3>Journals &amp; preprints</h3>
        ${sw("journals", "Offer the reader on article pages", "bioRxiv, medRxiv, ChemRxiv, PubMed Central and publisher sites")}
        ${sw("autoOpen", "Open articles automatically", "Otherwise a Reader view button appears")}
        ${site ? `<label class="switch-row"><span><b>Always open on ${AXR.esc(site)}</b><small>Overrides the setting above for this site</small></span><input type="checkbox" data-site="1" ${AXR.autoOpenFor(s, site) ? "checked" : ""}><i></i></label>` : ""}
        ${context === "popup" ? `<label class="switch-row"><span><b>Work on all websites</b><small>Detect articles on any site, not just the known publishers</small></span><input type="checkbox" data-any="1" ${anySite ? "checked" : ""}><i></i></label>` : ""}
      </section>
      ${context === "popup" ? `
      <section>
        <h3>Semantic Scholar API key <small class="opt">optional</small></h3>
        <input class="text" type="password" data-name="s2ApiKey" placeholder="Raises the lookup rate limit" value="${AXR.esc(s.s2ApiKey)}">
      </section>` : ""}
      <footer class="panel-foot"><button type="button" class="link" data-act="reset">Reset to defaults</button></footer>`;
    };

    const save = async (patch) => {
      s = await AXR.saveSettings(patch);
    };

    el.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.act === "close") return onClose?.();
      if (b.dataset.act === "reset") { await chrome.storage.sync.remove("axrSettings"); s = { ...AXR.DEFAULTS }; return render(); }
      let patch = null;
      if (b.dataset.theme) patch = { theme: b.dataset.theme };
      else if (b.dataset.font) patch = { font: b.dataset.font };
      else if (b.dataset.accent) patch = { accent: b.dataset.accent };
      else if (b.closest(".seg")) {
        const name = b.closest(".seg").dataset.name;
        patch = { [name]: name === "columns" ? Number(b.dataset.v) : b.dataset.v };
      }
      if (patch) {
        await save(patch);
        render();
      }
    });
    el.addEventListener("input", (e) => {
      const i = e.target;
      if (i.type === "range") {
        const v = Number(i.value);
        el.querySelector(`[data-out="${i.dataset.name}"]`).textContent = fmts[i.dataset.name](v);
        save({ [i.dataset.name]: v });
      }
    });
    el.addEventListener("change", async (e) => {
      const i = e.target;
      if (i.dataset.site) return save({ sites: { ...(s.sites || {}), [site]: i.checked } });
      if (i.dataset.any) {
        try {
          anySite = i.checked
            ? await chrome.permissions.request({ origins: AXR.ANY_SITE })
            : !(await chrome.permissions.remove({ origins: AXR.ANY_SITE }));
        } catch { anySite = false; }
        i.checked = anySite;
        return;
      }
      if (i.type === "checkbox") save({ [i.dataset.name]: i.checked });
      if (i.classList.contains("text")) save({ [i.dataset.name]: i.value.trim() });
    });

    const anyP = context === "popup" && chrome.permissions?.contains
      ? chrome.permissions.contains({ origins: AXR.ANY_SITE }).catch(() => false)
      : Promise.resolve(false);
    Promise.all([AXR.loadSettings(), anyP]).then(([v, any]) => { s = v; anySite = any; render(); });
    return el;
  };

  // ---------------- popover with the settings panel ----------------
  AXR.mountSettingsPopover = (shadowRoot, anchorBtn, panel = {}, signal) => {
    let pop = null;
    const close = () => { pop?.remove(); pop = null; anchorBtn.classList.remove("on"); };
    const open = () => {
      pop = document.createElement("div");
      pop.className = "popover";
      shadowRoot.append(pop);
      AXR.renderSettingsPanel(pop, { ...panel, onClose: close });
      anchorBtn.classList.add("on");
    };
    anchorBtn.addEventListener("click", (e) => { e.stopPropagation(); pop ? close() : open(); });
    document.addEventListener("mousedown", (e) => { if (pop && !e.composedPath().includes(pop) && !e.composedPath().includes(anchorBtn)) close(); }, { signal });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }, { signal });
    return { open, close };
  };

  // ---------------- top bar ----------------
  // actions: [{ icon, label, href?, onClick?, cls?, title?, id? }]
  // brand: { mark, label, href, title } (defaults to arXiv); panel: options for the settings panel;
  // signal: an AbortSignal that removes the bar's global listeners.
  AXR.createTopbar = ({ crumb = "", title = "", homeHref = "https://arxiv.org/", brand = null, panel = {}, signal, left = [], actions = [], middle = "", progress = false, autoHide = false }) => {
    const b = { mark: "ar", label: "arXiv", href: homeHref, title: "arXiv home", ...(brand || {}) };
    const { host, root } = AXR.shadowHost("div", "axr-topbar-host");
    const bar = document.createElement("div");
    bar.className = "bar";
    const btn = (a) => {
      const tag = a.href ? "a" : "button";
      const cls = `${a.label ? "btn" : "icon-btn"} ${a.cls || ""}`;
      const attrs = a.href ? `href="${AXR.esc(a.href)}" ${a.newTab ? 'target="_blank" rel="noopener"' : ""}` : 'type="button"';
      return `<${tag} class="${cls}" ${attrs} ${a.id ? `data-id="${a.id}"` : ""} title="${AXR.esc(a.title || a.label || "")}">${a.icon || ""}${a.label ? `<span class="lbl">${AXR.esc(a.label)}</span>` : ""}</${tag}>`;
    };
    bar.innerHTML = `
      ${left.map(btn).join("")}
      <a class="brand" href="${AXR.esc(b.href)}" title="${AXR.esc(b.title || b.label)}"><span class="mark">${AXR.esc(b.mark)}</span><span class="brand-label">${AXR.esc(b.label)}</span></a>
      ${crumb ? `<span class="crumb">${AXR.esc(crumb)}</span>` : ""}
      <div class="bar-title">${AXR.esc(title)}</div>
      ${middle}
      <div class="actions">
        ${actions.map(btn).join("")}
        <span class="sep"></span>
        <button class="icon-btn" type="button" data-id="theme" title="Toggle light / dark">${AXR.icons.moon}</button>
        <button class="icon-btn" type="button" data-id="settings" title="Reading settings">${AXR.icons.type}</button>
      </div>
      ${progress ? '<div class="progress"></div>' : ""}`;
    root.append(bar);
    document.documentElement.append(host);

    const byId = (id) => bar.querySelector(`[data-id="${id}"]`);
    for (const a of [...left, ...actions]) if (a.onClick && a.id) byId(a.id).addEventListener("click", a.onClick);
    AXR.mountSettingsPopover(root, byId("settings"), panel, signal);
    const themeBtn = byId("theme");
    themeBtn.addEventListener("click", async () => {
      const s = await AXR.loadSettings();
      const cur = AXR.resolveTheme(s);
      AXR.saveSettings({ theme: cur === "dark" ? "light" : "dark" });
    });
    const syncThemeIcon = () => {
      const dark = document.documentElement.dataset.axrTheme === "dark";
      themeBtn.innerHTML = dark ? AXR.icons.sun : AXR.icons.moon;
    };
    syncThemeIcon();
    const themeObs = new MutationObserver(syncThemeIcon);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-axr-theme"] });
    signal?.addEventListener("abort", () => { themeObs.disconnect(); host.remove(); });

    const titleEl = bar.querySelector(".bar-title");
    const setTitle = (t) => { titleEl.textContent = t; titleEl.title = t; };
    const prog = bar.querySelector(".progress");
    if (autoHide) {
      let lastY = scrollY;
      addEventListener("scroll", () => {
        const y = scrollY;
        if (Math.abs(y - lastY) < 6) return;
        bar.classList.toggle("hidden", y > lastY && y > 300 && !root.querySelector(".popover"));
        lastY = y;
      }, { passive: true, signal });
    }
    return {
      host, root, bar, byId, setTitle,
      showTitle: (on) => titleEl.classList.toggle("show", on),
      setProgress: (f) => { if (prog) prog.style.width = (Math.max(0, Math.min(1, f)) * 100).toFixed(2) + "%"; }
    };
  };

  // ---------------- reference hover card ----------------
  // getInfo(anchor) → { text, ids, meta?: Promise|object, onJump?: fn } ; returns null to skip.
  // Citations written together — "[3, 7–9]", "1,2", "(Smith 2020; Jones 2021)" — as one run of links.
  // Returns the links in order, the hovered one's position, and for each gap whether it was a range dash.
  AXR.citeRun = (a, sel, max = 40) => {
    const SEP = /^[\s,;–—‒−-]*$/, DASH = /[–—‒−-]/;
    const t = (n) => (n?.textContent || "").replace(/\s+/g, " ").trim();
    // Climb inline wrappers that hold only this citation (<sup><a>1</a></sup>).
    const unit = (el) => {
      let u = el;
      while (u.parentElement && /^(SUP|SUB|SPAN|I|EM|B|STRONG|CITE)$/.test(u.parentElement.tagName) && t(u.parentElement) === t(u)) u = u.parentElement;
      return u;
    };
    const citeIn = (n) => {
      if (n.nodeType !== 1) return null;
      if (n.matches(sel)) return n;
      const c = n.querySelectorAll(sel);
      return c.length === 1 && t(c[0]) === t(n) ? c[0] : null;
    };
    const walk = (dir) => {
      const out = [];
      let n = unit(a)[dir], sep = "";
      while (n && out.length < max) {
        const c = citeIn(n);
        if (!c) {
          if (n.nodeType === 8) { n = n[dir]; continue; }
          if (n.nodeType !== 3 && n.nodeType !== 1) break;
          sep += n.textContent;
          if (!SEP.test(sep)) break;
          n = n[dir];
          continue;
        }
        out.push({ el: c, sep });
        sep = "";
        n = unit(c)[dir];
      }
      return out;
    };
    const before = walk("previousSibling").reverse(), after = walk("nextSibling");
    const members = [...before.map((x) => x.el), a, ...after.map((x) => x.el)];
    // gaps[k] = text between members[k] and members[k + 1]
    const gaps = [...before.map((x) => x.sep), ...after.map((x) => x.sep)];
    return { members, focus: before.length, dash: gaps.map((g) => DASH.test(g)) };
  };

  AXR.createRefCards = ({ isTrigger, getInfo, root = document, enabled = () => true, signal }) => {
    const { host, root: sr } = AXR.shadowHost("div", "axr-card-host");
    document.documentElement.append(host);
    const card = document.createElement("div");
    card.className = "card";
    card.setAttribute("role", "dialog");
    sr.append(card);

    let showTimer = 0, hideTimer = 0, current = null, token = 0;

    const position = (anchor) => {
      const r = anchor.getBoundingClientRect();
      const vw = innerWidth, vh = innerHeight;
      card.style.visibility = "hidden";
      card.classList.add("open");
      const cw = card.offsetWidth, ch = card.offsetHeight;
      let left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), vw - cw - 12);
      let top = r.bottom + 10;
      let below = true;
      if (top + ch > vh - 12 && r.top - ch - 10 > 12) { top = r.top - ch - 10; below = false; }
      card.style.left = left + "px";
      if (card.classList.contains("list")) {
        // A list grows as rows expand: keep the edge next to the citation fixed, grow away from it.
        below = r.bottom + 10 + Math.min(ch, 320) <= vh - 12 || r.top < vh / 2;
        card.style.maxHeight = (below ? vh - r.bottom - 22 : r.top - 22) + "px";
        card.style.top = below ? r.bottom + 10 + "px" : "auto";
        card.style.bottom = below ? "auto" : vh - r.top + 10 + "px";
      } else {
        card.style.maxHeight = "";
        card.style.bottom = "auto";
        card.style.top = Math.max(12, top) + "px";
      }
      card.dataset.side = below ? "below" : "above";
      card.style.visibility = "";
    };

    const linkBtns = (links) =>
      links.map((l) => `<a class="chip ${l.primary ? "primary" : ""}" href="${AXR.esc(l.href)}" target="_blank" rel="noopener">${l.key === "pdf" ? AXR.icons.pdf : l.key === "html" ? AXR.icons.html : ""}${AXR.esc(l.label)}</a>`).join("");

    // info.meta may be a value, a promise, or a function returning either (lazy: lists look up on demand).
    const metaOf = (info) => (typeof info.meta === "function" ? (info.meta = info.meta()) : info.meta);
    const isP = (v) => v && typeof v.then === "function";

    // The full card body for one reference. `compact` leaves out the header line (list rows show it).
    const detailHtml = (info, meta, state, compact) => {
      const ids = info.ids || {};
      const links = AXR.linksFor(meta, { ...ids, title: ids.title || info.title });
      const raw = AXR.esc((info.text || "").replace(/\s+/g, " ").trim()).slice(0, 600);
      const jump = (lbl) => (info.onJump ? `<button class="chip ghost" data-act="jump">${AXR.icons.jump}${lbl}</button>` : "");
      if (state === "loading") {
        return `<div class="c-raw">${raw}</div><div class="skeleton"><i></i><i></i><i class="s"></i></div>
          <div class="c-links">${linkBtns(links)}</div>`;
      }
      if (!meta) {
        return `${compact ? "" : `<div class="c-tag">Reference</div>`}<div class="c-raw strong">${raw || "Reference"}</div>
          <div class="c-links">${linkBtns(links)}${jump("Go to entry")}</div>
          <div class="c-foot">${state === "error" ? "Lookup unavailable right now" : "Couldn’t find this one online — try Scholar"}</div>`;
      }
      const sub = [AXR.authorLine(meta.authors), meta.year, meta.venue].filter(Boolean).map(AXR.esc).join(" · ");
      const abs = meta.abstract ? `<p class="c-abs">${AXR.esc(meta.abstract)}</p>` : "";
      const main = links.find((l) => l.primary) || links[0];
      return `
        <div class="c-tag">${meta.arxivId ? `arXiv:${AXR.esc(AXR.stripVersion(meta.arxivId))}` : AXR.esc(meta.source || "Paper")}
          ${meta.citationCount != null ? `<span class="cites">${AXR.icons.quote}${Number(meta.citationCount).toLocaleString()} citations</span>` : ""}</div>
        ${compact ? "" : `<a class="c-title" href="${AXR.esc(main?.href || "#")}" target="_blank" rel="noopener">${AXR.esc(meta.title)}</a>`}
        <div class="c-sub">${sub}</div>
        ${abs}
        <div class="c-links">${linkBtns(links)}
          <button class="chip ghost" data-act="bib">${AXR.icons.copy}BibTeX</button>${jump("Entry")}
        </div>`;
    };

    // Resolve one item's metadata, calling back with (meta, state) once known.
    const resolve = (item, cb) => {
      const m = metaOf(item.info);
      if (!m) { item.meta = null; item.state = "none"; return cb(); }
      if (!isP(m)) { item.meta = m; item.state = "done"; return cb(); }
      if (item.state && item.state !== "loading") return cb();
      item.state = "loading";
      m.then((v) => { item.meta = v; item.state = v ? "done" : "none"; }, () => { item.meta = null; item.state = "error"; }).then(cb);
    };

    // ---- single reference
    const showOne = (info, my) => {
      const item = { info };
      const paint = () => {
        if (my !== token) return;
        card.className = "card open";
        card.innerHTML = detailHtml(info, item.meta, item.state || "loading");
        current.items = [item];
        position(current.anchor);
      };
      resolve(item, paint);
      if (item.state === "loading") paint();
    };

    // ---- several references cited together: a condensed list, each row expanding on hover
    const rowHead = (item) => {
      const m = item.meta;
      const t = m?.title || item.info.title || (item.info.text || "").slice(0, 90) || "Reference";
      const sub = m ? [AXR.authorLine(m.authors), m.year].filter(Boolean).join(" · ") : "";
      return `<span class="c-num">${AXR.esc(item.info.label || String(item.k + 1))}</span>
        <span class="c-rmain"><span class="c-rtitle">${AXR.esc(t)}</span>${sub ? `<span class="c-rsub">${AXR.esc(sub)}</span>` : ""}</span>
        <svg class="c-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    };
    const showList = (group, focus, my) => {
      const items = group.map((info, k) => ({ info, k }));
      current.items = items;
      card.className = "card open list";
      card.innerHTML = `<div class="c-tag">${items.length} references</div><ol class="c-list">${items.map((it) => `
        <li class="c-item" data-k="${it.k}">
          <button class="c-row" type="button" aria-expanded="false">${rowHead(it)}</button>
          <div class="c-detail"><div class="c-detail-in"></div></div>
        </li>`).join("")}</ol>`;
      const li = (it) => card.querySelector(`.c-item[data-k="${it.k}"]`);
      const paintRow = (it) => {
        if (my !== token) return;
        const el = li(it);
        el.querySelector(".c-row").innerHTML = rowHead(it);
        if (el.classList.contains("open")) el.querySelector(".c-detail-in").innerHTML = detailHtml(it.info, it.meta, it.state, true);
      };
      // Titles fill in as lookups finish (a few at a time, so we don't flood the lookup services).
      let next = 0;
      const pump = () => { if (my !== token || next >= items.length) return; const it = items[next++]; resolve(it, () => { paintRow(it); pump(); }); };
      for (let c = 0; c < 3; c++) pump();
      card._expand = (k) => {
        for (const it of items) {
          const el = li(it), on = it.k === k;
          if (el.classList.contains("open") === on) continue;
          el.classList.toggle("open", on);
          el.querySelector(".c-row").setAttribute("aria-expanded", on);
          if (on) { el.querySelector(".c-detail-in").innerHTML = detailHtml(it.info, it.meta, it.state || "loading", true); resolve(it, () => paintRow(it)); }
        }
      };
      position(current.anchor);
      // Rows start collapsed: hover (or click) one to expand it.
    };

    const show = async (anchor) => {
      const res = await getInfo(anchor);
      if (!res) return;
      const my = ++token;
      current = { anchor, items: [] };
      card._expand = null;
      const group = res.group?.filter(Boolean);
      if (group && group.length > 1) showList(group, res.focus, my);
      else showOne(group ? group[0] : res, my);
    };
    const hide = () => {
      token++;
      card.classList.remove("open");
      current = null;
    };

    // Hovering a row expands it (after a short pause, so sweeping the pointer down the list doesn't flicker).
    let rowTimer = 0;
    card.addEventListener("mouseover", (e) => {
      const row = e.target.closest(".c-item");
      if (!row || row.classList.contains("open") || !card._expand) return;
      clearTimeout(rowTimer);
      rowTimer = setTimeout(() => card._expand?.(+row.dataset.k), 160);
    });
    card.addEventListener("mouseout", (e) => { if (!e.relatedTarget || !card.contains(e.relatedTarget)) clearTimeout(rowTimer); });

    card.addEventListener("click", async (e) => {
      if (!current) return;
      const row = e.target.closest(".c-row");
      if (row) { clearTimeout(rowTimer); card._expand?.(+row.parentElement.dataset.k); return; }
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      const k = b.closest(".c-item")?.dataset.k;
      const item = current.items[k != null ? +k : 0];
      if (!item) return;
      if (b.dataset.act === "jump") { item.info.onJump?.(); hide(); }
      if (b.dataset.act === "bib") {
        const m = item.meta;
        let bib = null;
        if (m?.arxivId) { const r = await AXR.ask({ type: "bibtex", arxivId: m.arxivId }); bib = r.ok ? r.value : null; }
        bib ||= AXR.bibtexFromMeta(m);
        if (bib && (await AXR.copyText(bib))) {
          b.innerHTML = `${AXR.icons.check}Copied`;
          setTimeout(() => (b.innerHTML = `${AXR.icons.copy}BibTeX`), 1500);
        }
      }
    });
    card.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    card.addEventListener("mouseleave", () => { hideTimer = setTimeout(hide, 260); });

    root.addEventListener("mouseover", (e) => {
      if (!enabled()) return;
      const a = isTrigger(e.target);
      if (!a) return;
      clearTimeout(hideTimer);
      if (current?.anchor === a) return;
      clearTimeout(showTimer);
      showTimer = setTimeout(() => show(a), 220);
    });
    root.addEventListener("mouseout", (e) => {
      const a = isTrigger(e.target);
      if (!a) return;
      if (e.relatedTarget && a.contains(e.relatedTarget)) return;
      clearTimeout(showTimer);
      hideTimer = setTimeout(hide, 300);
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); }, { signal });
    addEventListener("scroll", () => { if (current && !card.matches(":hover")) hide(); }, { passive: true, capture: true, signal });
    signal?.addEventListener("abort", () => host.remove());
    return { hide };
  };
})();
