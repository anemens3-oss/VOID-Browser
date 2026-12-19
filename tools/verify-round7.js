/* Round 7 verification: real Chrome Web Store CRX install, 0% alpha / 0px blur glass,
 * and effortless window drag regions. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "round7");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r7-"));
  let app;
  try {
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });

    let ui;
    for (let i = 0; i < 40; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ui) throw new Error("ui.html not found");
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3600);

    // 1. Test crystal-clear Glass (alpha=0, blur=0, dim=0) on Zen + wallpaper
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, dim: 0, collapsed: false });
      await window.void.command("background", "art-1");
      await window.void.command("panel", "");
    });
    await ui.waitForTimeout(600);
    const zeroGlassCheck = await ui.evaluate(() => {
      const rail = document.getElementById("rail");
      const titlebar = document.getElementById("titlebar");
      const csRail = getComputedStyle(rail);
      const csTitle = getComputedStyle(titlebar);
      const btn = rail.querySelector(".railFoot button");
      return {
        hasZeroGlassClass: document.body.classList.contains("zeroGlass"),
        railBg: csRail.backgroundColor,
        railBackdrop: csRail.backdropFilter,
        railBoxShadow: csRail.boxShadow,
        titleRegion: csTitle.appRegion || csTitle.webkitAppRegion,
        railFlexRegion: getComputedStyle(rail.querySelector(":scope > .flex")).appRegion || getComputedStyle(rail.querySelector(":scope > .flex")).webkitAppRegion,
        railSpaceRegion: getComputedStyle(rail.querySelector(".space")).appRegion || getComputedStyle(rail.querySelector(".space")).webkitAppRegion,
        railFootRegion: getComputedStyle(rail.querySelector(".railFoot")).appRegion || getComputedStyle(rail.querySelector(".railFoot")).webkitAppRegion,
        footBtnRegion: btn ? (getComputedStyle(btn).appRegion || getComputedStyle(btn).webkitAppRegion) : null,
      };
    });
    console.log("ZERO GLASS & DRAG (ZEN):", JSON.stringify(zeroGlassCheck));
    await ui.screenshot({ path: path.join(OUT, "r7-zen-zero-glass.png") });

    // 2. Compare with frosted glass (alpha=45, blur=20)
    await ui.evaluate(async () => {
      await window.void.command("prefs", { alpha: 45, blur: 20, dim: 18 });
    });
    await ui.waitForTimeout(500);
    const frostedCheck = await ui.evaluate(() => {
      const csRail = getComputedStyle(document.getElementById("rail"));
      return {
        hasZeroGlassClass: document.body.classList.contains("zeroGlass"),
        railBg: csRail.backgroundColor,
        railBackdrop: csRail.backdropFilter,
      };
    });
    console.log("FROSTED GLASS (ZEN):", JSON.stringify(frostedCheck));
    await ui.screenshot({ path: path.join(OUT, "r7-zen-frosted-glass.png") });

    // 3. Check drag region on Chrome #strip
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "chrome", glass: false });
    });
    await ui.waitForTimeout(300);
    const chromeDrag = await ui.evaluate(() => {
      const s = document.getElementById("strip");
      const b = s.querySelector("button");
      return {
        stripRegion: getComputedStyle(s).appRegion || getComputedStyle(s).webkitAppRegion,
        stripBtnRegion: b ? (getComputedStyle(b).appRegion || getComputedStyle(b).webkitAppRegion) : null,
      };
    });
    console.log("DRAG (CHROME):", JSON.stringify(chromeDrag));

    // 4. Open Extensions store panel & capture
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 65, blur: 14, dim: 28 });
      await window.void.command("panel", "store");
    });
    await ui.waitForTimeout(600);
    const storeUi = await ui.evaluate(() => ({
      hasCwsInput: !!document.getElementById("cwsInput"),
      cwsCards: document.querySelectorAll('[data-act="cwsInstall"]').length,
    }));
    console.log("STORE PANEL UI:", JSON.stringify(storeUi));
    await ui.screenshot({ path: path.join(OUT, "r7-store-panel.png") });

    // 5. Real Chrome Web Store CRX download + unzip + loadExtension test (uBlock Origin Lite!)
    await app.evaluate(({ dialog }) => {
      globalThis.__origMsgBox = dialog.showMessageBox;
      dialog.showMessageBox = async () => ({ response: 1 });
    });
    const crxInstall = await ui.evaluate(async () => {
      return await window.void.command("installCws", "ddkjiahejlhfcafbddmgiahcphecmpfh");
    });
    const loadedExts = await app.evaluate(({ session }) => {
      return session.fromPartition("persist:void").extensions.getAllExtensions().map((e) => ({ id: e.id, name: e.name, version: e.version }));
    });
    await app.evaluate(({ dialog }) => {
      if (globalThis.__origMsgBox) dialog.showMessageBox = globalThis.__origMsgBox;
    });
    console.log("REAL CRX INSTALL:", JSON.stringify({ crxInstall, loadedCount: loadedExts.length, loadedExts }));

    // Refresh UI & capture Store Panel showing installed uBlock Origin Lite!
    await ui.evaluate(async () => {
      await window.void.command("panel", "");
      await window.void.command("panel", "store");
    });
    await ui.waitForTimeout(600);
    await ui.screenshot({ path: path.join(OUT, "r7-store-panel-installed.png") });

    // 6. Navigate to Chrome Web Store uBlock Origin Lite page & capture #storeBar
    await ui.evaluate(async () => {
      await window.void.command("panel", "");
      await window.void.command("go", "https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh");
    });
    await ui.waitForTimeout(1600);
    const barState = await ui.evaluate(() => {
      const bar = document.getElementById("storeBar");
      return { hidden: bar.hidden, text: bar.textContent.trim() };
    });
    console.log("STORE BAR:", JSON.stringify(barState));
    await ui.screenshot({ path: path.join(OUT, "r7-store-bar.png"), clip: { x: 0, y: 0, width: 1280, height: 120 } });
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
