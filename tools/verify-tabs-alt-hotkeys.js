/* End-to-end verification:
 * 1) Per-browser tab designs + classicSpace/+ moving next to last tab & vertical alignment
 * 2) Alt + Left Click on <img> (inside <a> and under overlay <div>) -> native Save As flow (stubbed dialog path, exact bytes)
 * 3) Alternative hotkeys + Custom user actions modal + conflict/Windows warnings + real execution + persistence
 */
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons");
fs.mkdirSync(OUT, { recursive: true });

// Minimal valid 1x1 PNG (red pixel)
const SAMPLE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === "/sample.png") {
        res.writeHead(200, { "Content-Type": "image/png", "Content-Length": SAMPLE_PNG.length });
        res.end(SAMPLE_PNG);
        return;
      }
      if (req.url === "/navigated") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<h1>NAVIGATED_ERROR</h1>");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body style="margin:0;padding:40px;background:#111;color:#fff">
        <a id="link" href="/navigated" style="display:inline-block">
          <img id="pic" src="/sample.png" alt="DemoImage" width="120" height="120" style="display:block">
        </a>
        <div style="position:relative;width:120px;height:120px;margin-top:20px">
          <img id="ytImg" src="/sample.png" alt="OverlayThumb" width="120" height="120" style="display:block">
          <div id="overlay" style="position:absolute;inset:0;background:rgba(0,0,0,0.01)"></div>
        </div>
        <img id="blobImg" src="blob:http://localhost/fake-blob" width="80" height="80" style="display:block;margin-top:20px">
      </body></html>`);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function launch(userData) {
  const launchOpts = process.env.VOID_EXE
    ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: userData } }
    : { args: [ROOT], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: userData } };
  const app = await electron.launch(launchOpts);
  let win;
  for (let i = 0; i < 200; i++) {
    win = app.windows().find((w) => w.url().includes("ui.html"));
    if (win) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!win) throw new Error("ui.html window not found");
  return { app, win };
}

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "void-verify-tah-"));
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const saveOut1 = path.join(tmpDir, "saved-pic.png");
  const saveOut2 = path.join(tmpDir, "saved-overlay.png");

  let launched = await launch(tmpDir);
  let app = launched.app;
  const pageErrors = [];
  try {
    const win = launched.win;
    win.on("pageerror", (e) => pageErrors.push(e.message));
    win.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE_ERR:", m.text()); });
    await win.setViewportSize({ width: 1280, height: 800 });
    await win.waitForLoadState("domcontentloaded");
    await win.waitForTimeout(400);
    await win.evaluate(() => window.void.command("welcome"));
    await win.waitForTimeout(450);
    await win.evaluate(() => { document.getElementById("launch")?.click(); }).catch(() => {});
    await win.waitForTimeout(300);

    // 1. Open 2 tabs and navigate one to local test page
    await win.evaluate(async (u) => {
      await window.void.command("prefs", { zen: false, designProfile: "chrome", glass: false, launchSplash: false });
      await window.void.command("new");
      await window.void.command("go", u);
    }, baseUrl + "/");
    await win.waitForTimeout(1200);

    // 2. Check tab designs + classicSpace / + positioning for 7 desktop profiles
    const profiles = ["chrome", "firefox", "edge", "brave", "opera", "opera-gx", "vivaldi"];
    const tabReport = {};
    for (const prof of profiles) {
      await win.evaluate(async (p) => {
        await window.void.command("prefs", { zen: false, designProfile: p, glass: false });
      }, prof);
      await win.waitForTimeout(450);
      const metrics = await win.evaluate(() => {
        const strip = document.querySelector("#strip");
        const tabs = [...document.querySelectorAll("#strip .tab")];
        const last = tabs[tabs.length - 1];
        const plus = document.querySelector("#strip [data-act='new']");
        const space = document.querySelector("#strip .classicSpace");
        const sr = strip?.getBoundingClientRect();
        const lr = last?.getBoundingClientRect();
        const pr = plus?.getBoundingClientRect();
        const sp = space?.getBoundingClientRect();
        const labelEl = last?.querySelector("button span, button");
        const lblRect = labelEl?.getBoundingClientRect();
        const mid = (r) => r ? Math.round(r.top + r.height / 2) : -1;
        return {
          stripRight: sr ? Math.round(sr.right) : 0,
          lastTabRight: lr ? Math.round(lr.right) : 0,
          plusLeft: pr ? Math.round(pr.left) : 0,
          plusGap: (pr && lr) ? Math.round(pr.left - lr.right) : 999,
          spaceVisible: !!(sp && sp.width > 0),
          spaceGapFromPlus: (sp && sp.width > 0 && pr) ? Math.round(sp.left - pr.right) : -1,
          spaceDistFromRight: (sp && sp.width > 0 && sr) ? Math.round(sr.right - sp.right) : -1,
          labelMidY: mid(lblRect),
          plusMidY: mid(pr),
          spaceMidY: sp && sp.width > 0 ? mid(sp) : -1,
          tabCount: tabs.length,
        };
      });
      tabReport[prof] = metrics;
      await win.screenshot({
        path: path.join(OUT, `tabs-${prof}.png`),
        clip: { x: 0, y: 0, width: 1280, height: 140 },
      });
    }
    console.log("TAB_REPORT=" + JSON.stringify(tabReport, null, 2));

    // Switch back to chrome for Alt+Click test
    await win.evaluate(async () => {
      await window.void.command("prefs", { zen: false, designProfile: "chrome", glass: false, altClickSaveImage: true });
    });
    await win.waitForTimeout(300);

    // 3. Test Alt + Left Click Save As end-to-end by stubbing dialog in main process
    await app.evaluate(({ dialog }) => {
      global.__savedCalls = [];
      global.__warnCalls = [];
      global.__nextSavePath = "";
      dialog.showSaveDialog = async (_w, opts) => {
        global.__savedCalls.push({ defaultPath: opts?.defaultPath || "", filters: opts?.filters || [] });
        if (!global.__nextSavePath) return { canceled: true, filePath: "" };
        return { canceled: false, filePath: global.__nextSavePath };
      };
      dialog.showMessageBox = async (_w, opts) => {
        global.__warnCalls.push(opts?.message || "");
        return { response: 0 };
      };
    });

    const getWebContentsUrl = async () => app.evaluate(({ webContents }) => {
      const target = webContents.getAllWebContents().find((w) => w.getURL().startsWith("http://127.0.0.1:"));
      return target ? target.getURL() : "";
    });
    const sendAltClickAt = async (selector) => {
      const pos = await app.evaluate(async ({ webContents }, sel) => {
        const wc = webContents.getAllWebContents().find((w) => w.getURL().startsWith("http://127.0.0.1:"));
        if (!wc) return null;
        return wc.executeJavaScript(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) } : null; })()`);
      }, selector);
      if (!pos) throw new Error("Element not found: " + selector);
      await app.evaluate(({ webContents }, p) => {
        const wc = webContents.getAllWebContents().find((w) => w.getURL().startsWith("http://127.0.0.1:"));
        wc.sendInputEvent({ type: "mouseDown", x: p.x, y: p.y, button: "left", modifiers: ["alt"], clickCount: 1 });
        wc.sendInputEvent({ type: "mouseUp", x: p.x, y: p.y, button: "left", modifiers: ["alt"], clickCount: 1 });
      }, pos);
    };

    // 3a) Direct img wrapped in <a>
    await app.evaluate((_, out) => { global.__nextSavePath = out; }, saveOut1);
    await sendAltClickAt("#pic");
    await win.waitForTimeout(800);
    const urlAfter1 = await getWebContentsUrl();
    const saved1Ok = fs.existsSync(saveOut1) && Buffer.compare(fs.readFileSync(saveOut1), SAMPLE_PNG) === 0;

    // 3b) Image hidden behind overlay <div> (YouTube thumbnail scenario!)
    await app.evaluate((_, out) => { global.__nextSavePath = out; }, saveOut2);
    await sendAltClickAt("#overlay");
    await win.waitForTimeout(800);
    const urlAfter2 = await getWebContentsUrl();
    const saved2Ok = fs.existsSync(saveOut2) && Buffer.compare(fs.readFileSync(saveOut2), SAMPLE_PNG) === 0;

    // 3c) blob: image warning dialog
    await sendAltClickAt("#blobImg");
    await win.waitForTimeout(500);

    const dialogStats = await app.evaluate(() => ({ savedCalls: global.__savedCalls, warnCalls: global.__warnCalls }));
    console.log("ALT_SAVE_REPORT=" + JSON.stringify({ urlAfter1, saved1Ok, urlAfter2, saved2Ok, dialogStats }, null, 2));

    // 4. Test Hotkeys UI: built-ins, alternative binding, conflict warning, Windows-reserved warning, custom actions modal + execution
    await win.evaluate(async () => {
      await window.void.command("panel", "keys");
    });
    await win.waitForTimeout(500);

    const hasNewBuiltins = await win.evaluate(() => {
      const ids = ["tab1", "tab9", "hardReload", "openDownloadsFolder", "cancelActiveDownload", "saveActiveImage", "aiVoice", "modeClassic", "modeZen"];
      return ids.every((id) => !!document.querySelector(`input[data-bind="${id}"]`));
    });

    const pState = async (tag) => console.log(tag, await win.evaluate(async () => ({ sPanel: (await window.void.command("state")).panel, domPanel: document.getElementById("surface")?.dataset?.panel, hasAdd: !!document.querySelector('[data-act="addCustomHotkey"]'), dlg: !!document.querySelector("dialog.customHkDlg"), customLen: ((await window.void.command("state")).prefs.customHotkeys || []).length })));
    await pState("AFTER_PANEL_KEYS");
    // Set alternative shortcut Alt+Shift+KeyY on tab2
    await win.focus('input[data-bind-alt="tab2"]');
    await win.keyboard.down("Alt");
    await win.keyboard.down("Shift");
    await win.keyboard.press("KeyY");
    await win.keyboard.up("Shift");
    await win.keyboard.up("Alt");
    await win.waitForTimeout(250);
    await pState("AFTER_ALT_TAB2");

    // Add custom action: openUrl -> Ctrl+Alt+KeyE
    await win.click('[data-act="addCustomHotkey"]');
    await win.waitForTimeout(200);
    await win.fill("#chkLabel", "Open Local Demo");
    await win.fill("#chkUrl", baseUrl + "/?from=custom");
    await win.focus("#chkKey1");
    await win.keyboard.down("Control");
    await win.keyboard.down("Alt");
    await win.keyboard.press("KeyE");
    await win.keyboard.up("Alt");
    await win.keyboard.up("Control");
    await pState("BEFORE_SUBMIT_1");
    await win.click('.customHkDlg button[type="submit"]');
    await win.waitForTimeout(450);
    await pState("AFTER_SUBMIT_1");
    console.log("PAGE_ERRORS_SO_FAR=", pageErrors);

    // Add custom action: voidCommand -> studio with conflict check on Ctrl+KeyT first (should warn!)
    await win.click('[data-act="addCustomHotkey"]');
    await win.waitForTimeout(200);
    await win.fill("#chkLabel", "Studio Quick");
    await win.selectOption("#chkType", "voidCommand");
    await win.selectOption("#chkCmd", "studio");
    await win.focus("#chkKey1");
    await win.keyboard.down("Control");
    await win.keyboard.press("KeyT");
    await win.keyboard.up("Control");
    const modalConflictWarn = await win.textContent("#chkWarn");
    // Now set non-conflicting Ctrl+Alt+KeyS
    await win.focus("#chkKey1");
    await win.keyboard.down("Control");
    await win.keyboard.down("Alt");
    await win.keyboard.press("KeyS");
    await win.keyboard.up("Alt");
    await win.keyboard.up("Control");
    await win.click('.customHkDlg button[type="submit"]');
    await win.waitForTimeout(400);

    await win.screenshot({ path: path.join(OUT, "hotkeys-upgraded.png") });

    // Test executing custom shortcut Ctrl+Alt+KeyS (opens studio panel)
    await win.click("#surface", { force: true }).catch(() => {});
    await win.evaluate(() => document.activeElement?.blur?.());
    await win.keyboard.down("Control");
    await win.keyboard.down("Alt");
    await win.keyboard.press("KeyS");
    await win.keyboard.up("Alt");
    await win.keyboard.up("Control");
    await win.waitForTimeout(300);
    const panelAfterCustom = await win.evaluate(async () => (await window.void.command("state")).panel);

    await app.close();
    app = null;

    // 5. Persistence across restart
    const launched2 = await launch(tmpDir);
    app = launched2.app;
    const win2 = launched2.win;
    await win2.waitForLoadState("domcontentloaded");
    await win2.waitForTimeout(700);
    await win2.evaluate(() => { document.getElementById("launch")?.click(); }).catch(() => {});
    const persisted = await win2.evaluate(async () => {
      const s = await window.void.command("state");
      return {
        tab2Alt: s.prefs.altKeys?.tab2 || "",
        customCount: (s.prefs.customHotkeys || []).length,
        customLabels: (s.prefs.customHotkeys || []).map((x) => x.label),
      };
    });
    console.log("HOTKEYS_REPORT=" + JSON.stringify({ hasNewBuiltins, modalConflictWarn, panelAfterCustom, persisted }, null, 2));

    const checks = {
      chromePlusAdjacent: tabReport.chrome.plusGap <= 24,
      chromeSpaceNotPinnedRight: !tabReport.chrome.spaceVisible || tabReport.chrome.spaceDistFromRight > 150,
      chromeAlignedY: Math.abs(tabReport.chrome.plusMidY - tabReport.chrome.labelMidY) <= 5,
      altSaveDirect: saved1Ok && urlAfter1.endsWith("/"),
      altSaveOverlay: saved2Ok && urlAfter2.endsWith("/"),
      blobWarningShown: dialogStats.warnCalls.length >= 1,
      hasNewBuiltins,
      conflictWarned: /пересекается/i.test(modalConflictWarn || ""),
      customExecuted: panelAfterCustom === "studio",
      persistedOk: persisted.tab2Alt === "Alt+Shift+KeyY" && persisted.customCount === 2,
    };
    console.log("CHECKS=" + JSON.stringify(checks, null, 2));
    if (pageErrors.length) console.log("PAGE_ERRORS=", pageErrors);
    if (Object.values(checks).some((v) => !v) || pageErrors.length) {
      process.exitCode = 1;
    }
  } finally {
    if (app) await app.close().catch(() => {});
    server.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
})();
