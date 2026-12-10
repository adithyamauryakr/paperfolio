// Per-publisher hints for the article extractor (common/article.js).
// Every field is optional; whatever a site leaves out is found by the generic heuristics.
//   host      RegExp tested against location.hostname
//   name      shown in the top bar when the page has no journal name of its own
//   body      selector(s) of the full-text container
//   abstract  selector(s) of the abstract
//   refs      selector(s) matching each bibliography entry
//   remove    selectors of furniture to drop from the text (figure toolbars, ads, …)
//   wait      selector that appears once a client-rendered page has its text
//   fullText  () => URL of the full-text page when the current one is only the abstract
(() => {
  const AXR = (globalThis.AXR ||= {});

  // Atypon "Literatum" platform: ACS, Taylor & Francis, SAGE, Science, PNAS, ACM, …
  const ATYPON = {
    body: ".hlFld-Fulltext, section#bodymatter, .article__body, .NLM_body, .article_content-left",
    abstract: ".hlFld-Abstract, section#abstract, #abstracts section, #abstractBox, .article_abstract, .abstractSection, .article__abstract",
    refs: "#bibliography [role=listitem], ol#references > li, ul.references > li, ol.references > li, .NLM_ref-list > li, .references__item, .ref-list li",
    remove: [".figure-links", ".figure__links", ".figure__toolbar", ".figure-controls", ".ref__links", ".refLink-links", ".to-section", ".accordion__control", ".article__references-links", ".ref-extra", ".citation-links", ".pb-ad", ".ad-placeholder", ".jumpLink", ".sectionJumpTo"]
  };
  // Silverchair platform: Oxford Academic, JAMA, AIP, ASH, MIT Press, GeoScienceWorld, …
  const SILVERCHAIR = {
    body: "[data-widgetname='ArticleFulltext'], .widget-ArticleFulltext, .article-full-text, .article-body",
    abstract: "section.abstract, .abstract, .article-abstract",
    refs: ".ref-list .js-splitview-ref-item, .ref-list > .ref, .ref-list li, .reference-list li",
    remove: [".citation-links", ".crossref-doi", ".pub-id", ".fig-orig", ".fig-modal", ".graphic-bottom-wrap", ".js-ad-slot", ".article-metadata-standalone-panel", ".table-modal", ".table-wrap-title .table-full-view-link"]
  };
  // HighWire / Drupal platform: bioRxiv, medRxiv, BMJ, J Neurosci, …
  const HIGHWIRE = {
    body: ".fulltext-view, .article.fulltext-view, .article-fulltext",
    abstract: ".section.abstract, #abstract-1, .abstract",
    refs: "ol.cit-list > li, .ref-list li",
    remove: ["ul.highwire-figure-links", ".fig-links", ".highwire-figure .fig-expansion", "a.rev-xref-ref", ".cit-extra", ".section-nav", ".table-expansion", ".highwire-markup .ref-label-placeholder", ".panels-ajax-tab", ".author-tooltip", ".fragment-images .fig-inline-img-wrapper + a"]
  };

  const host = (...domains) => new RegExp(`(^|\\.)(${domains.map((d) => d.replace(/\./g, "\\.")).join("|")})$`, "i");

  AXR.SITES = [
    {
      id: "biorxiv", name: "bioRxiv", host: host("biorxiv.org", "medrxiv.org"), ...HIGHWIRE,
      fullText: () => {
        const p = location.pathname.replace(/\/$/, "");
        if (!/^\/content\/10\.\d+\//.test(p) || /\.full(-text)?$|\.pdf$|\.(article-info|supplementary-material|article-metrics)$/.test(p)) return null;
        return location.origin + p + ".full";
      }
    },
    {
      id: "chemrxiv", name: "ChemRxiv", host: host("chemrxiv.org"),
      wait: "h1, .article-title",
      abstract: ".abstract, [class*='abstract' i], section[aria-label*='abstract' i]"
    },
    {
      id: "pmc", name: "PubMed Central", host: host("pmc.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov"),
      body: "section.body.main-article-body, .main-article-body, #mc, .jig-ncbiinpagenav",
      abstract: "section.abstract, .abstract, #abstract1",
      refs: "section.ref-list li, .ref-list .ref-cit-blk, .ref-list li, section[id^='ref-list'] li",
      remove: [".pmc-sidenav", ".goto", ".fig-pop", ".object-id", "a.usa-link.usa-link--external.d-inline-block"]
    },
    {
      id: "europepmc", name: "Europe PMC", host: host("europepmc.org"),
      wait: "#fulltextcontent, .abstract",
      body: "#fulltextcontent, #article--full-text",
      abstract: "#abstract, .abstract",
      refs: "#reference-list li, .reference-list li, #fulltextcontent .ref-list li"
    },
    {
      id: "springernature", name: "Springer Nature",
      host: host("nature.com", "springer.com", "springeropen.com", "biomedcentral.com", "springermedizin.de", "palgrave.com"),
      body: ".c-article-body, [data-article-body]",
      abstract: "section[data-title='Abstract'] .c-article-section__content, #Abs1-content, .c-article-section__content--abstract, section[aria-labelledby='Abs1']",
      refs: ".c-article-references__item, ol.c-article-references > li",
      remove: [".c-article-section__figure-link", ".c-article-references__links", ".c-article-references__download", "section[data-title='About this article']", ".c-article-buy-box", ".c-ad", "[data-test='ad']", ".c-article-associated-content", ".c-pdf-download", ".c-reading-companion", ".c-article-recommendations", ".c-article-share-box", ".c-article-subject-list", ".c-bibliographic-information", ".c-article-section__figure-description[data-test='bottom-caption'] ~ a", "[data-test='article-access-message']", ".c-article__sub-heading--small + .c-article-access-provider"]
    },
    {
      id: "sciencedirect", name: "ScienceDirect", host: host("sciencedirect.com"),
      wait: "#body, .Body, .abstract",
      body: "#body, .Body",
      abstract: ".abstract.author, #abstracts .abstract.author, .Abstracts .abstract",
      refs: "ol.references > li, .bibliography li, section.bibliography .bib-reference",
      remove: [".download-link", ".download-links", ".figure-links", ".RelatedContent", ".article-toolbar", ".u-display-none", ".ReferenceLinks", ".reference-links", ".anchor-icon", ".tooltip"]
    },
    {
      id: "cell", name: "Cell Press", host: host("cell.com", "thelancet.com"),
      body: ".article__body, section#bodymatter, .fullText, .article-body",
      abstract: ".article__abstract, section#abstract, .abstract, .section-paragraph",
      refs: "ol.ref__list > li, .ref__list li, .references li, #references li",
      remove: [".ref__links", ".figure__links", ".figure-links", ".article-tools"]
    },
    {
      id: "wiley", name: "Wiley Online Library", host: host("wiley.com"),
      body: "section.article-section__full, .article-section__full",
      abstract: "section.article-section__abstract .article-section__content, .article-section__abstract .article-section__content, .article-section__abstract",
      refs: "section.article-section__references li, ul.rlist.separator li[data-bib-id], .article-section__references li",
      remove: [".figure-extra", ".accessDenialWidget", ".getFTR", ".inline-equation__label", ".figure__links", ".article-table-content .table-caption__links", ".extra-links", ".hidden", ".show-references-link", ".getFTR__content"]
    },
    { id: "acs", name: "ACS Publications", host: host("pubs.acs.org"), ...ATYPON },
    { id: "tandf", name: "Taylor & Francis Online", host: host("tandfonline.com"), ...ATYPON },
    { id: "sage", name: "SAGE Journals", host: host("journals.sagepub.com"), ...ATYPON },
    { id: "science", name: "Science", host: host("science.org"), ...ATYPON },
    { id: "pnas", name: "PNAS", host: host("pnas.org"), ...ATYPON },
    { id: "acm", name: "ACM Digital Library", host: host("dl.acm.org"), ...ATYPON },
    {
      id: "atypon", name: "Journal",
      host: host("annualreviews.org", "royalsocietypublishing.org", "ascelibrary.org", "epubs.siam.org", "journals.asm.org", "ahajournals.org",
        "journals.physiology.org", "liebertpub.com", "emerald.com", "karger.com", "thieme-connect.com", "jstage.jst.go.jp", "nejm.org", "journals.aps.org", "embopress.org", "worldscientific.com", "futuremedicine.com"),
      ...ATYPON
    },
    { id: "oup", name: "Oxford Academic", host: host("academic.oup.com"), ...SILVERCHAIR },
    {
      id: "silverchair", name: "Journal",
      host: host("jamanetwork.com", "pubs.aip.org", "ashpublications.org", "aacrjournals.org", "direct.mit.edu", "pubs.geoscienceworld.org", "iwaponline.com", "meridian.allenpress.com", "journals.ametsoc.org", "spiedigitallibrary.org"),
      ...SILVERCHAIR
    },
    {
      id: "highwire", name: "Journal",
      host: host("bmj.com", "jneurosci.org", "jcs.biologists.org", "genome.cshlp.org", "jimmunol.org", "physiology.org", "jci.org", "rupress.org", "asm.org"),
      ...HIGHWIRE
    },
    {
      id: "plos", name: "PLOS", host: host("journals.plos.org"),
      body: "#artText, .article-text",
      abstract: ".abstract, .abstract-content",
      refs: "ol.references > li",
      remove: [".figure-inline-download", ".figure-expand", ".find-nolinks", ".reflinks", "#figure-carousel-section", ".figcaption-footer"]
    },
    {
      id: "elife", name: "eLife", host: host("elifesciences.org"),
      body: ".article-body, main .content-container, main article",
      abstract: "#abstract, section[aria-labelledby='abstract'], .article-section--abstract",
      refs: "ol.reference-list > li, .reference-list__item, #references li",
      remove: [".asset-viewer-inline__header_panel", ".asset-viewer-inline__footer", ".speech-bubble", ".article-download-links-list", ".doi--asset"]
    },
    {
      id: "mdpi", name: "MDPI", host: host("mdpi.com"),
      body: ".html-body",
      abstract: ".art-abstract, .html-abstract",
      refs: ".html-references li, #html-references_list li, ol.html-xx li",
      remove: [".html-fig_show", ".html-table_show", ".html-caption .html-fig-download", ".html-cite-popup", ".html-table_wrap_discl", ".html-fn-popup", ".html-fig_wrap .html-fig-download"]
    },
    {
      id: "frontiers", name: "Frontiers", host: host("frontiersin.org"),
      wait: ".ArticleContent, .JournalFullText, .ArticleDetails",
      body: ".ArticleContent, .JournalFullText",
      abstract: ".JournalAbstract, .ArticleDetailsV4 [class*='abstract' i]",
      refs: ".References__item, .ref-list .References, div.References",
      // Citations are <span role="button" id="B12-button"> for the entry <li id="B12">.
      cite: ".ArticleReference[id$='-button']",
      citeTarget: (el) => el.id.replace(/-button$/, ""),
      remove: [".References .Scholar", ".ArticleLayoutHeader__info", ".notice-text"]
    },
    {
      id: "ieee", name: "IEEE Xplore", host: host("ieeexplore.ieee.org"),
      wait: "#article, .document-main, .abstract-text",
      body: "#article, .document-text, #BodyWrapper",
      abstract: ".abstract-text, .abstract-desktop-div",
      refs: "#references-section-container .reference-container, .reference-container, #references li",
      remove: [".ref-links-container", ".stats-reference-links-container", ".figure .figcaption-wrapper .ref-links-container", ".document-ft-section-header"]
    },
    {
      id: "iop", name: "IOPscience", host: host("iopscience.iop.org"),
      body: ".article-content, #article-content .article-text, .article-text",
      abstract: ".article-abstract, .wd-jnl-art-abstract",
      refs: ".references li, .reference, ol.references > li",
      remove: [".reference-links", ".mb-05.small", ".btn-multi-block"]
    },
    {
      // RSC's current platform is Silverchair (pubs.rsc.org/<journal>/article/…); the older
      // "articlehtml" pages are kept as a fallback.
      id: "rsc", name: "Royal Society of Chemistry", host: host("pubs.rsc.org"),
      body: `${SILVERCHAIR.body}, #pnlArticleContent, .article__body`,
      abstract: `${SILVERCHAIR.abstract}, .capsule__text`,
      refs: `${SILVERCHAIR.refs}, #pnlArticleContent ol li span[id^='cit'], .article__references li`,
      remove: [...SILVERCHAIR.remove, ".ref-links", ".link-list", ".btn--tiny"]
    },
    {
      id: "cambridge", name: "Cambridge Core", host: host("cambridge.org"),
      body: "#content-container .article-body, .article-body, #htmlContent",
      abstract: ".abstract, .abstract-content",
      refs: ".circle-list__item, ul.references li, #references-list li",
      remove: [".ref-link", ".links-list", ".figure-thumbnail .actions", ".fig-links"]
    },
    { id: "peerj", name: "PeerJ", host: host("peerj.com"), body: "main .article-body, #article-item-body, main article", refs: ".ref-list li, ul.references li" },
    { id: "f1000", name: "F1000Research", host: host("f1000research.com", "wellcomeopenresearch.org", "gatesopenresearch.org"), body: ".generated-article-body, .article-content", refs: ".references li, ol.references li" },
    { id: "researchsquare", name: "Research Square", host: host("researchsquare.com"), wait: "h1", body: ".article-body, #manuscript, main article" },
    { id: "preprints", name: "Preprints.org", host: host("preprints.org"), body: ".html-body, .manuscript-body", abstract: ".abstract-content, .html-abstract" },
    { id: "osf", name: "OSF Preprints", host: host("osf.io", "psyarxiv.com", "socarxiv.org"), wait: "h1" },
    { id: "ssrn", name: "SSRN", host: host("ssrn.com", "papers.ssrn.com"), abstract: ".abstract-text" },
    { id: "semanticscholar", name: "Semantic Scholar", host: host("semanticscholar.org") }
  ];

  AXR.siteFor = (hostname = location.hostname) => AXR.SITES.find((s) => s.host.test(hostname)) || null;
})();
