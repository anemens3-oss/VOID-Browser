/* Automated 11-Profile Verification & Screenshot Capture Suite */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "release","Build-Logs","polish-panels");
const PROFILES = [
  "chrome",
  "firefox",
  "edge",
  "safari",
  "opera",
  "opera-gx",
  "brave",
  "vivaldi",
  "arc",
  "zen",
  "void",
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>VOID Test Page</title></head>
      <body style="font-family:sans-serif;background:#111;color:#eee;padding:40px">
        <h1>VOID AdBlock &amp; Media Test</h1>
        <p>Testing real tracker blocking and browser chrome bounds.</p>
        <div class="adsbygoogle" id="adDiv">Should be hidden by cosmetic filter</div>
        <img src="https://doubleclick.net/pixel.gif" alt="" style="display:none">
        <script src="https://www.google-analytics.com/analytics.js"></script>
      </body></html>`);
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/` });
    });
  });
}

async function waitForUiPage(app) {
  const first = await app.firstWindow({ timeout: 25000 });
  if (first.url().includes("ui.html")) return first;
  for (let i = 0; i < 40; i++) {
    const ui = app.windows().find((p) => p.url().includes("ui.html"));
    if (ui) return ui;
    await sleep(250);
  }
  return first;
}

async function capturePopup(app, ui, kind, filePath) {
  await ui.evaluate(async (k) => {
    await window.void.command("debugPopup", { kind: k, pos: { x: k === "menu" ? 900 : 820, y: 80 } });
  }, kind);
  await sleep(450);
  const popup = app.windows().find((p) => p.url().includes("popup.html"));
  if (!popup) return false;
  await popup.waitForLoadState("domcontentloaded").catch(() => {});
  await sleep(200);
  await popup.screenshot({ path: filePath }).catch(() => {});
  await ui.evaluate(async () => {
    await window.void.command("escape");
  }).catch(() => {});
  return true;
}

async function run() {
  fs.mkdirSync(OUT, { recursive: true });
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "void-verify11-"));
  const { server, url: testUrl } = await startTestServer();
  const report = { startedAt: new Date().toISOString(), profiles: {}, adblock: {}, persistence: null, errors: [] };

  let app;
  try {
    app = await electron.launch({
      executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),
      args: process.argv[2]?[]:["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR:tmpProfile, APPDATA: tmpProfile, LOCALAPPDATA: tmpProfile },
      timeout: 30000,
    });
    const ui = await waitForUiPage(app);
    await ui.waitForLoadState("domcontentloaded");
    await sleep(3400); // let launch animation finish

    // Dismiss welcome screen & ensure we are on a clean empty start tab
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("home");
      await window.void.command("panel", "");
    });
    await sleep(350);

    // Ensure consistent viewport size
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      if (w) { w.setSize(1280, 800); w.center(); }
    });
    await sleep(300);

    // Verify ALL 11 profiles sequentially
    for (const id of PROFILES) {
      const dir = path.join(OUT, id);
      fs.mkdirSync(dir, { recursive: true });
      const info = { id, ok: true, checks: {} };

      try {
        await ui.evaluate(async (profileId) => {
          await window.void.command("panel", "");
          await window.void.command("prefs", { designProfile: profileId, collapsed: false, verticalTabs: false, theme: "dark" });
        }, id);
        await sleep(400);

        const domCheck = await ui.evaluate((expectedId) => {
          const cls = document.body.className;
          const styleHref = document.getElementById("designProfileStyle")?.getAttribute("href") || "";
          const otherProfiles = ["chrome","firefox","edge","safari","opera","opera-gx","brave","vivaldi","arc","zen","void"]
            .filter((p) => p !== expectedId && document.body.classList.contains("profile-" + p));
          const hasStart = !!document.querySelector(".home.start-" + expectedId);
          return { cls, styleHref, otherProfiles, hasStart };
        }, id);

        info.checks.classApplied = domCheck.cls.includes("profile-" + id);
        info.checks.styleLoaded = domCheck.styleHref.includes(id + "/profile.css");
        info.checks.noLeftoverProfile = domCheck.otherProfiles.length === 0;
        info.checks.distinctStartPage = domCheck.hasStart;

        // 1. Start Page screenshot
        await ui.screenshot({ path: path.join(dir, "home.png") });

        // 2. Floating Popup screenshots (menu, downloads, shield)
        info.checks.menuPopup = await capturePopup(app, ui, "menu", path.join(dir, "menu.png"));
        info.checks.downloadsPopup = await capturePopup(app, ui, "downloads", path.join(dir, "downloads.png"));
        for (const kind of ["history","bookmarks","store","media"]) {
          info.checks[kind]=await capturePopup(app,ui,kind,path.join(dir,kind+".png"));
        }
        if (["brave", "firefox", "safari", "vivaldi", "void"].includes(id)) {
          info.checks.shieldPopup = await capturePopup(app, ui, "shield", path.join(dir, "shield.png"));
        }

        // 3. Settings screenshot
        await ui.evaluate(async () => { await window.void.command("panel", "settings"); });
        await sleep(300);
        await ui.screenshot({ path: path.join(dir, "settings.png") });

        // 4. AdBlock panel screenshot for brave & void
        if (id === "brave" || id === "void") {
          await ui.evaluate(async () => { await window.void.command("panel", "adblock"); });
          await sleep(300);
          await ui.screenshot({ path: path.join(dir, "adblock.png") });
        }

        await ui.evaluate(async () => { await window.void.command("panel", ""); });
        await sleep(150);

        info.ok = info.checks.classApplied && info.checks.styleLoaded && info.checks.noLeftoverProfile && info.checks.distinctStartPage;
      } catch (err) {
        info.ok = false;
        info.error = err.message;
        report.errors.push(`${id}: ${err.message}`);
      }
      report.profiles[id] = info;
      console.log(`[${info.ok ? "PASS" : "FAIL"}] ${id}`, JSON.stringify(info.checks));
    }

    // Verify real AdBlock engine on local test page
    const abBefore = await ui.evaluate(async () => (await window.void.command("state")).adblock?.blockedTotal || 0);
    await ui.evaluate(async (u) => { await window.void.command("go", u); }, testUrl);
    await sleep(1800);
    const abAfter = await ui.evaluate(async () => (await window.void.command("state")).adblock);
    report.adblock = { before: abBefore, after: abAfter?.blockedTotal || 0, blockedDelta: (abAfter?.blockedTotal || 0) - abBefore, rulesCount: abAfter?.rulesCount || 0, source: abAfter?.source || "" };
    console.log("[ADBLOCK]", JSON.stringify(report.adblock));

    // Persist Safari and close
    await ui.evaluate(async () => {
      await window.void.command("prefs", { designProfile: "safari" });
    });
    await sleep(700);
    await app.close();
    app = null;

    // Verify persistence on restart
    app = await electron.launch({
      executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),
      args: process.argv[2]?[]:["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR:tmpProfile, APPDATA: tmpProfile, LOCALAPPDATA: tmpProfile },
      timeout: 30000,
    });
    const ui2 = await waitForUiPage(app);
    await sleep(3400);
    const persisted = await ui2.evaluate(async () => (await window.void.command("state")).prefs?.designProfile);
    report.persistence = { expected: "safari", actual: persisted, ok: persisted === "safari" };
    console.log("[PERSISTENCE]", JSON.stringify(report.persistence));
  } finally {
    if (app) await app.close().catch(() => {});
    server.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  }
}

run().catch((e) => { console.error(e); process.exit(1); });
