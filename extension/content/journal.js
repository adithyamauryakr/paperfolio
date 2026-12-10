// Journal & preprint pages: when the page is an article, offer the reader (a "Reader view"
// button) or open it automatically, per the user's settings. Also injected on demand into any
// page from the toolbar popup / keyboard shortcut.
(() => {
  if (globalThis.__axrJournal) return;
  globalThis.__axrJournal = true;
  const AXR = globalThis.AXR;
  if (!AXR?.extractArticle) return;

  const host = location.hostname;
  const offKey = () => "axr-journal-off:" + location.pathname;
  const tempOff = () => { try { return sessionStorage.getItem(offKey()) === "1"; } catch { return false; } };
  const setTempOff = (v) => { try { v ? sessionStorage.setItem(offKey(), "1") : sessionStorage.removeItem(offKey()); } catch {} };

  let settings = null;
  let reader = null, opening = false, pill = null, dismissed = false;
  const ready = AXR.loadSettings().then((s) => { settings = s; });

  const accent = () => (AXR.ACCENTS[settings?.accent] || AXR.ACCENTS.crimson)[0];
  const hidePill = () => { pill?.remove(); pill = null; };
  const showPill = () => {
    if (pill || reader || dismissed || !settings?.journals) return;
    pill = AXR.createPill({
      label: "Reader view",
      title: "Read this article in PaperFolio (Alt+Shift+R)",
      accent: accent(),
      onClick: () => open({ manual: true }),
      onDismiss: () => { pill = null; dismissed = true; }
    });
  };

  const waitFor = (sel, ms) => new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      let hit = null;
      try { hit = document.querySelector(sel); } catch {}
      if (hit || Date.now() - t0 > ms) return resolve(hit);
      setTimeout(tick, 250);
    };
    tick();
  });

  // A modal <dialog> (cookie consent, survey, sign-in) makes everything else on the page inert,
  // the reader included, and the reader would hide the dialog itself. So the reader waits for the
  // site's dialog to be answered, and steps aside if one opens while reading.
  const openModal = () => [...document.querySelectorAll("dialog[open]")].find((d) => d.matches(":modal")) || null;
  let waitingFor = null;
  function afterModal(dlg, manual) {
    if (waitingFor === dlg) return;
    waitingFor = dlg;
    if (manual) AXR.toast("Answer the site’s dialog first; the reader opens right after");
    const done = () => {
      waitingFor = null;
      clearInterval(poll);
      setTimeout(() => (openModal() ? afterModal(openModal(), false) : open({ manual })), 60);
    };
    dlg.addEventListener("close", done, { once: true });
    // Some sites remove the dialog instead of closing it.
    const poll = setInterval(() => { if (!dlg.isConnected || !dlg.matches(":modal")) { dlg.removeEventListener("close", done); done(); } }, 1000);
  }
  let stepAside = false;
  new MutationObserver(() => {
    const dlg = reader && openModal();
    if (!dlg) return;
    stepAside = true;
    reader.close();
    stepAside = false;
    afterModal(dlg, false);
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"] });

  async function open({ manual = false } = {}) {
    await ready;
    if (reader || opening) return;
    const dlg = openModal();
    if (dlg) return afterModal(dlg, manual);
    opening = true;
    hidePill();
    try {
      const site = AXR.siteFor(host);
      if (site?.wait) await waitFor(site.wait, manual ? 1500 : 5000);
      let art = null;
      try { art = AXR.extractArticle(document, site); } catch (e) { console.error("[PaperFolio]", e); }
      if (art) console.info("[PaperFolio] extracted", art.stats, "— if citations don’t link, run copy(AXR.debugCites()) here");
      if (!art || (!art.full && !art.abstract)) {
        if (manual) AXR.toast("Couldn’t find an article on this page");
        else showPill();
        return;
      }
      setTempOff(false);
      reader = await AXR.openReader(art, {
        settings,
        onClose: () => {
          reader = null;
          if (stepAside) return;
          if (AXR.autoOpenFor(settings, host)) setTempOff(true);
          showPill();
        }
      });
    } finally {
      opening = false;
    }
  }
  const close = () => reader?.close();
  const toggle = () => (reader ? close() : open({ manual: true }));
  AXR.journal = { open, close, toggle };

  // Detection; client-rendered sites may add their meta tags late, so look again a few times.
  async function check(attempt = 0) {
    await ready;
    if (!settings.journals || reader) return;
    if (!AXR.looksLikeArticle(document)) {
      const delays = [700, 1500, 3000, 6000];
      if (attempt < delays.length) setTimeout(() => check(attempt + 1), delays[attempt]);
      return;
    }
    let forced = false;
    try { forced = sessionStorage.getItem("axr-open-next") === "1"; sessionStorage.removeItem("axr-open-next"); } catch {}
    if (forced || (AXR.autoOpenFor(settings, host) && !tempOff())) open();
    else showPill();
  }

  ready.then(() => {
    AXR.onSettings((s) => {
      const prev = settings;
      settings = s;
      if (!s.journals && prev.journals) { close(); hidePill(); return; }
      if (s.journals && !prev.journals) check();
      reader?.update(s);
    });
    check();
  });

  // Single-page sites change the article without a page load.
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    close();
    hidePill();
    dismissed = false;
    check();
  }, 1000);
})();
