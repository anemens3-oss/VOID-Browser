(() => {
  if (document.getElementById("void-cookie-shield")) return;
  const s = document.createElement("style");
  s.id = "void-cookie-shield";
  s.textContent = `
    #onetrust-consent-sdk, #CybotCookiebotDialog, .cookie-banner, .cookie-consent,
    .cookie-notice, .cc-window, [id*="cookie-banner" i], [class*="cookie-banner" i],
    [class*="cookieConsent" i], .qc-cmp2-container { display: none !important; }
  `;
  (document.head || document.documentElement).appendChild(s);
})();
