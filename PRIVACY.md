# Privacy Policy — PaperFolio

_Last updated: 9 December 2026_

PaperFolio is a browser extension that restyles arXiv pages and journal / preprint article pages and shows information about cited papers. It has no server of its own, no analytics and no tracking.

## What the extension stores

- **Your settings** (theme, typeface, layout and so on, plus an optional Semantic Scholar API key if you enter one) are saved with `chrome.storage.sync`. Your browser may sync them across your own signed-in devices. They are never sent to the developer.
- **Your per-site choices** ("always open the reader on this site") are part of the settings above.
- **A cache of paper metadata** (titles, authors, abstracts, citation counts) and your last-read position in PDFs are saved with `chrome.storage.local` on your device. Cache entries are deleted automatically after 30 days.

## What the extension sends, and to whom

To show reference details, the extension requests public bibliographic data from:

| Service | What is sent |
| --- | --- |
| arXiv (`arxiv.org`, `export.arxiv.org`) | arXiv IDs of papers and cited papers |
| Semantic Scholar (`api.semanticscholar.org`) | arXiv IDs, DOIs or reference titles; your API key, if you set one |
| OpenAlex (`api.openalex.org`) | Reference titles |
| Crossref (`api.crossref.org`) | DOIs (to look up a paper, its reference list or its BibTeX) |

These requests contain only identifiers or titles of papers. The text of the articles you read is never sent, uploaded or stored: the reading view is built in your browser from the page you opened. They do not contain personal information, browsing history or anything from pages other than arXiv. Each service handles requests under its own privacy policy.

## What the extension does not do

- It does not collect, sell or share personal data.
- It only runs on arXiv, ar5iv and the journal / preprint sites listed in its manifest, plus:
  - a page you open in the reader yourself (toolbar button or keyboard shortcut), and
  - every website only if you turn on *Work on all websites*, which asks your browser for that permission. On other pages it only checks for an article's citation meta tags and shows a button.
- It does not download articles in the background or get around paywalls; it shows what the page already shows you.
- It does not run remote code. All scripts and fonts are bundled with the extension.

## Permissions

- `storage`: saves settings and the metadata cache.
- `declarativeNetRequestWithHostAccess`: opens `arxiv.org/pdf/…` links in the built-in PDF viewer (you can turn this off in settings).
- `scripting`, `activeTab`: open the reader on the current page when you click *Open this page in PaperFolio* or press the shortcut.
- Host access to arXiv, ar5iv, the journal / preprint sites and the bibliographic APIs above: restyles those pages, opens their PDFs in the built-in viewer and fetches reference data.
- Optional access to all websites (off unless you turn it on): offers the reader on article pages of any site.

## Contact

Questions or concerns: open an issue at <https://github.com/adithyamauryakr/paperfolio/issues>.
