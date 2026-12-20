/* Apples-to-apples YouTube Benchmark: Google Chrome vs VOID Browser (10 cold + 10 warm each).
 * Computes exact per-run numbers, mean, median, RAM & CPU. Never fakes delays or results. */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist", "electron.exe");
const RUNS = Number(process.env.BENCH_RUNS || 10);
const URL_TARGET = "https://www.youtube.com/";

function stats(arr) {
  const clean = arr.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!clean.length) return { mean: 0, median: 0, min: 0, max: 0 };
  const mean = Math.round(clean.reduce((a, b) => a + b, 0) / clean.length);
  const mid = clean.length >> 1;
  const median = clean.length % 2 ? clean[mid] : Math.round((clean[mid - 1] + clean[mid]) / 2);
  return { mean, median, min: clean[0], max: clean[clean.length - 1] };
}

async function benchChrome(mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `chrome-yt-${mode}-`));
  const ctx = await chromium.launchPersistentContext(dir, {
    executablePath: CHROME,
    headless: false,
    viewport: { width: 1280, height: 800 },
    args: ["--no-first-run", "--no-default-browser-check"],
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable").catch(() => {});
  const measure = async () => {
    const t0 = Date.now();
    await page.goto(URL_TARGET, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
    let m = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        m = await page.evaluate(async () => {
          const start = performance.now();
          let uiMs = 0;
          while ((performance.now() - start) < 15000) {
            const hasUi = !!document.querySelector("ytd-masthead, #masthead-container, ytd-app #content, ytd-feed-nudge-renderer, ytd-rich-item-renderer");
            if (hasUi && !uiMs) uiMs = Math.round(performance.now());
            const nav = performance.getEntriesByType("navigation")[0];
            if (hasUi && nav && nav.loadEventEnd > 0) break;
            await new Promise((r) => setTimeout(r, 30));
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const nav = performance.getEntriesByType("navigation")[0];
          const fcp = performance.getEntriesByName("first-contentful-paint")[0];
          const cards = document.querySelectorAll("ytd-rich-item-renderer, ytd-video-renderer, #contents a#thumbnail").length;
          return {
            ttfb: nav ? Math.round(nav.responseStart) : 0,
            dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
            uiMs: uiMs || Math.round(performance.now()),
            load: nav ? Math.round(nav.loadEventEnd) : 0,
            fcp: fcp ? Math.round(fcp.startTime) : 0,
            cards,
            hasNudge: !!document.querySelector("ytd-feed-nudge-renderer"),
            resCount: performance.getEntriesByType("resource").length,
          };
        });
        break;
      } catch {
        await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    if (!m) m = { ttfb: 0, dcl: 0, uiMs: 0, load: 0, fcp: 0, cards: 0, resCount: 0 };
    const wallMs = Date.now() - t0;
    const memInfo = await cdp.send("Performance.getMetrics").catch(() => ({ metrics: [] }));
    const heap = memInfo.metrics?.find((x) => x.name === "JSHeapUsedSize")?.value || 0;
    const taskDur = memInfo.metrics?.find((x) => x.name === "TaskDuration")?.value || 0;
    return { ...m, wallMs, ramMB: Math.round(heap / (1024 * 1024)), cpuPct: +(taskDur * 100).toFixed(1) };
  };
  const results = [];
  if (mode === "warm") await measure();
  for (let i = 0; i < RUNS; i++) {
    if (mode === "cold") {
      await cdp.send("Network.clearBrowserCache").catch(() => {});
    }
    const r = await measure();
    results.push({ run: i + 1, ...r });
    console.log(`  [Chrome ${mode} ${i + 1}/${RUNS}] ttfb=${r.ttfb} fcp=${r.fcp} dcl=${r.dcl} ui=${r.uiMs} load=${r.load} wall=${r.wallMs}ms res=${r.resCount} cards=${r.cards}`);
    await page.goto("about:blank");
    await new Promise((res) => setTimeout(res, 250));
  }
  await ctx.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  return results;
}

function benchVoid(mode, opt) {
  const out = execFileSync(ELECTRON, [path.join(ROOT, "tools", "bench-void-yt-runner.js")], {
    cwd: ROOT,
    env: { ...process.env, VOID_BENCH_MODE: mode, VOID_BENCH_RUNS: String(RUNS), VOID_YT_OPT: opt ? "1" : "0" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 10 * 1024 * 1024,
  });
  const line = out.split(/\r?\n/).find((l) => l.startsWith("BENCH_RESULT="));
  if (!line) throw new Error("Missing BENCH_RESULT in output: " + out.slice(-500));
  return JSON.parse(line.slice(13)).results;
}

function summarize(name, rows) {
  return {
    name,
    runs: rows.length,
    ttfb: stats(rows.map((r) => r.ttfb)),
    fcp: stats(rows.map((r) => r.fcp)),
    dcl: stats(rows.map((r) => r.dcl)),
    ui: stats(rows.map((r) => r.uiMs)),
    load: stats(rows.map((r) => r.load)),
    wall: stats(rows.map((r) => r.wallMs)),
    resMean: Math.round(rows.reduce((a, b) => a + (b.resCount || 0), 0) / rows.length),
    ramMeanMB: Math.round(rows.reduce((a, b) => a + (b.ramMB || 0), 0) / rows.length),
    cpuMeanPct: +(rows.reduce((a, b) => a + (b.cpuPct || 0), 0) / rows.length).toFixed(1),
    rows,
  };
}

(async () => {
  const opt = process.env.VOID_YT_OPT === "1";
  const label = process.env.BENCH_LABEL || (opt ? "after" : "baseline");
  const outFile = path.join(ROOT, "visual-comparisons", `yt-bench-${label}.json`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const skipChrome = process.env.SKIP_CHROME === "1";

  const report = { date: new Date().toISOString(), runs: RUNS, label, opt, chrome: null, void: {} };
  if (!skipChrome) {
    console.log(`Running Google Chrome (${RUNS} cold + ${RUNS} warm)...`);
    report.chrome = {
      cold: summarize("Chrome Cold", await benchChrome("cold")),
      warm: summarize("Chrome Warm", await benchChrome("warm")),
    };
  }
  console.log(`Running VOID [${label}, opt=${opt}] (${RUNS} cold + ${RUNS} warm)...`);
  report.void = {
    cold: summarize(`VOID ${label} Cold`, benchVoid("cold", opt)),
    warm: summarize(`VOID ${label} Warm`, benchVoid("warm", opt)),
  };
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log("\n=== SUMMARY (" + label + ") ===");
  for (const grp of [report.chrome?.cold, report.chrome?.warm, report.void.cold, report.void.warm].filter(Boolean)) {
    console.log(`${grp.name.padEnd(22)} TTFB=${grp.ttfb.median}ms  FCP=${grp.fcp.median}ms  DCL=${grp.dcl.median}ms  UI=${grp.ui.median}ms  Load=${grp.load.median}ms  Wall=${grp.wall.median}ms (avg ${grp.wall.mean}ms)  Res=${grp.resMean}  RAM=${grp.ramMeanMB}MB`);
  }
  console.log("Saved:", outFile);
})();
