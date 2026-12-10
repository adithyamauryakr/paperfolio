// Article extraction for journal and preprint pages. Reads only what the page already shows
// (meta tags + the visible text, in the reader's own browser session) into a normalised model
// that common/reader.js renders. Nothing here fetches, stores or sends article text.
(() => {
  const AXR = (globalThis.AXR ||= {});

  const $ = (s, r = document) => { try { return s ? r.querySelector(s) : null; } catch { return null; } };
  const $$ = (s, r = document) => { try { return s ? [...r.querySelectorAll(s)] : []; } catch { return []; } };
  const txt = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const MATHML = "http://www.w3.org/1998/Math/MathML";

  // ===================================================================== metadata
  function readMeta(doc) {
    const m = new Map();
    const authors = [];
    for (const el of doc.querySelectorAll("meta[name], meta[property]")) {
      const k = (el.getAttribute("name") || el.getAttribute("property") || "").toLowerCase();
      const v = (el.getAttribute("content") || "").trim();
      if (!k || !v) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(v);
      // Authors and their institutions come in document order.
      if (k === "citation_author" || k === "bepress_citation_author") authors.push({ name: fixName(v), affils: [] });
      else if ((k === "citation_author_institution" || k === "bepress_citation_author_institution") && authors.length) authors[authors.length - 1].affils.push(v);
    }
    const one = (...ks) => { for (const k of ks) { const v = m.get(k)?.[0]; if (v) return v; } return ""; };
    const all = (...ks) => ks.flatMap((k) => m.get(k) || []);

    const ld = readJsonLd(doc);
    if (!authors.length) {
      for (const n of all("dc.creator", "dc.contributor", "citation_authors").flatMap((v) => v.split(/\s*;\s*/))) authors.push({ name: fixName(n), affils: [] });
      if (!authors.length && ld?.authors) ld.authors.forEach((n) => authors.push({ name: n, affils: [] }));
    }
    const doi = [one("citation_doi", "prism.doi", "bepress_citation_doi", "dc.identifier.doi"), ...all("dc.identifier", "dc.identifier"), ld?.doi,
      $('link[rel="canonical"]', doc)?.href, location.href].map(cleanDoi).find(Boolean) || null;
    const affils = [];
    for (const a of authors) for (const f of a.affils) if (!affils.includes(f)) affils.push(f);

    let journal = one("citation_journal_title", "citation_conference_title", "citation_inbook_title", "prism.publicationname", "dc.source", "citation_publisher", "dc.publisher") || ld?.journal || "";
    const siteName = one("og:site_name", "citation_publisher", "dc.publisher") || "";
    return {
      title: one("citation_title", "dc.title", "bepress_citation_title") || ld?.title || one("og:title") || doc.title,
      authors: authors.map((a) => a.name).filter((n, i, arr) => n && arr.indexOf(n) === i),
      affils,
      journal,
      siteName,
      date: one("citation_publication_date", "citation_online_date", "citation_date", "citation_cover_date", "prism.publicationdate", "dc.date", "article:published_time") || ld?.date || "",
      doi,
      pdfUrl: absUrl(one("citation_pdf_url", "bepress_citation_pdf_url")),
      fullTextUrl: absUrl(one("citation_fulltext_html_url", "citation_full_html_url")),
      abstractText: one("citation_abstract", "dc.description", "description", "og:description") || ld?.abstract || "",
      keywords: all("citation_keywords", "keywords", "dc.subject").flatMap((v) => v.split(/\s*[;,]\s*/)).map((s) => s.trim()).filter((s, i, a) => s && s.length < 60 && a.indexOf(s) === i).slice(0, 12),
      license: one("dc.rights", "citation_license", "dcterms.license", "dc.rights.license") || ""
    };
  }

  function readJsonLd(doc) {
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      let j;
      try { j = JSON.parse(s.textContent); } catch { continue; }
      const list = [].concat(j?.["@graph"] || j || []);
      for (const o of list) {
        const t = [].concat(o?.["@type"] || []).join(" ");
        if (!/ScholarlyArticle|Article|Report|Chapter|Thesis/i.test(t) || /NewsArticle|BlogPosting/i.test(t)) continue;
        const name = (a) => (typeof a === "string" ? a : a?.name || [a?.givenName, a?.familyName].filter(Boolean).join(" "));
        return {
          scholarly: /Scholarly|Medical/i.test(t),
          title: o.headline || o.name || "",
          authors: [].concat(o.author || o.creator || []).map(name).filter(Boolean),
          date: o.datePublished || o.dateCreated || "",
          abstract: typeof o.description === "string" ? o.description : typeof o.abstract === "string" ? o.abstract : "",
          journal: [].concat(o.isPartOf || [])[0]?.name || o.publisher?.name || "",
          doi: [].concat(o.identifier || [], o.sameAs || [], o["@id"] || []).map((v) => (typeof v === "string" ? v : v?.value || "")).find((v) => /10\.\d{4,9}\//.test(v)) || ""
        };
      }
    }
    return null;
  }

  // "Smith, John A." → "John A. Smith"
  function fixName(n) {
    n = (n || "").replace(/\s+/g, " ").trim();
    const p = n.split(",");
    if (p.length === 2 && p[1].trim() && !/^(jr|sr|ii|iii|iv)\.?$/i.test(p[1].trim())) return `${p[1].trim()} ${p[0].trim()}`;
    return n;
  }
  function cleanDoi(s) {
    if (!s) return null;
    let v = String(s);
    try { v = decodeURIComponent(v); } catch {}
    const m = /(10\.\d{4,9}\/[^\s"<>?#]+)/.exec(v);
    if (!m) return null;
    return m[1].replace(/[.,;)]+$/, "").replace(/\/(full|abstract|abs|pdf|epdf|html|fulltext|summary)$/i, "");
  }
  function absUrl(u) {
    if (!u) return null;
    try { return new URL(u, location.href).href; } catch { return null; }
  }

  AXR.formatDate = (s) => {
    const m = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?/.exec((s || "").trim());
    if (!m) return s || "";
    const d = new Date(Date.UTC(+m[1], (+m[2] || 1) - 1, +m[3] || 1));
    const opt = m[3] ? { day: "numeric", month: "long", year: "numeric" } : m[2] ? { month: "long", year: "numeric" } : { year: "numeric" };
    return d.toLocaleDateString("en-GB", { ...opt, timeZone: "UTC" });
  };

  // Is this an article page (rather than a journal home, search or listing page)?
  AXR.looksLikeArticle = (doc = document) => {
    const has = (n) => !!doc.querySelector(`meta[name="${n}" i], meta[property="${n}" i]`);
    if (has("citation_title") || has("bepress_citation_title")) return true;
    if (has("dc.title") && (has("dc.identifier") || has("citation_doi") || has("prism.doi"))) return true;
    return !!readJsonLd(doc)?.scholarly;
  };

  // ===================================================================== text measures
  const BLOCK = /^(DIV|P|SECTION|ARTICLE|UL|OL|DL|TABLE|FIGURE|H[1-6]|BLOCKQUOTE|PRE|HEADER|FOOTER|ASIDE|NAV|FORM|MAIN|DETAILS|FIELDSET|HR)$/;
  const isPara = (el) => el.tagName === "P" || (el.tagName === "DIV" && ![...el.children].some((c) => BLOCK.test(c.tagName)));
  // Characters of running text (paragraphs, whether <p> or paragraph-like <div>) inside el.
  const paraText = (el) => {
    let n = 0;
    for (const p of el.querySelectorAll("p, div")) {
      if (!isPara(p)) continue;
      const l = p.textContent.length;
      if (l >= 40) n += l;
    }
    return n;
  };
  const visible = (el) => el.getClientRects().length > 0;
  const CHROME = "nav, header, footer, aside, [role=navigation], [role=complementary], [role=banner], [role=contentinfo]";

  // ===================================================================== locating parts
  const GENERIC_BODY = [
    "[itemprop='articleBody']", ".c-article-body", ".fulltext-view", ".hlFld-Fulltext", "section#bodymatter", ".article-section__full",
    "#body", ".html-body", "#artText", ".JournalFullText", ".main-article-body", ".article-body", ".article__body", ".article_content-left",
    "#article-body", ".article-text", ".articleBody", "#fulltextcontent", ".NLM_body", ".document-text", "[data-widgetname='ArticleFulltext']",
    ".article-fulltext", ".full-text", "#full-text", ".fulltext"
  ].join(", ");

  function findBody(doc, site) {
    for (const sel of [site?.body, GENERIC_BODY]) {
      let best = null, bestN = 0;
      for (const el of $$(sel, doc)) {
        if (!visible(el)) continue;
        const n = paraText(el);
        if (n > bestN) { best = el; bestN = n; }
      }
      if (best && bestN >= 1200) return best;
    }
    return scoreBody(doc);
  }

  // Readability-style: credit each paragraph's length to its ancestors, pick the best container.
  function scoreBody(doc) {
    const scores = new Map();
    const W = [1, 0.75, 0.55, 0.4, 0.3];
    for (const p of doc.body.querySelectorAll("p, div")) {
      if (!isPara(p)) continue;
      const len = txt(p).length;
      if (len < 70 || p.closest(CHROME) || !visible(p)) continue;
      let el = p.parentElement;
      for (let i = 0; i < W.length && el && el !== doc.body && el !== doc.documentElement; i++, el = el.parentElement) {
        scores.set(el, (scores.get(el) || 0) + len * W[i]);
      }
    }
    let best = null, bestS = 0;
    for (const [el, s] of scores) if (s > bestS) { best = el; bestS = s; }
    if (!best) return null;
    // Climb to the outermost wrapper holding (almost) the same text, so headings and figures come along.
    const base = paraText(best), baseAll = txt(best).length;
    while (best.parentElement && best.parentElement !== doc.body) {
      const p = best.parentElement;
      if (p.matches(CHROME) || paraText(p) > base * 1.12 || txt(p).length > baseAll * 1.5) break;
      best = p;
    }
    return best;
  }

  const GENERIC_ABS = [
    "section.abstract", "div.abstract", "#abstract", "#Abs1-content", ".abstract-content", ".art-abstract", ".JournalAbstract", ".hlFld-Abstract",
    ".article-section__abstract", ".abstract.author", "[role='doc-abstract']", "section[aria-labelledby*='abstract' i]", "[id^='abstract' i]", "[class~='abstract']"
  ].join(", ");

  function findAbstract(doc, site) {
    const ok = (el) => {
      if (!el || !visible(el)) return false;
      const n = txt(el).length;
      return n >= 80 && n <= 8000;
    };
    for (const sel of [site?.abstract, GENERIC_ABS, "[class*='abstract' i]"]) {
      const el = $$(sel, doc).find(ok);
      if (el) return el;
    }
    // A heading that says "Abstract": its section, or the paragraphs that follow it.
    for (const h of $$("h1, h2, h3, h4, [role=heading]", doc)) {
      if (!/^abstract$/i.test(txt(h)) || !visible(h)) continue;
      const sec = h.closest("section");
      if (sec && ok(sec) && txt(sec).length < 8000) return sec;
      if (h.parentElement && ok(h.parentElement)) return h.parentElement;
    }
    return null;
  }

  const REF_HEAD = /^(\d+\.?\s*)?(references?( and notes| cited)?|bibliography|literature( cited)?|works cited|cited literature|reference list)\s*:?$/i;
  const GENERIC_REFS = [
    "ol.references > li", "ul.references > li", ".ref-list li", "ol.cit-list > li", ".c-article-references__item", "[role='doc-biblioentry']",
    "#references li", ".references li", ".bibliography li", ".reference-list li", "#bibliography [role=listitem]", ".ref-list .ref"
  ].join(", ");

  // Bibliography entries + the container (section) that holds them.
  function findRefs(doc, site) {
    const good = (els) => {
      els = els.filter((el) => txt(el).length >= 15);
      // Drop entries nested inside other entries.
      return els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
    };
    let items = [];
    for (const sel of [site?.refs, GENERIC_REFS]) {
      items = good($$(sel, doc));
      if (items.length >= 2) break;
    }
    if (items.length < 2) {
      for (const h of $$("h1, h2, h3, h4, h5, [role=heading]", doc)) {
        if (!REF_HEAD.test(txt(h))) continue;
        const sec = h.closest("section") || h.parentElement;
        const lists = $$("ol, ul", sec).sort((a, b) => b.children.length - a.children.length);
        let got = lists[0] && lists[0].children.length >= 2 ? [...lists[0].children] : [];
        if (got.length < 2) got = [...sec.children].filter((c) => c !== h && !c.contains(h) && txt(c).length >= 30);
        got = good(got);
        if (got.length >= 2) { items = got; break; }
      }
    }
    if (items.length < 2) return { items: [], section: null };
    let list = items[0].parentElement;
    while (list && !items.every((it) => list.contains(it))) list = list.parentElement;
    let section = list;
    // Widen to the surrounding "References" section so its heading leaves the body too.
    const sec = list?.closest("section, [class*='reference' i], [id*='reference' i], [class*='bibliograph' i], [id*='bibliograph' i], [class*='ref-list' i]");
    if (sec && txt(sec).length < txt(list).length * 1.3 + 400) section = sec;
    return { items, section };
  }

  // Mark in-text citation links (data-axr-cite = entry indexes, space-separated).
  const ID_ATTR = /(^|-)id$/i; // content-id, data-legacy-id, data-content-id, data-id, …
  const STRONG_ATTR = /(^|-)(rid|id|ids|open|target|ref|refs)$/i; // reveal-id, data-modal-source-id, rid, data-open, …
  const SKIP_ATTR = new Set(["class", "style", "title", "href", "src", "alt", "aria-label", "lang", "dir", "tabindex", "role", "id", "name"]);
  const CITE_SEL = "a, button, [role='button'], sup, xref, [rid], [data-rid], [reveal-id], [data-open], " +
    "[data-xocs-content-id], [class*='cite' i], [class*='xref' i], [class*='bibr' i], [class*='ref' i]";
  const entryOf = (t) => {
    if (!t?.closest) return null;
    const it = t.closest("[data-axr-ref]");
    if (it) return it;
    const inner = t.querySelectorAll("[data-axr-ref]");
    return inner.length === 1 ? inner[0] : null;
  };
  function markCites(doc, items, roots, site) {
    const byId = new Map();
    items.forEach((it, i) => it.setAttribute("data-axr-ref", i));
    const add = (e, i) => {
      for (const at of e.attributes) {
        if (at.name !== "id" && at.name !== "name" && !ID_ATTR.test(at.name)) continue;
        const k = at.value.trim();
        if (k && !/\s/.test(k) && !byId.has(k)) byId.set(k, i);
      }
    };
    items.forEach((it, i) => {
      // Entries are named by id / name, or (Silverchair: OUP, RSC, JAMA, AIP) by content-id.
      // Any id-style attribute counts: id, name, content-id, data-legacy-id, data-id, …
      for (const e of [it, ...it.querySelectorAll("*")]) add(e, i);
      // The name may sit on a wrapper holding just this entry (RSC: <div content-id="cit1"><div class="ref">).
      for (let p = it.parentElement, k = 0; p && k < 3 && p.querySelectorAll("[data-axr-ref]").length === 1; p = p.parentElement, k++) add(p, i);
      // Some sites put the target anchor just before the entry.
      const prev = it.previousElementSibling;
      if (prev && !txt(prev)) add(prev, i);
    });
    if (!items.length) return 0;
    const here = location.origin + location.pathname;
    let n = 0;
    // Sites whose citations are buttons say how to find the entry (site.cite / site.citeTarget).
    if (site?.cite && site.citeTarget) {
      for (const root of roots) for (const el of $$(site.cite, root || doc)) {
        const id = site.citeTarget(el);
        const t = id && doc.getElementById(id);
        const it = entryOf(t);
        if (it && !el.closest("[data-axr-ref]")) { el.setAttribute("data-axr-cite", it.getAttribute("data-axr-ref")); n++; }
      }
    }
    for (const root of roots) {
      if (!root) continue;
      // Citations: "#fragment" links, or attributes naming the entry (Silverchair reveal-id /
      // data-open, ScienceDirect data-xocs-content-id, JATS-style rid / data-rid, RSC
      // data-modal-source-id="cit1 cit2"). Any attribute of a citation-like element whose
      // value names an entry counts; values that name no entry are simply ignored.
      for (const a of root.querySelectorAll(CITE_SEL)) {
        if (a.closest("[data-axr-ref]") || a.hasAttribute("data-axr-cite")) continue;
        // Strong tokens (href fragments, id-like attributes) may also be resolved through the DOM;
        // weak ones (any other attribute) only count when they exactly name an entry.
        const frags = [], weak = [];
        for (const at of a.attributes) {
          if (SKIP_ATTR.has(at.name) || at.name.startsWith("data-axr") || !at.value || at.value.length > 400) continue;
          const toks = at.value.trim().split(/\s+/); // may list several entries
          if (STRONG_ATTR.test(at.name)) frags.push(...toks);
          else weak.push(...toks.filter((t) => t.length > 1 && !/^\d+$/.test(t)));
        }
        const href = a.getAttribute("href") || "";
        if (href.includes("#")) {
          let u = null;
          try { u = new URL(href, location.href); } catch {}
          // Another URL of the same article (/doi/full/… while reading /doi/…) still counts: the
          // fragment must name an entry of this page's reference list, so other links can't match.
          if (u && (href.startsWith("#") || u.origin + u.pathname === here || u.origin === location.origin)) {
            try { frags.push(decodeURIComponent(u.hash.slice(1))); } catch { frags.push(u.hash.slice(1)); }
          }
        }
        // One link may name several entries ("cit1 cit2 … cit9"): keep them all, in order.
        const hit = [];
        const put = (i) => { if (i != null && !hit.includes(i)) hit.push(i); };
        for (const frag of frags) {
          if (!frag) continue;
          let i = byId.get(frag) ?? null;
          if (i == null) {
            const t = doc.getElementById(frag) || doc.getElementsByName(frag)[0] ||
              $(`[content-id="${CSS.escape(frag)}"], [id$="${CSS.escape("-" + frag)}"], [id$="${CSS.escape("_" + frag)}"]`, doc);
            const it = entryOf(t);
            if (it) i = +it.getAttribute("data-axr-ref");
          }
          put(i);
        }
        if (!hit.length) for (const w of weak) put(byId.get(w) ?? null);
        if (hit.length) { a.setAttribute("data-axr-cite", hit.join(" ")); n++; }
      }
    }
    return n;
  }

  // Hidden things (popups, collapsed tooltips, screen-reader-only labels) must not leak into the
  // reader. Marked on the live page (needs computed styles), dropped from the clones.
  const SKIP_TAGS = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|LINK|META|BR|WBR)$/;
  const PAYWALL = /paywall|locked|restricted|preview|truncat|subscri|purchase|access-?denial/i;
  function markHidden(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode(el) {
        if (SKIP_TAGS.test(el.tagName)) return NodeFilter.FILTER_REJECT;
        const tag = el.localName;
        if (tag === "mjx-assistive-mml" || el.classList?.contains("MJX_Assistive_MathML")) return NodeFilter.FILTER_REJECT;
        const cs = getComputedStyle(el);
        if (cs.display === "none") {
          if (!keepCollapsed(el)) el.setAttribute("data-axr-x", "h");
          return NodeFilter.FILTER_REJECT;
        }
        if (cs.visibility === "hidden" && !el.querySelector("img, math, table")) { el.setAttribute("data-axr-x", "h"); return NodeFilter.FILTER_REJECT; }
        if (cs.position === "absolute" && (parseFloat(cs.width) <= 2 || parseFloat(cs.height) <= 2) && (cs.overflow === "hidden" || cs.clip !== "auto" || cs.clipPath !== "none")) {
          el.setAttribute("data-axr-x", "s");
          return NodeFilter.FILTER_REJECT;
        }
        if (el.namespaceURI === MATHML || tag === "svg" || tag.startsWith("mjx-")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      }
    });
    while (walker.nextNode());
  }
  // Collapsed sections of real text (accordions) stay; but never content behind an access wall.
  function keepCollapsed(el) {
    if (el.closest("[data-axr-ref]") || paraText(el) < 600) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (PAYWALL.test((e.getAttribute("class") || "") + " " + e.id)) return false;
    }
    return true;
  }

  // ===================================================================== cleaning a clone
  const JUNK_TAGS = "script, style, link, meta, template, iframe, object, embed, form, input, select, textarea, nav, dialog, noscript, [role=navigation], [role=toolbar], [role=dialog], [role=tooltip], [role=alert], [role=tablist]";
  const JUNK_RE = /(^|[\s_-])(share|sharing|social|advert|advertisement|ads?|adslot|banner|promo|cookies?|toolbar|tooltip|popover|popup|modal|metrics|altmetrics?|recommend(ed|ations?)?|related|signup|sign-?in|login|paywall|purchase|buy|rightslink|reprints?|cta|breadcrumbs?|pagination|back-to-top|skip-?link)([\s_-]|$)/i;
  const UI_TEXT = /^(open in (a )?new (tab|window)|download( (figure|slide|image|high-res(olution)? image|table|full-size image|powerpoint( slide)?|ppt|as powerpoint slide|full size|csv|pdf|all slides))*|full size image|view (larger|large|full size|full-size|high-resolution|high res) (image|version|figure)|open in (figure|table) viewer|enlarge( figure| image)?|expand( figure| table)?|zoom( in)?|powerpoint( slide)?|view in article|figure viewer|view details|show (more|less|all)|close|copy|share|print|cite|permalink|go to (figure|table)|view table|open table in (a )?new (tab|window)|table viewer|view figure|see figure|figure options|table options|view in new window|open (in new window|image in new window|figure in new tab)|open in viewer|view large|view large image|download slide|in this window|in a new window)\.?$/i;
  const KEEP_EMPTY = "img, svg, math, table, video, audio, canvas, hr, br, picture, mjx-container, [data-axr-mjx], td, th, tr";

  function cleanClone(el, site) {
    const c = el.cloneNode(true);
    const cw = document.createTreeWalker(c, NodeFilter.SHOW_COMMENT);
    const comments = [];
    for (let n = cw.nextNode(); n; n = cw.nextNode()) comments.push(n);
    comments.forEach((n) => n.remove());
    $$('[data-axr-x]', c).forEach((n) => n.remove());
    if (c.hasAttribute?.("data-axr-x")) c.removeAttribute("data-axr-x");
    fixMath(c);
    fixNoscriptImages(c);
    for (const sel of site?.remove || []) $$(sel, c).forEach((n) => n.remove());

    // Buttons: keep inline ones that carry text (citations, footnote marks), drop the rest.
    for (const b of $$("button, [role=button]", c)) {
      if (b.closest("p, li, td, figcaption") && txt(b) && txt(b).length < 40 && !UI_TEXT.test(txt(b))) {
        const a = document.createElement(b.hasAttribute("data-axr-cite") ? "a" : "span");
        for (const at of ["data-axr-cite", "id", "href"]) if (b.hasAttribute(at)) a.setAttribute(at, b.getAttribute(at));
        a.append(...b.childNodes);
        b.replaceWith(a);
      } else if (b.tagName === "BUTTON" || txt(b).length < 60) b.remove();
    }
    $$(JUNK_TAGS, c).forEach((n) => n.remove());
    for (const n of $$("[class], [id]", c)) {
      if (!c.contains(n) || n.closest("math, [data-axr-mjx]")) continue;
      const cls = n.getAttribute("class") || "";
      if ((JUNK_RE.test(cls) || JUNK_RE.test(n.id)) && txt(n).length < 400 && !n.querySelector("p, figure, table, math, [data-axr-cite]")) n.remove();
    }
    for (const n of $$("a, span, div, p, li, button, small", c)) {
      if (!c.contains(n) || n.querySelectorAll(":not(svg, svg *)").length > 4) continue;
      const t = txt(n);
      if (t && t.length < 60 && UI_TEXT.test(t)) n.remove();
    }
    // Icon-sized pictures and inline SVG icons.
    for (const svg of $$("svg", c)) {
      if (svg.closest("math, [data-axr-mjx]")) continue;
      const w = parseFloat(svg.getAttribute("width")) || 0, h = parseFloat(svg.getAttribute("height")) || 0;
      if (!svg.closest("figure") || (w && w <= 32) || (h && h <= 32) || /icon/i.test(svg.getAttribute("class") || "")) svg.remove();
    }
    fixImages(c);

    // role=heading → real headings; paragraph-like divs → <p> so the typography applies.
    for (const h of $$("[role=heading]", c)) {
      const lvl = Math.min(6, Math.max(2, +h.getAttribute("aria-level") || 3));
      const n = document.createElement("h" + lvl);
      if (h.id) n.id = h.id;
      n.append(...h.childNodes);
      h.replaceWith(n);
    }
    for (const d of $$("div", c)) {
      if (!isPara(d) || d.closest("figure, table, li, figcaption, [class*='caption' i], [data-axr-mjx], math, p")) continue;
      if (/caption|label|title|heading/i.test(d.getAttribute("class") || "") || txt(d).length < 40) continue;
      const p = document.createElement("p");
      for (const at of ["id", "class"]) if (d.hasAttribute(at)) p.setAttribute(at, d.getAttribute(at));
      p.append(...d.childNodes);
      d.replaceWith(p);
    }

    // Attributes: no inline styles, handlers or publisher data-*, absolute links.
    const all = [c, ...c.querySelectorAll("*")];
    for (const n of all) {
      if (n.namespaceURI === MATHML || n.closest?.("[data-axr-mjx]")) continue;
      for (const { name } of [...n.attributes]) {
        if (name.startsWith("on") || name === "style" || name === "contenteditable" || name === "tabindex" || name === "draggable" ||
          name === "bgcolor" || name === "color" || name === "face" || (name.startsWith("data-") && !name.startsWith("data-axr")) ||
          ((name === "width" || name === "height") && !/^(IMG|svg|VIDEO|COL|TD|TH)$/.test(n.tagName))) {
          n.removeAttribute(name);
        }
      }
    }
    const here = location.origin + location.pathname;
    for (const a of $$("a[href]", c)) {
      const h = a.getAttribute("href");
      if (/^\s*javascript:/i.test(h)) { a.removeAttribute("href"); continue; }
      if (h.startsWith("#")) continue;
      let u;
      try { u = new URL(h, location.href); } catch { continue; }
      if (u.origin + u.pathname === here && u.hash) { a.setAttribute("href", u.hash); continue; }
      a.setAttribute("href", u.href);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    }
    for (const t of $$("table", c)) {
      if (t.closest("math") || t.parentElement?.classList.contains("axr-tablewrap")) continue;
      const w = document.createElement("div");
      w.className = "axr-tablewrap";
      t.before(w);
      w.append(t);
    }
    pruneEmpty(c);
    return c;
  }

  function pruneEmpty(c) {
    for (const n of $$("div, span, section, p, li, ul, ol, figure, aside, a, sup, sub, small, strong, em, b, i, header, footer, h1, h2, h3, h4, h5, h6", c).reverse()) {
      if (!c.contains(n) || (n.tagName === "A" && (n.id || n.getAttribute("name")))) continue;
      if (!n.textContent.trim() && !n.matches(KEEP_EMPTY) && !n.querySelector(KEEP_EMPTY)) n.remove();
    }
  }

  // Lazy-loaded pictures keep their real address in data-* attributes.
  function fixImages(c) {
    const PLACEHOLDER = /^data:|placeholder|spacer|blank\.|loading|lazy|pixel|1x1|transparent/i;
    for (const img of $$("img", c)) {
      const real = ["data-src", "data-lazy-src", "data-original", "data-hi-res-src", "data-full-src", "data-large", "data-lazy"].map((a) => img.getAttribute(a)).find(Boolean);
      const src = img.getAttribute("src") || "";
      if (real && (!src || PLACEHOLDER.test(src))) img.setAttribute("src", real);
      const ss = img.getAttribute("data-srcset") || img.getAttribute("data-lazy-srcset");
      if (ss && !img.getAttribute("srcset")) img.setAttribute("srcset", ss);
      const s = img.getAttribute("src") || "";
      const w = parseFloat(img.getAttribute("width")) || 0, h = parseFloat(img.getAttribute("height")) || 0;
      if (!s || (w && w <= 3) || (h && h <= 3)) { if (!img.getAttribute("srcset")) img.remove(); continue; }
      if (!img.closest("figure, [class*='fig' i], table") && ((w && w <= 24 && h && h <= 24) || /(^|[/_-])(icon|logo|sprite|arrow|spinner|external)[^/]*$/i.test(s))) { img.remove(); continue; }
      try { img.setAttribute("src", new URL(img.getAttribute("src"), location.href).href); } catch {}
      img.removeAttribute("loading");
    }
    for (const s of $$("picture source", c)) {
      const ss = s.getAttribute("data-srcset");
      if (ss && !s.getAttribute("srcset")) s.setAttribute("srcset", ss);
    }
  }

  function fixNoscriptImages(c) {
    for (const ns of $$("noscript", c)) {
      const html = ns.textContent || ns.innerHTML;
      if (!/<img/i.test(html)) continue;
      const prev = ns.previousElementSibling;
      const t = document.createElement("template");
      t.innerHTML = html;
      const img = t.content.querySelector("img");
      if (!img) continue;
      if (prev?.tagName === "IMG" && (!prev.getAttribute("src") || /^data:|placeholder|spacer|lazy|loading/i.test(prev.getAttribute("src")))) prev.remove();
      else if (prev?.tagName === "IMG") continue;
      ns.replaceWith(img);
    }
  }

  // MathJax output → native MathML (Chrome renders it), so formulas survive outside the page.
  const MJ2_RENDER = ".MathJax, .MathJax_SVG, .MathJax_CHTML, .MathJax_Display, .MathJax_SVG_Display, .MathJax_Preview, .MathJax_PHTML, .MathJax_MathML";
  function parseMath(src) {
    const t = document.createElement("template");
    t.innerHTML = String(src).replace(/<(\/?)(?:mml|m):/g, "<$1").replace(/\sxmlns:(?:mml|m)="[^"]*"/g, "");
    return t.content.querySelector("math");
  }
  function fixMath(c) {
    // MathJax 3: rendered output + hidden assistive MathML.
    for (const mc of $$("mjx-container", c)) {
      const m = mc.querySelector("mjx-assistive-mml math");
      if (m) {
        const mm = m.cloneNode(true);
        if (mc.getAttribute("display") === "true" || mc.hasAttribute("display") && mc.getAttribute("display") !== "false") mm.setAttribute("display", "block");
        mc.replaceWith(mm);
      } else mc.setAttribute("data-axr-mjx", "1");
    }
    // MathJax 2: the source sits in a <script type="math/…"> after the rendered spans.
    for (const s of $$('script[type^="math/"]', c)) {
      const type = s.getAttribute("type");
      const display = /mode=display/.test(type);
      let assist = null, rendered = [];
      for (let p = s.previousElementSibling; p && p.matches(MJ2_RENDER); p = p.previousElementSibling) {
        rendered.push(p);
        assist ||= p.querySelector(".MJX_Assistive_MathML math");
      }
      let math = /mml/.test(type) ? parseMath(s.textContent) : assist?.cloneNode(true) || (!rendered.length ? AXR.texToMathML(s.textContent, display) : null);
      if (math) {
        if (display || rendered.some((r) => /Display/.test(r.className))) math.setAttribute("display", "block");
        rendered.forEach((r) => r.remove());
        s.replaceWith(math);
      } else {
        rendered.forEach((r) => { if (/Preview/.test(r.className)) r.remove(); else r.setAttribute("data-axr-mjx", "1"); });
        s.remove();
      }
    }
    for (const r of $$(".MathJax, .MathJax_SVG, .MathJax_CHTML", c)) {
      if (r.hasAttribute("data-axr-mjx")) continue;
      const m = r.querySelector(".MJX_Assistive_MathML math");
      if (m) {
        const mm = m.cloneNode(true);
        const wrap = r.parentElement?.matches(".MathJax_Display, .MathJax_SVG_Display") ? r.parentElement : r;
        if (wrap !== r) mm.setAttribute("display", "block");
        wrap.replaceWith(mm);
      } else r.setAttribute("data-axr-mjx", "1");
    }
    $$(".MathJax_Preview", c).forEach((p) => p.remove());
    // Hidden copies of the MathML that sit next to a formula image are dropped by markHidden.
    texToMath(c);
    numberEquations(c);
  }

  // LaTeX → MathML with Temml (lib/temml). Returns a <math> element, or null if it can't be parsed.
  AXR.texToMathML = (tex, display) => {
    const T = globalThis.temml;
    tex = String(tex || "").trim();
    if (!T || !tex) return null;
    for (const src of [tex, mathjaxisms(tex)]) {
      try {
        const m = parseMath(T.renderToString(src, { displayMode: !!display, throwOnError: true, trust: false }));
        if (m && display) m.setAttribute("display", "block");
        return m;
      } catch {}
      if (mathjaxisms(tex) === tex) break;
    }
    return null;
  };
  // MathJax accepts a few things Temml doesn't, and publishers' TeX (Springer Nature) uses them:
  // column specs like {*{20}l} (= 20 × l) and \hfill inside arrays.
  const mathjaxisms = (t) => t
    .replace(/\*\{(\d{1,2})\}(\{[^{}]*\}|[^{}\s])/g, (m, n, s) => s.replace(/^\{|\}$/g, "").repeat(Math.min(+n, 40)))
    .replace(/\\hfill\b/g, "");

  // TeX the page left as text: MathJax that typesets lazily (on scroll) or not at all, e.g.
  // Nature's <span class="mathjax-tex">$$…$$</span>. Delimiters: $$…$$, \[…\], \(…\), and $…$
  // only inside elements marked as TeX (a lone $ in prose is usually money).
  const TEX_DELIM = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
  const TEX_DELIM_ALL = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$])\$([^$\n]+?)\$(?!\$)/g;
  const TEX_HOST = ".mathjax-tex, .tex, .tex-math, .math-tex, [class~='math'], .inline-formula, .disp-formula, .equation";
  function texToMath(c) {
    if (!globalThis.temml) return;
    const nodes = [];
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!/\$|\\[([]/.test(n.data)) continue;
      if (n.parentElement?.closest("math, script, style, code, pre, kbd, samp, textarea, [data-axr-mjx]")) continue;
      nodes.push(n);
    }
    for (const n of nodes) {
      const re = n.parentElement?.closest(TEX_HOST) ? TEX_DELIM_ALL : TEX_DELIM;
      re.lastIndex = 0;
      const s = n.data;
      const frag = document.createDocumentFragment();
      let last = 0, changed = false;
      for (let m; (m = re.exec(s));) {
        const display = m[1] != null || m[2] != null;
        const math = AXR.texToMathML(m[1] ?? m[2] ?? m[3] ?? m[4], display);
        if (!math) continue; // not valid TeX: leave the text as it is
        frag.append(s.slice(last, m.index), math);
        last = m.index + m[0].length;
        changed = true;
      }
      if (!changed) continue;
      frag.append(s.slice(last));
      n.replaceWith(frag);
    }
  }

  // A display equation with its number beside it ("(1)" in a sibling element) → one row, number on the right.
  const EQ_NO = /^\(\s*[A-Za-z]{0,3}\.?\s*\d+(?:\.\d+)*[a-z]?\s*\)$/;
  function numberEquations(c) {
    for (const m of $$('math[display="block"]', c)) {
      let box = m;
      while (box.parentElement && box.parentElement !== c && !/^(P|LI|TD|TH|FIGURE|SECTION)$/.test(box.parentElement.tagName) &&
        txt(box.parentElement) === txt(m)) box = box.parentElement;
      if (box.parentElement?.classList.contains("axr-eq")) continue;
      const no = [box.nextElementSibling, box.previousElementSibling].find((e) => e && !e.querySelector("math") && EQ_NO.test(txt(e)));
      if (!no) continue;
      const row = document.createElement("div");
      row.className = "axr-eq";
      box.before(row);
      const label = document.createElement("span");
      label.className = "axr-eqno";
      label.textContent = txt(no);
      if (no.id) label.id = no.id;
      no.remove();
      row.append(box, label);
    }
  }

  // ===================================================================== references
  // Publisher link boilerplate inside reference entries (compared after normalising punctuation).
  const REF_LINK = /^(google scholar|scholar|search google scholar( for this article)?|search in google scholar|pubmed( ncbi)?|ncbi|pubmed central|pmc( free article)?|pubmed abstract|crossref( full text)?|full text|free full text|cas|chemport|web of science|isi|scopus|view in scopus|medline|article|view article|view|abstract|pdf|doi|find this article online|ads|nasa ads|mathscinet|zbmath|link|links|openurl|europe pmc|view in article|reference link|go to (citation|reference)|return to (citation|reference|text|ref)( \d+)?( in (the )?(article|text))?|back to (top|text)|jump to( original)?|view at publisher|publisher site|open in new tab|cited by( \d+)?|catalog|worldcat|google books|inspire|article lookup|ref list|refworks|external link|view record( in scopus)?|open url|full article|publisher full text)$/;
  const isRefLink = (t) => {
    const n = t.toLowerCase().replace(/[®™]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    return !n || REF_LINK.test(n);
  };

  function refEntry(it, i, site) {
    const hrefs = $$("a[href]", it).map((a) => a.href);
    for (const d of $$("[data-doi]", it)) hrefs.push("https://doi.org/" + d.getAttribute("data-doi"));
    const c = cleanClone(it, site);
    // Structured (JATS) entries lean on CSS for spacing: "<surname>Allred</surname><given>K. G.</given>".
    const nameish = (x) => /(^|[\s_-])(name|string-name|contrib|author|person)s?$/i.test(x.getAttribute("class") || "");
    for (const e of $$("*", c)) {
      const prev = e.previousSibling;
      if (!prev || prev.nodeType !== 1 || !prev.textContent.trim() || !e.textContent.trim()) continue;
      e.before(nameish(prev) && nameish(e) ? ", " : " ");
    }
    for (const a of $$("a", c)) {
      const t = txt(a);
      if (isRefLink(t) || ((a.getAttribute("href") || "").startsWith("#") && t.length <= 3)) a.remove();
    }
    // Strip dangling separators left behind by removed links ("Article | PubMed | Google Scholar",
    // "[PubMed] [CrossRef]").
    for (const n of $$("span, div, p, li, ul", c)) if (/^[\s|,;•·/[\]()]*$/.test(n.textContent) && !n.querySelector(KEEP_EMPTY)) n.remove();
    c.normalize();
    const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const d = t.data.replace(/[[(]\s*[\])]/g, "").replace(/(\s*[|•·]\s*){2,}/g, " ").replace(/\s*[|•·]\s*$/, "");
      if (d !== t.data) t.data = d;
    }
    pruneEmpty(c);
    const labelEl = $(".label, .ref-label, .citation-label, .c-article-references__counter, .order, [class*='label' i]", c);
    let label = "";
    if (labelEl && /^[[(]?\w{1,6}[\]).]?$/.test(txt(labelEl))) { label = txt(labelEl).replace(/[[\]().]/g, ""); labelEl.remove(); }
    // A leading "[12]" / "12." in the text itself becomes the label.
    const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.data.trim()) continue;
      const lm = /^\s*(\[\d{1,4}\]|\d{1,4}\.)(\s+|$)/.exec(t.data);
      if (lm && !label) { label = lm[1].replace(/[[\].]/g, ""); t.data = t.data.slice(lm[0].length); }
      break;
    }
    pruneEmpty(c);
    const text = txt(c);
    const ids = AXR.extractIds(text, hrefs);
    const tEl = $(".article-title, .articleTitle, .ref-title, .citation-title, .nlm-article-title, .ref-article-title, [class*='article-title' i], [class*='articletitle' i], [itemprop='name']", c);
    const tt = txt(tEl);
    const title = tt.length >= 8 && tt.length < 300 && tt !== text ? tt.replace(/[.,]$/, "") : AXR.guessTitle(text);
    ids.title = title;
    return { i, el: c, text, ids, title, label };
  }

  // ===================================================================== assembly
  const FRONT = /(^|[\s_-])(authors?|author-list|contrib-group|contribs?|affiliations?|aff|byline|article-?info|article-?meta|front-?matter|kicker|history|pub-?date|publication-?date|citation|cite-?as|doi|article-header|article__header|title-?group|issue-?info|journal-?info|open-?access|license|copyright)([\s_-]|$)/i;

  // The reader hides the page (html.axr-journal); measuring needs it visible, so lift that while extracting.
  AXR.extractArticle = (doc = document, site = AXR.siteFor()) => {
    const html = doc.documentElement, on = html.classList.contains("axr-journal");
    if (on) html.classList.remove("axr-journal");
    try { return extract(doc, site); } finally { if (on) html.classList.add("axr-journal"); }
  };

  // Diagnostics for pages where citations don't link up: run copy(AXR.debugCites()) in the console.
  AXR.debugCites = (doc = document, site = AXR.siteFor()) => {
    const html = doc.documentElement, on = html.classList.contains("axr-journal");
    if (on) html.classList.remove("axr-journal");
    const cut = (s, n = 500) => (s || "").replace(/\s+/g, " ").slice(0, n);
    const desc = (el) => el ? el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "") : null;
    const chain = (el) => { const out = []; for (let e = el, k = 0; e && k < 6; e = e.parentElement, k++) out.push(desc(e)); return out.join(" < "); };
    try {
      const bodyEl = findBody(doc, site);
      const { items, section } = findRefs(doc, site);
      const ids = [];
      for (const it of items.slice(0, 3)) for (const e of [it, ...it.querySelectorAll("*")]) for (const at of e.attributes) {
        if (at.name === "id" || at.name === "name" || /id$/i.test(at.name)) ids.push(`${desc(e)} ${at.name}=${at.value}`);
      }
      const cands = $$("[data-modal-source-id], .xref-bibr, a.link-ref, a[href^='#'], [reveal-id], [rid], [data-rid], sup a, a sup", doc)
        .filter((a) => !items.some((it) => it.contains(a)))
        .sort((a, b) => !!bodyEl?.contains(b) - !!bodyEl?.contains(a)).slice(0, 6);
      const cites = cands.map((a) => {
        const toks = [...a.attributes].filter((at) => !["class", "style", "title"].includes(at.name)).flatMap((at) => at.value.trim().split(/\s+/));
        const hits = toks.map((t) => { let e = null; try { e = doc.getElementById(t) || $(`[content-id="${CSS.escape(t)}"]`, doc); } catch {} return e ? `${t} -> ${chain(e)} (inRefItem=${items.some((it) => it.contains(e))})` : null; }).filter(Boolean);
        return { html: cut(a.outerHTML, 400), inBody: !!bodyEl?.contains(a), chain: chain(a), hits };
      });
      return JSON.stringify({
        version: chrome?.runtime?.getManifest?.().version, matcher: "attr-v3", url: location.href, site: site?.id, readerOpen: on,
        body: bodyEl ? { el: chain(bodyEl), chars: paraText(bodyEl) } : null,
        refs: { n: items.length, section: chain(section), first: items.slice(0, 2).map((it) => ({ el: chain(it), wrapper: cut(it.parentElement?.outerHTML.split(">")[0] + ">", 300), prev: cut(it.previousElementSibling?.outerHTML, 200), html: cut(it.outerHTML, 600) })), idAttrs: ids.slice(0, 30) },
        cites,
        totals: { modalSource: $$("[data-modal-source-id]", doc).length, xrefBibr: $$(".xref-bibr", doc).length, revealId: $$("[reveal-id]", doc).length }
      }, null, 1);
    } finally { if (on) html.classList.add("axr-journal"); }
  };

  function extract(doc, site) {
    const meta = readMeta(doc);
    const bodyEl = findBody(doc, site);
    const absEl = findAbstract(doc, site);
    const { items, section: refsEl } = findRefs(doc, site);
    const marked = [];
    const mark = (el, k, v) => { if (el) { el.setAttribute(k, v); marked.push([el, k]); } };
    let body = null, abstract = null, refs = [], license = "", cites = 0;
    try {
      for (const r of new Set([bodyEl, absEl, refsEl].filter(Boolean))) markHidden(r);
      mark(absEl, "data-axr-role", "abs");
      mark(refsEl, "data-axr-role", "refs");
      cites = markCites(doc, items, [bodyEl, absEl], site);
      if (absEl) abstract = cleanClone(absEl, site);
      refs = items.map((it, i) => refEntry(it, i, site));
      if (bodyEl) {
        body = cleanClone(bodyEl, site);
        $$('[data-axr-role="abs"], [data-axr-role="refs"]', body).forEach((n) => n.remove());
        stripFront(body, meta);
        dropPromo(body);
      }
      license = findLicense(doc, meta);
    } finally {
      for (const [el, k] of marked) el.removeAttribute(k);
      for (const el of doc.querySelectorAll("[data-axr-x], [data-axr-ref], [data-axr-cite]")) {
        el.removeAttribute("data-axr-x"); el.removeAttribute("data-axr-ref"); el.removeAttribute("data-axr-cite");
      }
    }
    if (abstract) {
      const h = abstract.querySelector("h1, h2, h3, h4, h5, .title, [class*='title' i]");
      if (h && /^(abstract|summary)\s*:?$/i.test(txt(h))) h.remove();
      if (abstract.matches("[data-axr-role]")) abstract.removeAttribute("data-axr-role");
    } else if (meta.abstractText.length >= 120) {
      abstract = document.createElement("div");
      const p = document.createElement("p");
      p.textContent = meta.abstractText.replace(/^abstract[:.\s]*/i, "");
      abstract.append(p);
    }
    const bodyChars = body ? paraText(body) : 0;
    const full = bodyChars >= 1500;
    // The page's own <h1> keeps italics / sub- and superscripts, but only if it says just the title.
    const normLen = (t) => AXR.norm(t).length;
    const titleEl = $$("h1", doc).find((h) => visible(h) && AXR.titleScore(meta.title, txt(h)) >= 0.8 && AXR.titleScore(txt(h), meta.title) >= 0.8 &&
      Math.abs(normLen(h.textContent) - normLen(meta.title)) <= 3);
    return {
      meta: { ...meta, license: license || meta.license, titleHtml: titleEl ? inlineHtml(titleEl) : "" },
      abstract,
      body: full ? body : null,
      refs,
      full,
      site,
      stats: { bodyChars, refs: refs.length, cites }
    };
  }

  // Title / author / metadata blocks that precede the text duplicate our own header.
  function stripFront(body, meta) {
    const first = $$("p", body).find((p) => txt(p).length >= 200);
    const before = (n) => first && (n.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) && !n.contains(first);
    for (const h of $$("h1", body)) if (AXR.titleScore(meta.title, txt(h)) >= 0.7) h.remove();
    for (const n of $$("[class], [id]", body)) {
      if (body.contains(n) && before(n) && (FRONT.test(n.getAttribute("class") || "") || FRONT.test(n.id))) n.remove();
    }
    for (const h of $$("h1, h2, h3, h4, h5", body)) {
      const t = txt(h);
      if (/^(abstract|summary|graphical abstract)$/i.test(t) && before(h)) h.remove();
      else if (REF_HEAD.test(t) && txt(h.parentElement) === t) h.parentElement.remove();
      else if (REF_HEAD.test(t) && !h.nextElementSibling) h.remove();
    }
  }

  // Publisher promo / navigation sections that live inside the article container.
  const PROMO_HEAD = /^(explore related subjects|similar content being viewed by others|related (articles|content|subjects|research)|recommended( articles| for you)?|you (may|might) also like|(this article is )?cited by( \(\d+\))?|(article )?metrics|share this article|about this article|comments|download citation|more from this journal|associated content|other articles of interest|further reading from|trending|most read|sign up for alerts|subscribe)$/i;
  function dropPromo(body) {
    for (const h of $$("h1, h2, h3, h4, h5", body)) {
      if (!body.contains(h) || !PROMO_HEAD.test(txt(h))) continue;
      const box = h.closest("section, aside, div");
      if (box && box !== body && txt(box).length < txt(h).length + 1500 && box.querySelectorAll("h1, h2, h3").length <= 2) box.remove();
      else h.remove();
    }
  }

  function findLicense(doc, meta) {
    const el = $$("[class*='license' i], [class*='licence' i], [class*='copyright' i], [id*='copyright' i], [class*='rights' i]", doc)
      .find((e) => { const n = txt(e).length; return n > 8 && n < 600 && visible(e) && /©|copyright|licen[cs]e|creative commons|cc[ -]by|rights reserved|open access/i.test(txt(e)); });
    return el ? txt(el) : meta.license;
  }

  // A heading's text with inline formatting (italic species names, sub/superscripts, math).
  function inlineHtml(el) {
    const c = el.cloneNode(true);
    fixMath(c);
    const ALLOWED = /^(I|EM|B|STRONG|SUB|SUP|SPAN|SMALL|U)$/;
    for (const n of [...c.querySelectorAll("*")].reverse()) {
      if (n.namespaceURI === MATHML) continue;
      if (/^(SCRIPT|STYLE|BUTTON|svg|IMG)$/.test(n.tagName)) { n.remove(); continue; }
      if (!ALLOWED.test(n.tagName)) { n.replaceWith(...n.childNodes); continue; }
      for (const { name } of [...n.attributes]) n.removeAttribute(name);
    }
    const out = document.createElement("div");
    out.append(...c.childNodes);
    return out.innerHTML.replace(/\s+/g, " ").trim();
  }
})();
