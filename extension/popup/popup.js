(async () => {
  let s = await AXR.loadSettings();
  AXR.applySettings(s);
  AXR.onSettings((n) => { s = n; AXR.applySettings(n); });
  const { host, root } = AXR.shadowHost("div");
  document.body.append(host);
  AXR.renderSettingsPanel(root, { context: "popup" });
})();
