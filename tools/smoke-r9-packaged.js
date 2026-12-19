const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const EXE = path.resolve(__dirname, "..", ".tools", "dist", "win-unpacked", "VOID Browser.exe");

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-pkg-r9-"));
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
      await window.void.command("panel", "studio");
      await window.void.command("setGradient", {
        type: "linear", angle: 120, brightness: 110, softness: 55, base: "#091124",
        points: [{ x: 10, y: 20, color: "#f97316" }, { x: 90, y: 80, color: "#9333ea" }],
      });
      await new Promise((r) => setTimeout(r, 350));
      const sw = document.querySelector('input[type="checkbox"][role="switch"]');
      return {
        gradCanvas: !!document.getElementById("gradCanvas"),
        appBgLinear: (document.getElementById("appBg")?.style.backgroundImage || "").includes("linear-gradient"),
        swBefore: sw ? getComputedStyle(sw, "::before").display : null,
        swBorder: sw ? getComputedStyle(sw).borderTopWidth : null,
        navBg: getComputedStyle(document.getElementById("nav")).backgroundColor,
      };
    });
    console.log("PACKAGED R9:", JSON.stringify(out));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
