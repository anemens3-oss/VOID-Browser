/* Downloads & compiles real EasyList + EasyPrivacy + RUAdList + Peter Lowe filter lists
 * into a fast serialized Ghostery ElectronBlocker binary bundled inside src/assets/. */
const fs = require("node:fs");
const path = require("node:path");
const { ElectronBlocker } = require("@ghostery/adblocker-electron");

const LISTS = [
  "https://easylist.to/easylist/easylist.txt",
  "https://easylist.to/easylist/easyprivacy.txt",
  "https://easylist-downloads.adblockplus.org/ruadlist+easylist.txt",
  "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext",
];

// Extra Russian RSya / Yandex Direct / AdFox / gdz.ru / interstitial rules
const EXTRA_RULES = [
  "||yandex.ru/ads/^",
  "||an.yandex.ru^",
  "||yabs.yandex.ru^",
  "||yandexadexchange.net^",
  "||adfox.ru^",
  "||banners.adfox.ru^",
  "||avatars.mds.yandex.net/get-direct/^",
  "||avatars.mds.yandex.net/get-canvas/^",
  "||avatars.mds.yandex.net/get-adfox/^",
  "||avatars.mds.yandex.net/get-zen_doc/^",
  "||avatars.mds.yandex.net/get-yabs_performance/^",
  "||bs.yandex.ru^",
  "||mc.yandex.ru^",
  "||mc.yandex.com^",
  "||awaps.yandex.net^",
  "||cdn.yandex.ru/ads/^",
  "||yastatic.net/partner-code-bundles/^",
  "||yastatic.net/safeframe-bundles/^",
  "||relap.io^",
  "||smi2.ru^",
  "||begun.ru^",
  "||marketgid.com^",
  "||lentainform.com^",
  "||directadvert.ru^",
  "||tizer.net^",
  "||traforet.com^",
  "||admixer.net^",
  "||adriver.ru^",
  "||soloway.ru^",
  "||hybrid.ai^",
  "||my.com/ads/^",
  "||target.my.com^",
  "||top-fwz1.mail.ru^",
  "||rs.mail.ru^",
  "||ads.vk.com^",
  "||doubleclick.net^",
  "||googlesyndication.com^",
  "||googleadservices.com^",
  "||google-analytics.com^",
  "||googletagmanager.com^",
  "||taboola.com^",
  "||outbrain.com^",
  "||mgid.com^",
  "||criteo.com^",
  "||criteo.net^",
  "||pubmatic.com^",
  "||rubiconproject.com^",
  "||adnxs.com^",
  "||openx.net^",
  "||popads.net^",
  "||propellerads.com^",
  "##[id^=\"yandex_rtb\"]",
  "##[id^=\"adfox_\"]",
  "##yatag",
  "##.yap-yandex_rtb",
  "##div[class*=\"rtb-block\"]",
  "##div[class*=\"DirectBanner\"]",
  "##div[class*=\"yandex-adaptive\"]",
  "##div[data-testid=\"ad\"]",
  "##.adsbygoogle",
  "##ins.adsbygoogle",
  "##div[id^=\"google_ads_iframe\"]",
  "##div[data-ad-slot]",
  "##.over-modal",
  "gdz.ru##div[id*=\"yandex_rtb\"]",
  "gdz.ru##div[class*=\"adv\"]",
  "gdz.ru##div[class*=\"banner\"]",
  "gdz.ru##div[class*=\"fullscreen\"]",
  "gdz.ru##.over-modal",
];

(async () => {
  const parts = [];
  const fetchedSources = [];
  for (const url of LISTS) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) {
        const text = await res.text();
        console.log("FETCHED", url, Math.round(text.length / 1024), "KB");
        parts.push(text);
        fetchedSources.push(path.basename(url.split("?")[0]));
      } else {
        console.warn("SKIP", url, "HTTP", res.status);
      }
    } catch (e) {
      console.warn("ERR", url, e.message);
    }
  }
  const full = [...parts, EXTRA_RULES.join("\n")].join("\n");
  const lines = full.split(/\r?\n/).filter((l) => l && !l.startsWith("!") && !l.startsWith("["));
  console.log("COMPILING", lines.length, "rules from", fetchedSources.join(", "));
  const blocker = ElectronBlocker.parse(full, {
    enableCompression: true,
    loadCosmeticFilters: true,
    loadNetworkFilters: true,
  });
  const outBin = path.resolve(__dirname, "../src/assets/adblock-engine.bin");
  const outMeta = path.resolve(__dirname, "../src/assets/adblock-meta.json");
  fs.mkdirSync(path.dirname(outBin), { recursive: true });
  const serialized = blocker.serialize();
  fs.writeFileSync(outBin, serialized);
  const meta = {
    rulesCount: lines.length,
    sources: fetchedSources,
    source: fetchedSources.length ? "easylist+easyprivacy+ruadlist" : "builtin",
    compiledAt: new Date().toISOString().slice(0, 16).replace("T", " "),
    bytes: serialized.byteLength,
  };
  fs.writeFileSync(outMeta, JSON.stringify(meta, null, 2));
  console.log("DONE:", JSON.stringify(meta));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
