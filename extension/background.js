// Service worker: PDF redirect rules + metadata lookups (with caching and rate limiting).
importScripts("common/settings.js", "common/refs.js");

// ======================= PDF → reader redirect =======================
const REDIRECT_RULE = 1;
const PDF_REGEX = "^https?://(?:www\\.)?arxiv\\.org/pdf/([^?#]+)";

async function syncPdfRule() {
  const s = await AXR.loadSettings();
  const add = [];
  if (s.pdfViewer) {
    add.push({
      id: REDIRECT_RULE,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { regexSubstitution: `chrome-extension://${chrome.runtime.id}/viewer/viewer.html?file=https://arxiv.org/pdf/\\1` }
      },
      condition: { regexFilter: PDF_REGEX + ".*$", resourceTypes: ["main_frame"] }
    });
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [REDIRECT_RULE], addRules: add });
}

chrome.runtime.onInstalled.addListener(() => { syncPdfRule(); pruneCache(); syncAnySite(); });
chrome.runtime.onStartup.addListener(() => { syncPdfRule(); pruneCache(); syncAnySite(); });
chrome.storage.onChanged.addListener((ch, area) => { if (area === "sync" && ch.axrSettings) syncPdfRule(); });

// "Open in the browser's own viewer": let one navigation of this tab through.
let bypassId = 100;
async function openRawPdf(tabId, url) {
  const id = ++bypassId;
  await chrome.declarativeNetRequest.updateSessionRules({
    addRules: [{
      id, priority: 2, action: { type: "allow" },
      condition: { regexFilter: PDF_REGEX, resourceTypes: ["main_frame"], tabIds: [tabId] }
    }]
  });
  await chrome.tabs.update(tabId, { url });
  setTimeout(() => chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [id] }), 8000);
}

// ======================= journal reader on other sites =======================
// Scripts of the journal reader, in load order (same list as the manifest's content script).
const JOURNAL_JS = ["common/settings.js", "common/refs.js", "common/ui.js", "common/sites.js", "lib/temml/temml.min.js", "common/article.js", "common/reader.js", "content/journal.js"];
const ANY_SITE = ["https://*/*", "http://*/*"];
const ARXIV_PAGES = ["https://arxiv.org/*", "https://www.arxiv.org/*", "https://ar5iv.labs.arxiv.org/*", "https://ar5iv.org/*", "https://export.arxiv.org/*"];

// With the optional "all websites" permission, run the article detector everywhere.
async function syncAnySite() {
  const granted = await chrome.permissions.contains({ origins: ANY_SITE }).catch(() => false);
  const have = await chrome.scripting.getRegisteredContentScripts({ ids: ["axr-any"] }).catch(() => []);
  if (granted && !have.length) {
    await chrome.scripting.registerContentScripts([{
      id: "axr-any", matches: ANY_SITE, excludeMatches: ARXIV_PAGES, js: JOURNAL_JS, runAt: "document_idle", persistAcrossSessions: true
    }]).catch((e) => console.warn("[PaperFolio]", e));
  } else if (!granted && have.length) {
    await chrome.scripting.unregisterContentScripts({ ids: ["axr-any"] }).catch(() => {});
  }
}
chrome.permissions.onAdded.addListener(syncAnySite);
chrome.permissions.onRemoved.addListener(syncAnySite);

// Toolbar popup button / keyboard shortcut: toggle the reader in a tab, injecting it if needed
// (activeTab grants access to the current page for this).
async function toggleReader(tabId) {
  const run = (o) => chrome.scripting.executeScript({ target: { tabId }, ...o });
  const [{ result } = {}] = await run({
    func: () => {
      const A = globalThis.AXR;
      if (A?.journal) { A.journal.toggle(); return "ok"; }
      if (A?.isTempOff && /(^|\.)(arxiv\.org|ar5iv\.org)$/.test(location.hostname)) {
        if (A.isTempOff()) { try { sessionStorage.removeItem("axr-off"); } catch {} location.reload(); } else A.showOriginal();
        return "ok";
      }
      return "missing";
    }
  });
  if (result !== "missing") return true;
  await run({ files: JOURNAL_JS });
  await run({ func: () => globalThis.AXR?.journal?.open({ manual: true }) });
  return true;
}
chrome.commands?.onCommand.addListener((cmd, tab) => {
  if (cmd === "toggle-reader" && tab?.id != null) toggleReader(tab.id).catch(() => {});
});

// Open a journal PDF in the built-in viewer, in the same tab.
function openViewer(tabId, { url, doi, title, back }) {
  const q = new URLSearchParams({ file: url });
  if (doi) q.set("doi", doi);
  if (title) q.set("title", title);
  if (back) q.set("back", back);
  return chrome.tabs.update(tabId, { url: chrome.runtime.getURL("viewer/viewer.html") + "?" + q });
}

// ======================= cache =======================
const DAY = 864e5;
const mem = new Map();
async function cached(key, ttl, fn) {
  if (mem.has(key)) return mem.get(key);
  const k = "c:" + key;
  const got = (await chrome.storage.local.get(k))[k];
  if (got && Date.now() - got.t < (got.v == null ? DAY : ttl)) {
    mem.set(key, got.v);
    return got.v;
  }
  const p = fn();
  mem.set(key, p);
  try {
    const v = await p;
    mem.set(key, v);
    chrome.storage.local.set({ [k]: { t: Date.now(), v } });
    return v;
  } catch (e) {
    mem.delete(key);
    throw e;
  }
}
async function pruneCache() {
  const all = await chrome.storage.local.get(null);
  const old = Object.keys(all).filter((k) => k.startsWith("c:") && Date.now() - (all[k]?.t || 0) > 30 * DAY);
  if (old.length) await chrome.storage.local.remove(old);
}

// ======================= HTTP helpers =======================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let s2Chain = Promise.resolve();
let s2Last = 0;

let s2CoolUntil = 0;

// One Semantic Scholar request, serialised and spaced. Never sleeps on 429 while
// holding the queue: it sets a cooldown instead, so other lookups can fall back.
function s2Once(path) {
  const run = async () => {
    if (Date.now() < s2CoolUntil) return { status: 429 };
    const { s2ApiKey } = await AXR.loadSettings();
    const gap = s2ApiKey ? 250 : 1100;
    const wait = s2Last + gap - Date.now();
    if (wait > 0) await sleep(wait);
    s2Last = Date.now();
    const res = await fetch("https://api.semanticscholar.org/graph/v1/" + path, {
      headers: s2ApiKey ? { "x-api-key": s2ApiKey } : {}
    });
    if (res.status === 429) { s2CoolUntil = Date.now() + 2500; return { status: 429 }; }
    if (!res.ok) return { status: res.status };
    return { status: 200, json: await res.json() };
  };
  const p = s2Chain.then(run, run);
  s2Chain = p.catch(() => {});
  return p;
}

// Interactive lookups use retries = 0 so they fall back to other sources at once.
async function s2(path, { retries = 0 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const r = await s2Once(path);
    if (r.status === 200) return r.json;
    if (r.status === 404) return null;
    if (r.status !== 429) throw new Error("S2 " + r.status);
    if (attempt < retries) await sleep(Math.max(0, s2CoolUntil - Date.now()) + 1500 * 2 ** attempt);
  }
  throw new Error("Semantic Scholar is rate-limiting requests");
}

const S2_FIELDS = "title,authors,year,venue,journal,externalIds,openAccessPdf,url,citationCount,abstract,publicationDate";

function fromS2(p) {
  if (!p || !p.title) return null;
  const pdf = p.openAccessPdf?.url || null;
  return {
    title: p.title,
    authors: (p.authors || []).map((a) => a.name).filter(Boolean),
    year: p.year || null,
    venue: p.venue || p.journal?.name || "",
    abstract: p.abstract || "",
    citationCount: p.citationCount ?? null,
    arxivId: p.externalIds?.ArXiv || null,
    doi: p.externalIds?.DOI || null,
    pmid: p.externalIds?.PubMed || null,
    pdfUrl: pdf,
    s2Url: p.url || (p.paperId ? `https://www.semanticscholar.org/paper/${p.paperId}` : null),
    source: "Semantic Scholar"
  };
}

function fromOpenAlex(w) {
  if (!w || !w.title) return null;
  let abstract = "";
  if (w.abstract_inverted_index) {
    const pos = [];
    for (const [word, idx] of Object.entries(w.abstract_inverted_index)) for (const i of idx) pos[i] = word;
    abstract = pos.filter(Boolean).join(" ");
  }
  let arxivId = null;
  for (const loc of w.locations || []) {
    const a = AXR.arxivIdFromUrl(loc.landing_page_url || loc.pdf_url || "");
    if (a) { arxivId = a; break; }
  }
  const doi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, "") : null;
  return {
    title: w.title,
    authors: (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean),
    year: w.publication_year || null,
    venue: w.primary_location?.source?.display_name || "",
    abstract,
    citationCount: w.cited_by_count ?? null,
    arxivId,
    doi: doi && !/^10\.48550\//i.test(doi) ? doi : null,
    pdfUrl: w.best_oa_location?.pdf_url || null,
    s2Url: null,
    source: "OpenAlex"
  };
}

const OA_SELECT = "id,title,doi,publication_year,authorships,primary_location,best_oa_location,locations,cited_by_count,abstract_inverted_index";

async function openAlexTitle(title, text) {
  const q = AXR.norm(title).slice(0, 250);
  if (!q) return null;
  const res = await fetch(`https://api.openalex.org/works?filter=title.search:${encodeURIComponent(q)}&per-page=5&select=${OA_SELECT}`);
  if (!res.ok) { if (res.status === 404) return null; throw new Error("OpenAlex " + res.status); }
  const { results } = await res.json();
  let best = null, bestS = 0;
  for (const w of results || []) {
    const s = Math.max(AXR.titleScore(w.title, text || title), AXR.titleScore(title, w.title));
    if (s > bestS) { bestS = s; best = w; }
  }
  return bestS >= 0.7 ? fromOpenAlex(best) : null;
}

async function arxivApi(id) {
  const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}&max_results=1`);
  if (!res.ok) { if (res.status === 404) return null; throw new Error("arXiv API " + res.status); }
  const xml = await res.text();
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1];
  if (!entry) return null;
  const tag = (t) => /<(\w+:)?TAG[^>]*>([\s\S]*?)<\/(\w+:)?TAG>/.source.replaceAll("TAG", t);
  const get = (t) => new RegExp(tag(t)).exec(entry)?.[2]?.replace(/\s+/g, " ").trim() || "";
  const title = get("title");
  if (!title || /^Error$/i.test(title)) return null;
  const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return {
    title: decode(title),
    authors: [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => decode(m[1].trim())),
    year: Number(get("published").slice(0, 4)) || null,
    venue: decode(get("journal_ref")) || "arXiv",
    abstract: decode(get("summary")),
    citationCount: null,
    arxivId: AXR.stripVersion(id),
    doi: get("doi") || null,
    pdfUrl: `https://arxiv.org/pdf/${id}`,
    s2Url: null,
    source: "arXiv"
  };
}

async function crossref(doi) {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (!res.ok) { if (res.status === 404) return null; throw new Error("Crossref " + res.status); }
  const m = (await res.json()).message;
  if (!m?.title?.[0]) return null;
  return {
    title: m.title[0],
    authors: (m.author || []).map((a) => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean),
    year: m.issued?.["date-parts"]?.[0]?.[0] || null,
    venue: m["container-title"]?.[0] || m.publisher || "",
    abstract: (m.abstract || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    citationCount: m["is-referenced-by-count"] ?? null,
    arxivId: null,
    doi,
    pdfUrl: (m.link || []).find((l) => /pdf/i.test(l["content-type"] || ""))?.URL || null,
    s2Url: null,
    source: "Crossref"
  };
}

// A paper's reference list from Crossref (open for most publishers). Entries carry a DOI and
// sometimes a title; they are "partial": the card resolves the DOI for the full record.
async function crossrefRefs(doi) {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (!res.ok) { if (res.status === 404) return null; throw new Error("Crossref " + res.status); }
  const refs = (await res.json()).message?.reference || [];
  const out = refs.map((r) => ({
    title: r["article-title"] || r["volume-title"] || "",
    text: r.unstructured || "",
    authors: r.author ? [r.author] : [],
    year: Number(r.year) || null,
    venue: r["journal-title"] || "",
    doi: r.DOI || null,
    partial: true,
    source: "Crossref"
  })).filter((m) => m.doi || m.title);
  return out.length ? out : null;
}

async function crossrefBibtex(doi) {
  return cached("bibdoi:" + doi.toLowerCase(), 30 * DAY, async () => {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}/transform/application/x-bibtex`);
    if (!res.ok) return null;
    const t = (await res.text()).trim();
    return t.startsWith("@") ? t : null;
  });
}

// First non-null result wins. If nothing was found *and* a source errored (e.g. rate
// limit), throw so the miss isn't cached as "not found".
const tryAll = async (...fns) => {
  let err = null;
  for (const f of fns) {
    try { const v = await f(); if (v) return v; } catch (e) { err = e; }
  }
  if (err) throw err;
  return null;
};

// ======================= operations =======================
async function paperRefs({ arxivId, doi }) {
  if (!arxivId && doi) {
    const key = doi.toLowerCase();
    return cached("refsdoi:" + key, 14 * DAY, () => tryAll(
      async () => {
        const out = [];
        const j = await s2(`paper/DOI:${encodeURIComponent(doi)}/references?fields=${S2_FIELDS}&limit=1000`, { retries: 2 });
        for (const r of j?.data || []) { const m = fromS2(r.citedPaper); if (m) out.push(m); }
        return out.length ? out : null;
      },
      () => crossrefRefs(doi)
    ).then((v) => v || []));
  }
  const id = AXR.stripVersion(arxivId);
  return cached("refs:" + id, 14 * DAY, async () => {
    const out = [];
    let offset = 0;
    for (let page = 0; page < 3; page++) {
      const j = await s2(`paper/arXiv:${encodeURIComponent(id)}/references?fields=${S2_FIELDS}&limit=1000&offset=${offset}`, { retries: 4 });
      if (!j) break;
      for (const r of j.data || []) { const m = fromS2(r.citedPaper); if (m) out.push(m); }
      if (j.next == null) break;
      offset = j.next;
    }
    return out;
  });
}

async function resolveRef({ arxivId, doi, pmid, title, text }) {
  let v = null;
  let err = null;
  const step = async (fn) => { try { return await fn(); } catch (e) { err = e; return null; } };
  if (arxivId) {
    const id = AXR.stripVersion(arxivId);
    v = await step(() => cached("ax:" + id, 30 * DAY, () =>
      tryAll(async () => fromS2(await s2(`paper/arXiv:${encodeURIComponent(id)}?fields=${S2_FIELDS}`)), () => arxivApi(id))));
  }
  if (!v && doi) {
    v = await step(() => cached("doi:" + doi.toLowerCase(), 30 * DAY, () =>
      tryAll(async () => fromS2(await s2(`paper/DOI:${encodeURIComponent(doi)}?fields=${S2_FIELDS}`)), () => crossref(doi))));
  }
  if (!v && pmid) {
    v = await step(() => cached("pm:" + pmid, 30 * DAY, async () => fromS2(await s2(`paper/PMID:${encodeURIComponent(pmid)}?fields=${S2_FIELDS}`))));
  }
  if (!v && title && title.length > 8) {
    v = await step(() => cached("t:" + AXR.norm(title).slice(0, 200), 30 * DAY, () =>
      tryAll(
        async () => {
          const j = await s2(`paper/search/match?query=${encodeURIComponent(title.slice(0, 300))}&fields=${S2_FIELDS}`);
          const p = j?.data?.[0];
          if (!p) return null;
          const s = Math.max(AXR.titleScore(p.title, text || title), AXR.titleScore(title, p.title));
          return s >= 0.7 ? fromS2(p) : null;
        },
        () => openAlexTitle(title, text)
      )));
  }
  if (!v && err) throw err;
  return v;
}

async function arxivBibtex(arxivId) {
  const id = AXR.stripVersion(arxivId);
  return cached("bib:" + id, 30 * DAY, async () => {
    const res = await fetch(`https://arxiv.org/bibtex/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const t = (await res.text()).trim();
    return t.startsWith("@") ? t : null;
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const reply = (p) => p.then((v) => sendResponse({ ok: true, value: v }), (e) => sendResponse({ ok: false, error: String(e?.message || e) }));
  switch (msg?.type) {
    case "paperRefs": reply(paperRefs(msg)); return true;
    case "resolve": reply(resolveRef(msg)); return true;
    case "bibtex": reply(msg.arxivId ? arxivBibtex(msg.arxivId) : msg.doi ? crossrefBibtex(msg.doi) : Promise.resolve(null)); return true;
    case "openViewer": reply(openViewer(sender.tab?.id ?? msg.tabId, msg)); return true;
    case "toggleReader": reply(toggleReader(msg.tabId)); return true;
    case "openRawPdf": reply(openRawPdf(sender.tab?.id ?? msg.tabId, msg.url)); return true;
  }
  return false;
});
