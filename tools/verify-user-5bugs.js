const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "final-qc");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-5bugs-"));
  let app;
  const errs = [];
  try {
    const launchOpts = process.env.VOID_EXE
      ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } }
      : { args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } };
    app = await electron.launch(launchOpts);
    let ui;
    for (let i = 0; i < 60; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    ui.on("pageerror", (e) => errs.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 720);
    });
    await ui.waitForTimeout(3400);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(300);

    // 1. Acrylic black-panel bug test (0 -> 1 -> 25 in Zen!)
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, style: "Glass" }));
    await ui.waitForTimeout(200);
    await ui.evaluate(() => window.void.command("prefs", { alpha: 1, blur: 1 }));
    await ui.waitForTimeout(200);
    const zen1 = await ui.evaluate(() => {
      const r = getComputedStyle(document.getElementById("rail"));
      return { acrylic: document.body.classList.contains("acrylic"), bg: r.backgroundColor, bf: r.backdropFilter };
    });
    await ui.evaluate(() => window.void.command("prefs", { alpha: 25, blur: 12 }));
    await ui.waitForTimeout(200);
    const zen25 = await ui.evaluate(() => {
      const r = getComputedStyle(document.getElementById("rail"));
      return { bg: r.backgroundColor, bf: r.backdropFilter };
    });

    // 2. Safari: suggest dropdown MUST NOT push #strip down + tab buttons transparent (no black box around ×!)
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "safari", glass: false, style: "Dark", theme: "dark" }));
    await ui.waitForTimeout(300);
    const stripBefore = await ui.evaluate(() => Math.round(document.getElementById("strip").getBoundingClientRect().top));
    await ui.evaluate(() => {
      const a = document.getElementById("address");
      a.focus();
      a.value = "test";
      a.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await ui.waitForTimeout(350);
    const safariCheck = await ui.evaluate(() => {
      const stripAfter = Math.round(document.getElementById("strip").getBoundingClientRect().top);
      const sug = document.getElementById("suggest");
      const b1 = document.querySelector("#strip .tab.active > button:first-child");
      const b2 = document.querySelector("#strip .tab.active > button:last-child");
      return {
        stripAfter,
        suggestHidden: sug ? sug.hidden : true,
        tabFirstBg: b1 ? getComputedStyle(b1).backgroundColor : null,
        tabCloseBg: b2 ? getComputedStyle(b2).backgroundColor : null,
      };
    });
    await ui.screenshot({ path: path.join(OUT, "safari-suggest-fixed.png") });
    await ui.evaluate(() => { document.getElementById("address").blur(); });

    // 3. Firefox 1:1 makeover screenshot & palette check
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "firefox", glass: false, style: "Dark", theme: "dark" }));
    await ui.waitForTimeout(350);
    const ffCheck = await ui.evaluate(() => ({
      stripBg: getComputedStyle(document.getElementById("strip")).backgroundColor,
      navBg: getComputedStyle(document.getElementById("nav")).backgroundColor,
      activeTabBg: getComputedStyle(document.querySelector("#strip .tab.active")).backgroundColor,
      hasWordmarkText: (document.querySelector(".ffBrand")?.innerText || "").trim(),
      hasGoogleGlyph: !!document.querySelector(".ffSearchGlyph svg"),
    }));
    await ui.screenshot({ path: path.join(OUT, "firefox-1to1.png") });
    await ui.evaluate(() => window.void.command("prefs", { wallpaper: "" }));
    await ui.waitForTimeout(250);
    await ui.screenshot({ path: path.join(OUT, "firefox-1to1-nowall.png") });

    // 4. Zen storeBar padding-right check (no collision with – □ ×!)
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 40, blur: 10 }));
    await ui.evaluate(() => window.void.command("go", "https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh"));
    await ui.waitForTimeout(900);
    const storeBarCheck = await ui.evaluate(() => {
      const sb = document.getElementById("storeBar");
      if (!sb || sb.hidden) return { visible: false };
      const cs = getComputedStyle(sb);
      return { visible: true, paddingRight: cs.paddingRight, marginTop: cs.marginTop };
    });

    // 5. Opera GX clean screenshot (blur address bar so unfocused subtle border is checked!)
    await ui.evaluate(() => {
      window.void.command("new");
      window.void.command("prefs", { designProfile: "opera-gx", glass: false, style: "Dark", bookmarksBar: false });
    });
    await ui.waitForTimeout(350);
    await ui.evaluate(() => { document.activeElement?.blur?.(); });
    await ui.waitForTimeout(150);
    const gxCheck = await ui.evaluate(() => ({
      stripBg: getComputedStyle(document.getElementById("strip")).backgroundColor,
      navBg: getComputedStyle(document.getElementById("nav")).backgroundColor,
      navFormFocus: document.getElementById("nav").querySelector("form").matches(":focus-within"),
    }));
    await ui.screenshot({ path: path.join(OUT, "opera-gx-polished.png") });

    console.log(JSON.stringify({ zen1, zen25, stripBefore, safariCheck, ffCheck, storeBarCheck, gxCheck, errs }, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
