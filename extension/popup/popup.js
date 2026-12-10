(async () => {
  let s = await AXR.loadSettings();
  AXR.applySettings(s);
  AXR.onSettings((n) => { s = n; AXR.applySettings(n); });
  const { host, root } = AXR.shadowHost("div");
  document.body.append(host);

  // The current tab (opening the popup grants access to it via activeTab).
  let tab = null;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch {}
  let url = null;
  try { url = tab?.url ? new URL(tab.url) : null; } catch {}
  const web = url && /^https?:$/.test(url.protocol);
  const arxiv = web && /(^|\.)(arxiv\.org|ar5iv\.org)$/.test(url.hostname);

  if (web && !arxiv) {
    const box = document.createElement("div");
    box.className = "panel pagebox";
    box.innerHTML = `<button class="btn solid" type="button" style="width:100%;height:40px">${AXR.icons.book}<span class="lbl">Open this page in PaperFolio</span></button>
      <div class="hint">Or press <b>Alt+Shift+R</b> on any article page</div>`;
    box.querySelector("button").onclick = async () => {
      const r = await AXR.ask({ type: "toggleReader", tabId: tab.id });
      if (r.ok) window.close();
      else box.querySelector(".hint").textContent = "This page can’t be opened in the reader.";
    };
    root.append(box);
    const st = document.createElement("style");
    st.textContent = `.pagebox{padding:16px 18px 4px}.pagebox .hint{margin-top:8px;font-size:12px;color:var(--muted);text-align:center}`;
    root.append(st);
  }
  AXR.renderSettingsPanel(root, { context: "popup", site: web && !arxiv ? url.hostname : null });
})();
