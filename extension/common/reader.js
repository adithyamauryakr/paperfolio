// Journal reader: renders an extracted article (common/article.js) in a shadow root over the
// hidden original page, with the same top bar, settings, contents sidebar, two-column flow and
// reference cards as arXiv's HTML papers. Closing it brings the original page back untouched.
(() => {
  const AXR = (globalThis.AXR ||= {});
  const url = (p) => chrome.runtime.getURL(p);
  const esc = (s) => AXR.esc(s);

  // Page-level CSS (theme tokens, fonts, hiding the original page) as <link>s: extension URLs are
  // exempt from the page's Content-Security-Policy, inline <style> is not.
  function pageCss() {
    const files = [["axr-css-fonts", "fonts/fonts.css"], ["axr-css-base", "content/base.css"], ["axr-css-journal", "content/journal.css"]];
    const waits = [];
    for (const [id, f] of files) {
      if (document.getElementById(id)) continue;
      const l = document.createElement("link");
      l.id = id;
      l.rel = "stylesheet";
      l.href = url(f);
      waits.push(new Promise((r) => { l.onload = l.onerror = r; }));
      (document.head || document.documentElement).append(l);
    }
    return AXR.withTimeout(Promise.all(waits), 2500);
  }

  const markFor = (label) => {
    const w = label.split(/\s+/).filter((x) => /^[\p{L}\d]/u.test(x));
    if (w.length >= 2) return (w[0][0] + w[1][0]).toUpperCase();
    const s = w[0] || "Rd";
    const cap = /[A-Z]/.exec(s.slice(1));
    return s[0] + (cap ? cap[0] : s[1] || "");
  };

  AXR.openReader = async (art, { settings, onClose }) => {
    const html = document.documentElement;
    const ac = new AbortController();
    const { signal } = ac;
    const scrollBack = scrollY;
    const hostName = location.hostname.replace(/^www\./, "");
    const m = art.meta;
    const siteLabel = (art.site?.name && art.site.name !== "Journal" ? art.site.name : "") || m.siteName || hostName;
    const journal = m.journal || siteLabel;
    let s = settings;

    await pageCss();
    AXR.applySettings(s);

    const host = document.createElement("axr-reader");
    host.id = "axr-reader";
    const root = host.attachShadow({ mode: "open" });
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = url("common/reader.css");
    const cssReady = new Promise((r) => { css.onload = css.onerror = r; });
    root.append(css);

    // ---------------- front matter ----------------
    const date = AXR.formatDate(m.date);
    const names = m.authors.length > 24 ? [...m.authors.slice(0, 20), `+ ${m.authors.length - 20} more`] : m.authors;
    const pdfAct = m.pdfUrl ? `<button class="act primary" type="button" data-act="pdf">${AXR.icons.pdf}<span>PDF</span></button>` : "";
    const fullUrl = !art.full ? (art.site?.fullText?.() || (m.fullTextUrl && m.fullTextUrl.split("#")[0] !== location.href.split("#")[0] ? m.fullTextUrl : null)) : null;
    const main = document.createElement("main");
    main.className = "rd";
    main.innerHTML = `
      <header class="front">
        <div class="kicker">${journal ? `<span class="cat">${esc(journal)}</span>` : ""}${date ? `<span>${esc(date)}</span>` : ""}${m.doi ? `<a class="doi" href="https://doi.org/${esc(m.doi)}" target="_blank" rel="noopener">doi:${esc(m.doi)}</a>` : ""}</div>
        <h1 class="title">${m.titleHtml || esc(m.title)}</h1>
        ${names.length ? `<div class="authors"><div class="names">${names.map((n) => `<span>${esc(n)}</span>`).join("")}</div>${m.affils.length ? `<div class="affils">${m.affils.slice(0, 6).map(esc).join(" · ")}${m.affils.length > 6 ? " · …" : ""}</div>` : ""}</div>` : ""}
        <div class="actions">
          ${fullUrl ? `<a class="act primary" data-act="full" href="${esc(fullUrl)}">${AXR.icons.html}<span>Full text</span></a>` : ""}
          ${pdfAct}
          <button class="act" type="button" data-act="bib">${AXR.icons.copy}<span>BibTeX</span></button>
          <button class="act ghost" type="button" data-act="orig">${AXR.icons.html}<span>Original page</span></button>
        </div>
      </header>`;
    if (art.abstract) {
      const sec = document.createElement("section");
      sec.className = "abstract";
      sec.id = "axr-abstract";
      sec.innerHTML = `<div class="label">Abstract</div>`;
      sec.append(art.abstract);
      main.append(sec);
    }
    if (m.keywords.length) {
      const k = document.createElement("div");
      k.className = "keywords";
      k.innerHTML = m.keywords.map((w) => `<span>${esc(w)}</span>`).join("");
      main.append(k);
    }
    if (!art.full) {
      const n = document.createElement("div");
      n.className = "notice";
      n.innerHTML = `<b>Only the abstract is on this page.</b> ${fullUrl ? "Open the full text above," : m.pdfUrl ? "Read the PDF," : "Use the original page,"} or check your institution's access if the article is paywalled.`;
      main.append(n);
    }
    const bodyEl = document.createElement("article");
    bodyEl.className = "body";
    if (art.body) bodyEl.append(...art.body.childNodes);
    main.append(bodyEl);

    let refsOl = null;
    if (art.refs.length) {
      const sec = document.createElement("section");
      sec.className = "refs";
      sec.id = "axr-refs";
      sec.innerHTML = `<h2>References</h2>`;
      refsOl = document.createElement("ol");
      for (const r of art.refs) {
        const li = document.createElement("li");
        li.id = `axr-ref-${r.i}`;
        if (r.label) li.innerHTML = `<span class="axr-label">${esc(r.label)}</span>`;
        const c = document.createElement("span");
        c.className = "ref-text";
        c.append(...r.el.childNodes);
        li.append(c);
        refsOl.append(li);
      }
      if (art.refs.every((r) => !r.label)) refsOl.classList.add("nolabels");
      sec.append(refsOl);
      main.append(sec);
    }
    const foot = document.createElement("footer");
    foot.className = "foot";
    foot.innerHTML = `${m.license ? `<p class="lic">${esc(m.license)}</p>` : ""}<p>Shown from <a href="${esc(location.href)}" data-act="orig">${esc(hostName)}</a>${journal && journal !== hostName ? ` · ${esc(journal)}` : ""}. Reading view by PaperFolio; the content belongs to its authors and publisher.</p>`;
    main.append(foot);
    root.append(main);

    // In-text citations → our reference list.
    for (const a of root.querySelectorAll("[data-axr-cite]")) {
      a.classList.add("axr-cite");
      a.removeAttribute("title"); // the card replaces the browser's tooltip
      if (a.tagName === "A") a.setAttribute("href", `#axr-ref-${a.getAttribute("data-axr-cite").split(" ")[0]}`);
      a.removeAttribute("target");
    }
    // MathJax output we could not turn into MathML keeps the page's MathJax styles.
    if (root.querySelector("[data-axr-mjx]")) {
      for (const st of document.querySelectorAll("style")) if (/mjx-|\.MathJax|MJX/.test(st.textContent.slice(0, 4000))) root.append(st.cloneNode(true));
      const glyphs = document.getElementById("MathJax_SVG_glyphs")?.closest("svg");
      if (glyphs) root.append(glyphs.cloneNode(true));
    }

    const syncHost = () => {
      host.dataset.cols = String(s.columns);
      host.dataset.justify = s.justify ? "1" : "0";
      host.dataset.theme = AXR.resolveTheme(s);
      host.dataset.font = s.font;
    };
    syncHost();
    html.append(host);
    await AXR.withTimeout(cssReady, 1500);
    html.classList.add("axr-on", "axr-journal");
    scrollTo(0, 0);

    // ---------------- top bar ----------------
    const bar = AXR.createTopbar({
      title: m.title,
      brand: { mark: markFor(siteLabel), label: siteLabel, href: location.origin + "/", title: siteLabel },
      panel: { site: location.hostname },
      signal,
      autoHide: true,
      progress: true,
      left: [{ id: "toc", icon: AXR.icons.list, title: "Contents" }],
      actions: [
        ...(m.pdfUrl ? [{ id: "pdf", icon: AXR.icons.pdf, label: "PDF", title: "Open the PDF in the reader", onClick: () => openPdf() }] : []),
        { id: "orig", icon: AXR.icons.html, title: "Show the original page", onClick: () => close() }
      ]
    });
    const toc = buildToc();
    bar.byId("toc").addEventListener("click", () => toc.toggle());

    function openPdf() {
      AXR.ask({ type: "openViewer", url: m.pdfUrl, doi: m.doi, title: m.title, back: location.href });
    }
    async function copyBib(btn) {
      let bib = null;
      if (m.doi) { const r = await AXR.ask({ type: "bibtex", doi: m.doi }); bib = r.ok ? r.value : null; }
      bib ||= AXR.bibtexFromMeta({ title: m.title, authors: m.authors, year: Number(/\d{4}/.exec(m.date)?.[0]) || null, venue: journal, doi: m.doi });
      if (bib && (await AXR.copyText(bib))) {
        btn.innerHTML = `${AXR.icons.check}<span>Copied</span>`;
        setTimeout(() => (btn.innerHTML = `${AXR.icons.copy}<span>BibTeX</span>`), 1500);
      }
    }

    // ---------------- clicks: in-page links, actions ----------------
    const flash = (el) => { el.classList.remove("axr-flash"); void el.offsetWidth; el.classList.add("axr-flash"); };
    root.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]");
      if (act) {
        const k = act.dataset.act;
        if (k === "orig") { e.preventDefault(); return close(); }
        if (k === "pdf") return openPdf();
        if (k === "bib") return copyBib(act);
        if (k === "full") { try { sessionStorage.setItem("axr-open-next", "1"); } catch {} return; }
      }
      const a = e.target.closest("a[href^='#']");
      if (!a) return;
      let id = a.getAttribute("href").slice(1);
      try { id = decodeURIComponent(id); } catch {}
      const t = id && (root.getElementById(id) || root.querySelector(`[name="${CSS.escape(id)}"]`));
      e.preventDefault();
      if (!t) return;
      const isRef = t.matches("li[id^='axr-ref-']");
      t.scrollIntoView({ behavior: "smooth", block: isRef ? "center" : "start" });
      if (isRef) flash(t);
    }, { signal });

    // ---------------- two-column flow ----------------
    applyColumns(s.columns === 2);

    // ---------------- scroll: progress, title, active section ----------------
    const titleEl = root.querySelector("h1.title");
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = html.scrollHeight - innerHeight;
        bar.setProgress(max > 0 ? scrollY / max : 0);
        bar.showTitle(titleEl.getBoundingClientRect().bottom < 0);
        toc.spy();
      });
    };
    addEventListener("scroll", onScroll, { passive: true, signal });
    addEventListener("resize", () => { toc.layout(); onScroll(); }, { signal });
    onScroll();

    // ---------------- references ----------------
    setupReferences();

    // ======================================================================
    function buildToc() {
      const { host: th, root: tr } = AXR.shadowHost("div", "axr-toc-host");
      const nav = document.createElement("nav");
      nav.className = "toc closed";
      tr.append(nav);
      html.append(th);
      signal.addEventListener("abort", () => th.remove());

      const heads = [];
      const abs = root.getElementById("axr-abstract");
      if (abs) heads.push({ el: abs, level: 1, text: "Abstract" });
      const hs = [...bodyEl.querySelectorAll("h1, h2, h3, h4, h5")].filter((h) => !h.closest("figure, table, aside, blockquote, [class*='box' i], [class*='caption' i]") && h.textContent.trim());
      const levels = [...new Set(hs.map((h) => +h.tagName[1]))].sort();
      const top = levels.find((l) => hs.filter((h) => +h.tagName[1] === l).length >= 2) ?? levels[0];
      let n = 0;
      for (const h of hs) {
        const l = +h.tagName[1];
        if (l < top || l > top + 1) continue;
        if (!h.id) h.id = `axr-h-${n++}`;
        heads.push({ el: h, level: l - top + 1, text: h.textContent.replace(/\s+/g, " ").trim() });
      }
      const refsSec = root.getElementById("axr-refs");
      if (refsSec) heads.push({ el: refsSec, level: 1, text: "References" });
      nav.innerHTML = `<h4>Contents</h4>` + heads.map((h, i) => `<a href="#" data-i="${i}" class="l${h.level}">${esc(h.text.slice(0, 120))}</a>`).join("");
      nav.addEventListener("click", (e) => {
        const a = e.target.closest("a[data-i]");
        if (!a) return;
        e.preventDefault();
        heads[+a.dataset.i].el.scrollIntoView({ behavior: "smooth", block: "start" });
        if (mode === "drawer") setOpen(false);
      });
      document.addEventListener("mousedown", (e) => {
        if (mode === "drawer" && open && !e.composedPath().includes(nav) && !e.composedPath().includes(bar.byId("toc"))) setOpen(false);
      }, { signal });

      let mode = "docked", open = false, userClosed = false;
      const setOpen = (v) => { open = v; nav.classList.toggle("closed", !v); bar.byId("toc").classList.toggle("on", v); };
      const layout = () => {
        const w = main.getBoundingClientRect().width;
        const free = (innerWidth - w) / 2;
        const dock = free >= 300 && heads.length > 2;
        mode = dock ? "docked" : "drawer";
        nav.classList.toggle("drawer", !dock);
        setOpen(dock ? s.showToc && !userClosed : false);
      };
      let last = -2;
      const spy = () => {
        let idx = -1;
        for (let i = 0; i < heads.length; i++) {
          if (heads[i].el.getBoundingClientRect().top < 140) idx = i;
          else break;
        }
        if (idx === last) return;
        last = idx;
        nav.querySelectorAll("a.active").forEach((a) => a.classList.remove("active"));
        const a = nav.querySelector(`a[data-i="${idx}"]`);
        if (a) {
          a.classList.add("active");
          const r = a.getBoundingClientRect(), nr = nav.getBoundingClientRect();
          if (r.top < nr.top + 40 || r.bottom > nr.bottom - 40) nav.scrollTop += r.top - nr.top - nr.height / 3;
        }
      };
      layout();
      return { layout, spy, toggle: () => { if (mode === "docked") userClosed = open; setOpen(!open); } };
    }

    // Balanced two-column groups over runs of running text (figures, tables, display maths and
    // headings stay full width).
    function applyColumns(on) {
      root.querySelectorAll(".axr-colgroup").forEach((g) => g.replaceWith(...g.childNodes));
      if (!on) return;
      const FLOW = /^(P|UL|OL|DL|BLOCKQUOTE)$/;
      const isFlow = (el) => FLOW.test(el.tagName) && !el.querySelector("img, table, figure, pre, h1, h2, h3, h4, h5, h6, .axr-tablewrap, math[display='block']");
      const containers = new Set();
      for (const p of bodyEl.querySelectorAll("p")) {
        const c = p.parentElement;
        if (c && !c.closest("blockquote, li, ul, ol, dl, td, th, figure, figcaption")) containers.add(c);
      }
      const LIMIT = 3600;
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
          if (!isFlow(el)) { flush(); continue; }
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
          refsP = m.doi ? AXR.ask({ type: "paperRefs", doi: m.doi }).then((r) => (r.ok ? r.value || [] : null)) : Promise.resolve(null);
          refsP.then((v) => { if (v == null && m.doi) setTimeout(() => (refsP = null), 15000); });
        }
        return refsP;
      };
      const info = (r) => {
        r.lookup ||= () => {
          if (!r._p) {
            r._p = AXR.lookupRef({ text: r.text, ids: r.ids, title: r.title, refsList });
            r._p.catch(() => { r._p = null; });
          }
          return r._p;
        };
        return r;
      };
      AXR.createRefCards({
        root,
        signal,
        enabled: () => s.hoverCards,
        isTrigger: (t) => t.closest?.(".axr-cite") || null,
        getInfo: (a) => {
          const one = (r) => {
            info(r);
            const li = root.getElementById(`axr-ref-${r.i}`);
            return {
              text: r.text, title: r.title, ids: r.ids, label: (r.label || "").replace(/[.\[\]()]/g, "") || String(r.i + 1),
              meta: () => r.lookup(),
              onJump: () => { li?.scrollIntoView({ behavior: "smooth", block: "center" }); if (li) flash(li); }
            };
          };
          // Numbered entries: label number -> index, to fill in ranges ("1–9", or links "3"–"7").
          const byNum = new Map();
          // Entries without printed numbers (an <ol> doing the numbering) count by their position.
          // Labels may be written "4", "4." or "[4]".
          const labelNum = (r) => { const d = /^\D{0,2}(\d{1,4})\b/.exec(r?.label || ""); return d ? +d[1] : null; };
          const numbered = art.refs.some((r) => labelNum(r));
          const num = (r) => (numbered ? labelNum(r) : r ? r.i + 1 : null);
          for (const r of art.refs) { const k = num(r); if (k && !byNum.has(k)) byNum.set(k, r.i); }
          const numOf = (i) => num(art.refs[i]);
          const span = (x, y) => {
            const out = [];
            if (x == null || y == null || y <= x || y - x > 60) return out;
            for (let k = x + 1; k < y; k++) if (byNum.has(k)) out.push(byNum.get(k));
            return out;
          };
          const run = AXR.citeRun(a, ".axr-cite");
          const keys = [];
          let focus = 0;
          const put = (i) => { if (art.refs[i] && !keys.includes(i)) keys.push(i); };
          run.members.forEach((el, j) => {
            let ix = (el.getAttribute("data-axr-cite") || "").split(/\s+/).filter(Boolean).map(Number);
            // A single link reading "1–9" that names only its first (or first and last) entry.
            const m = /^[[(]?(\d{1,4})\s*[–—‒−-]\s*(\d{1,4})[\])]?$/.exec(el.textContent.trim());
            if (m && byNum.has(+m[1]) && byNum.has(+m[2]) && ix.length < +m[2] - +m[1] + 1) {
              ix = [byNum.get(+m[1]), ...span(+m[1], +m[2]), byNum.get(+m[2])];
            }
            if (el === a) focus = keys.length;
            ix.forEach(put);
            // "3–7" written as two links: include the entries in between.
            const next = run.members[j + 1];
            if (run.dash[j] && next) {
              const first = +(next.getAttribute("data-axr-cite") || "").split(/\s+/)[0];
              span(numOf(ix[ix.length - 1]), numOf(first)).forEach(put);
            }
          });
          if (!keys.length) return null;
          return { group: keys.map((i) => one(art.refs[i])), focus: Math.min(focus, keys.length - 1) };
        }
      });
      if (!refsOl) return;
      const decorate = (list) => {
        for (const r of art.refs) {
          const li = root.getElementById(`axr-ref-${r.i}`);
          if (!li || li.querySelector(".axr-bibchips")) continue;
          const hit = list ? AXR.matchInList(r.text, list, r.ids) : null;
          if (hit && !hit.partial) r._p = Promise.resolve(hit);
          const links = AXR.linksFor(hit && !hit.partial ? hit : hit?.doi ? { doi: hit.doi } : null, r.ids)
            .filter((l) => l.key !== "scholar" && l.key !== "url" && l.key !== "s2");
          if (!links.length) continue;
          const span = document.createElement("span");
          span.className = "axr-bibchips";
          span.innerHTML = links.map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
          li.append(span);
        }
      };
      if (s.hoverCards && m.doi) (window.requestIdleCallback || setTimeout)(() => refsList().then(decorate, () => decorate(null)), { timeout: 2500 });
      else decorate(null);
    }

    function close() {
      if (signal.aborted) return;
      ac.abort();
      host.remove();
      html.classList.remove("axr-on", "axr-journal");
      scrollTo(0, scrollBack);
      onClose?.();
    }

    return {
      close,
      update(next) {
        const prev = s;
        s = next;
        AXR.applySettings(s);
        syncHost();
        if (s.columns !== prev.columns) applyColumns(s.columns === 2);
        toc.layout();
      }
    };
  };
})();
