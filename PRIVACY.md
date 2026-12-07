# Privacy Policy — arXiv Reader

_Last updated: 8 December 2026_

arXiv Reader is a browser extension that restyles arXiv pages and shows information about cited papers. It has no server of its own, no analytics and no tracking.

## What the extension stores

- **Your settings** (theme, typeface, layout and so on, plus an optional Semantic Scholar API key if you enter one) are saved with `chrome.storage.sync`. Your browser may sync them across your own signed-in devices. They are never sent to the developer.
- **A cache of paper metadata** (titles, authors, abstracts, citation counts) and your last-read position in PDFs are saved with `chrome.storage.local` on your device. Cache entries are deleted automatically after 30 days.

## What the extension sends, and to whom

To show reference details, the extension requests public bibliographic data from:

| Service | What is sent |
| --- | --- |
| arXiv (`arxiv.org`, `export.arxiv.org`) | arXiv IDs of papers and cited papers |
| Semantic Scholar (`api.semanticscholar.org`) | arXiv IDs, DOIs or reference titles; your API key, if you set one |
| OpenAlex (`api.openalex.org`) | Reference titles |
| Crossref (`api.crossref.org`) | DOIs |

These requests contain only identifiers or titles of papers. They do not contain personal information, browsing history or anything from pages other than arXiv. Each service handles requests under its own privacy policy.

## What the extension does not do

- It does not collect, sell or share personal data.
- It does not read pages outside the arXiv and ar5iv domains listed in its manifest.
- It does not run remote code. All scripts and fonts are bundled with the extension.

## Permissions

- `storage`: saves settings and the metadata cache.
- `declarativeNetRequestWithHostAccess`: opens `arxiv.org/pdf/…` links in the built-in PDF viewer (you can turn this off in settings).
- Host access to arXiv, ar5iv and the bibliographic APIs above: restyles those pages and fetches reference data.

## Contact

Questions or concerns: open an issue at <https://github.com/adithyamauryakr/arxviv-reader/issues>.
