// Renders the extension icons from tools/icon.html into extension/icons/icon{16,32,48,128}.png.
//   node tools/icons.mjs
import puppeteer from "puppeteer";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const url = pathToFileURL(path.join(ROOT, "tools/icon.html")).href;

const browser = await puppeteer.launch({ headless: true, args: ["--allow-file-access-from-files"] });
const page = await browser.newPage();
for (const n of [16, 32, 48, 128]) {
  await page.setViewport({ width: n, height: n, deviceScaleFactor: 1 });
  await page.goto(`${url}?size=${n}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, `extension/icons/icon${n}.png`), omitBackground: true, clip: { x: 0, y: 0, width: n, height: n } });
  console.log("saved", `icon${n}.png`);
}
await browser.close();
