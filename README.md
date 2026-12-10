# PaperFolio

![PaperFolio: a calm, modern reading view for research papers](docs/images/banner.png)

A Chrome / Edge extension that gives research papers a modern, blog-style reading view: arXiv, bioRxiv, ChemRxiv and journal articles, in HTML or PDF.

*PaperFolio was previously called arXiv Reader.*

- **Abstract pages** (`arxiv.org/abs/…`) are rebuilt as a clean article: large serif title, author line, one-click *Read HTML / PDF / Copy BibTeX*, metadata card, version history, and a searchable **references list** with direct arXiv / PDF / DOI links.
- **HTML papers** (`arxiv.org/html/…`, ar5iv) get reader typography, a sticky **contents sidebar** with scroll-spy, a reading-progress bar, optional **two-column** flow, nicer figures, tables, theorems and footnotes, and quick links under every bibliography entry.
- **PDFs** (`arxiv.org/pdf/…`) open in a built-in **PDF.js viewer** with light / sepia / dark page themes, single or two-page layout, outline sidebar, search, download, and it remembers where you stopped reading.
- **Journals & preprints:** on bioRxiv, medRxiv, ChemRxiv, PubMed Central and publisher article pages (Nature/Springer, Elsevier, Wiley, ACS, PLOS, Frontiers, MDPI, Oxford, Taylor & Francis, IEEE and many more) a **Reader view** button opens the same reading view: typography, contents sidebar, two columns, themes, reference pop-ups, and the PDF in the built-in viewer. It can also open by itself, everywhere or per site.
- **Reference pop-ups everywhere:** hover a citation (`[12]`, `Smith et al., 2020`) in an HTML paper *or* a PDF to see the cited paper’s title, authors, venue, citation count and abstract, with buttons for **arXiv, PDF, HTML, DOI, Semantic Scholar, Google Scholar, copy BibTeX** and *jump to entry*.

## Screenshots

| | |
| --- | --- |
| ![Restyled abstract page](docs/images/1-abstract.png) | ![Reference pop-up on an HTML paper](docs/images/2-html-references.png) |
| **Abstract pages** with one-click HTML, PDF and BibTeX | **Reference pop-ups** with title, abstract and direct links |
| ![PDF viewer in sepia with outline sidebar](docs/images/3-pdf-viewer.png) | ![Reading settings in dark mode](docs/images/4-settings.png) |
| **PDF viewer** with themes, outline and search | **Settings**: theme, typeface, size, spacing, width, accent |
| ![Two-column layout in sepia with EB Garamond](docs/images/5-two-columns.png) | ![Journal article in the reader with a grouped reference pop-up](docs/images/6-journal-reader.png) |
| **Two-column** reading with book typefaces | **Journal articles** in the reader; grouped citations list every paper |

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

1. Download `paperfolio-vX.Y.Z.zip` from the [latest release](https://github.com/adithyamauryakr/paperfolio/releases/latest) and unzip it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

**From source:** clone this repository and choose **Load unpacked** → the `extension/` folder. After editing a file, press the reload ↻ button on the extension card and refresh the arXiv tab.

Requires Chrome or Edge 140 or newer.

## Journals and preprints

On an article page of a supported site a small **Reader view** button appears in the bottom-right corner. Click it to read the article in the reader; **Original page** (or the page icon in the top bar) brings the publisher's page back.

- **Any other site:** click the toolbar icon → **Open this page in PaperFolio**, or press **Alt+Shift+R** (change it at `chrome://extensions/shortcuts`). To get the button on every site, turn on *Work on all websites* in the toolbar popup.
- **Open automatically:** turn on *Open articles automatically*, or *Always open on this site* in the reading settings of an article.
- **What it shows:** exactly what the page shows you. If you read through your institution's subscription, the reader uses the full text your browser already loaded; on a paywalled page without access it shows the abstract. Nothing is downloaded behind the scenes, stored, or sent anywhere: only identifiers (DOIs, titles) go to the reference services below.
- **Abstract-only pages** (e.g. bioRxiv's default page, ChemRxiv) show the abstract with buttons for the full text or the PDF.

The extractor reads the standard `citation_*` meta tags that publishers provide for Google Scholar, then finds the text, abstract, reference list and citations, with per-publisher hints in [`extension/common/sites.js`](extension/common/sites.js). A site that looks wrong usually needs a line or two there.

## Settings

Click the **Aa** button in the top bar of any arXiv page (or the toolbar icon):

- Theme: Light · Sepia · Dark · Auto (follows the OS)
- Typeface, text size, line spacing, column width, justify & hyphenate
- Layout: single column / two columns (two-page spread in the PDF viewer)
- Accent colour
- Toggles for reference pop-ups, contents sidebar, opening PDFs in the reader, and restyling arXiv at all
- Journals: offer the reader on article pages, open automatically, always open on the current site, work on all websites (toolbar popup)
- Optional Semantic Scholar API key (toolbar popup only) for higher lookup limits

The moon/sun button flips light ↔ dark instantly. On a restyled page, **Original page** (abstract footer) or the page icon (HTML papers) shows arXiv’s own page for that tab; the floating **Reader view** button switches back. In the PDF viewer, the ↗ button opens the file in the browser’s own PDF viewer.

PDF viewer shortcuts: `Ctrl+F` search, `Ctrl +/−/0` zoom, `Ctrl`+wheel zoom, `j`/`k` or `n`/`p` next/previous page.

## Where reference data comes from

1. The paper’s full reference list from the **Semantic Scholar** API (by arXiv ID or DOI, one request per paper, cached for 14 days); for journal articles **Crossref**’s open reference list is the fallback.
2. If an entry isn’t in that list: arXiv IDs / DOIs / PubMed IDs found in the citation are looked up via Semantic Scholar, the **arXiv API** or **Crossref**; otherwise the title is matched via Semantic Scholar or **OpenAlex**.

Lookups are cached in the extension’s local storage. Without an API key Semantic Scholar is shared and sometimes rate-limited; the extension then falls back to the other sources automatically.

## Known limitations

- Dark mode in the PDF viewer inverts the page colours, so figures appear inverted too (hues are preserved). Use Sepia if a paper is figure-heavy.
- PDF hover cards rely on the PDF’s hyperref citation links. Papers compiled without `hyperref` have no clickable citations, so nothing to hover.
- A few references (old books, technical reports, websites) can’t be found online; their card shows the reference text with a Google Scholar search button.
- Very wide equations in two-column mode scroll horizontally.
- Journal sites change their layouts from time to time. If a section, figure or reference is missing, use **Original page** and please open an issue with the article URL.
- Publisher PDFs open in the built-in viewer with your browser's cookies; if a publisher serves its PDF through an extra viewer page, use the ↗ button to open it in the browser instead.

## Project layout

```
extension/            ← the extension itself (load this folder in the browser)
  manifest.json
  background.js       service worker: PDF redirect, metadata lookups + cache
  common/             settings model, reference matching, shared UI (shadow DOM)
  content/            abstract-page + HTML-paper scripts and styles, fonts.css,
                      journal.js (journal pages: detection, Reader view button)
  common/sites.js     per-publisher hints for the article extractor
  common/article.js   article extractor (meta tags, text, abstract, references)
  common/reader.js    journal reading view (+ reader.css)
  viewer/             PDF viewer (PDF.js)
  popup/              toolbar popup
  fonts/  lib/        bundled third-party assets (PDF.js, Temml)
tools/
  screenshots.mjs     renders README + store screenshots with the real extension
  promo.mjs, promo.html   renders the store promo tile and marquee
  icons.mjs, icon.html    renders the extension icons (extension/icons/)
  journals.mjs        smoke test of the journal reader on live article pages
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
node tools/icons.mjs              # only after changing tools/icon.html
```

## Releasing

1. Bump `"version"` in `extension/manifest.json`.
2. Commit, then tag and push: `git tag v1.0.1 && git push origin v1.0.1`.
3. GitHub Actions builds `paperfolio-v1.0.1.zip` and attaches it to a new GitHub Release. Upload that zip to the Chrome Web Store / Edge Add-ons dashboards.

## Contributing

Bug reports and pull requests are welcome. Please open an [issue](https://github.com/adithyamauryakr/paperfolio/issues) and include the URL of the page where the problem happens.

## Privacy

No analytics or tracking. Settings and a metadata cache are stored in your browser only. See [PRIVACY.md](PRIVACY.md).

## Licences

Extension code: [MIT](LICENSE). PDF.js: Apache-2.0. Temml (LaTeX → MathML for journal pages): MIT. Libertinus, Computer Modern Unicode, EB Garamond, Inter, JetBrains Mono: SIL Open Font License 1.1 (licence files in `extension/fonts/`).

---

*PaperFolio is an independent project and is not affiliated with or endorsed by arXiv, Cornell University or any publisher. arXiv is a trademark of Cornell University.*
