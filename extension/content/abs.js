// Abstract pages (arxiv.org/abs/*): rebuild as a clean article layout.
(async () => {
  const html = document.documentElement;
  html.classList.add("axr-on", "axr-pending", "axr-abs");
  const failsafe = setTimeout(() => html.classList.remove("axr-pending"), 2500);

  let settings = await AXR.loadSettings();
  AXR.onSettings((s) => {
    const reload = s.enabled !== settings.enabled;
    settings = s;
    if (reload) return location.reload();
    if (s.enabled) AXR.applySettings(s);
  });
  if (!settings.enabled || AXR.isTempOff()) {
    html.classList.remove("axr-on", "axr-pending", "axr-abs");
    clearTimeout(failsafe);
    if (settings.enabled) AXR.showReaderPill();
    return;
  }
  AXR.applySettings(settings);
  AXR.watchSystemTheme(() => settings);

  if (document.readyState === "loading") await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
  try {
    if (!build()) html.classList.remove("axr-on", "axr-abs");
  } catch (e) {
    console.error("[arXiv Reader]", e);
    html.classList.remove("axr-on", "axr-abs");
  }
  html.classList.remove("axr-pending");
  clearTimeout(failsafe);

  function build() {
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const meta = (n) => $(`meta[name="${n}"]`)?.content || "";
    const abs = $("#abs");
    if (!abs) return false;

    const arxivId = meta("citation_arxiv_id") || AXR.arxivIdFromUrl(location.href);
    const titleEl = $("h1.title", abs);
    const authorsEl = $(".authors", abs);
    const abstractEl = $("blockquote.abstract", abs);
    if (!titleEl || !abstractEl) return false;
    $$(".descriptor", titleEl).forEach((d) => d.remove());
    $$(".descriptor", abstractEl).forEach((d) => d.remove());
    // TeX-style dashes and quotes in plain text (math is untouched: it lives inside $…$ or MathJax nodes).
    for (const el of [titleEl, abstractEl]) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = walker.nextNode());) {
        if (n.parentElement?.closest("mjx-container, script, .MathJax")) continue;
        const t = n.nodeValue;
        if (t.includes("$")) continue;
        const r = t.replace(/---/g, "—").replace(/ -- /g, " – ").replace(/(\d)--(\d)/g, "$1–$2").replace(/``/g, "“").replace(/''/g, "”");
        if (r !== t) n.nodeValue = r;
      }
    }
    if (authorsEl) $$(".descriptor", authorsEl).forEach((d) => d.remove());

    const crumb = $(".subheader h1")?.textContent.trim() || "";
    const primary = $(".primary-subject")?.textContent.trim() || "";
    const primaryCode = /\(([^)]+)\)\s*$/.exec(primary)?.[1] || "";
    const primaryName = primary.replace(/\s*\([^)]+\)\s*$/, "");
    const dateline = $(".dateline", abs)?.textContent.replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim() || "";

    // Access links
    const full = $$(".full-text a").map((a) => ({ label: a.textContent.trim(), href: a.href, cls: a.className }));
    const pdfHref = full.find((l) => /download-pdf/.test(l.cls))?.href || `https://arxiv.org/pdf/${arxivId}`;
    const htmlHref = $("#latexml-download-link")?.href || full.find((l) => /\/html\//.test(l.href))?.href || null;
    const texHref = full.find((l) => /download-eprint|\/src\//.test(l.cls + l.href))?.href || null;
    const otherHref = full.find((l) => /download-format|\/format\//.test(l.cls + l.href))?.href || null;

    // Metadata rows
    const rows = $$(".metatable tr").map((tr) => ({ label: $(".label", tr)?.textContent.replace(":", "").trim(), td: tr.querySelector("td:last-child") }));
    const row = (name) => rows.find((r) => r.label === name)?.td;

    // Version history
    const hist = $(".submission-history");
    const submitter = hist ? (/From:\s*([^\[]+)/.exec(hist.textContent)?.[1] || "").trim() : "";
    const versions = [];
    if (hist) {
      for (const strong of $$("strong", hist)) {
        const label = strong.textContent.trim().replace(/[\[\]]/g, "");
        if (!/^v\d+$/.test(label)) continue;
        let text = "";
        for (let n = strong.nextSibling; n && n.nodeName !== "BR" && n.nodeName !== "STRONG"; n = n.nextSibling) text += n.textContent;
        versions.push({ label, href: strong.querySelector("a")?.href || null, text: text.replace(/\s+/g, " ").trim() });
      }
    }
    const extLinks = $$(".extra-ref-cite a").filter((a) => a.href && !a.closest(".bib-modal")).map((a) => ({ label: a.textContent.trim(), href: a.href }));
    const prev = $("a.prev-url")?.href;
    const next = $("a.next-url")?.href;

    // ---------- build ----------
    const root = document.createElement("div");
    root.id = "axr-abs";
    const wrap = document.createElement("article");
    wrap.className = "axr-wrap";
    root.append(wrap);

    const kicker = document.createElement("div");
    kicker.className = "axr-kicker";
    kicker.innerHTML = `${primaryCode ? `<a class="axr-cat" href="/list/${AXR.esc(primaryCode)}/recent">${AXR.esc(primaryCode)}</a>` : ""}
      <span>${AXR.esc(primaryName || crumb)}</span>`;
    wrap.append(kicker);

    titleEl.classList.add("axr-title");
    wrap.append(titleEl);

    if (authorsEl) {
      authorsEl.classList.add("axr-authors");
      wrap.append(authorsEl);
    }

    const byline = document.createElement("div");
    byline.className = "axr-byline";
    const curVersion = versions.length ? versions[versions.length - 1].label : "";
    byline.innerHTML = [
      `<span>${AXR.esc(dateline.replace(/^Submitted on/, "Submitted"))}</span>`,
      arxivId ? `<span class="axr-id">arXiv:${AXR.esc(arxivId)}${curVersion && !/v\d+$/.test(arxivId) ? AXR.esc(curVersion) : ""}</span>` : ""
    ].filter(Boolean).join('<span class="dot">·</span>');
    wrap.append(byline);

    const actions = document.createElement("div");
    actions.className = "axr-actions";
    actions.innerHTML = `
      ${htmlHref ? `<a class="axr-btn solid" href="${AXR.esc(htmlHref)}">${AXR.icons.book}Read HTML</a>` : ""}
      <a class="axr-btn ${htmlHref ? "" : "solid"}" href="${AXR.esc(pdfHref)}">${AXR.icons.pdf}PDF</a>
      <button type="button" class="axr-btn" data-act="bib">${AXR.icons.copy}Copy BibTeX</button>
      <button type="button" class="axr-btn" data-act="link">${AXR.icons.ext}Copy link</button>
      ${texHref ? `<a class="axr-btn ghost" href="${AXR.esc(texHref)}">TeX source</a>` : ""}
      ${otherHref ? `<a class="axr-btn ghost" href="${AXR.esc(otherHref)}">Other formats</a>` : ""}`;
    wrap.append(actions);

    const absSec = document.createElement("section");
    absSec.className = "axr-abstract";
    absSec.innerHTML = `<h2 class="axr-h">Abstract</h2>`;
    abstractEl.classList.add("axr-abstract-text");
    absSec.append(abstractEl);
    wrap.append(absSec);

    // metadata list
    const dl = document.createElement("dl");
    dl.className = "axr-meta";
    const addRow = (label, node) => {
      if (!node || !node.textContent.trim()) return;
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.append(...node.childNodes);
      dl.append(dt, dd);
    };
    addRow("Comments", row("Comments"));
    addRow("Subjects", row("Subjects"));
    for (const r of rows) {
      if (!r.label || ["Comments", "Subjects", "Cite as"].includes(r.label) || !r.td) continue;
      addRow(r.label, r.td);
    }
    const doiLink = $("#arxiv-doi-link");
    if (arxivId) {
      const dd = document.createElement("span");
      dd.innerHTML = `<a href="https://arxiv.org/abs/${AXR.esc(arxivId)}">arXiv:${AXR.esc(arxivId)}</a>${doiLink ? ` · <a href="${AXR.esc(doiLink.href)}">${AXR.esc(doiLink.textContent.trim())}</a>` : ""}`;
      addRow("Cite as", dd);
    }
    if (dl.children.length) wrap.append(dl);

    if (versions.length) {
      const vs = document.createElement("section");
      vs.className = "axr-versions";
      vs.innerHTML = `<h2 class="axr-h">Versions${submitter ? `<span class="sub">submitted by ${AXR.esc(submitter)}</span>` : ""}</h2>
        <ol>${versions.map((v) => `<li>${v.href ? `<a href="${AXR.esc(v.href)}">${v.label}</a>` : `<b>${v.label}</b>`}<span>${AXR.esc(v.text)}</span></li>`).join("")}</ol>`;
      wrap.append(vs);
    }

    // references (loaded when scrolled into view)
    const refs = document.createElement("section");
    refs.className = "axr-refs";
    refs.innerHTML = `<h2 class="axr-h">References <span class="count"></span></h2>
      <div class="axr-refs-tools" hidden><input type="search" placeholder="Filter references…"></div>
      <div class="axr-refs-list"><div class="axr-muted">Loading references from Semantic Scholar…</div></div>`;
    if (arxivId) wrap.append(refs);

    const foot = document.createElement("nav");
    foot.className = "axr-foot";
    foot.innerHTML = `
      <div class="axr-foot-links">${extLinks.map((l) => `<a href="${AXR.esc(l.href)}" target="_blank" rel="noopener">${AXR.esc(l.label)}</a>`).join("")}</div>
      <div class="axr-foot-nav">
        ${prev ? `<a href="${AXR.esc(prev)}">← Previous</a>` : ""}${next ? `<a href="${AXR.esc(next)}">Next →</a>` : ""}
        <button type="button" data-act="orig">Original page</button>
      </div>`;
    wrap.append(foot);

    document.body.append(root);
    document.title = (titleEl.textContent.trim() || document.title) + (arxivId ? ` · arXiv:${arxivId}` : "");

    AXR.createTopbar({
      crumb,
      actions: [
        ...(htmlHref ? [{ icon: AXR.icons.book, label: "HTML", href: htmlHref }] : []),
        { icon: AXR.icons.pdf, label: "PDF", href: pdfHref }
      ]
    });

    // ---------- behaviour ----------
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.dataset.act === "bib") {
        const r = await AXR.ask({ type: "bibtex", arxivId });
        const bib = (r.ok && r.value) || AXR.bibtexFromMeta({ title: titleEl.textContent.trim(), authors: $$("a", authorsEl || document.createElement("i")).map((a) => a.textContent.trim()), year: Number(/\d{4}/.exec(meta("citation_date"))?.[0]) || null, arxivId });
        AXR.toast((await AXR.copyText(bib)) ? "BibTeX copied" : "Couldn’t copy");
      } else if (b.dataset.act === "link") {
        AXR.toast((await AXR.copyText(`https://arxiv.org/abs/${arxivId}`)) ? "Link copied" : "Couldn’t copy");
      } else if (b.dataset.act === "orig") {
        AXR.showOriginal();
      }
    });

    if (arxivId) {
      const io = new IntersectionObserver((ents) => {
        if (ents.some((e) => e.isIntersecting)) { io.disconnect(); loadRefs(); }
      }, { rootMargin: "400px" });
      io.observe(refs);
    }

    async function loadRefs() {
      const list = refs.querySelector(".axr-refs-list");
      const r = await AXR.ask({ type: "paperRefs", arxivId });
      if (!r.ok) {
        list.innerHTML = `<div class="axr-muted">Couldn’t load references right now (${AXR.esc(r.error || "lookup failed")}). <button type="button" class="axr-linkbtn">Retry</button></div>`;
        list.querySelector("button").onclick = () => { list.innerHTML = `<div class="axr-muted">Loading…</div>`; loadRefs(); };
        return;
      }
      const items = r.value || [];
      refs.querySelector(".count").textContent = items.length ? items.length : "";
      if (!items.length) { list.innerHTML = `<div class="axr-muted">No reference data available for this paper.</div>`; return; }
      const render = (filter = "", all = false) => {
        const f = AXR.norm(filter);
        const shown = items.filter((m) => !f || AXR.norm(`${m.title} ${m.authors.join(" ")} ${m.venue} ${m.year}`).includes(f));
        const cut = all || f ? shown : shown.slice(0, 25);
        list.innerHTML = cut.map((m) => {
          const links = AXR.linksFor(m).filter((l) => l.key !== "scholar");
          const main = links.find((l) => l.primary) || links[0];
          return `<div class="axr-ref">
            <a class="t" href="${AXR.esc(main?.href || `https://scholar.google.com/scholar?q=${encodeURIComponent(m.title)}`)}" target="_blank" rel="noopener">${AXR.esc(m.title)}</a>
            <div class="s">${[AXR.authorLine(m.authors), m.year, m.venue].filter(Boolean).map(AXR.esc).join(" · ")}</div>
            <div class="l">${links.map((l) => `<a href="${AXR.esc(l.href)}" target="_blank" rel="noopener">${AXR.esc(l.label)}</a>`).join("")}
              ${m.citationCount != null ? `<span class="c">${Number(m.citationCount).toLocaleString()} citations</span>` : ""}</div>
          </div>`;
        }).join("") +
          (cut.length < shown.length ? `<button type="button" class="axr-more">Show all ${shown.length} references</button>` : "") +
          (!shown.length ? `<div class="axr-muted">No references match “${AXR.esc(filter)}”.</div>` : "");
        list.querySelector(".axr-more")?.addEventListener("click", () => render(filter, true));
      };
      const tools = refs.querySelector(".axr-refs-tools");
      tools.hidden = items.length < 8;
      tools.querySelector("input").addEventListener("input", (e) => render(e.target.value));
      render();
    }
    return true;
  }
})();
