// Reference helpers shared by the HTML-paper script, abstract page and PDF viewer.
(() => {
  const AXR = (globalThis.AXR ||= {});

  // ---------- messaging to the background worker ----------
  AXR.ask = (msg) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(res || { ok: false });
        });
      } catch (e) {
        resolve({ ok: false, error: String(e) });
      }
    });

  // Waits briefly for the paper's full reference list (fast, one request), otherwise
  // resolves this single entry. Resolves to a meta object or null.
  AXR.withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), ms))]);
  AXR.lookupRef = async ({ text, ids = {}, title, refsList, wait = 1500 }) => {
    const list = refsList ? await AXR.withTimeout(refsList().catch(() => null), wait) : null;
    const m = list && AXR.matchInList(text, list, ids);
    if (m && !m.partial) return m;
    // A partial entry (Crossref reference list) only tells us the DOI: resolve that.
    if (m?.doi && !ids.doi) ids = { ...ids, doi: m.doi };
    const r = await AXR.ask({ type: "resolve", arxivId: ids.arxivId, doi: ids.doi, pmid: ids.pmid, title, text });
    if (!r.ok) throw new Error(r.error);
    if (r.value) return r.value;
    // The list may have arrived meanwhile.
    const late = refsList ? await AXR.withTimeout(refsList().catch(() => null), 50) : null;
    return (late && AXR.matchInList(text, late, ids)) || null;
  };

  // ---------- text normalisation ----------
  AXR.norm = (s) =>
    (s || "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[‐-―-]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const bigrams = (tokens) => {
    const out = new Set();
    for (let i = 0; i < tokens.length - 1; i++) out.add(tokens[i] + " " + tokens[i + 1]);
    return out;
  };

  // How much of `title` is contained in `text` (0..1).
  AXR.titleScore = (title, text) => {
    const tt = AXR.norm(title).split(" ").filter(Boolean);
    if (!tt.length) return 0;
    const nt = AXR.norm(text);
    if (tt.length < 3) {
      const t = tt.join(" ");
      return t.length >= 4 && (" " + nt + " ").includes(" " + t + " ") ? 0.9 : 0;
    }
    const tb = bigrams(tt);
    const xb = bigrams(nt.split(" "));
    let hit = 0;
    for (const b of tb) if (xb.has(b)) hit++;
    return hit / tb.size;
  };

  // Best match of a bibliography string within a list of normalized paper metas.
  AXR.matchInList = (text, list, ids = {}) => {
    if (!list || !list.length) return null;
    let best = null;
    let bestScore = 0;
    for (const m of list) {
      if (!m || !(m.title || m.doi)) continue;
      let score = 0;
      if (ids.arxivId && m.arxivId && stripVersion(ids.arxivId) === stripVersion(m.arxivId)) score = 1.1;
      else if (ids.doi && m.doi && ids.doi.toLowerCase() === m.doi.toLowerCase()) score = 1.1;
      else if (ids.pmid && m.pmid && String(ids.pmid) === String(m.pmid)) score = 1.1;
      else if (m.title) score = AXR.titleScore(m.title, text);
      else if (m.text) score = AXR.titleScore(m.text, text) * 0.95;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return bestScore >= 0.72 ? best : null;
  };

  const stripVersion = (id) => (id || "").replace(/v\d+$/, "");
  AXR.stripVersion = stripVersion;

  // ---------- identifier extraction ----------
  const NEW_ID = /(\d{4}\.\d{4,5})(v\d+)?/;
  const OLD_ID = /([a-z][a-z.-]+\/\d{7})(v\d+)?/i;

  AXR.arxivIdFromUrl = (url) => {
    const m = /arxiv\.org\/(?:abs|pdf|html)\/([^?#]+)/i.exec(url || "");
    if (!m) return null;
    const p = decodeURIComponent(m[1]).replace(/\.pdf$/i, "").replace(/\/$/, "");
    const n = new RegExp("^" + NEW_ID.source).exec(p) || new RegExp("^" + OLD_ID.source, "i").exec(p);
    return n ? n[1] + (n[2] || "") : null;
  };

  // Links that only point to search / index services: not worth showing as the paper's URL.
  const INDEX_HOST = /(^|\.)(scholar\.google\.[a-z.]+|ncbi\.nlm\.nih\.gov|europepmc\.org|crossref\.org|webofscience\.com|webofknowledge\.com|scopus\.com|cas\.org|ads(abs)?\.harvard\.edu|ams\.org|zbmath\.org|semanticscholar\.org|worldcat\.org|openurl\.[a-z.]+|chemport\.cas\.org|doi\.org)$/i;
  AXR.extractIds = (text, hrefs = []) => {
    const ids = { arxivId: null, doi: null, pmid: null, urls: [] };
    for (const h of hrefs) {
      if (!h || h.startsWith("#") || /^javascript:/i.test(h)) continue;
      const a = AXR.arxivIdFromUrl(h);
      if (a && !ids.arxivId) ids.arxivId = a;
      const d = /doi\.org\/(10\.[^?#\s]+)/i.exec(h) || /[?&](?:doi|rft_id=info:doi\/|rft\.doi)=?(10\.[^&#\s]+)/i.exec(h);
      if (d && !ids.doi) { try { ids.doi = decodeURIComponent(d[1]); } catch { ids.doi = d[1]; } }
      const pm = /(?:pubmed\.ncbi\.nlm\.nih\.gov\/|ncbi\.nlm\.nih\.gov\/pubmed\/|[?&](?:list_uids|pmid|access_num)=)(\d{4,9})\b/i.exec(h);
      if (pm && !ids.pmid) ids.pmid = pm[1];
      let host = "";
      try { host = new URL(h).hostname; } catch {}
      if (/^https?:/i.test(h) && !INDEX_HOST.test(host) && !ids.urls.includes(h)) ids.urls.push(h);
    }
    const t = text || "";
    if (!ids.arxivId) {
      const m =
        /arxiv(?:\.org\/(?:abs|pdf)\/|\s*(?:preprint)?\s*(?:abs\/)?:?\s*)(\d{4}\.\d{4,5}(?:v\d+)?)/i.exec(t) ||
        /arxiv[:\s]+([a-z][a-z.-]+\/\d{7}(?:v\d+)?)/i.exec(t) ||
        /\b(?:CoRR|arXiv)\b[^.]{0,30}?\babs\/(\d{4}\.\d{4,5})/i.exec(t);
      if (m) ids.arxivId = m[1];
    }
    if (!ids.doi) {
      const d = /\b(10\.\d{4,9}\/[^\s"<>,;]+)/.exec(t);
      if (d) ids.doi = d[1].replace(/[.)\]]+$/, "");
    }
    // An arXiv DOI is just an arXiv id.
    if (ids.doi && !ids.arxivId) {
      const ad = /^10\.48550\/arxiv\.(.+)$/i.exec(ids.doi);
      if (ad) ids.arxivId = ad[1];
    }
    if (!ids.pmid) {
      const pm = /\bPMID:?\s*(\d{4,9})\b/i.exec(t);
      if (pm) ids.pmid = pm[1];
    }
    if (ids.doi) ids.doi = ids.doi.replace(/[.,;)\]]+$/, "");
    if (!ids.urls.length) {
      for (const m of t.matchAll(/https?:\/\/[^\s<>"]+/g)) ids.urls.push(m[0].replace(/[.,;)\]]+$/, ""));
    }
    return ids;
  };

  // ---------- title guessing from a free-form reference string ----------
  AXR.guessTitle = (text, blocks) => {
    const clean = (s) => (s || "").replace(/\s+/g, " ").trim().replace(/[.,]$/, "");
    if (blocks && blocks.length >= 2) {
      const b = clean(blocks[1]);
      if (b.split(" ").length >= 2 && !/^(in|proceedings|arxiv|journal)\b/i.test(b)) return b;
    }
    let t = (text || "").replace(/\s+/g, " ").trim();
    t = t.replace(/^\s*[\[(]?\d+[\])]\s*/, ""); // leading [12]
    const quoted = /[“"]([^”"]{12,})[”"]/.exec(t);
    if (quoted) return clean(quoted[1]);
    // Author lists end at the first ". " that follows a name-ish token, or after a year in parens.
    const yearSplit = /\(\s*(?:19|20)\d{2}[a-z]?\s*\)\.?\s+(.+)/.exec(t);
    if (yearSplit) t = yearSplit[1];
    else {
      const parts = t.split(/(?<=[a-zà-ɏ]{2}|\bal)\.\s+/);
      if (parts.length > 1) t = parts.slice(1).join(". ");
    }
    const first = t.split(/\.\s+|\?\s+|\s+In\s+|,\s+(?:19|20)\d{2}\b/)[0];
    return clean(first).slice(0, 300);
  };

  // ---------- links + bibtex ----------
  AXR.linksFor = (meta, ids = {}) => {
    const arxivId = meta?.arxivId || ids.arxivId || null;
    const doi = meta?.doi && !/^10\.48550\//i.test(meta.doi) ? meta.doi : ids.doi && !/^10\.48550\//i.test(ids.doi) ? ids.doi : null;
    const title = meta?.title || ids.title || "";
    const L = [];
    if (arxivId) {
      L.push({ key: "abs", label: "arXiv", href: `https://arxiv.org/abs/${arxivId}`, primary: true });
      L.push({ key: "pdf", label: "PDF", href: `https://arxiv.org/pdf/${arxivId}` });
      L.push({ key: "html", label: "HTML", href: `https://arxiv.org/html/${arxivId}` });
    } else if (meta?.pdfUrl) {
      L.push({ key: "pdf", label: "PDF", href: meta.pdfUrl, primary: true });
    }
    if (doi) L.push({ key: "doi", label: "DOI", href: `https://doi.org/${doi}`, primary: !arxivId && !meta?.pdfUrl });
    const pmid = meta?.pmid || ids.pmid;
    if (pmid) L.push({ key: "pubmed", label: "PubMed", href: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` });
    if (meta?.s2Url) L.push({ key: "s2", label: "Semantic Scholar", href: meta.s2Url });
    if (!arxivId && !doi && !meta?.pdfUrl) {
      for (const u of (ids.urls || []).slice(0, 2)) {
        let host = u;
        try { host = new URL(u).hostname.replace(/^www\./, ""); } catch {}
        L.push({ key: "url", label: host, href: u });
      }
    }
    if (title) L.push({ key: "scholar", label: "Scholar", href: `https://scholar.google.com/scholar?q=${encodeURIComponent(title)}` });
    return L;
  };

  AXR.bibtexFromMeta = (m) => {
    if (!m || !m.title) return "";
    const first = (m.authors?.[0] || "anon").split(/\s+/).pop().toLowerCase().replace(/[^a-z]/g, "");
    const word = AXR.norm(m.title).split(" ").find((w) => w.length > 3) || "paper";
    const key = `${first}${m.year || ""}${word}`;
    const esc = (s) => String(s).replace(/([{}])/g, "\\$1");
    const f = [];
    f.push(`  title = {{${esc(m.title)}}}`);
    if (m.authors?.length) f.push(`  author = {${m.authors.map(esc).join(" and ")}}`);
    if (m.year) f.push(`  year = {${m.year}}`);
    const isArxivOnly = m.arxivId && (!m.venue || /arxiv/i.test(m.venue));
    if (isArxivOnly) {
      f.push(`  eprint = {${stripVersion(m.arxivId)}}`, `  archivePrefix = {arXiv}`);
    } else if (m.venue) {
      f.push(`  journal = {${esc(m.venue)}}`);
    }
    if (m.doi) f.push(`  doi = {${m.doi}}`);
    if (m.arxivId) f.push(`  url = {https://arxiv.org/abs/${stripVersion(m.arxivId)}}`);
    return `@${isArxivOnly ? "misc" : "article"}{${key},\n${f.join(",\n")}\n}`;
  };

  AXR.authorLine = (authors, max = 3) => {
    if (!authors?.length) return "";
    return authors.length > max ? authors.slice(0, max).join(", ") + " et al." : authors.join(", ");
  };
})();
