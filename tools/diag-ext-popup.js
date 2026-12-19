const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const BW_ID = "nngceckbapebfimnlniiiahkandclblb";
const NP_ID = "ffoeackfmgmefhgjehcldlhkjljjjmna"; // lookup exact via store

async function waitUi(app) {
  for (let i = 0; i < 60; i++) {
    const w = app.windows().find((x) => x.url().includes("ui.html"));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("no ui");
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-extdiag-"));
  let app;
  try {
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    const ui = await waitUi(app);
    await ui.waitForTimeout(3300);
    await ui.evaluate(() => window.void.command("welcome"));
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });

    console.log("Installing Bitwarden...");
    const inst = await ui.evaluate((id) => window.void.command("installCws", id), BW_ID);
    console.log("Install:", inst);

    // Attach console listener to all new BrowserWindows
    const logs = [];
    await app.evaluate(({ app }) => {
      globalThis.__extLogs = [];
      app.on("browser-window-created", (_, bw) => {
        bw.webContents.on("console-message", (_e, level, msg, line, src) => {
          globalThis.__extLogs.push({ level, msg: String(msg).slice(0, 300), line, src: String(src).slice(0, 120) });
        });
        bw.webContents.on("did-fail-load", (_e, code, desc, url) => {
          globalThis.__extLogs.push({ fail: true, code, desc, url });
        });
        bw.webContents.on("render-process-gone", (_e, details) => {
          globalThis.__extLogs.push({ gone: details });
        });
      });
    });

    const openOk = await ui.evaluate((id) => window.void.command("addon", { id: "cws-" + id, op: "popup" }), BW_ID);
    console.log("openOk:", openOk);
    await new Promise((r) => setTimeout(r, 4500));

    const res = await app.evaluate(({ BrowserWindow }) => {
      const wins = BrowserWindow.getAllWindows().map((w) => ({
        title: w.getTitle(),
        url: w.webContents.getURL(),
        loading: w.webContents.isLoading(),
      }));
      return { wins, logs: globalThis.__extLogs || [] };
    });
    console.log(JSON.stringify(res, null, 2));

    // Also inspect chrome API availability inside the extension popup window
    const apiCheck = await app.evaluate(async ({ BrowserWindow }) => {
      const bw = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith("chrome-extension://"));
      if (!bw) return null;
      return await bw.webContents.executeJavaScript(`(() => ({
        hasChrome: !!window.chrome,
        keys: window.chrome ? Object.keys(window.chrome) : [],
        hasTabsQuery: !!(window.chrome?.tabs?.query),
        hasStorageLocal: !!(window.chrome?.storage?.local),
        hasWindows: !!window.chrome?.windows,
        hasI18n: !!window.chrome?.i18n,
        hasRuntimeSend: !!(window.chrome?.runtime?.sendMessage),
        bodyLen: document.body?.innerHTML?.length || 0,
        bodyText: (document.body?.innerText || "").slice(0, 200),
      }))()`);
    });
    console.log("API CHECK:", JSON.stringify(apiCheck, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
