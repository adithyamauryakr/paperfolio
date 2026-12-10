// Store screenshots + README images, rendered with the real extension in Chrome for Testing.
//   PUPPETEER_CACHE_DIR=.cache/puppeteer node tools/screenshots.mjs [--only=name] [--headful]
// Writes docs/images/<name>.png (README) and store/<name>.jpg (1280x800, no alpha, for the stores).
import puppeteer from "puppeteer";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXT = path.join(ROOT, "extension");
const W = 1280, H = 800;
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: !("headful" in args),
  pipe: true,
  enableExtensions: [EXT],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: [`--window-size=${W},${H + 100}`, "--hide-scrollbars", "--lang=en-US"]
});

const swTarget = await browser.waitForTarget((t) => t.type() === "service_worker" && t.url().endsWith("background.js"));
const sw = await swTarget.worker();
const setSettings = (s) => sw.evaluate((s) => chrome.storage.sync.set({ axrSettings: s }), s);

async function open(url, settings) {
  await setSettings(settings);
  await sleep(300);
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle2", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1500);
  return page;
}

async function save(page, name) {
  await mkdir(path.join(ROOT, "docs/images"), { recursive: true });
  await mkdir(path.join(ROOT, "store"), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, "docs/images", name + ".png") });
  await page.screenshot({ path: path.join(ROOT, "store", name + ".jpg"), type: "jpeg", quality: 92 });
  console.log("saved", name);
}

// Hover the first citation below `minY` and wait for the card to fill in.
async function hoverCitation(page, sel, minY = 250) {
  const handle = await page.evaluateHandle((sel, minY) => {
    const as = [...document.querySelectorAll(sel)].filter((a) => !a.closest(".ltx_bibliography"));
    return as.find((a) => { const r = a.getBoundingClientRect(); return r.top > minY && r.bottom < innerHeight - 380 && r.left > 200 && r.left < innerWidth - 500; }) || null;
  }, sel, minY);
  const el = handle.asElement();
  if (!el) throw new Error("no citation in view");
  const box = await el.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  for (let i = 0; i < 40; i++) {
    const done = await page.evaluate(() => {
      const sr = document.querySelector("#axr-card-host")?.shadowRoot;
      return !!sr?.querySelector(".card .c-title, .card .c-foot");
    });
    if (done) break;
    await sleep(500);
  }
  await sleep(600);
}

async function scrollTo(page, sel) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - 40);
  }, sel);
  await sleep(600);
  // the top bar hides while scrolling down; a small scroll up brings it back
  await page.evaluate(() => scrollBy(0, -50));
  await sleep(900);
}

async function openSettings(page) {
  await page.evaluate(() => document.querySelector("#axr-topbar-host").shadowRoot.querySelector('[data-id="settings"]').click());
  await sleep(800);
}

const base = { enabled: true, fontSize: 19, lineHeight: 1.65, width: 740, justify: true, hoverCards: true, showToc: true, pdfViewer: true, s2ApiKey: "" };

const scenes = {
  "1-abstract": async () => {
    const p = await open("https://arxiv.org/abs/1706.03762", { ...base, theme: "light", font: "libertinus", columns: 1, accent: "crimson" });
    await save(p, "1-abstract");
  },
  "2-html-references": async () => {
    const p = await open("https://arxiv.org/html/2203.02155", { ...base, theme: "light", font: "libertinus", columns: 1, accent: "blue", width: 660, fontSize: 18 });
    await scrollTo(p, "#S2");
    await hoverCitation(p, "a[href*='#bib.']");
    await save(p, "2-html-references");
  },
  "3-pdf-viewer": async () => {
    const p = await open("https://arxiv.org/pdf/1706.03762", { ...base, theme: "sepia", font: "libertinus", columns: 1, accent: "amber" });
    await sleep(4000);
    await save(p, "3-pdf-viewer");
  },
  "4-settings": async () => {
    const p = await open("https://arxiv.org/html/2203.02155", { ...base, theme: "dark", font: "cmu", columns: 1, accent: "teal", width: 660, fontSize: 18 });
    await scrollTo(p, "#S3");
    await openSettings(p);
    await save(p, "4-settings");
  },
  "5-two-columns": async () => {
    const p = await open("https://arxiv.org/html/2203.02155", { ...base, theme: "sepia", font: "garamond", columns: 2, width: 560, fontSize: 17, accent: "crimson", showToc: false });
    await scrollTo(p, "#S1, section.ltx_section");
    await save(p, "5-two-columns");
  },
  "6-journal-reader": async () => {
    const p = await open("https://www.nature.com/articles/s41586-021-03819-2", { ...base, theme: "light", font: "libertinus", columns: 1, accent: "teal", width: 680, fontSize: 18, journals: true });
    // The cookie banner is a modal dialog; close it, then open the reader from the pill.
    for (let i = 0; i < 30 && !(await p.$("#axr-pill-host")); i++) await sleep(500);
    await p.evaluate(() => {
      for (const d of document.querySelectorAll("dialog[open]")) if (d.matches(":modal")) d.close();
      document.querySelector("#axr-pill-host").shadowRoot.querySelector('[data-act="open"]').click();
    });
    await sleep(3000);
    // Hover a group of citations ("18,19") and expand the second entry.
    await p.evaluate(() => {
      const r = document.querySelector("#axr-reader").shadowRoot;
      const a = [...r.querySelectorAll(".body .axr-cite")].find((c) => /^,/.test(c.nextSibling?.textContent || c.parentElement.nextSibling?.textContent || ""));
      window.scrollTo(0, a.getBoundingClientRect().top + scrollY - 250);
    });
    await sleep(900);
    await p.evaluate(() => scrollBy(0, -40));
    await sleep(900);
    const box = await p.evaluate(() => {
      const r = document.querySelector("#axr-reader").shadowRoot;
      const a = [...r.querySelectorAll(".body .axr-cite")].find((c) => { const b = c.getBoundingClientRect(); return b.top > 150 && /^,/.test(c.nextSibling?.textContent || c.parentElement.nextSibling?.textContent || ""); });
      const b = a.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    await p.mouse.move(box.x, box.y, { steps: 4 });
    for (let i = 0; i < 30; i++) {
      const ready = await p.evaluate(() => [...(document.querySelector("#axr-card-host")?.shadowRoot?.querySelectorAll(".c-rsub") || [])].length >= 2);
      if (ready) break;
      await sleep(500);
    }
    const row = await p.evaluate(() => {
      const rows = document.querySelector("#axr-card-host").shadowRoot.querySelectorAll(".c-row");
      const b = rows[rows.length - 1].getBoundingClientRect();
      return { x: b.x + 80, y: b.y + b.height / 2 };
    });
    await p.mouse.move(row.x, row.y, { steps: 8 });
    await sleep(2500);
    await save(p, "6-journal-reader");
  }
};

try {
  for (const [name, fn] of Object.entries(scenes)) {
    if (args.only && !name.includes(args.only)) continue;
    try { await fn(); } catch (e) { console.error(name, "failed:", e.message); }
  }
} finally {
  await browser.close();
}
