# arXiv Reader

![arXiv Reader: a calm, modern reading view for arXiv papers](docs/images/banner.png)

A Chrome / Edge extension that gives arXiv a modern, blog-style reading view.

- **Abstract pages** (`arxiv.org/abs/…`) are rebuilt as a clean article: large serif title, author line, one-click *Read HTML / PDF / Copy BibTeX*, metadata card, version history, and a searchable **references list** with direct arXiv / PDF / DOI links.
- **HTML papers** (`arxiv.org/html/…`, ar5iv) get reader typography, a sticky **contents sidebar** with scroll-spy, a reading-progress bar, optional **two-column** flow, nicer figures, tables, theorems and footnotes, and quick links under every bibliography entry.
- **PDFs** (`arxiv.org/pdf/…`) open in a built-in **PDF.js viewer** with light / sepia / dark page themes, single or two-page layout, outline sidebar, search, download, and it remembers where you stopped reading.
- **Reference pop-ups everywhere:** hover a citation (`[12]`, `Smith et al., 2020`) in an HTML paper *or* a PDF to see the cited paper’s title, authors, venue, citation count and abstract, with buttons for **arXiv, PDF, HTML, DOI, Semantic Scholar, Google Scholar, copy BibTeX** and *jump to entry*.

## Screenshots

| | |
| --- | --- |
| ![Restyled abstract page](docs/images/1-abstract.png) | ![Reference pop-up on an HTML paper](docs/images/2-html-references.png) |
| **Abstract pages** with one-click HTML, PDF and BibTeX | **Reference pop-ups** with title, abstract and direct links |
| ![PDF viewer in sepia with outline sidebar](docs/images/3-pdf-viewer.png) | ![Reading settings in dark mode](docs/images/4-settings.png) |
| **PDF viewer** with themes, outline and search | **Settings**: theme, typeface, size, spacing, width, accent |
| ![Two-column layout in sepia with EB Garamond](docs/images/5-two-columns.png) | |
| **Two-column** reading with book typefaces | |

## Typefaces

| Option | Font |
| --- | --- |
| Libertinus Serif *(default)* | The modern continuation of Linux Libertine |
| Computer Modern | CMU Serif – the classic LaTeX look |
| EB Garamond | Old-style book face |
| Libertinus Sans | Libertine’s humanist sans (Biolinum) |
| Inter | Clean modern sans |

Equations always use **Libertinus Math**, so formulas match the text. All fonts are bundled (SIL Open Font License), nothing is loaded from the web.

## Install

**From the store** (recommended): *Chrome Web Store / Edge Add-ons link coming soon.*

**From a release zip:**

1. Download `arxiv-reader-vX.Y.Z.zip` from the [latest release](https://github.com/adithyamauryakr/arxviv-reader/releases/latest) and unzip it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

**From source:** clone this repository and choose **Load unpacked** → the `extension/` folder. After editing a file, press the reload ↻ button on the extension card and refresh the arXiv tab.

Requires Chrome or Edge 140 or newer.

## Settings

Click the **Aa** button in the top bar of any arXiv page (or the toolbar icon):

- Theme: Light · Sepia · Dark · Auto (follows the OS)
- Typeface, text size, line spacing, column width, justify & hyphenate
- Layout: single column / two columns (two-page spread in the PDF viewer)
- Accent colour
- Toggles for reference pop-ups, contents sidebar, opening PDFs in the reader, and restyling arXiv at all
- Optional Semantic Scholar API key (toolbar popup only) for higher lookup limits

The moon/sun button flips light ↔ dark instantly. On a restyled page, **Original page** (abstract footer) or the page icon (HTML papers) shows arXiv’s own page for that tab; the floating **Reader view** button switches back. In the PDF viewer, the ↗ button opens the file in the browser’s own PDF viewer.

PDF viewer shortcuts: `Ctrl+F` search, `Ctrl +/−/0` zoom, `Ctrl`+wheel zoom, `j`/`k` or `n`/`p` next/previous page.

## Where reference data comes from

1. The paper’s full reference list from the **Semantic Scholar** API (one request per paper, cached for 14 days).
2. If an entry isn’t in that list: arXiv IDs / DOIs found in the citation text are looked up via Semantic Scholar, the **arXiv API** or **Crossref**; otherwise the title is matched via Semantic Scholar or **OpenAlex**.

Lookups are cached in the extension’s local storage. Without an API key Semantic Scholar is shared and sometimes rate-limited; the extension then falls back to the other sources automatically.

## Known limitations

- Dark mode in the PDF viewer inverts the page colours, so figures appear inverted too (hues are preserved). Use Sepia if a paper is figure-heavy.
- PDF hover cards rely on the PDF’s hyperref citation links. Papers compiled without `hyperref` have no clickable citations, so nothing to hover.
- A few references (old books, technical reports, websites) can’t be found online; their card shows the reference text with a Google Scholar search button.
- Very wide equations in two-column mode scroll horizontally.

## Project layout

```
extension/            ← the extension itself (load this folder in the browser)
  manifest.json
  background.js       service worker: PDF redirect, metadata lookups + cache
  common/             settings model, reference matching, shared UI (shadow DOM)
  content/            abstract-page + HTML-paper scripts and styles, fonts.css
  viewer/             PDF viewer (PDF.js)
  popup/              toolbar popup
  fonts/  lib/pdfjs/  bundled third-party assets
tools/
  screenshots.mjs     renders README + store screenshots with the real extension
  promo.mjs, promo.html   renders the store promo tile and marquee
docs/images/          README images
store/                Chrome Web Store / Edge Add-ons assets (1280×800 screenshots, promo tiles)
```

There is no build step: the files in `extension/` are shipped as they are.

### Regenerating the screenshots

```
npm install
$env:PUPPETEER_CACHE_DIR = ".cache/puppeteer"   # PowerShell; use `export` in bash
node tools/screenshots.mjs        # or --only=abstract, --headful
node tools/promo.mjs
```

## Releasing

1. Bump `"version"` in `extension/manifest.json`.
2. Commit, then tag and push: `git tag v1.0.1 && git push origin v1.0.1`.
3. GitHub Actions builds `arxiv-reader-v1.0.1.zip` and attaches it to a new GitHub Release. Upload that zip to the Chrome Web Store / Edge Add-ons dashboards.

## Contributing

Bug reports and pull requests are welcome. Please open an [issue](https://github.com/adithyamauryakr/arxviv-reader/issues) and include the arXiv URL where the problem happens.

## Privacy

No analytics or tracking. Settings and a metadata cache are stored in your browser only. See [PRIVACY.md](PRIVACY.md).

## Licences

Extension code: [MIT](LICENSE). PDF.js: Apache-2.0. Libertinus, Computer Modern Unicode, EB Garamond, Inter, JetBrains Mono: SIL Open Font License 1.1 (licence files in `extension/fonts/`).

---

*arXiv Reader is an independent project and is not affiliated with or endorsed by arXiv or Cornell University. arXiv is a trademark of Cornell University.*
