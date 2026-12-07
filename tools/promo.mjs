// Renders the store promo images from tools/promo.html (run tools/screenshots.mjs first).
//   PUPPETEER_CACHE_DIR=.cache/puppeteer node tools/promo.mjs
import puppeteer from "puppeteer";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const url = pathToFileURL(path.join(ROOT, "tools/promo.html")).href;
await mkdir(path.join(ROOT, "store"), { recursive: true });

const browser = await puppeteer.launch({ headless: true, args: ["--allow-file-access-from-files"] });
const page = await browser.newPage();
for (const [name, w, h, q] of [["promo-small-440x280", 440, 280, ""], ["promo-marquee-1400x560", 1400, 560, "?size=marquee"]]) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.goto(url + q, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, "store", name + ".jpg"), type: "jpeg", quality: 95 });
  if (name.startsWith("promo-marquee")) await page.screenshot({ path: path.join(ROOT, "docs/images/banner.png") });
  console.log("saved", name);
}
await browser.close();
