// Smoke test of the journal reader on live article pages, with the real extension.
//   PUPPETEER_CACHE_DIR=.cache/puppeteer node tools/journals.mjs [--only=plos] [--headful] [--shots]
// For each page: waits for the "Reader view" pill, opens the reader and prints what it found
// (title, sections, paragraphs, figures, references, linked citations). --shots saves
// screenshots to test-shots/journals/.
import puppeteer from "puppeteer";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXT = path.join(ROOT, "extension");
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const PAGES = {
  plos: "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0262468",
  nature: "https://www.nature.com/articles/s41586-021-03819-2",
  bmc: "https://bmcbioinformatics.biomedcentral.com/articles/10.1186/s12859-021-04025-1",
  pmc: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/",
  elife: "https://elifesciences.org/articles/65774",
  frontiers: "https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2020.01339/full",
  mdpi: "https://www.mdpi.com/1422-0067/22/9/4734",
  peerj: "https://peerj.com/articles/4375/",
  biorxiv: "https://www.biorxiv.org/content/10.1101/2020.03.22.002386v4.full",
  biorxivAbs: "https://www.biorxiv.org/content/10.1101/2020.03.22.002386v4",
  oup: "https://academic.oup.com/nar/article/49/D1/D480/6006196",
  sciencedirect: "https://www.sciencedirect.com/science/article/pii/S0092867420302622",
  wiley: "https://onlinelibrary.wiley.com/doi/full/10.1002/anie.202100010",
  acs: "https://pubs.acs.org/doi/10.1021/acscentsci.0c00501",
  chemrxiv: "https://chemrxiv.org/engage/chemrxiv/article-details/60c74c50bb8c1a3f3a3db0a1",
  springer: "https://link.springer.com/article/10.1007/s10462-020-09825-6",
  rsc: "https://pubs.rsc.org/en/content/articlehtml/2021/sc/d1sc01895g",
  europepmc: "https://europepmc.org/article/MED/32109013"
};

const browser = await puppeteer.launch({
  headless: !("headful" in args),
  pipe: true,
  enableExtensions: [EXT],
  defaultViewport: { width: 1280, height: 860 },
  args: ["--window-size=1280,960", "--lang=en-US"]
});
await browser.waitForTarget((t) => t.type() === "service_worker" && t.url().endsWith("background.js"));
if ("shots" in args) await mkdir(path.join(ROOT, "test-shots/journals"), { recursive: true });

const only = args.only ? args.only.split(",") : Object.keys(PAGES);
const results = [];
for (const name of only) {
  const url = PAGES[name];
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && /PaperFolio|axr/i.test(m.text())) errors.push(m.text()); });
  const row = { name };
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    let pill = null;
    for (let i = 0; i < 40 && !pill; i++) {
      await sleep(500);
      pill = await page.$("#axr-pill-host");
    }
    row.pageTitle = (await page.title()).slice(0, 50);
    if (!pill) { row.status = "no pill"; throw new Error("no pill"); }
    await page.evaluate(() => document.querySelector("#axr-pill-host").shadowRoot.querySelector('[data-act="open"]').click());
    // The reader waits while a site dialog (cookie consent) is open; close it as a user would answer it.
    await sleep(500);
    await page.evaluate(() => document.querySelectorAll("dialog").forEach((d) => d.matches(":modal") && d.close()));
    let ok = false;
    for (let i = 0; i < 30 && !ok; i++) {
      await sleep(300);
      ok = await page.evaluate(() => document.documentElement.classList.contains("axr-journal"));
    }
    if (!ok) { row.status = "reader did not open"; throw new Error(row.status); }
    await sleep(1200);
    Object.assign(row, await page.evaluate(() => {
      const r = document.querySelector("#axr-reader").shadowRoot;
      const q = (s) => r.querySelectorAll(s).length;
      const t = (s) => (r.querySelector(s)?.textContent || "").replace(/\s+/g, " ").trim();
      const toc = document.querySelector("#axr-toc-host")?.shadowRoot.querySelectorAll(".toc a").length || 0;
      return {
        status: r.querySelector(".notice") ? "abstract only" : "full",
        title: t("h1.title").slice(0, 60),
        authors: q(".authors .names span"),
        abs: t(".abstract").length,
        paras: q(".body p"),
        heads: q(".body :is(h2,h3)"),
        toc,
        figs: q(".body img"),
        tables: q(".body table"),
        math: q(".body math"),
        refs: q(".refs > ol > li"),
        cites: q(".body .axr-cite"),
        firstRef: t(".refs > ol > li .ref-text").slice(0, 70)
      };
    }));
    if ("shots" in args) {
      await page.screenshot({ path: path.join(ROOT, "test-shots/journals", name + ".png") });
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight * 0.35));
      await sleep(600);
      await page.screenshot({ path: path.join(ROOT, "test-shots/journals", name + "-mid.png") });
    }
  } catch (e) {
    row.status ||= "error: " + String(e.message).slice(0, 80);
  }
  if (errors.length) row.errors = errors.slice(0, 2).join(" | ").slice(0, 200);
  results.push(row);
  console.log(JSON.stringify(row));
  await page.close();
}
await browser.close();
