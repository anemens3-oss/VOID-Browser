/* Baseline & post-fix YouTube performance + 5-site favicon + tab-switch benchmark */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");

async function waitMain(app) {
  for (let i = 0; i < 60; i++) {
    const w = app.windows().find((x) => x.url().includes("ui.html"));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Main ui.html not found");
}

async function waitUrlLoaded(app, needle, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await app.evaluate(async ({ BrowserWindow }, target) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      if (!w) return null;
      for (const v of w.contentView.children) {
        try {
          const u = v.webContents.getURL();
          if (u.includes(target) && !v.webContents.isLoading()) {
            const perf = await v.webContents.executeJavaScript(`(() => {
              const nav = performance.getEntriesByType('navigation')[0];
              const imgs = [...document.querySelectorAll('img')];
              const loadedImgs = imgs.filter(i => i.complete && i.naturalWidth > 0).length;
              return {
                title: document.title,
                readyState: document.readyState,
                ttfb: nav ? Math.round(nav.responseStart - nav.startTime) : null,
                dcl: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null,
                load: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
                imgs: imgs.length,
                loadedImgs,
              };
            })()`);
            return { url: u, ...perf };
          }
        } catch {}
      }
      return null;
    }, needle);
    if (res && res.readyState === "complete") return { wallMs: Date.now() - start, ...res };
    await new Promise((r) => setTimeout(r, 250));
  }
  return { timeout: true, wallMs: Date.now() - start };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-yt-"));
  let app;
  try {
    const tLaunch = Date.now();
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    const ui = await waitMain(app);
    const gpuInfo = await app.evaluate(async ({ app: a }) => ({
      chrome: process.versions.chrome,
      electron: process.versions.electron,
      gpu: a.getGPUFeatureStatus(),
    }));
    console.log("RUNTIME:", JSON.stringify({ launchMs: Date.now() - tLaunch, ...gpuInfo }));

    await ui.waitForTimeout(3300);
    await ui.evaluate(() => window.void.command("welcome"));

    // 1. Cold YouTube load
    const tCold = Date.now();
    await ui.evaluate(() => window.void.command("go", "https://www.youtube.com/"));
    const cold = await waitUrlLoaded(app, "youtube.com", 30000);
    console.log("YT COLD:", JSON.stringify({ wallTotalMs: Date.now() - tCold, ...cold }));

    // 2. Warm reload YouTube
    const tReload = Date.now();
    await ui.evaluate(() => window.void.command("reload"));
    await new Promise((r) => setTimeout(r, 300));
    const warm = await waitUrlLoaded(app, "youtube.com", 30000);
    console.log("YT RELOAD:", JSON.stringify({ wallTotalMs: Date.now() - tReload, ...warm }));

    // 3. New tab YouTube + 4 other sites for favicon verification
    const sites = [
      ["youtube", "https://www.youtube.com/"],
      ["google", "https://www.google.com/"],
      ["github", "https://github.com/"],
      ["wikipedia", "https://www.wikipedia.org/"],
      ["example", "https://example.com/"],
    ];
    for (const [label, url] of sites) {
      await ui.evaluate((u) => {
        window.void.command("new");
        window.void.command("go", u);
      }, url);
      await waitUrlLoaded(app, new URL(url).hostname, 20000);
    }
    // Wait for async favicon fetches
    await ui.waitForTimeout(3500);
    const st = await ui.evaluate(() => window.void.command("state"));
    console.log("TAB COUNT & WC:", JSON.stringify({
      tabs: st.tabs.length,
      wcCount: await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        return w.contentView.children.length;
      }),
    }));
    const favReport = st.tabs.slice(-5).map((t) => ({
      url: t.url,
      title: (t.title || "").slice(0, 40),
      hasFavicon: !!t.favicon,
      faviconPrefix: t.favicon ? t.favicon.slice(0, 32) : "",
    }));
    console.log("FAVICONS 5 SITES:", JSON.stringify(favReport));

    // 4. Tab switching speed across 5 tabs
    const switchTimes = [];
    for (const t of st.tabs.slice(-5)) {
      const ts = Date.now();
      await ui.evaluate((id) => window.void.command("select", id), t.id);
      await ui.waitForTimeout(40);
      switchTimes.push(Date.now() - ts);
    }
    console.log("TAB SWITCH MS:", JSON.stringify(switchTimes));

    // 5. Check blocked requests & cosmetic CSS timing
    const abInfo = await ui.evaluate(async () => (await window.void.command("state")).adblock);
    console.log("ADBLOCK AFTER YT:", JSON.stringify(abInfo));

    // 6. Check main-process event-loop / child WebContents count
    const wcList = await app.evaluate(({ webContents }) => webContents.getAllWebContents().map((wc) => ({
      type: wc.getType(),
      url: (wc.getURL() || "").slice(0, 60),
    })));
    console.log("ALL WEBCONTENTS:", JSON.stringify({ count: wcList.length, list: wcList }));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
