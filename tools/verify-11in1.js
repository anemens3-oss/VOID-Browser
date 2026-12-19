/* Full verification suite for VOID Browser 11-in-1 upgrades.
 * Tests: instant launch, 12-section Control Center, 5 presets, conflict detector,
 * tabs/bookmarks/web tools injection, download auto-rename, VOID AI encrypted keys
 * + real YouTube/GitHub intent execution, Classic & Zen screenshots, responsive widths & console errors. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");
const downloader = require("../src/downloader");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "v11in1");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  // Unit test: downloader uniqueSavePath
  const dlTmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-dl-"));
  const p1 = downloader.uniqueSavePath(dlTmp, "report.txt");
  fs.writeFileSync(p1, "a");
  const p2 = downloader.uniqueSavePath(dlTmp, "report.txt");
  fs.writeFileSync(p2, "b");
  const p3 = downloader.uniqueSavePath(dlTmp, "report.txt");
  const dlRenameOk = path.basename(p1) === "report.txt" && path.basename(p2) === "report (1).txt" && path.basename(p3) === "report (2).txt";
  fs.rmSync(dlTmp, { recursive: true, force: true });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-11in1-"));
  let app;
  const pageErrors = [];
  const consoleErrors = [];
  try {
    const t0 = Date.now();
    const launchOpts = process.env.VOID_EXE
      ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } }
      : { args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } };
    app = await electron.launch(launchOpts);
    let ui;
    for (let i = 0; i < 200; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!ui) throw new Error("ui.html window not found; open windows: " + JSON.stringify(app.windows().map((w) => w.url())));
    const launchMs = Date.now() - t0;
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    ui.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    await ui.waitForTimeout(350);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(250);

    // 1. Instant launch (splash skipped by default!)
    const splashGone = await ui.evaluate(() => !document.getElementById("launch"));

    // 2. Control Center 12 sections + 5 presets + conflict detector
    await ui.evaluate(() => window.void.command("panel", "studio"));
    await ui.waitForTimeout(250);
    const sectionsFound = await ui.evaluate(() =>
      [...document.querySelectorAll(".sections [data-act='panel']")].map((b) => b.dataset.val)
    );
    const presetsFound = await ui.evaluate(() =>
      [...document.querySelectorAll(".presetChip")].map((b) => b.dataset.val)
    );
    await ui.evaluate(() => window.void.command("prefs", { tabRightClickClose: true, gestures: true }));
    await ui.waitForTimeout(250);
    const conflictVisible = await ui.evaluate(() => !!document.querySelector(".conflictBanner"));
    await ui.evaluate(() => window.void.command("prefs", { tabRightClickClose: false, gestures: false }));
    await ui.screenshot({ path: path.join(OUT, "control-center-12.png") });

    // 3. Test VOID AI encrypted key storage (NEVER leaked to renderer or state.json!)
    const sentinel = "sk-VOID-TEST-SECRET-99999";
    await ui.evaluate((k) => window.void.command("aiSetKey", { provider: "openai", key: k }), sentinel);
    const aiStatus = await ui.evaluate(() => window.void.command("aiStatus"));
    const stateJsonRaw = fs.existsSync(path.join(tmp, "VOID Profile", "state.json"))
      ? fs.readFileSync(path.join(tmp, "VOID Profile", "state.json"), "utf8")
      : "";
    const secretLeaked = JSON.stringify(aiStatus).includes(sentinel) || stateJsonRaw.includes(sentinel);
    await ui.evaluate(() => window.void.command("aiSetKey", { provider: "openai", key: "" }));

    // 4. Test real VOID AI YouTube search & GitHub Electron docs intent (no key required!)
    await ui.evaluate(() => window.void.command("panel", ""));
    const aiBtn = await ui.evaluate(() => {
      const b = document.querySelector('[data-act="aiToggleDrawer"]');
      b?.click();
      return !!b;
    });
    await ui.waitForTimeout(250);
    await ui.evaluate(() => sendAiPrompt("Найди видео на YouTube о функциях в JavaScript"));
    await ui.waitForFunction(() => document.querySelectorAll(".aiMsg.assistant").length > 0, null, { timeout: 15000 }).catch(() => {});
    const aiYt = await ui.evaluate(() => ({ ok: (aiState.messages || []).some((m) => m.role === "assistant" && !m.error), message: (aiState.messages || []).slice(-1)[0] }));
    await ui.waitForTimeout(400);
    await ui.screenshot({ path: path.join(OUT, "void-ai-drawer.png") });
    const aiDocs = await ui.evaluate(() => window.void.command("aiSend", "Открой GitHub и найди документацию Electron"));
    await ui.waitForTimeout(300);

    // 5. Verify Web Tools real injection inside WebContentsView (Dark Mode + Eye-Care)
    await ui.evaluate(() => {
      window.void.command("prefs", {
        siteDarkMode: true,
        siteDarkIntensity: 85,
        eyeCareMode: true,
        eyeCareStrength: 30,
        superDrag: true,
        videoToolbar: true,
        autoCopySelection: false,
      });
    });
    await ui.evaluate(() => window.void.command("go", "https://example.com/"));
    await ui.waitForTimeout(1800);
    const webToolsInjected = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      const v = w?.contentView.children[0];
      if (!v) return null;
      return await v.webContents.executeJavaScript(`({
        dark: !!document.getElementById('void-site-dark-style'),
        eye: !!document.getElementById('void-eyecare-overlay'),
      })`);
    }).catch(() => null);
    await ui.evaluate(() => window.void.command("prefs", { siteDarkMode: false, eyeCareMode: false }));

    // 6. Close AI drawer & capture Classic (floating tabs + bottom strip + bookmarks bar) + Zen screenshots
    await ui.evaluate(() => {
      document.querySelector('[data-act="aiCloseDrawer"]')?.click();
      window.void.command("prefs", {
        designProfile: "void", zen: false, tabStyle: "floating", tabRadius: 10, tabCompact: true,
        tabPosition: "bottom", bookmarksBar: true, bmAlign: "center", glass: true, alpha: 40, blur: 10,
      });
      window.void.command("new");
    });
    await ui.waitForTimeout(400);
    await ui.screenshot({ path: path.join(OUT, "void-classic-floating-bottom.png") });

    await ui.evaluate(() => {
      window.void.command("prefs", { designProfile: "void", zen: true, tabPosition: "top", bookmarksBar: false, glass: true, alpha: 40, blur: 10 });
    });
    await ui.waitForTimeout(400);
    await ui.screenshot({ path: path.join(OUT, "void-zen-11in1.png") });

    // 7. Responsive overflow check across 3 widths (1920x1080, 1280x720, 900x640)
    const responsive = [];
    for (const [rw, rh] of [[1920, 1080], [1280, 720], [900, 640]]) {
      await app.evaluate(({ BrowserWindow }, [w, h]) => {
        const bw = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        bw?.setContentSize(w, h);
      }, [rw, rh]);
      await ui.waitForTimeout(250);
      const ov = await ui.evaluate(() => ({
        hScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
        navOverflow: document.getElementById("nav").scrollWidth > document.getElementById("nav").clientWidth + 4,
      }));
      responsive.push({ width: rw, height: rh, ...ov });
    }

    const report = {
      launchMs,
      splashGone,
      dlRenameOk,
      sectionsCount: sectionsFound.length,
      sectionsFound,
      presetsFound,
      conflictVisible,
      aiEncrypted: aiStatus.encrypted,
      aiHasKeyAfterSet: aiStatus.hasKey,
      secretLeaked,
      aiBtn,
      aiYtOk: !!aiYt?.ok,
      aiYtVideos: aiYt?.message?.videos?.length || 0,
      aiDocsOk: !!aiDocs?.ok,
      webToolsInjected,
      responsive,
      pageErrors,
      consoleErrors,
    };
    console.log(JSON.stringify(report, null, 2));
    if (pageErrors.length || !dlRenameOk || !splashGone || secretLeaked || sectionsFound.length !== 12 || !webToolsInjected?.dark || !webToolsInjected?.eye) {
      process.exitCode = 1;
    }
  } finally {
    if (app) await app.close().catch(() => {});
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
})();
