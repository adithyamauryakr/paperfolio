// PaperFolio – PDF viewer built on PDF.js.
import * as pdfjsLib from "../lib/pdfjs/pdf.min.mjs";

globalThis.pdfjsLib = pdfjsLib; // pdf_viewer.mjs reads the API from here
const { EventBus, PDFLinkService, PDFViewer, PDFFindController, LinkTarget, SpreadMode } = await import("../lib/pdfjs/pdf_viewer.mjs");

const asset = (p) => new URL(`../lib/pdfjs/${p}`, import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = asset("pdf.worker.min.mjs");

const params = new URLSearchParams(location.search);
const fileUrl = params.get("file") || "";
const arxivId = AXR.arxivIdFromUrl(fileUrl);
const baseId = arxivId ? AXR.stripVersion(arxivId) : null;
// Journal PDFs (opened from the journal reader) carry the article's DOI, title and page.
const doi = !arxivId ? params.get("doi") || null : null;
const givenTitle = params.get("title") || "";
let backUrl = null;
try { const b = new URL(params.get("back") || ""); if (/^https?:$/.test(b.protocol)) backUrl = b.href; } catch {}
const paperKey = baseId || (doi ? doi.toLowerCase() : null);
const $ = (s) => document.querySelector(s);

let settings = await AXR.loadSettings();
AXR.applySettings(settings);
AXR.watchSystemTheme(() => settings);

// ---------------- toolbar ----------------
const I = AXR.icons;
const ZOOMS = [["auto", "Automatic"], ["page-width", "Page width"], ["page-fit", "Whole page"], ["0.75", "75%"], ["1", "100%"], ["1.25", "125%"], ["1.5", "150%"], ["2", "200%"], ["3", "300%"]];
let host = "";
try { host = new URL(backUrl || fileUrl).hostname.replace(/^www\./, ""); } catch {}
const bar = AXR.createTopbar({
  title: arxivId ? `arXiv:${arxivId}` : givenTitle || "PDF",
  ...(arxivId ? {} : { brand: { mark: "Pf", label: "PaperFolio", href: backUrl || fileUrl, title: backUrl ? "Back to the article" : "PDF" } }),
  left: [{ id: "sidebar", icon: I.sidebar, title: "Outline" }],
  middle: `
    <div class="pager">
      <button class="icon-btn" type="button" data-id="prev" title="Previous page">${I.up}</button>
      <button class="icon-btn" type="button" data-id="next" title="Next page">${I.down}</button>
      <input data-id="page" value="1" inputmode="numeric" aria-label="Page number">
      <span class="of" data-id="count">of –</span>
    </div>
    <div class="zoom">
      <button class="icon-btn" type="button" data-id="zoomOut" title="Zoom out (Ctrl −)">${I.zoomOut}</button>
      <select data-id="scale" aria-label="Zoom">${ZOOMS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}<option value="custom" hidden></option></select>
      <button class="icon-btn" type="button" data-id="zoomIn" title="Zoom in (Ctrl +)">${I.zoomIn}</button>
    </div>`,
  actions: [
    { id: "find", icon: I.search, title: "Find (Ctrl+F)" },
    { id: "layout", icon: settings.columns === 2 ? I.spread : I.single, title: "Single page / two pages side by side" },
    ...(arxivId ? [
      { icon: I.back, label: "Abstract", href: `https://arxiv.org/abs/${arxivId}` },
      { icon: I.html, label: "HTML", href: `https://arxiv.org/html/${arxivId}` }
    ] : []),
    ...(!arxivId && backUrl ? [{ icon: I.back, label: "Article", href: backUrl, title: host ? `Back to the article on ${host}` : "Back to the article" }] : []),
    { id: "download", icon: I.download, title: "Download PDF" },
    { id: "native", icon: I.ext, title: "Open in the browser’s own PDF viewer" }
  ]
});
bar.bar.classList.add("viewer");
bar.showTitle(true);
const B = bar.byId;

// ---------------- PDF.js viewer ----------------
const container = $("#viewerContainer");
const eventBus = new EventBus();
const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK });
const findController = new PDFFindController({ eventBus, linkService });
const pdfViewer = new PDFViewer({
  container,
  viewer: $("#viewer"),
  eventBus,
  linkService,
  findController,
  removePageBorders: false,
  annotationMode: pdfjsLib.AnnotationMode.ENABLE,
  imageResourcesPath: asset("images/")
});
linkService.setViewer(pdfViewer);

const loading = $("#loading");
const loadSub = $("#loadSub");
loadSub.textContent = arxivId ? `arXiv:${arxivId}` : givenTitle || fileUrl;

if (!fileUrl) fail("No PDF address was given.");

let pdfDocument = null;
try {
  const task = pdfjsLib.getDocument({
    url: fileUrl,
    cMapUrl: asset("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("standard_fonts/"),
    wasmUrl: asset("wasm/"),
    iccUrl: asset("iccs/"),
    isEvalSupported: false,
    // Journal PDFs may need the reader's institutional / session cookies.
    withCredentials: !arxivId,
    enableXfa: false
  });
  task.onProgress = ({ loaded, total }) => {
    if (total) $("#loadBar").style.width = Math.max(8, Math.round((loaded / total) * 100)) + "%";
  };
  pdfDocument = await task.promise;
} catch (e) {
  console.error(e);
  fail(`Couldn’t open this PDF (${AXR.esc(e?.message || e)}).`);
}

function fail(msg) {
  loading.classList.add("error");
  loading.querySelector(".load-title").textContent = "Something went wrong";
  loadSub.innerHTML = `${msg}<br><br><a href="#" id="openNative">Open it in the browser’s PDF viewer</a>`;
  $("#openNative").onclick = (e) => { e.preventDefault(); openNative(); };
  throw new Error(msg);
}

pdfViewer.setDocument(pdfDocument);
linkService.setDocument(pdfDocument, null);
B("count").textContent = `of ${pdfDocument.numPages}`;

const POS_KEY = paperKey ? `pos:${paperKey}` : null;
eventBus.on("pagesinit", async () => {
  applyLayout(false);
  pdfViewer.currentScaleValue = settings.columns === 2 ? "page-fit" : "page-width";
  if (POS_KEY) {
    const saved = (await chrome.storage.local.get(POS_KEY))[POS_KEY];
    if (saved?.page > 1 && saved.page <= pdfDocument.numPages) pdfViewer.currentPageNumber = saved.page;
  }
  loading.classList.add("done");
  container.focus();
});

let saveTimer = 0;
eventBus.on("pagechanging", ({ pageNumber }) => {
  B("page").value = pageNumber;
  if (!POS_KEY) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.local.set({ [POS_KEY]: { page: pageNumber, t: Date.now() } }), 600);
});
eventBus.on("scalechanging", ({ scale, presetValue }) => {
  const sel = B("scale");
  if (presetValue && [...sel.options].some((o) => o.value === presetValue)) sel.value = presetValue;
  else {
    const custom = sel.querySelector('option[value="custom"]');
    custom.textContent = `${Math.round(scale * 100)}%`;
    sel.value = "custom";
  }
});

// title
(async () => {
  let title = "";
  try { title = (await pdfDocument.getMetadata())?.info?.Title || ""; } catch {}
  if (givenTitle) title = givenTitle;
  if (!title || title.length < 6 || /^(untitled|microsoft word|arxiv)/i.test(title)) {
    if (baseId || doi) {
      const r = await AXR.ask({ type: "resolve", arxivId: baseId, doi });
      title = (r.ok && r.value?.title) || title;
    }
  }
  if (title) {
    bar.setTitle(title);
    document.title = `${title}${arxivId ? ` · arXiv:${arxivId}` : ""}`;
  } else if (arxivId) document.title = `arXiv:${arxivId}`;
  else if (host) document.title = `PDF · ${host}`;
})();

// ---------------- controls ----------------
B("prev").onclick = () => pdfViewer.previousPage();
B("next").onclick = () => pdfViewer.nextPage();
B("page").addEventListener("change", (e) => {
  const n = parseInt(e.target.value, 10);
  if (n >= 1 && n <= pdfDocument.numPages) pdfViewer.currentPageNumber = n;
  else e.target.value = pdfViewer.currentPageNumber;
});
B("page").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
B("scale").addEventListener("change", (e) => {
  if (e.target.value !== "custom") pdfViewer.currentScaleValue = e.target.value;
});
const zoom = (dir) => {
  if (dir > 0) pdfViewer.increaseScale();
  else pdfViewer.decreaseScale();
};
B("zoomIn").onclick = () => zoom(1);
B("zoomOut").onclick = () => zoom(-1);

function applyLayout(refit = true) {
  const two = settings.columns === 2;
  pdfViewer.spreadMode = two ? SpreadMode.ODD : SpreadMode.NONE;
  B("layout").innerHTML = two ? I.spread : I.single;
  if (refit) pdfViewer.currentScaleValue = two ? "page-fit" : "page-width";
}
B("layout").onclick = () => AXR.saveSettings({ columns: settings.columns === 2 ? 1 : 2 });

AXR.onSettings((s) => {
  const prev = settings;
  settings = s;
  AXR.applySettings(s);
  if (prev.columns !== s.columns) applyLayout(true);
});

// download
B("download").onclick = async () => {
  const data = await pdfDocument.getData();
  const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(arxivId || doi || "paper").replace(/[\/:]/g, "_")}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
function openNative() { AXR.ask({ type: "openRawPdf", url: fileUrl }); }
B("native").onclick = openNative;

// sidebar / outline
const sidebar = $("#sidebar");
const setSide = (open) => {
  sidebar.classList.toggle("closed", !open);
  document.body.classList.toggle("side-open", open);
  B("sidebar").classList.toggle("on", open);
};
// Keep "page width" / "whole page" zoom fitted when the window or sidebar changes size.
let refitRaf = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(refitRaf);
  refitRaf = requestAnimationFrame(() => {
    const v = pdfViewer.currentScaleValue;
    if (typeof v === "string" && isNaN(+v)) pdfViewer.currentScaleValue = v;
  });
}).observe(container);
B("sidebar").onclick = () => setSide(sidebar.classList.contains("closed"));
(async () => {
  const outline = await pdfDocument.getOutline();
  const box = $("#outline");
  if (!outline?.length) { box.innerHTML = `<div class="side-empty">This PDF has no outline.</div>`; return; }
  const build = (items) => {
    const ul = document.createElement("ul");
    for (const it of items) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = it.title;
      a.onclick = (e) => {
        e.preventDefault();
        if (it.dest) linkService.goToDestination(it.dest);
        else if (it.url) open(it.url, "_blank", "noopener");
        if (innerWidth < 900) setSide(false);
      };
      li.append(a);
      if (it.items?.length) li.append(build(it.items));
      ul.append(li);
    }
    return ul;
  };
  box.replaceChildren(build(outline));
  if (innerWidth >= 1280) setSide(true);
})();

// find
const findbar = $("#findbar");
const findInput = $("#findInput");
$("#findPrev").innerHTML = I.up;
$("#findNext").innerHTML = I.down;
$("#findClose").innerHTML = I.close;
const find = (type, findPrevious = false) =>
  eventBus.dispatch("find", { source: window, type, query: findInput.value, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious, matchDiacritics: false });
const openFind = () => { findbar.hidden = false; B("find").classList.add("on"); findInput.focus(); findInput.select(); };
const closeFind = () => { findbar.hidden = true; B("find").classList.remove("on"); eventBus.dispatch("findbarclose", { source: window }); container.focus(); };
B("find").onclick = () => (findbar.hidden ? openFind() : closeFind());
findInput.addEventListener("input", () => find(""));
findInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); find("again", e.shiftKey); }
  if (e.key === "Escape") closeFind();
});
$("#findPrev").onclick = () => find("again", true);
$("#findNext").onclick = () => find("again", false);
$("#findClose").onclick = closeFind;
const showCount = ({ matchesCount }) => {
  const c = $("#findCount");
  if (!findInput.value) c.textContent = "";
  else if (matchesCount?.total) c.textContent = `${matchesCount.current} of ${matchesCount.total}`;
  else c.textContent = "No matches";
};
eventBus.on("updatefindmatchescount", showCount);
eventBus.on("updatefindcontrolstate", showCount);

// keyboard
addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); openFind(); }
  else if (mod && (e.key === "+" || e.key === "=")) { e.preventDefault(); zoom(1); }
  else if (mod && e.key === "-") { e.preventDefault(); zoom(-1); }
  else if (mod && e.key === "0") { e.preventDefault(); pdfViewer.currentScaleValue = settings.columns === 2 ? "page-fit" : "page-width"; }
  else if (!mod && (e.target === container || e.target === document.body)) {
    if (e.key === "n" || e.key === "j") pdfViewer.nextPage();
    if (e.key === "p" || e.key === "k") pdfViewer.previousPage();
  }
});
container.addEventListener("wheel", (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  zoom(e.deltaY < 0 ? 1 : -1);
}, { passive: false });

// ======================= citation hover cards =======================
let refsP = null;
const refsList = () => {
  if (!refsP) {
    refsP = paperKey ? AXR.ask({ type: "paperRefs", arxivId: baseId, doi }).then((r) => (r.ok ? r.value || [] : null)) : Promise.resolve(null);
    refsP.then((v) => { if (v == null && paperKey) setTimeout(() => (refsP = null), 15000); });
  }
  return refsP;
};

const textCache = new Map();
const pageText = (idx) => {
  if (!textCache.has(idx)) {
    textCache.set(idx, pdfDocument.getPage(idx + 1).then(async (page) => {
      const tc = await page.getTextContent();
      const items = tc.items
        .filter((it) => it.str && it.str.trim())
        .map((it) => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]), eol: it.hasEOL }));
      return { view: page.view, items };
    }));
  }
  return textCache.get(idx);
};

let citeIdxP = null;
const citeIndex = () => (citeIdxP ||= (async () => {
  const out = new Map();
  let dests = null;
  try { dests = await pdfDocument.getDestinations(); } catch {}
  const entries = dests instanceof Map ? [...dests] : Object.entries(dests || {});
  const pageOf = new Map();
  for (const [name, d] of entries) {
    if (!/^cite\./i.test(name) || !Array.isArray(d)) continue;
    const ref = d[0];
    const key = typeof ref === "object" && ref ? `${ref.num}R${ref.gen}` : String(ref);
    if (!pageOf.has(key)) pageOf.set(key, typeof ref === "number" ? Promise.resolve(ref) : pdfDocument.getPageIndex(ref).catch(() => -1));
    const idx = await pageOf.get(key);
    if (idx < 0) continue;
    if (!out.has(idx)) out.set(idx, []);
    const kind = d[1]?.name;
    out.get(idx).push({ name, x: kind === "XYZ" ? d[2] ?? 0 : 0, y: kind === "XYZ" ? d[3] : kind === "FitH" || kind === "FitBH" ? d[2] : null });
  }
  return out;
})());

async function snippetAt(pageIndex, dest, name) {
  const { view, items } = await pageText(pageIndex);
  const [x0, , x1, y1] = view;
  const mid = (x0 + x1) / 2;
  const kind = dest[1]?.name;
  let top = kind === "XYZ" ? dest[3] : kind === "FitH" || kind === "FitBH" ? dest[2] : null;
  if (top == null) top = y1;
  const left = kind === "XYZ" && dest[2] != null ? dest[2] : x0;

  const near = items.filter((it) => it.y <= top + 3 && it.y > top - 120);
  const crossing = near.filter((it) => it.x < mid - 8 && it.x + it.w > mid + 8).length;
  let colMin = x0, colMax = x1;
  if (crossing < 2) {
    if (left < mid - 5) colMax = mid + 2;
    else colMin = mid - 8;
  }
  let bottom = top - 110;
  const anchors = (await citeIndex()).get(pageIndex) || [];
  for (const d of anchors) {
    if (d.name === name || d.y == null) continue;
    if (d.x >= colMin - 6 && d.x < colMax && d.y < top - 3 && d.y > bottom) bottom = d.y;
  }
  const picked = items
    .filter((it) => it.x >= colMin - 4 && it.x < colMax && it.y <= top + 3 && it.y > bottom - 1)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  // group into lines
  const lines = [];
  for (const it of picked) {
    const line = lines.find((l) => Math.abs(l.y - it.y) < 2.2);
    if (line) line.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  }
  lines.sort((a, b) => b.y - a.y);
  for (const l of lines) {
    const parts = l.items.sort((a, b) => a.x - b.x);
    let s = "";
    let lastEnd = null;
    for (const p of parts) {
      if (lastEnd != null && p.x - lastEnd > 1.2 && !s.endsWith(" ")) s += " ";
      s += p.s;
      lastEnd = p.x + p.w;
    }
    l.text = s.trim();
    l.minX = parts[0].x;
    l.h = Math.max(...parts.map((p) => p.h || 0)) || 9;
  }
  if (!lines.length) return "";

  // Stop where the next bibliography entry begins.
  const first = lines[0];
  const entryStart = (t) =>
    /^\[[^\]]{1,24}\]/.test(t) ||                                  // [12]  [Smi20]
    /^\(?\d{1,3}[.)]\s/.test(t) ||                                   // 12.  12)
    /^[A-ZÀ-ſ][\wÀ-ſ'’-]+(?:\s[a-z]{1,3})?(?:\s[A-ZÀ-ſ][\wÀ-ſ'’-]+)?,\s+[A-ZÀ-ſ]/.test(t); // Surname, X.
  const kept = [first];
  let hanging = false;
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i], prev = lines[i - 1];
    const gap = prev.y - l.y;
    const flush = Math.abs(l.minX - first.minX) < 1.6;
    if (/^\d{1,4}$/.test(l.text)) break;                              // page number
    if (gap > Math.max(first.h, l.h) * 1.75) break;                   // paragraph gap
    if (!flush && l.minX > first.minX + 2.5) hanging = true;
    if (flush && (hanging || entryStart(l.text) || gap > Math.max(first.h, l.h) * 1.32)) break;
    kept.push(l);
  }
  let text = "";
  for (const l of kept) {
    if (/[a-z]-$/.test(text) && /^[a-z]/.test(l.text)) text = text.slice(0, -1) + l.text;
    else text += (text ? " " : "") + l.text;
  }
  return text.replace(/\s+/g, " ").trim();
}

async function linkInfo(a) {
  const href = a.getAttribute("href") || "";
  const i = href.indexOf("#");
  if (i < 0) return null;
  const raw = unescape(href.slice(i + 1));
  if (!raw || /^(page|zoom|nameddest|search)=/.test(raw)) return null;
  let dest = raw;
  try { const j = JSON.parse(raw); if (Array.isArray(j)) dest = j; } catch {}
  const name = typeof dest === "string" ? dest : null;
  const explicit = name ? await pdfDocument.getDestination(name) : dest;
  if (!Array.isArray(explicit)) return null;
  const ref = explicit[0];
  const pageIndex = typeof ref === "number" ? ref : await pdfDocument.getPageIndex(ref);
  const text = await snippetAt(pageIndex, explicit, name);
  if (!text || text.length < 15) return null;
  return { isCite: !!name && /^cite\./i.test(name), text, pageIndex, explicit };
}

const infoMemo = new Map();
// What one citation link points at (memoised per destination), or null if it isn't a reference.
function refInfoFor(a) {
  const href = a.getAttribute("href");
  if (!infoMemo.has(href)) {
    infoMemo.set(href, (async () => {
      const li = await linkInfo(a).catch(() => null);
      if (!li) return null;
      const ids = AXR.extractIds(li.text, []);
      const title = AXR.guessTitle(li.text);
      ids.title = title;
      let known = null;
      if (!li.isCite) {
        // Not a hyperref citation anchor: only show a card if it matches a known reference.
        const list = await AXR.withTimeout(refsList(), 2500);
        known = list ? AXR.matchInList(li.text, list, ids) : null;
        if (!known) return null;
        // A Crossref entry only gives the DOI: let the lookup fetch the full record.
        if (known.partial) { if (known.doi && !ids.doi) ids.doi = known.doi; known = null; }
      }
      const m = /^\s*(?:\[([^\]]{1,8})\]|(\d{1,3})[.)]\s)/.exec(li.text);
      return { href, text: li.text, title, ids, known, dest: li.explicit, metaP: null, label: m ? m[1] || m[2] : "" };
    })());
  }
  return infoMemo.get(href);
}
const cardInfo = (info) => ({
  text: info.text, title: info.title, ids: info.ids, label: info.label,
  meta: () => {
    if (info.known) return info.known;
    if (!info.metaP) {
      info.metaP = AXR.lookupRef({ text: info.text, ids: info.ids, title: info.title, refsList });
      info.metaP.then((m) => { info.known = m || null; }, () => { info.metaP = null; });
    }
    return info.metaP;
  },
  onJump: () => linkService.goToDestination(info.dest)
});
// Links set side by side on one line ("[3, 7, 9]", "(Smith 2020; Jones 2021)"): a PDF has no markup
// to say they belong together, so go by position — same line, separated by at most a short gap.
function linkRun(a) {
  const layer = a.closest(".annotationLayer");
  const r0 = a.getBoundingClientRect();
  if (!layer || !r0.height) return [a];
  const mid = (r) => (r.top + r.bottom) / 2;
  const line = [...layer.querySelectorAll("a[href*='#']")]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter((x) => x.r.width && Math.abs(mid(x.r) - mid(r0)) < r0.height * 0.45)
    .sort((x, y) => x.r.left - y.r.left);
  const k = line.findIndex((x) => x.el === a);
  if (k < 0) return [a];
  const gap = r0.height * 0.9;
  let lo = k, hi = k;
  while (lo > 0 && line[lo].r.left - line[lo - 1].r.right <= gap) lo--;
  while (hi < line.length - 1 && line[hi + 1].r.left - line[hi].r.right <= gap) hi++;
  return line.slice(lo, hi + 1).map((x) => x.el).slice(0, 40);
}
AXR.createRefCards({
  enabled: () => settings.hoverCards,
  isTrigger: (t) => t.closest?.(".annotationLayer a[href*='#']") || null,
  getInfo: async (a) => {
    const self = await refInfoFor(a);
    if (!self) return null;
    const run = linkRun(a);
    const infos = run.length > 1 ? await Promise.all(run.map((el) => (el === a ? self : refInfoFor(el)))) : [self];
    // Same entry linked twice ("Smith et al. (2020)") counts once; links that aren't references drop out.
    const seen = new Set(), list = [];
    for (const info of infos) if (info && !seen.has(info.text)) { seen.add(info.text); list.push(info); }
    const focus = Math.max(0, list.indexOf(self));
    return { group: list.map(cardInfo), focus };
  }
});
// Debug hook (used by tools/*.mjs)
globalThis.__axr = { linkInfo, pageText, citeIndex, pdfDocument };

// Warm up the reference list in the background so the first hover is fast.
if (paperKey) setTimeout(() => { if (settings.hoverCards) refsList(); }, 1500);
