const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const BW_ID = "nngceckbapebfimnlniiiahkandclblb";
const UB_ID = "ddkjiahejlhfcafbddmgiahcphecmpfh";

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-swdiag-"));
  let app;
  try {
    app = await electron.launch({ args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } });
    let ui;
    for (let i = 0; i < 60; i++) {
      ui = app.windows().find((x) => x.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await ui.waitForTimeout(3300);
    await ui.evaluate(() => window.void.command("welcome"));
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });

    await app.evaluate(({ session }) => {
      const s = session.fromPartition("persist:void");
      globalThis.__swLogs = [];
      s.serviceWorkers.on("console-message", (_e, details) => {
        globalThis.__swLogs.push({ level: details.level, msg: String(details.message).slice(0, 400), src: String(details.sourceUrl).slice(0, 120) });
      });
    });

    await ui.evaluate((id) => window.void.command("installCws", id), UB_ID);
    await ui.evaluate((id) => window.void.command("installCws", id), BW_ID);
    await new Promise((r) => setTimeout(r, 4000));

    const out = await app.evaluate(({ session }) => {
      const s = session.fromPartition("persist:void");
      const all = s.extensions.getAllExtensions().map((e) => ({ name: e.name, id: e.id, mv: e.manifest.manifest_version }));
      return {
        all,
        swRunning: Object.keys(s.serviceWorkers.getAllRunning()),
        swLogs: globalThis.__swLogs || [],
      };
    });
    console.log(JSON.stringify(out, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
