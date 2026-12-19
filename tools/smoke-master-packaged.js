const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const EXE = path.resolve(__dirname, "..", ".tools", "dist", "win-unpacked", "VOID Browser.exe");

async function waitUrlLoaded(app, needle, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await app.evaluate(({ BrowserWindow }, target) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      if (!w) return false;
      for (const v of w.contentView.children) {
        try {
          if (v.webContents.getURL().includes(target) && !v.webContents.isLoading()) return true;
        } catch {}
      }
      return false;
    }, needle);
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-pkg-master-"));
  const pageErrors = [];
  let app;
  try {
    app = await electron.launch({
      executablePath: EXE,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    let ui;
    for (let i = 0; i < 60; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ui) throw new Error("ui.html did not appear");
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3500);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(600);

    // Check AdBlock rules & state
    const st = await ui.evaluate(() => window.void.command("state"));

    // Open import panel & check category checkboxes + progress bar
    await ui.evaluate(() => window.void.command("panel", "import"));
    await ui.waitForTimeout(500);
    const importCheck = await ui.evaluate(() => ({
      catCount: document.querySelectorAll('[data-imp-cat]').length,
      hasProg: !!document.getElementById("importProg"),
      browserCards: document.querySelectorAll('[data-act="importBrowser"]').length,
    }));

    // Check extToolbar in Chrome (top) mode
    await ui.evaluate(() => {
      window.void.command("panel", "");
      window.void.command("prefs", { designProfile: "chrome" });
    });
    await ui.waitForTimeout(400);
    const extTbCheck = await ui.evaluate(() => ({
      profile: document.body.className,
      hasExtToolbar: !!document.getElementById("extToolbar"),
    }));

    // Check gradient editor in studio panel
    await ui.evaluate(() => window.void.command("panel", "studio"));
    await ui.waitForTimeout(350);
    const gradCheck = await ui.evaluate(() => ({
      hasGradCanvas: !!document.getElementById("gradCanvas"),
      switchCount: document.querySelectorAll('input[type="checkbox"][role="switch"]').length,
    }));

    // Visit example.com (no favicon -> universal globe SVG, no letter fallback!) and github.com (real favicon)
    await ui.evaluate(() => { window.void.command("panel", ""); window.void.command("go", "https://example.com/"); });
    const exOk = await waitUrlLoaded(app, "example.com", 15000);
    await ui.waitForTimeout(1500);
    const exTabCheck = await ui.evaluate(() => {
      const logoHtml = renderSiteLogo({ title: "Example", url: "https://example.com/" }, "ffTileCard");
      const activeTab = document.querySelector(".tab.on, .tab.active, .tab[aria-current='true']");
      return {
        globeFallback: logoHtml.includes("siteLogoGlobe") && !/>E</.test(logoHtml),
        activeTabHasSvgOrImg: !!activeTab?.querySelector("svg, img"),
        activeTabText: (activeTab?.textContent || "").trim().slice(0, 30),
      };
    });

    await ui.evaluate(() => { window.void.command("new"); window.void.command("go", "https://github.com/"); });
    const ghOk = await waitUrlLoaded(app, "github.com", 20000);
    await ui.waitForTimeout(2500);
    const st2 = await ui.evaluate(() => window.void.command("state"));
    const ghTab = st2.tabs.find((t) => (t.url || "").includes("github.com"));

    // Close to flush favicon-cache.json
    await app.close();
    app = null;

    const profileDir = path.join(tmp, "VOID Profile");
    const favCachePath = path.join(profileDir, "favicon-cache.json");
    const favCacheExists = fs.existsSync(favCachePath);
    const favCacheKeys = favCacheExists ? Object.keys(JSON.parse(fs.readFileSync(favCachePath, "utf8"))) : [];

    console.log("PACKAGED MASTER SMOKE:", JSON.stringify({
      adblockEnabled: st.prefs?.adblockEnabled,
      adblockRules: st.adblock?.rules ?? st.adblock?.filters ?? null,
      adblockObj: st.adblock,
      importCheck,
      extTbCheck,
      gradCheck,
      exOk,
      exTabCheck,
      ghOk,
      ghHasFavicon: !!(ghTab && ghTab.favicon),
      favCacheExists,
      favCacheKeys,
      pageErrors,
    }, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
