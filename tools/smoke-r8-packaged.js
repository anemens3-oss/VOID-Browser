const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const EXE = path.resolve(__dirname, "..", ".tools", "dist", "win-unpacked", "VOID Browser.exe");

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-pkg-r8-"));
  let app;
  try {
    app = await electron.launch({
      executablePath: EXE,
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
    await ui.waitForTimeout(3400);
    const out = await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, dim: 0, collapsed: false });
      await window.void.command("noWall");
      await new Promise((r) => setTimeout(r, 300));
      const st = await window.void.command("state");
      const browsers = await window.void.command("detectBrowsers");
      const bg = getComputedStyle(document.getElementById("appBg"));
      return {
        material: st.material,
        hasGradient: bg.backgroundImage.includes("gradient"),
        detectedOk: browsers.filter((b) => b.available).map((b) => `${b.browser}:${b.note}`),
      };
    });
    console.log("PACKAGED R8:", JSON.stringify(out));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
