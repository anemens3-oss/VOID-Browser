/* Round 8 verification: CWS in-page button, Opera/GX/Firefox/Zen importer,
 * #appBg gradient (no desktop bleed) + sleek scrollbar, snug popup anchoring,
 * and smooth Zen Compact Mode hover controller. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "round8");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r8-"));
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
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3600);

    // 1. Importer detection check (counts only — zero private URLs logged)
    const browsers = await ui.evaluate(async () => {
      await window.void.command("welcome");
      return await window.void.command("detectBrowsers");
    });
    console.log("IMPORTER DETECT:", JSON.stringify(browsers.map((b) => ({ id: b.id, name: b.name, ok: b.available, note: b.note }))));

    // 2. Empty wallpaper space ("noWall") + glass zero/zero => rich aurora gradient, NO desktop bleed!
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, dim: 0, collapsed: false });
      await window.void.command("noWall");
      await window.void.command("panel", "");
    });
    await ui.waitForTimeout(500);
    const bgInfo = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      const bg = getComputedStyle(document.getElementById("appBg"));
      return { material: st.material, bgColor: bg.backgroundColor, hasGradient: bg.backgroundImage.includes("gradient") };
    });
    console.log("NO-WALL GRADIENT:", JSON.stringify(bgInfo));
    await ui.screenshot({ path: path.join(OUT, "r8-zen-gradient-rail.png") });

    // 3. Add 22 tabs to verify sleek 4px scrollbar (no ugly thick Windows bar!)
    await ui.evaluate(async () => {
      await window.void.command("prefs", { alpha: 35, blur: 16, dim: 10 });
      for (let i = 0; i < 22; i++) await window.void.command("new");
    });
    await ui.waitForTimeout(600);
    await ui.screenshot({ path: path.join(OUT, "r8-zen-many-tabs-scroll.png"), clip: { x: 0, y: 0, width: 220, height: 800 } });

    // 4. Snug popup anchoring next to bottom-left Bookmarks button
    const btnRect = await ui.evaluate(() => {
      const b = document.querySelector('#rail .railFoot [data-val="bookmarks"]');
      const r = b.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    await ui.click('#rail .railFoot [data-val="bookmarks"]');
    await ui.waitForTimeout(650);
    const anchorInfo = await app.evaluate(({ BrowserWindow }) => {
      const main = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      const pop = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("popup.html"));
      if (!main || !pop) return null;
      return { mainBounds: main.getContentBounds(), popBounds: pop.getBounds() };
    });
    if (anchorInfo) {
      const btnTopScreen = anchorInfo.mainBounds.y + btnRect.y;
      const popBottomScreen = anchorInfo.popBounds.y + anchorInfo.popBounds.height;
      console.log("POPUP ANCHOR GAP:", JSON.stringify({ gapPx: Math.round(btnTopScreen - popBottomScreen), btnY: Math.round(btnRect.y), popH: anchorInfo.popBounds.height, popY: anchorInfo.popBounds.y - anchorInfo.mainBounds.y }));
    }
    await ui.click('#rail .railFoot [data-val="bookmarks"]');
    await ui.waitForTimeout(300);

    // 5. Zen Compact Mode smooth hover test (edge -> #nav -> stay open -> leave -> close)
    await ui.evaluate(async () => {
      await window.void.command("prefs", { collapsed: true });
    });
    await ui.waitForTimeout(400);
    await ui.mouse.move(4, 200);
    await ui.waitForTimeout(350);
    const peekEdge = await ui.evaluate(() => document.body.classList.contains("zenPeek"));
    await ui.mouse.move(90, 56); // move onto #nav URL bar!
    await ui.waitForTimeout(420);
    const peekOnNav = await ui.evaluate(() => document.body.classList.contains("zenPeek"));
    await ui.screenshot({ path: path.join(OUT, "r8-zen-compact-peek.png"), clip: { x: 0, y: 0, width: 320, height: 800 } });
    await ui.mouse.move(650, 300); // leave sidebar completely
    await ui.waitForTimeout(480);
    const peekAfterLeave = await ui.evaluate(() => document.body.classList.contains("zenPeek"));
    console.log("ZEN COMPACT PEEK:", JSON.stringify({ peekEdge, peekOnNav, peekAfterLeave }));

    // 6. Verify Settings importer screenshot with Opera, Opera GX, Firefox & Zen detected!
    await ui.evaluate(async () => {
      await window.void.command("prefs", { collapsed: false });
      await window.void.command("panel", "settings");
    });
    await ui.waitForTimeout(1200);
    await ui.screenshot({ path: path.join(OUT, "r8-importer-detected.png") });
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
