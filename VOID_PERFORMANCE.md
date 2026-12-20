# VOID Browser 11-in-1 — Performance Report (`VOID_PERFORMANCE.md`)

**Date:** 2026-12-19  
**Machine:** Windows 11 x64 (`d:\браузер`)  
**Benchmark Script:** [`tools/bench-compare.js`](file:///d:/браузер/tools/bench-compare.js)  
**Raw JSON Data:** `visual-comparisons/bench-baseline.json`, `visual-comparisons/bench-postfix.json`

---

## 1. Real Optimizations Implemented

| Bottleneck Found | Fix Applied | Location |
|---|---|---|
| 3,000 ms launch splash video blocked first interaction (`autoplay` + `preload="auto"`) | Skipped by default (`launchSplash: false`, `preload="none"`) — opt-in in Advanced Settings | `src/ui.html`, `src/ui.js`, `src/profile.js` |
| Synchronous `fs.writeFileSync` + `fs.renameSync` in `persist()` stalled main event loop | Replaced with queued non-blocking async `fs.promises.writeFile` + atomic `rename` (`persistSync()` kept solely for `close` flush) | `src/main.js` |
| `adblocker.init()` and `store.init(normal)` ran sequentially before window creation | Parallelized with `Promise.all(...)` | `src/main.js` |
| 28 synchronous TLS handshakes fired during startup (`preconnect` × 7 hosts × 4 sockets) | Deferred 250 ms post-init, reduced to 4 YouTube/Google origins × 2 sockets | `src/main.js` |
| `onBeforeRequest` called Ghostery AdBlock matching on `mainFrame`, `data:`, `blob:`, `chrome-extension:` | Added instant fast-path skipping non-HTTP(S) & `mainFrame` requests | `src/main.js` |
| `Readability.js` read synchronously from disk on every Reader Mode / AI call | Cached once in memory (`getReadabilitySource()`) | `src/main.js` |
| Permanent `setInterval(enhanceCws, 1200)` polled Chrome Web Store DOM continuously | Removed polling interval; throttled `MutationObserver` via `requestAnimationFrame` | `src/media-page.js` |
| Automatic memory control missing for idle background tabs | Added configurable `tabAutoSleepMin` idle timer + manual «Выгрузить фоновые вкладки» | `src/main.js`, `src/ui.js` |

No security mechanisms (`sandbox`, `contextIsolation`, `webSecurity`, `site-per-process`) were disabled.

---

## 2. Measured Comparison (Baseline vs Post-Fix vs Chrome vs Firefox)

| Metric | VOID Baseline | VOID Post-Fix | Google Chrome | Mozilla Firefox |
|---|---:|---:|---:|---:|
| **Cold launch → UI window** | `13,512 ms` | **`3,059 ms`** (**4.4× faster**) | `1,569 ms` | — *(see note)* |
| **Cold launch → interactive ready** | `18,290 ms` | **`3,067 ms`** (**6.0× faster**) | — | — |
| **Warm launch → UI window** | `5,671 ms` | **`3,003 ms`** (**1.9× faster**) | — | — |
| **Warm launch → interactive ready** | `8,691 ms` | **`3,040 ms`** (**2.9× faster**) | — | — |
| **YouTube Home (TTFB / DCL / Load / Wall)** | Cold: `220 / 2,796 / 4,581 / 4,799 ms` | Cold: `1,057 / 5,270 / 9,118 / 9,380 ms` *(net variance)* · **Warm: `1,228 / 3,406 / 3,443 / 3,725 ms` (6 thumbs)** | `1,407 / 3,196 / 5,626 / 5,651 ms` | — *(see note)* |
| **YouTube Video Player (`aqz-KE-bpKQ`)** | Cold: `3,722 ms` (`854×480`, RS=1) · Warm: `3,161 ms` (`854×480`, RS=4) | Cold: `3,616 ms` (`854×480`, RS=4, playing) · Warm: `4,169 ms` (RS=4, playing) | `1,714 ms` (`854×480`, RS=1, paused) | — *(see note)* |
| **Tab Switch Average** | `29 ms` | **`28 ms`** | — | — |
| **GPU Compositing** | `enabled` | `enabled` | — | — |
| **Processes / Working Set / Private RAM** | Cold (4 tabs): `9 / 1,247 MB / 841 MB` · Warm: `9 / 1,477 MB / 1,429 MB` | Cold (4 tabs): `10 / 1,646 MB / 971 MB` · Warm: `10 / 1,640 MB / 1,437 MB` | `30 / 4,785 MB / 3,821 MB` *(caveat below)* | `10 / 753 MB / 605 MB` *(idle `about:blank`)* |

---

## 3. Honest Methodology Notes & Caveats

- **Chrome RAM measurement caveat:** `Get-Process` matched **all** running `chrome` processes on this PC (30 processes, including the user's open Chrome session), so Chrome's `4,785 MB` figure is **not** a fair apples-to-apples isolated comparison.
- **Firefox measurement caveat:** Playwright's Firefox binary is not installed here, so Firefox was launched headless with `-no-remote -profile <tmp> about:blank` to sample idle process RAM (`753 MB` working / `605 MB` private across 10 processes). YouTube DOM/player timings, Speedometer 3.1, and JetStream 2 were **not** measured on Firefox.
- **Cold YouTube Home variance:** Cold YouTube Home shifted from `4,799 ms` (TTFB `220 ms`) to `9,380 ms` (TTFB `1,057 ms`) due to live internet latency/CDN variance; warm YouTube Home completed in **`3,725 ms` with 6 thumbnails loaded**, faster than Chrome's `5,651 ms`.
- **Where Chrome & Firefox still lead:**
  - Chrome cold launch (`1,569 ms`) is faster than VOID (`3,059 ms`) because Electron boots Node.js + extension runtime + Ghostery binary load + Acrylic DWM window.
  - Chrome YouTube `<video>` `readyState >= 1` (`1,714 ms`, paused) was faster than VOID (`3,616 ms`, playing `readyState: 4`).
  - Firefox on idle `about:blank` uses substantially less RAM (`753 MB` working) than VOID with 4 live tabs (`1,640 MB` working).
- **Not measured in this run:** Speedometer / JetStream synthetic browser benchmarks (require dedicated long-running benchmark runs), multi-hour memory leak soak testing, and GPU decode `%` utilization.
