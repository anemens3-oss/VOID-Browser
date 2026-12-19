/* Round 5 visual verification */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r5-"));
  const app = await electron.launch({ args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } });
  try {
    await sleep(1500);
    const ui = app.windows().find((w) => w.url().includes("ui.html"));
    await ui.waitForTimeout(3400);
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("home");
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "zen", glass: true, blur: 18, alpha: 55 });
      await window.void.command("background", "art-1");
    });
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setSize(1280, 800);
    });
    await sleep(450);
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "r5-zen-real-glass.png") });

    // Chrome search bar arrow button check
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "chrome", glass: true, blur: 0, alpha: 80 });
      await window.void.command("background", "art-2");
    });
    await sleep(450);
    const arrowRect = await ui.evaluate(() => {
      const r = document.querySelector(".chromeSearch button")?.getBoundingClientRect();
      return r ? { w: Math.round(r.width), h: Math.round(r.height), br: getComputedStyle(document.querySelector(".chromeSearch button")).borderRadius } : null;
    });
    console.log("CHROME SEARCH ARROW:", JSON.stringify(arrowRect));
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "r5-chrome-search-arrow.png") });

    // Extensions store check (7 real MV3 extensions!)
    await ui.evaluate(async () => {
      await window.void.command("panel", "store");
    });
    await sleep(400);
    const extCount = await ui.evaluate(() => document.querySelectorAll(".extCard").length);
    console.log("EXTENSIONS STORE COUNT:", extCount);
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "r5-extensions-store.png") });
  } finally {
    await app.close().catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
