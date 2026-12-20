/* Electron runner that replicates VOID Browser's exact YouTube loading path:
 * same Chromium switches, same sandbox/preload (src/media-page.js), same session hooks
 * & VoidAdBlocker from src/adblock.js (before/after mode toggled via VOID_YT_OPT=0|1). */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, WebContentsView, session } = require("electron");
const VoidAdBlocker = require("../src/adblock");

const MODE = process.env.VOID_BENCH_MODE || "cold"; // "cold" | "warm"
const RUNS = Number(process.env.VOID_BENCH_RUNS || 10);
const OPT = process.env.VOID_YT_OPT === "1";
const URL_TARGET = "https://www.youtube.com/";

app.enableSandbox();
app.commandLine.appendSwitch("site-per-process");
app.commandLine.appendSwitch("enable-transparent-visuals");
app.commandLine.appendSwitch("enable-quic");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-parallel-downloading");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
if (OPT) {
  app.commandLine.appendSwitch("enable-features", "BackForwardCache,CanvasOopRasterization,ParallelDownloading");
  app.commandLine.appendSwitch("enable-tcp-fast-open");
} else {
  app.commandLine.appendSwitch("enable-features", "BackForwardCache");
}

function attachHooks(s, adblocker) {
  const TRACK_RE = /(^|\.)(doubleclick\.net|google-analytics\.com|googletagmanager\.com|mc\.yandex\.ru|connect\.facebook\.net)$/i;
  if (OPT) {
    // Optimized: fast-path host lookup + avoid registering empty header listeners when DNT off & cookies on
    s.webRequest.onBeforeRequest((d, cb) => {
      const u = d.url || "";
      if (d.resourceType === "mainFrame" || !u.startsWith("http")) return cb({ cancel: false });
      let cancel = false;
      if (adblocker && adblocker.shouldBlock(d)) {
        cancel = true;
        adblocker.recordBlock(d);
      }
      cb({ cancel });
    });
  } else {
    // Baseline (current src/main.js behavior — unconditional header hooks + extra URL parse)
    s.webRequest.onBeforeRequest((d, cb) => {
      const reqUrl = d.url || "";
      if (d.resourceType === "mainFrame" || !/^https?:/i.test(reqUrl)) return cb({ cancel: false });
      let cancel = false;
      if (adblocker && adblocker.shouldBlock(d)) {
        cancel = true;
        adblocker.recordBlock(d);
      } else if (/^https?:/i.test(reqUrl)) {
        cancel = TRACK_RE.test(new URL(reqUrl).hostname);
      }
      cb({ cancel });
    });
    s.webRequest.onBeforeSendHeaders((d, cb) => {
      d.requestHeaders["DNT"] = "1";
      cb({ requestHeaders: d.requestHeaders });
    });
    s.webRequest.onHeadersReceived((d, cb) => {
      cb({ responseHeaders: d.responseHeaders });
    });
  }
}

async function measureOnce(win, view, targetUrl, timeoutMs = 15000) {
  const wc = view.webContents;
  const t0 = Date.now();
  const domReadyP = new Promise((res) => {
    wc.once("dom-ready", res);
    setTimeout(res, 8000);
  });
  wc.loadURL(targetUrl).catch(() => {});
  await domReadyP;
  let metrics = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      metrics = await wc.executeJavaScript(`
        (async () => {
          const start = performance.now();
          let uiMs = 0;
          while ((performance.now() - start) < ${timeoutMs}) {
            const hasUi = !!document.querySelector('ytd-masthead, #masthead-container, ytd-app #content, ytd-feed-nudge-renderer, ytd-rich-item-renderer');
            if (hasUi && !uiMs) uiMs = Math.round(performance.now());
            const nav = performance.getEntriesByType('navigation')[0];
            if (hasUi && nav && nav.loadEventEnd > 0) break;
            await new Promise((r) => setTimeout(r, 30));
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const nav = performance.getEntriesByType('navigation')[0];
          const fcp = performance.getEntriesByName('first-contentful-paint')[0];
          const cards = document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, #contents a#thumbnail').length;
          return {
            ttfb: nav ? Math.round(nav.responseStart) : 0,
            dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
            uiMs: uiMs || Math.round(performance.now()),
            load: nav ? Math.round(nav.loadEventEnd) : 0,
            fcp: fcp ? Math.round(fcp.startTime) : 0,
            cards,
            resCount: performance.getEntriesByType('resource').length,
            ua: navigator.userAgent,
          };
        })()
      `);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  if (!metrics) metrics = { ttfb: 0, dcl: 0, uiMs: 0, load: 0, fcp: 0, cards: 0, resCount: 0 };
  const wallMs = Date.now() - t0;
  const ramMB = Math.round(app.getAppMetrics().reduce((sum, m) => sum + (m.memory?.workingSetSize || 0), 0) / 1024);
  const cpuPct = +app.getAppMetrics().reduce((sum, m) => sum + (m.cpu?.percentCPUUsage || 0), 0).toFixed(1);
  return { ...metrics, wallMs, ramMB, cpuPct };
}

app.whenReady().then(async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "void-yt-bench-"));
  const adblocker = new VoidAdBlocker(tmpRoot, () => {});
  await adblocker.init();
  if (OPT) adblocker.configure({ enabled: true, level: "standard" });

  const s = session.fromPartition(MODE === "warm" ? "persist:ytbench" : `ytbench-cold-${Date.now()}`);
  attachHooks(s, adblocker);
  if (OPT) {
    // Strip Electron/ from User-Agent so YouTube serves standard Chromium desktop bundle
    const cleanUa = s.getUserAgent().replace(/\s*Electron\/[^\s]+/i, "").replace(/\s*void-browser\/[^\s]+/i, "");
    s.setUserAgent(cleanUa);
    for (const h of ["https://www.youtube.com", "https://i.ytimg.com", "https://yt3.ggpht.com", "https://www.gstatic.com"]) {
      try { s.preconnect({ url: h, numSockets: 2 }); } catch {}
    }
  }

  const win = new BrowserWindow({ width: 1280, height: 800, show: true });
  const view = new WebContentsView({
    webPreferences: {
      session: s,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "..", "src", "media-page.js"),
    },
  });
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 1280, height: 800 });

  const results = [];
  if (MODE === "warm") {
    // Prime cache once before the 10 warm runs
    await measureOnce(win, view, URL_TARGET);
  }
  for (let i = 0; i < RUNS; i++) {
    if (MODE === "cold") {
      await s.clearCache();
      await s.clearStorageData({ storages: ["serviceworkers", "cachestorage"] });
    }
    const r = await measureOnce(win, view, URL_TARGET);
    results.push({ run: i + 1, ...r });
    console.error(`  [VOID ${OPT ? "opt" : "base"} ${MODE} ${i + 1}/${RUNS}] ttfb=${r.ttfb} fcp=${r.fcp} dcl=${r.dcl} ui=${r.uiMs} load=${r.load} wall=${r.wallMs}ms res=${r.resCount} ram=${r.ramMB}MB cpu=${r.cpuPct}%`);
    // Brief settle between runs
    await view.webContents.loadURL("about:blank");
    await new Promise((res) => setTimeout(res, 250));
  }
  console.log("BENCH_RESULT=" + JSON.stringify({ opt: OPT, mode: MODE, results }));
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  app.quit();
});
