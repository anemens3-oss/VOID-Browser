/* Round 3 Verification: popup toggle, real site logos, color schemes, Glass effect, Studio sliders, Incognito window, Zen SVG media player */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r3-"));
  const app = await electron.launch({
    args: ["."],
    cwd: ROOT,
    env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
  });
  try {
    await sleep(1500);
    const ui = app.windows().find((w) => w.url().includes("ui.html"));
    await ui.waitForTimeout(3400);
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "void", colorScheme: "default", glass: false, weather: false, clock: true });
    });
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setSize(1280, 820);
    });
    await sleep(450);

    // 1. Check real site SVG logos on VOID Start Page + metallic VOID logo
    const logoCheck = await ui.evaluate(() => ({
      heroLogo: !!document.querySelector(".voidHeroLogo"),
      svgLogosCount: document.querySelectorAll(".siteLogoSvg svg").length,
      bareLettersCount: document.querySelectorAll(".voidShortcuts button b").length,
    }));
    console.log("SITE LOGOS:", JSON.stringify(logoCheck));
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "void-new-hero-logos.png") });

    // 2. Check Ocean color scheme + REAL Glass backdrop-filter
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "void", colorScheme: "ocean", glass: true, blur: 20, alpha: 65 });
    });
    await sleep(450);
    const glassCheck = await ui.evaluate(() => {
      const rail = getComputedStyle(document.getElementById("rail"));
      const search = getComputedStyle(document.querySelector(".voidSearch"));
      return {
        bodyClass: document.body.className,
        railBg: rail.backgroundColor,
        searchBackdrop: search.backdropFilter,
      };
    });
    console.log("GLASS + OCEAN:", JSON.stringify(glassCheck));
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "void-glass-ocean.png") });

    // 3. Check Studio screenshot (Color Scheme swatches + sleek range sliders!)
    await ui.evaluate(async () => {
      await window.void.command("panel", "studio");
    });
    await sleep(400);
    const sliderCheck = await ui.evaluate(() => {
      const r = document.querySelector('.control input[type="range"]');
      return r ? { appearance: getComputedStyle(r).appearance, height: getComputedStyle(r).height } : null;
    });
    console.log("SLIDER STYLE:", JSON.stringify(sliderCheck));
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "studio-polished.png") });

    // 4. Verify popup TOGGLE (first call opens, second immediate call CLOSES!)
    await ui.evaluate(async () => {
      await window.void.command("panel", "");
      await window.void.command("browserMenu", { x: 900, y: 80 });
    });
    await sleep(300);
    const visAfterFirst = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes("popup.html") && w.isVisible())
    );
    await ui.evaluate(async () => {
      await window.void.command("browserMenu", { x: 900, y: 80 });
    });
    await sleep(250);
    const visAfterSecond = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes("popup.html") && w.isVisible())
    );
    console.log("POPUP TOGGLE:", JSON.stringify({ visAfterFirst, visAfterSecond, ok: visAfterFirst === true && visAfterSecond === false }));

    // 5. Verify Settings panel button TOGGLE
    await ui.evaluate(async () => { await window.void.command("panel", "settings"); });
    await sleep(150);
    const p1 = await ui.evaluate(async () => (await window.void.command("state")).panel);
    await ui.evaluate(async () => { await window.void.command("panel", "settings"); });
    await sleep(150);
    const p2 = await ui.evaluate(async () => (await window.void.command("state")).panel);
    console.log("PANEL TOGGLE:", JSON.stringify({ first: p1, second: p2, ok: p1 === "settings" && p2 === "" }));

    // 6. Verify singleton check allows --void-private (check source invariant cleanly)
    const mainSrc = fs.readFileSync(path.join(ROOT, "src", "main.js"), "utf8");
    const incogCheck = {
      allowsPrivateProcess: mainSrc.includes("if (!privateProcess && !app.requestSingleInstanceLock()) app.quit()"),
      passesProfileFlag: mainSrc.includes('"--void-profile="'),
      noWindowsHide: !mainSrc.includes("windowsHide: true") && !mainSrc.includes("windowsHide:true"),
    };
    console.log("INCOGNITO CHECK:", JSON.stringify(incogCheck));
  } finally {
    await app.close().catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
