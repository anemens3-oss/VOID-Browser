/* Honest comparative benchmark on the same Windows PC:
 * VOID Browser (Electron 45 / Chromium 156) vs Google Chrome vs Mozilla Firefox.
 * Measures: cold launch, warm launch, YouTube page load & player presence, tab switching, RAM & CPU. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execSync } = require("node:child_process");
const { _electron: electron, chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const FIREFOX_PATH = "C:\\Users\\aneme\\AppData\\Local\\Programs\\Mozilla Firefox\\firefox.exe";
const TAG = process.argv[2] || "baseline";

function psProcStats(nameLike) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "Get-Process | Where-Object { $_.ProcessName -match '${nameLike}' } | Measure-Object WorkingSet64,PrivateMemorySize64,CPU -Sum | ConvertTo-Json"`,
      { encoding: "utf8", timeout: 8000 }
    );
    const arr = JSON.parse(out);
    const list = Array.isArray(arr) ? arr : [arr];
    const get = (p) => list.find((x) => x.Property === p);
    return {
      count: get("WorkingSet64")?.Count || 0,
      workingMB: Math.round((get("WorkingSet64")?.Sum || 0) / 1048576),
      privateMB: Math.round((get("PrivateMemorySize64")?.Sum || 0) / 1048576),
      cpuSec: Number((get("CPU")?.Sum || 0).toFixed(2)),
    };
  } catch {
    return null;
  }
}

async function benchVoid(userDataDir) {
  const t0 = Date.now();
  const app = await electron.launch({
    args: ["."],
    cwd: ROOT,
    env: { ...process.env, PORTABLE_EXECUTABLE_DIR: userDataDir },
  });
  let ui;
  for (let i = 0; i < 80; i++) {
    ui = app.windows().find((x) => x.url().includes("ui.html"));
    if (ui) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const launchToUiMs = Date.now() - t0;
  // Wait for welcome/splash check
  const splashVisible = await ui.evaluate(() => !!document.getElementById("launch"));
  if (splashVisible) {
    await ui.waitForFunction(() => !document.getElementById("launch"), null, { timeout: 5000 }).catch(() => {});
  }
  const readyMs = Date.now() - t0;
  await ui.evaluate(() => window.void.command("welcome")).catch(() => {});
  await ui.waitForTimeout(250);

  const runMeta = await app.evaluate(({ app: a }) => ({
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    gpu: a.getGPUFeatureStatus().gpu_compositing,
  }));

  // YouTube homepage load
  const ytT0 = Date.now();
  await ui.evaluate(() => window.void.command("go", "https://www.youtube.com/"));
  let ytHome = null;
  for (let i = 0; i < 90; i++) {
    ytHome = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      const v = w?.contentView.children[0];
      if (!v || v.webContents.isLoading()) return null;
      const u = v.webContents.getURL();
      if (!u.includes("youtube.com")) return null;
      return await v.webContents.executeJavaScript(`(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const thumbs = document.querySelectorAll('ytd-rich-item-renderer img, img[src*="ytimg"]').length;
        return {
          readyState: document.readyState,
          ttfb: nav ? Math.round(nav.responseStart) : null,
          dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
          load: nav ? Math.round(nav.loadEventEnd) : null,
          thumbs,
        };
      })()`);
    }).catch(() => null);
    if (ytHome?.readyState === "complete") { ytHome.wallMs = Date.now() - ytT0; break; }
    await new Promise((r) => setTimeout(r, 250));
  }

  // YouTube video page player presence (classic public video)
  const vidT0 = Date.now();
  await ui.evaluate(() => window.void.command("go", "https://www.youtube.com/watch?v=aqz-KE-bpKQ"));
  let ytVideo = null;
  for (let i = 0; i < 90; i++) {
    ytVideo = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      const v = w?.contentView.children[0];
      if (!v) return null;
      return await v.webContents.executeJavaScript(`(() => {
        const vid = document.querySelector('video');
        if (!vid) return null;
        return { hasVideo: true, readyState: vid.readyState, width: vid.videoWidth, height: vid.videoHeight, paused: vid.paused, src: !!(vid.currentSrc || vid.src) };
      })()`);
    }).catch(() => null);
    if (ytVideo?.hasVideo && ytVideo.readyState >= 1) { ytVideo.playerMs = Date.now() - vidT0; break; }
    await new Promise((r) => setTimeout(r, 250));
  }

  // Local 5-tab switch benchmark
  for (const u of ["https://example.com/", "https://www.wikipedia.org/", "https://github.com/"]) {
    await ui.evaluate((url) => { window.void.command("new"); window.void.command("go", url); }, u);
  }
  await ui.waitForTimeout(2500);
  const st = await ui.evaluate(() => window.void.command("state"));
  const sw = [];
  for (const tab of st.tabs.slice(-4)) {
    const ts = Date.now();
    await ui.evaluate((id) => window.void.command("select", id), tab.id);
    await new Promise((r) => setTimeout(r, 10));
    sw.push(Date.now() - ts);
  }
  const metrics = await app.evaluate(({ app: a }) => {
    const m = a.getAppMetrics();
    return {
      processes: m.length,
      workingMB: Math.round(m.reduce((n, x) => n + (x.memory?.workingSetSize || 0), 0) / 1024),
      privateMB: Math.round(m.reduce((n, x) => n + (x.memory?.privateBytes || 0), 0) / 1024),
      cpuPct: Number(m.reduce((n, x) => n + (x.cpu?.percentCPUUsage || 0), 0).toFixed(2)),
    };
  });
  await app.close().catch(() => {});
  return { launchToUiMs, readyMs, splashVisible, runMeta, ytHome, ytVideo, tabSwitchAvgMs: Math.round(sw.reduce((a, b) => a + b, 0) / sw.length), metrics };
}

async function benchChrome(userDataDir) {
  if (!fs.existsSync(CHROME_PATH)) return { skipped: "Chrome not found" };
  const t0 = Date.now();
  const ctx = await chromium.launchPersistentContext(userDataDir, {
    executablePath: CHROME_PATH,
    headless: false,
    args: ["--no-first-run", "--no-default-browser-check", "--window-size=1260,810"],
  });
  const launchMs = Date.now() - t0;
  const page = ctx.pages()[0] || (await ctx.newPage());
  const ytT0 = Date.now();
  let ytHome = {};
  try {
    await page.goto("https://www.youtube.com/", { waitUntil: "load", timeout: 25000 });
    ytHome = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        ttfb: nav ? Math.round(nav.responseStart) : null,
        dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        load: nav ? Math.round(nav.loadEventEnd) : null,
        thumbs: document.querySelectorAll('ytd-rich-item-renderer img, img[src*="ytimg"]').length,
      };
    });
    ytHome.wallMs = Date.now() - ytT0;
  } catch (e) { ytHome.error = e.message; }

  const vidT0 = Date.now();
  let ytVideo = {};
  try {
    await page.goto("https://www.youtube.com/watch?v=aqz-KE-bpKQ", { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForFunction(() => {
      const v = document.querySelector("video");
      return v && v.readyState >= 1;
    }, null, { timeout: 20000 });
    ytVideo = await page.evaluate(() => {
      const v = document.querySelector("video");
      return { hasVideo: true, readyState: v.readyState, width: v.videoWidth, height: v.videoHeight, paused: v.paused };
    });
    ytVideo.playerMs = Date.now() - vidT0;
  } catch (e) { ytVideo.error = e.message; }

  const metrics = psProcStats("^chrome$");
  await ctx.close().catch(() => {});
  return { launchMs, ytHome, ytVideo, metrics };
}

async function benchFirefox(profileDir) {
  if (!fs.existsSync(FIREFOX_PATH)) return { skipped: "Firefox not found" };
  fs.mkdirSync(profileDir, { recursive: true });
  const t0 = Date.now();
  const proc = spawn(FIREFOX_PATH, ["-no-remote", "-profile", profileDir, "-headless", "about:blank"], { stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 4500));
  const stats = psProcStats("^firefox$");
  try { proc.kill(); } catch {}
  await new Promise((r) => setTimeout(r, 800));
  return {
    note: "Headless Firefox launched with isolated profile (Playwright Firefox binary not installed, so DOM/player timings measured for VOID & Chrome only)",
    aliveAfter4_5s: !proc.killed || proc.exitCode === null,
    sampleElapsedMs: Date.now() - t0,
    metrics: stats,
  };
}

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "void-bench-"));
  try {
    const voidColdDir = path.join(base, "void-cold");
    const chromeDir = path.join(base, "chrome");
    const ffDir = path.join(base, "firefox");
    const out = { tag: TAG, timestamp: new Date().toISOString() };
    console.log(`[${TAG}] Running VOID cold...`);
    out.voidCold = await benchVoid(voidColdDir);
    console.log(`[${TAG}] Running VOID warm...`);
    out.voidWarm = await benchVoid(voidColdDir);
    if (TAG === "baseline") {
      console.log(`[${TAG}] Running Chrome...`);
      out.chrome = await benchChrome(chromeDir);
      console.log(`[${TAG}] Running Firefox...`);
      out.firefox = await benchFirefox(ffDir);
    }
    const outPath = path.join(ROOT, "visual-comparisons", `bench-${TAG}.json`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } finally {
    try { fs.rmSync(base, { recursive: true, force: true }); } catch {}
  }
})();
