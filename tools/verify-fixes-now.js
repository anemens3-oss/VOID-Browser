const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "redesign");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-vfix-"));
  let app;
  const errs = [];
  try {
    app = await electron.launch({ args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } });
    let ui;
    for (let i = 0; i < 60; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    ui.on("pageerror", (e) => errs.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3400);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(400);

    // 1. Check full-window desktop glass (appBg hidden when Glass is ON)
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "void", glass: true, alpha: 58, blur: 16, theme: "dark", style: "Graphite" }));
    await ui.waitForTimeout(350);
    const fullGlass = await ui.evaluate(() => {
      const bg = getComputedStyle(document.getElementById("appBg"));
      const surf = getComputedStyle(document.getElementById("surface"));
      const rail = getComputedStyle(document.getElementById("rail"));
      return { appBgDisplay: bg.display, surfBg: surf.backgroundColor, railBg: rail.backgroundColor, railColor: rail.color };
    });
    await ui.screenshot({ path: path.join(OUT, "void-full-glass.png") });

    // 2. Firefox clean Start Page (no AI-slop cards!) + + Добавить tile
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "firefox", glass: true, alpha: 58, blur: 16 }));
    await ui.waitForTimeout(350);
    const ffCheck = await ui.evaluate(() => ({
      hasWidgets: !!document.querySelector(".ffWidgets"),
      hasRecent: !!document.querySelector(".start-firefox .recent"),
      hasWeather: !!document.querySelector(".start-firefox .weatherWidget"),
      hasQuickAdd: !!document.querySelector('.start-firefox [data-act="quickAddBookmark"]'),
    }));
    await ui.screenshot({ path: path.join(OUT, "firefox-clean.png") });

    // 3. Test Quick Add Bookmark dialog works end-to-end
    await ui.click('.start-firefox [data-act="quickAddBookmark"]');
    await ui.waitForTimeout(200);
    await ui.fill("#qbmTitle", "GitHub Test");
    await ui.fill("#qbmUrl", "https://github.com");
    await ui.click('dialog.quickBmDlg button[type="submit"]');
    await ui.waitForTimeout(400);
    const bmCount = await ui.evaluate(async () => (await window.void.command("state")).bookmarks.length);

    // 4. Test Chrome Extensions button opens Chrome Web Store directly
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "chrome" }));
    await ui.waitForTimeout(300);
    const extBtnAct = await ui.evaluate(() => document.querySelector('#nav [data-act="openCws"]')?.dataset.act || "");
    await ui.click('#nav [data-act="openCws"]');
    await ui.waitForTimeout(800);
    const navUrl = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      return st.tabs.find((x) => x.id === st.activeId)?.url || "";
    });

    // 5. Test Bitwarden real popup renders UI (not infinite spinner!)
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
    const bwInst = await ui.evaluate(() => window.void.command("installCws", "nngceckbapebfimnlniiiahkandclblb"));
    await ui.evaluate(() => window.void.command("addon", { id: "cws-nngceckbapebfimnlniiiahkandclblb", op: "popup" }));
    await ui.waitForTimeout(4500);
    const bwPopup = await app.evaluate(async ({ BrowserWindow }) => {
      const bw = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith("chrome-extension://"));
      if (!bw) return null;
      return await bw.webContents.executeJavaScript(`({ len: document.body?.innerHTML?.length || 0, text: (document.body?.innerText || "").slice(0, 120) })`);
    });

    console.log(JSON.stringify({ fullGlass, ffCheck, bmCount, extBtnAct, navUrl, bwInst, bwPopup, errs }, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
