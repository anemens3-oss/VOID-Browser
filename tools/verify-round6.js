const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "round6");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "void-r6-"));
  let app;
  try {
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpProfile },
    });

    const waitMain = async () => {
      for (let i = 0; i < 40; i++) {
        for (const w of app.windows()) {
          if (w.url().includes("ui.html")) return w;
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error("Main ui.html window not found");
    };

    const page = await waitMain();
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setMinimumSize(400, 400);
      w?.setContentSize(1280, 800);
    });
    await page.waitForTimeout(3600); // finish launch video

    // Welcome skip & switch to Chrome
    await page.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "chrome", theme: "dark", style: "Dark", colorScheme: "default" });
      await window.void.command("go", "https://example.com");
      await window.void.command("new");
      await window.void.command("go", "https://example.org");
    });
    await page.waitForTimeout(1600);

    // 1. Chrome strip & nav bar geometry capture
    await page.screenshot({ path: path.join(OUT, "r6-chrome-strip.png"), clip: { x: 0, y: 0, width: 1280, height: 140 } });
    const chromeGeom = await page.evaluate(() => {
      const s = document.getElementById("strip").getBoundingClientRect();
      const n = document.getElementById("nav").getBoundingClientRect();
      const t = document.querySelector("#strip .tab.active")?.getBoundingClientRect();
      const f = document.querySelector("#nav form")?.getBoundingClientRect();
      return {
        stripH: Math.round(s.height),
        navH: Math.round(n.height),
        totalH: Math.round(s.height + n.height),
        activeTabH: t ? Math.round(t.height) : 0,
        activeTabGap: t ? Math.round(n.top - t.bottom) : null,
        formH: f ? Math.round(f.height) : 0,
      };
    });
    console.log("CHROME GEOM:", JSON.stringify(chromeGeom));

    // 2. Popup borderless halo check (capture popup Window directly)
    await page.evaluate(() => {
      const btn = document.querySelector('#nav [data-val="menu"]');
      const r = btn.getBoundingClientRect();
      window.void.command("browserMenu", { x: r.left, y: r.bottom + 3, width: r.width });
    });
    await page.waitForTimeout(600);
    const popupPage = app.windows().find((w) => w.url().includes("popup.html"));
    if (popupPage) {
      await popupPage.screenshot({ path: path.join(OUT, "r6-chrome-popup-clean.png"), animations: "allow" });
      const popupMetrics = await popupPage.evaluate(() => {
        const root = document.getElementById("root");
        const cs = getComputedStyle(root);
        const rect = root.getBoundingClientRect();
        return {
          winW: window.innerWidth,
          winH: window.innerHeight,
          rootW: Math.round(rect.width),
          rootH: Math.round(rect.height),
          margin: cs.margin,
          border: cs.borderWidth,
          boxShadow: cs.boxShadow,
          hasImportItem: !!document.querySelector('[data-val="import"]'),
        };
      });
      console.log("POPUP CLEAN:", JSON.stringify(popupMetrics));
      await page.evaluate(() => window.void.command("browserMenu", { x: 1000, y: 80 }));
      await page.waitForTimeout(250);
    } else {
      console.log("POPUP CLEAN: popup.html window not found!");
    }

    // 3. Narrow 640px Settings responsive overlap check
    await page.evaluate(async () => {
      await window.void.command("panel", "settings");
    });
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(640, 680);
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, "r6-settings-narrow.png") });
    const narrowCheck = await page.evaluate(() => {
      const sec = document.querySelector(".control .sections")?.getBoundingClientRect();
      const wrap = document.querySelector(".control .wrap")?.getBoundingClientRect();
      const importBtns = document.querySelectorAll("#settingsImportList .importBrowserBtn").length;
      const overlap = sec && wrap ? (wrap.left < sec.right - 1 && wrap.top < sec.bottom - 1) : null;
      return {
        sec: sec ? { l: Math.round(sec.left), r: Math.round(sec.right), t: Math.round(sec.top), b: Math.round(sec.bottom) } : null,
        wrap: wrap ? { l: Math.round(wrap.left), r: Math.round(wrap.right), t: Math.round(wrap.top), b: Math.round(wrap.bottom) } : null,
        overlap,
        importBtns,
      };
    });
    console.log("SETTINGS NARROW 640px:", JSON.stringify(narrowCheck));

    // Also capture wide 1180px Settings showing the Importer card with browser logos
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1180, 760);
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, "r6-settings-wide-import.png") });

    // Also capture 790px (app's real minWidth) Settings check!
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(790, 620);
    });
    await page.waitForTimeout(450);
    const minWCheck = await page.evaluate(() => {
      const sec = document.querySelector(".control .sections")?.getBoundingClientRect();
      const wrap = document.querySelector(".control .wrap")?.getBoundingClientRect();
      return { overlap: sec && wrap ? (wrap.left < sec.right - 1 && wrap.top < sec.bottom - 1) : null, secR: sec ? Math.round(sec.right) : 0, wrapL: wrap ? Math.round(wrap.left) : 0 };
    });
    console.log("SETTINGS MIN 790px:", JSON.stringify(minWCheck));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1180, 760);
    });

    // 4. Split View bar + swap + 1-click Exit check (Zen profile)
    await page.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "zen", collapsed: false });
      const st = await window.void.command("state");
      const other = st.tabs.find((x) => x.id !== st.activeId && x.url);
      if (other) await window.void.command("split", other.id);
    });
    await page.waitForTimeout(700);
    const splitOn = await page.evaluate(() => {
      const bar = document.getElementById("splitBar");
      return {
        hidden: bar.hidden,
        hasSwap: !!bar.querySelector('[data-act="swapSplit"]'),
        hasExit: !!bar.querySelector(".splitExit"),
        text: bar.textContent.trim().slice(0, 120),
      };
    });
    console.log("SPLIT ON:", JSON.stringify(splitOn));
    await page.screenshot({ path: path.join(OUT, "r6-split-view.png"), clip: { x: 0, y: 0, width: 1180, height: 220 } });

    // Test 1-click Exit Split
    await page.click("#splitBar .splitExit");
    await page.waitForTimeout(400);
    const splitAfterExit = await page.evaluate(() => ({
      hidden: document.getElementById("splitBar").hidden,
    }));
    console.log("SPLIT AFTER EXIT:", JSON.stringify(splitAfterExit));

    // 5. Importer detection check + Multi-profile Chrome/Edge/Opera logos
    const browsers = await page.evaluate(() => window.void.command("detectBrowsers"));
    console.log("DETECT BROWSERS:", JSON.stringify(browsers));

    // 6. Verify detachTab guard (don't actually leave orphaned detached window; test single-tab guard + spawn check)
    const stBefore = await page.evaluate(() => window.void.command("state"));
    console.log("TABS BEFORE DETACH:", stBefore.tabs.length, "active:", stBefore.activeId);

    // 7. Verify dedicated "import" panel from popup menu
    await page.evaluate(() => window.void.command("panel", "import"));
    await page.waitForTimeout(600);
    const importPanel = await page.evaluate(() => ({
      cardCount: document.querySelectorAll("#importPanelList .importBrowserBtn").length,
      logoCount: document.querySelectorAll("#importPanelList .importBrowserBtn img").length,
    }));
    console.log("IMPORT PANEL:", JSON.stringify(importPanel));

    // 8. Verify Chrome popup on full main window background too (to catch any DWM halo!)
    await page.evaluate(async () => {
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "chrome" });
    });
    await page.waitForTimeout(300);

    // Check popup.js exact size in main.js via Electron BrowserWindow inspection
    const popupCheck = await app.evaluate(({ BrowserWindow }) => {
      const wins = BrowserWindow.getAllWindows();
      return wins.map((w) => ({
        title: w.getTitle(),
        url: w.webContents.getURL().split("/").pop(),
        bounds: w.getBounds(),
        hasShadow: w.hasShadow(),
      }));
    });
    console.log("WINDOWS:", JSON.stringify(popupCheck));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  }
})();
