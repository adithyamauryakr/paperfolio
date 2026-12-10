// HTML papers (arxiv.org/html/*, ar5iv): reader typography, contents sidebar,
// two-column flow, and reference hover cards.
(async () => {
  const html = document.documentElement;
  html.classList.add("axr-on", "axr-pending", "axr-paper");
  const failsafe = setTimeout(() => html.classList.remove("axr-pending"), 2500);

  let settings = await AXR.loadSettings();
  const listeners = [];
  AXR.onSettings((s) => {
    const prev = settings;
    settings = s;
    if (s.enabled !== prev.enabled) return location.reload();
    if (!s.enabled) return;
    AXR.applySettings(s);
    listeners.forEach((fn) => fn(s, prev));
  });
  if (!settings.enabled || AXR.isTempOff()) {
    html.classList.remove("axr-on", "axr-pending", "axr-paper");
    clearTimeout(failsafe);
    if (settings.enabled && document.querySelector) AXR.showReaderPill();
    return;
  }
  AXR.applySettings(settings);
  AXR.watchSystemTheme(() => settings);

  if (document.readyState === "loading") await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
  const article = document.querySelector("article.ltx_document");
  if (!article) {
    html.classList.remove("axr-on", "axr-pending", "axr-paper");
    clearTimeout(failsafe);
    return;
  }
  try {
    build();
  } catch (e) {
    console.error("[PaperFolio]", e);
  }
  html.classList.remove("axr-pending");
  clearTimeout(failsafe);

  function build() {
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    // Neutralise arXiv's own theme / reading mode switches so only our tokens apply.
    html.setAttribute("data-theme", "light");
    new MutationObserver(() => { if (html.getAttribute("data-theme") !== "light") html.setAttribute("data-theme", "light"); })
      .observe(html, { attributes: true, attributeFilter: ["data-theme"] });

    const arxivId = AXR.arxivIdFromUrl(location.href) || AXR.arxivIdFromUrl($('a[href*="/abs/"]')?.href || "");
    const baseId = arxivId ? AXR.stripVersion(arxivId) : null;
    const titleEl = $("h1.ltx_title_document", article);
    // Text without MathML's TeX annotations (which would otherwise appear twice).
    const plain = (el) => {
      if (!el.querySelector("math")) return el.textContent.replace(/\s+/g, " ").trim();
      const c = el.cloneNode(true);
      c.querySelectorAll("annotation, annotation-xml, .ltx_note").forEach((n) => n.remove());
      return c.textContent.replace(/\s+/g, " ").trim();
    };
    const docTitle = titleEl ? plain(titleEl) : document.title;
    // arXiv pins this size with a layered !important; only an inline !important can override it.
    titleEl?.style.setProperty("font-size", "clamp(32px, 2.05em, 52px)", "important");
    titleEl?.style.setProperty("text-align", "left", "important");

    // ---------- top bar ----------
    const tocBtnId = "toc";
    const bar = AXR.createTopbar({
      title: docTitle,
      autoHide: true,
      progress: true,
      left: [{ id: tocBtnId, icon: AXR.icons.list, title: "Contents" }],
      actions: [
        ...(arxivId ? [{ icon: AXR.icons.back, label: "Abstract", href: `https://arxiv.org/abs/${arxivId}` }] : []),
        ...(arxivId ? [{ icon: AXR.icons.pdf, label: "PDF", href: `https://arxiv.org/pdf/${arxivId}` }] : []),
        { id: "orig", icon: AXR.icons.html, title: "Show the original arXiv page" }
      ]
    });
    bar.byId("orig").addEventListener("click", () => AXR.showOriginal());

    // ---------- metadata line above the title ----------
    const water = $("#watermark-tr")?.textContent.replace(/\s+/g, " ").trim();
    if (titleEl && water) {
      const k = document.createElement("div");
      k.className = "axr-paper-kicker";
      const cat = /\[([^\]]+)\]/.exec(water)?.[1];
      const date = /\]\s*(.+)$/.exec(water)?.[1];
      k.innerHTML = `${cat ? `<span class="axr-cat">${AXR.esc(cat)}</span>` : ""}<span>${AXR.esc(water.split(" ")[0])}</span>${date ? `<span class="dot">·</span><span>${AXR.esc(date)}</span>` : ""}`;
      titleEl.before(k);
    }

    // ---------- clean author byline ----------
    const authorsEl = $(".ltx_authors", article);
    if (authorsEl) {
      const names = [], affils = [];
      const addAffil = (t) => {
        t = t.replace(/\s+/g, " ").replace(/^[,;\s]+|[,;\s]+$/g, "").trim();
        if (!t || t.length > 140 || /@|^\{|^\(?version|^https?:/i.test(t) || affils.includes(t) || names.includes(t)) return;
        affils.push(t);
      };
      for (const cr of $$(".ltx_creator", authorsEl)) {
        const pn = $(".ltx_personname", cr);
        if (!pn) continue;
        // personname may hold "Name<br>Affiliation<br>email"
        const c = pn.cloneNode(true);
        c.querySelectorAll(".ltx_note, annotation, annotation-xml, sup").forEach((n) => n.remove());
        c.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
        const lines = c.textContent.split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
        if (lines[0]) {
          for (const nm of lines[0].split(/\s*(?:,|&|\band\b)\s*/)) if (nm && nm.length < 60 && !names.includes(nm)) names.push(nm);
        }
        lines.slice(1).forEach(addAffil);
        $$(".ltx_role_affiliation, .ltx_role_address", cr).forEach((a) => {
          const ac = a.cloneNode(true);
          ac.querySelectorAll(".ltx_contact_name").forEach((n) => n.remove());
          addAffil(ac.textContent);
        });
      }
      if (names.length) {
        const by = document.createElement("div");
        by.className = "axr-authors";
        by.innerHTML = `<div class="names">${names.map((n) => `<span>${AXR.esc(n)}</span>`).join("")}</div>` +
          (affils.length ? `<div class="affils">${affils.slice(0, 6).map(AXR.esc).join(" · ")}</div>` : "");
        authorsEl.before(by);
        authorsEl.classList.add("axr-hidden");
      }
    }

    // Author-year bibliographies have long labels; the entry already starts with the authors.
    const firstTag = $(".ltx_bibliography .ltx_tag_bibitem", article);
    if (firstTag && firstTag.textContent.trim().length > 6) $(".ltx_bibliography", article).classList.add("axr-bib-noTags");

    // ---------- contents ----------
    const toc = buildToc();
    bar.byId(tocBtnId).addEventListener("click", () => toc.toggle());

    // ---------- two-column flow ----------
    applyColumns(settings.columns === 2);
    listeners.push((s, prev) => {
      if (s.columns !== prev.columns) applyColumns(s.columns === 2);
      toc.layout();
    });

    // ---------- scroll: progress, title, active section ----------
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = document.documentElement.scrollHeight - innerHeight;
        bar.setProgress(max > 0 ? scrollY / max : 0);
        bar.showTitle(titleEl ? titleEl.getBoundingClientRect().bottom < 0 : scrollY > 200);
        toc.spy();
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", () => { toc.layout(); onScroll(); });
    onScroll();

    // ---------- references ----------
    setupReferences();

    // ======================================================================
    function buildToc() {
      const { host, root } = AXR.shadowHost("div", "axr-toc-host");
      const nav = document.createElement("nav");
      nav.className = "toc closed";
      root.append(nav);
      document.documentElement.append(host);

      const heads = [];
      const secs = $$("section.ltx_section, section.ltx_appendix, section.ltx_subsection, section.ltx_bibliography, section.ltx_index", article);
      const abstract = $(".ltx_abstract", article);
      if (abstract) heads.push({ el: abstract, level: 1, num: "", text: "Abstract" });
      for (const sec of secs) {
        const h = sec.querySelector(":scope > .ltx_title");
        if (!h || !sec.id) continue;
        const level = sec.classList.contains("ltx_subsection") ? 2 : 1;
        const clone = h.cloneNode(true);
        clone.querySelectorAll(".ltx_note, .ltx_tag, annotation, annotation-xml").forEach((n) => n.remove());
        const num = h.querySelector(".ltx_tag")?.textContent.trim().replace(/[.:]$/, "") || "";
        heads.push({ el: sec, level, num, text: clone.textContent.replace(/\s+/g, " ").trim() });
      }
      nav.innerHTML = `<h4>Contents</h4>` + heads.map((h, i) =>
        `<a href="#${AXR.esc(h.el.id || "")}" data-i="${i}" class="l${h.level}">${h.num ? `<span class="num">${AXR.esc(h.num)}</span>` : ""}${AXR.esc(h.text)}</a>`).join("");
      nav.addEventListener("click", (e) => {
        const a = e.target.closest("a[data-i]");
        if (!a) return;
        e.preventDefault();
        const target = heads[+a.dataset.i].el;
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", "#" + target.id);
        if (mode === "drawer") setOpen(false);
      });
      document.addEventListener("mousedown", (e) => {
        if (mode === "drawer" && open && !e.composedPath().includes(nav) && !e.composedPath().includes(bar.byId(tocBtnId))) setOpen(false);
      });

      let mode = "docked";
      let open = false;
      let userClosed = false;
      const setOpen = (v) => {
        open = v;
        nav.classList.toggle("closed", !v);
        bar.byId(tocBtnId).classList.toggle("on", v);
      };
      const layout = () => {
        const w = article.getBoundingClientRect().width;
        const free = (innerWidth - w) / 2;
        const dock = free >= 300 && heads.length > 1;
        mode = dock ? "docked" : "drawer";
        nav.classList.toggle("drawer", !dock);
        if (dock) setOpen(settings.showToc && !userClosed);
        else setOpen(false);
      };
      let lastActive = -1;
      const spy = () => {
        let idx = -1;
        for (let i = 0; i < heads.length; i++) {
          if (heads[i].el.getBoundingClientRect().top < 140) idx = i;
          else break;
        }
        if (idx === lastActive) return;
        lastActive = idx;
        nav.querySelectorAll("a.active").forEach((a) => a.classList.remove("active"));
        const a = nav.querySelector(`a[data-i="${idx}"]`);
        if (a) {
          a.classList.add("active");
          const r = a.getBoundingClientRect(), nr = nav.getBoundingClientRect();
          if (r.top < nr.top + 40 || r.bottom > nr.bottom - 40) nav.scrollTop += r.top - nr.top - nr.height / 3;
        }
      };
      layout();
      return {
        layout, spy,
        toggle: () => { if (mode === "docked") userClosed = open; setOpen(!open); }
      };
    }

    // Wrap runs of flowing content in balanced two-column groups (sized to roughly a screen).
    function applyColumns(on) {
      $$(".axr-colgroup", article).forEach((g) => g.replaceWith(...g.childNodes));
      if (!on) return;
      const isBreak = (el) =>
        /^(H[1-6]|SECTION|FIGURE|NAV)$/.test(el.tagName) ||
        el.matches(".ltx_title, .ltx_figure, .ltx_table, .ltx_float, .ltx_pagination, .ltx_authors, .ltx_dates, .ltx_abstract, .ltx_bibliography, .ltx_keywords, .ltx_classification, .axr-paper-kicker, .ltx_equation, .ltx_equationgroup, .ltx_tabular, .ltx_listing, .ltx_algorithm") ||
        !!el.querySelector(":scope > figure, :scope > .ltx_figure, :scope > .ltx_tabular, :scope > .ltx_listing, :scope > .ltx_table");
      const LIMIT = 3600;
      const containers = [article, ...$$("section", article)].filter((c) => !c.matches(".ltx_bibliography"));
      for (const c of containers) {
        let run = [], len = 0;
        const flush = () => {
          if (run.length && len > 400) {
            const g = document.createElement("div");
            g.className = "axr-colgroup";
            run[0].before(g);
            g.append(...run);
          }
          run = [];
          len = 0;
        };
        for (const el of [...c.children]) {
          if (isBreak(el)) { flush(); continue; }
          const l = el.textContent.length;
          if (len + l > LIMIT && run.length) flush();
          run.push(el);
          len += l;
        }
        flush();
      }
    }

    function setupReferences() {
      let refsP = null;
      const refsList = () => {
        if (!refsP) {
          refsP = baseId ? AXR.ask({ type: "paperRefs", arxivId: baseId }).then((r) => (r.ok ? r.value || [] : null)) : Promise.resolve(null);
          refsP.then((v) => { if (v == null && baseId) setTimeout(() => (refsP = null), 15000); });
        }
        return refsP;
      };
      const infoCache = new Map();

      const entryInfo = (li) => {
        if (infoCache.has(li.id)) return infoCache.get(li.id);
        const blocks = $$(".ltx_bibblock", li).map(plain);
        const tagText = $(".ltx_tag_bibitem", li)?.textContent || "";
        const text = blocks.length ? blocks.join(" ") : plain(li).replace(tagText.trim(), "").trim();
        const hrefs = $$("a[href]", li).map((a) => a.href);
        const ids = AXR.extractIds(text, hrefs);
        const title = AXR.guessTitle(text, blocks);
        ids.title = title;
        const info = { li, text, title, ids };
        info.lookup = () => {
          if (!info._p) {
            info._p = AXR.lookupRef({ text, ids, title, refsList });
            info._p.catch(() => { info._p = null; }); // allow a retry on the next hover
          }
          return info._p;
        };
        infoCache.set(li.id, info);
        return info;
      };

      const bibFor = (a) => {
        const href = a.getAttribute("href") || "";
        const i = href.indexOf("#");
        if (i < 0) return null;
        const id = decodeURIComponent(href.slice(i + 1));
        if (!/^bib\./.test(id)) return null;
        const li = document.getElementById(id);
        return li && li.classList.contains("ltx_bibitem") ? li : null;
      };

      AXR.createRefCards({
        enabled: () => settings.hoverCards,
        isTrigger: (t) => {
          const a = t.closest?.("a[href*='#bib.']");
          return a && article.contains(a) && !a.closest(".ltx_bibliography") ? a : null;
        },
        getInfo: (a) => {
          const one = (li) => {
            const info = entryInfo(li);
            const label = ($(".ltx_tag_bibitem", li)?.textContent || "").replace(/[\[\]().\s]/g, "");
            return {
              text: info.text, title: info.title, ids: info.ids, label: label && label.length <= 6 ? label : "",
              meta: () => info.lookup(),
              onJump: () => {
                li.scrollIntoView({ behavior: "smooth", block: "center" });
                li.classList.remove("axr-flash");
                void li.offsetWidth;
                li.classList.add("axr-flash");
              }
            };
          };
          // Citations written together ("[3, 5–8]", "(Smith 2020; Jones 2021)") show as one list.
          const run = AXR.citeRun(a, "a[href*='#bib.']");
          const all = $$("li.ltx_bibitem", article);
          const lis = [];
          let focus = 0;
          run.members.forEach((el, j) => {
            const li = bibFor(el);
            if (!li) return;
            if (el === a) focus = lis.indexOf(li) >= 0 ? lis.indexOf(li) : lis.length;
            if (!lis.includes(li)) lis.push(li);
            // "5–8" as two links: the entries in between, in bibliography order.
            const next = run.dash[j] && run.members[j + 1] && bibFor(run.members[j + 1]);
            if (next) {
              const x = all.indexOf(li), y = all.indexOf(next);
              if (x >= 0 && y > x && y - x <= 60) for (let k = x + 1; k < y; k++) if (!lis.includes(all[k])) lis.push(all[k]);
            }
          });
          if (!lis.length) return null;
          return { group: lis.map(one), focus };
        }
      });

      // Add quick links to every bibliography entry.
      const items = $$("li.ltx_bibitem", article);
      if (!items.length) return;
      const decorate = (list) => {
        for (const li of items) {
          if (li.querySelector(".axr-bibchips")) continue;
          const info = entryInfo(li);
          const m = list ? AXR.matchInList(info.text, list, info.ids) : null;
          if (m) info._p = Promise.resolve(m);
          const links = AXR.linksFor(m, info.ids).filter((l) => l.key !== "scholar" && l.key !== "url" && l.key !== "s2");
          if (!links.length) continue;
          const span = document.createElement("span");
          span.className = "axr-bibchips";
          span.innerHTML = links.map((l) => `<a href="${AXR.esc(l.href)}" target="_blank" rel="noopener">${AXR.esc(l.label)}</a>`).join("");
          li.append(span);
        }
      };
      const start = () => refsList().then(decorate, () => decorate(null));
      if (settings.hoverCards) (window.requestIdleCallback || setTimeout)(start, { timeout: 2500 });
      else decorate(null);
    }
  }
})();
