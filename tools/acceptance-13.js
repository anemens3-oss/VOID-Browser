/* Full 13-Point Acceptance Test Suite (REAL execution, zero fake passes) */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const PROFILES = ["chrome", "firefox", "edge", "safari", "opera", "opera-gx", "brave", "vivaldi", "arc", "zen", "void"];
const THEMES = ["default", "obsidian", "ocean", "amethyst", "emerald", "amber", "ruby", "sunset", "nord", "paper-light"];

async function waitMain(app) {
  for (let i = 0; i < 60; i++) {
    const w = app.windows().find((x) => x.url().includes("ui.html"));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("ui.html not found");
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
              return {
                title: document.title,
                readyState: document.readyState,
                ttfb: nav ? Math.round(nav.responseStart - nav.startTime) : null,
                dcl: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null,
                load: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-acc13-"));
  const report = {};
  let app;
  const pageErrors = [];
  try {
    // === SESSION 1 ===
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    let ui = await waitMain(app);
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3300);
    await ui.evaluate(() => window.void.command("welcome"));

    // T1: YouTube Cold & Warm Load
    const tCold = Date.now();
    await ui.evaluate(() => window.void.command("go", "https://www.youtube.com/"));
    const ytCold = await waitUrlLoaded(app, "youtube.com", 30000);
    report.T1_ytCold = { wallTotalMs: Date.now() - tCold, ...ytCold };

    const tWarm = Date.now();
    await ui.evaluate(() => window.void.command("reload"));
    await new Promise((r) => setTimeout(r, 300));
    const ytWarm = await waitUrlLoaded(app, "youtube.com", 30000);
    report.T1_ytReload = { wallTotalMs: Date.now() - tWarm, ...ytWarm };

    // T2: YouTube video playback check (real watch page)
    await ui.evaluate(() => window.void.command("go", "https://www.youtube.com/watch?v=aqz-KE-bpKQ"));
    await waitUrlLoaded(app, "watch?v=", 30000);
    await new Promise((r) => setTimeout(r, 2500));
    report.T2_ytVideo = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      for (const v of w.contentView.children) {
        if (v.webContents.getURL().includes("watch?v=")) {
          return await v.webContents.executeJavaScript(`(() => {
            const vid = document.querySelector('video');
            if (!vid) return { found: false };
            return { found: true, readyState: vid.readyState, paused: vid.paused, duration: Math.round(vid.duration || 0), videoW: vid.videoWidth, currentTime: Number((vid.currentTime || 0).toFixed(2)) };
          })()`);
        }
      }
      return { found: false };
    });

    // T3 & T4: 5 sites in 5 tabs + real favicons (no letters!)
    const sites = [
      "https://www.youtube.com/",
      "https://www.google.com/",
      "https://github.com/",
      "https://www.wikipedia.org/",
      "https://example.com/",
    ];
    for (const url of sites) {
      await ui.evaluate((u) => { window.void.command("new"); window.void.command("go", u); }, url);
      await waitUrlLoaded(app, new URL(url).hostname, 20000);
    }
    await ui.waitForTimeout(3000);
    const stTabs = await ui.evaluate(() => window.void.command("state"));
    report.T3_fiveTabs = stTabs.tabs.length;
    report.T4_favicons = stTabs.tabs.slice(-5).map((t) => ({
      host: (() => { try { return new URL(t.url).hostname; } catch { return t.url; } })(),
      hasFavicon: !!t.favicon,
      isRealImg: t.favicon.startsWith("data:image/"),
    }));
    // Confirm zero bare-letter fallback inside renderSiteLogo
    report.T4_noLetterFallback = await ui.evaluate(() => {
      const html = renderSiteLogo({ title: "Example", url: "https://example.com/" }, "ffTileCard");
      return html.includes("siteLogoGlobe") && !/>E</.test(html);
    });

    // T6, T7, T8: Real Imports (Chrome history, Firefox bookmarks, Opera GX bookmarks+history)
    report.T6_importChrome = await ui.evaluate(() => window.void.command("importBrowser", { id: "chrome:Default", categories: { bookmarks: true, history: true, settings: false } }));
    report.T7_importFirefox = await ui.evaluate(() => window.void.command("importBrowser", { id: "firefox:z1cmz5te.default-release", categories: { bookmarks: true, history: true, settings: false } }));
    report.T8_importOperaGX = await ui.evaluate(() => window.void.command("importBrowser", { id: "opera-gx:Default", categories: { bookmarks: true, history: true, settings: false } }));
    const afterImp = await ui.evaluate(() => window.void.command("state"));
    report.T8_stateAfterImport = { bookmarks: afterImp.bookmarks.length, history: afterImp.history.length };

    // T9: Real Chrome Web Store CRX install (uBlock Origin Lite) + icon + toolbar + permissions
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
    report.T9_cwsInstall = await ui.evaluate(() => window.void.command("installCws", "ddkjiahejlhfcafbddmgiahcphecmpfh"));
    await ui.waitForTimeout(400);
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "chrome" }));
    await ui.waitForTimeout(400);
    report.T9_extToolbar = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      const ext = st.extensions.find((x) => x.id === "cws-ddkjiahejlhfcafbddmgiahcphecmpfh");
      return {
        installed: !!ext?.installed,
        enabled: !!ext?.enabled,
        hasIconData: !!ext?.iconData,
        permCount: ext?.permissions?.length || 0,
        toolbarButtons: document.querySelectorAll("#extToolbar .extTbBtn").length,
      };
    });

    // T11: Disable -> verify removed from session -> Enable -> verify reloaded
    await ui.evaluate(() => window.void.command("addon", { id: "cws-ddkjiahejlhfcafbddmgiahcphecmpfh", op: "disable" }));
    const disabledCnt = await app.evaluate(({ session }) => session.fromPartition("persist:void").extensions.getAllExtensions().length);
    await ui.evaluate(() => window.void.command("addon", { id: "cws-ddkjiahejlhfcafbddmgiahcphecmpfh", op: "enable" }));
    const enabledCnt = await app.evaluate(({ session }) => session.fromPartition("persist:void").extensions.getAllExtensions().length);
    report.T11_extToggle = { disabledCnt, enabledCnt };

    // T12 & T13: All 11 design profiles & all 10 color schemes
    const profileOk = [];
    for (const pr of PROFILES) {
      await ui.evaluate((id) => window.void.command("prefs", { designProfile: id }), pr);
      await ui.waitForTimeout(120);
      const cls = await ui.evaluate(() => document.body.className);
      profileOk.push(cls.includes(`profile-${pr}`));
    }
    const themeOk = [];
    for (const th of THEMES) {
      await ui.evaluate((id) => window.void.command("prefs", { colorScheme: id }), th);
      await ui.waitForTimeout(100);
      const cls = await ui.evaluate(() => document.body.className);
      themeOk.push(cls.includes(`scheme-${th}`));
    }
    report.T12_all11Profiles = { passed: profileOk.filter(Boolean).length, total: PROFILES.length };
    report.T13_all10Themes = { passed: themeOk.filter(Boolean).length, total: THEMES.length };

    // Close Session 1 cleanly (persists state.json, addons.json, favicon-cache.json)
    await app.close();
    app = null;

    // === SESSION 2 (RESTART PERSISTENCE: T5 & T10) ===
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    ui = await waitMain(app);
    ui.on("pageerror", (e) => pageErrors.push("S2:" + e.message));
    await ui.waitForTimeout(3400);
    const s2 = await ui.evaluate(() => window.void.command("state"));
    const s2Exts = await app.evaluate(({ session }) =>
      session.fromPartition("persist:void").extensions.getAllExtensions().map((e) => ({ name: e.name, version: e.version }))
    );
    report.T5_restartPersistence = {
      tabsRestored: s2.tabs.length,
      tabsWithFavicons: s2.tabs.filter((t) => !!t.favicon).length,
      bookmarksRestored: s2.bookmarks.length,
      historyRestored: s2.history.length,
      favCacheFileExists: fs.existsSync(path.join(tmp, "VOID Profile", "favicon-cache.json")),
    };
    report.T10_extAfterRestart = { loadedCount: s2Exts.length, exts: s2Exts };
    report.pageErrors = pageErrors;
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
