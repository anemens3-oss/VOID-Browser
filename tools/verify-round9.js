/* Round 9 verification: clean toggle switches, borderless UI, Zen #nav zero-corner leak,
 * full-edge Firefox bg (no black bottom strip), real site logos on bookmarks,
 * non-overflowing importer grid + 500-item history import, and interactive Gradient Studio. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "round9");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r9-"));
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
    await ui.waitForTimeout(3500);

    // 1. Zen #nav corner leak check with Glass ON & gradient backdrop
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 45, blur: 18, dim: 10 });
      await window.void.command("noWall");
      await window.void.command("panel", "");
    });
    await ui.waitForTimeout(450);
    const zenNav = await ui.evaluate(() => {
      const nav = getComputedStyle(document.getElementById("nav"));
      const form = getComputedStyle(document.querySelector("#nav form"));
      return { navBg: nav.backgroundColor, navBackdrop: nav.backdropFilter, formBorder: form.borderTopWidth, formOverflow: form.overflow };
    });
    console.log("ZEN NAV CLEAN:", JSON.stringify(zenNav));
    await ui.screenshot({ path: path.join(OUT, "r9-zen-search-clean.png"), clip: { x: 0, y: 0, width: 200, height: 100 } });

    // 2. Settings Importer grid overflow check + real import action feedback
    await ui.evaluate(async () => {
      await window.void.command("panel", "settings");
    });
    await ui.waitForTimeout(1200);
    const impFitBefore = await ui.evaluate(() => {
      const card = document.querySelector(".importCard");
      const grid = document.querySelector(".importGrid");
      return {
        cardOverflow: card ? card.scrollWidth > card.clientWidth + 1 : null,
        gridOverflow: grid ? grid.scrollWidth > grid.clientWidth + 1 : null,
        cardW: card ? Math.round(card.clientWidth) : 0,
        gridScrollW: grid ? Math.round(grid.scrollWidth) : 0,
      };
    });
    // Click Opera GX import (has bookmarks + history!)
    const gxBtn = ui.locator('[data-act="doBrowserImport"][data-val^="opera-gx"]');
    if (await gxBtn.count()) {
      await gxBtn.first().click();
      await ui.waitForTimeout(700);
    }
    const impAfter = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      return {
        bookmarks: st.bookmarks.length,
        history: st.history.length,
        statusTxt: document.querySelector(".importStatus")?.textContent?.trim() || "",
        hasOpenBtns: document.querySelectorAll('.importStatus button').length,
      };
    });
    console.log("IMPORTER FIT & ACTION:", JSON.stringify({ impFitBefore, impAfter }));
    await ui.screenshot({ path: path.join(OUT, "r9-importer-fit.png") });

    // 3. Clean Toggle Switch zoomed check
    const swInfo = await ui.evaluate(() => {
      const sw = document.querySelector('input[type="checkbox"][role="switch"]');
      if (!sw) return null;
      const before = getComputedStyle(sw, "::before");
      const after = getComputedStyle(sw, "::after");
      return {
        beforeDisplay: before.display,
        afterBg: after.backgroundColor,
        afterRadius: after.borderRadius,
        border: getComputedStyle(sw).borderTopWidth,
      };
    });
    console.log("SWITCH CLEAN:", JSON.stringify(swInfo));
    const swLoc = ui.locator('input[type="checkbox"][role="switch"]').first();
    const swBox = await swLoc.boundingBox();
    if (swBox) {
      await ui.screenshot({
        path: path.join(OUT, "r9-switches-clean.png"),
        clip: { x: Math.max(0, swBox.x - 18), y: Math.max(0, swBox.y - 16), width: swBox.width + 36, height: swBox.height + 32 },
      });
    }

    // 4. Interactive Gradient Studio Editor check
    await ui.evaluate(async () => {
      await window.void.command("panel", "studio");
    });
    await ui.waitForTimeout(500);
    await ui.locator("#gradCanvas").scrollIntoViewIfNeeded();
    await ui.waitForTimeout(250);
    await ui.click('[data-grad-preset="2"]'); // Sunset Peach (linear)
    await ui.waitForTimeout(350);
    const gradCheck = await ui.evaluate(() => {
      const appBg = document.getElementById("appBg");
      return {
        hasWallClass: document.body.classList.contains("hasWall"),
        hasGradCanvas: !!document.getElementById("gradCanvas"),
        dots: document.querySelectorAll(".gradDot").length,
        presets: document.querySelectorAll(".gradPreset").length,
        appBgHasLinear: (appBg.style.backgroundImage || "").includes("linear-gradient"),
      };
    });
    console.log("GRADIENT STUDIO:", JSON.stringify(gradCheck));
    await ui.screenshot({ path: path.join(OUT, "r9-gradient-studio.png") });

    // 5. Firefox full-edge background (NO black bottom strip!) + real site logos on bookmarks
    await ui.evaluate(async () => {
      await window.void.command("addBookmark", { title: "Mozilla", url: "https://www.mozilla.org" });
      await window.void.command("addBookmark", { title: "Booking", url: "https://www.booking.com" });
      await window.void.command("addBookmark", { title: "Twitch", url: "https://www.twitch.tv" });
      await window.void.command("prefs", { designProfile: "firefox", glass: false });
      await window.void.command("setGradient", {
        type: "mesh", angle: 135, brightness: 92, softness: 62, base: "#0a0e1a",
        points: [{ x: 15, y: 20, color: "#1d4ed8" }, { x: 85, y: 80, color: "#7c3aed" }],
      });
      await window.void.command("panel", "");
    });
    await ui.waitForTimeout(600);
    const ffCheck = await ui.evaluate(() => {
      const svgs = document.querySelectorAll(".ffTiles .siteLogoSvg").length;
      const imgs = document.querySelectorAll(".ffTiles .siteLogoImg").length;
      const letters = document.querySelectorAll(".ffTiles .ffTileCard:not(.siteLogoSvg):not(.siteLogoImg)").length;
      const home = document.querySelector("#surface.landing .home");
      const surf = document.getElementById("surface");
      return { svgs, imgs, letters, homeH: Math.round(home?.getBoundingClientRect().height || 0), surfH: Math.round(surf?.getBoundingClientRect().height || 0) };
    });
    console.log("FIREFOX LOGOS & FULL BG:", JSON.stringify(ffCheck));
    await ui.screenshot({ path: path.join(OUT, "r9-firefox-full-bg.png") });
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
