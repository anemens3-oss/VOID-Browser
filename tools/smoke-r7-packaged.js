const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const EXE = path.join(ROOT, ".tools", "dist", "win-unpacked", "VOID Browser.exe");

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-pkg-r7-"));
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
    await ui.waitForTimeout(3400);

    // Confirm zeroGlass & drag in packaged EXE
    const uiRes = await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, dim: 0 });
      await new Promise((r) => setTimeout(r, 300));
      const rail = getComputedStyle(document.getElementById("rail"));
      const tb = getComputedStyle(document.getElementById("titlebar"));
      return {
        zeroGlass: document.body.classList.contains("zeroGlass"),
        railBg: rail.backgroundColor,
        railBackdrop: rail.backdropFilter,
        titleDrag: tb.appRegion || tb.webkitAppRegion,
      };
    });
    console.log("PACKAGED GLASS+DRAG:", JSON.stringify(uiRes));

    // Confirm real CRX install writes to isolated portable userData (NOT %APPDATA%)
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1 });
    });
    const inst = await ui.evaluate(() => window.void.command("installCws", "ddkjiahejlhfcafbddmgiahcphecmpfh"));
    const loaded = await app.evaluate(({ session }) =>
      session.fromPartition("persist:void").extensions.getAllExtensions().map((e) => ({ name: e.name, version: e.version }))
    );
    const portableHasCrx = fs.existsSync(path.join(tmp, "VOID Profile", "crx-extensions", "ddkjiahejlhfcafbddmgiahcphecmpfh", "manifest.json"));
    console.log("PACKAGED CRX:", JSON.stringify({ inst, loaded, portableHasCrx }));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
