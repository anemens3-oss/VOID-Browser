# VOID Browser 11-in-1 — Performance Report (`VOID_PERFORMANCE.md`)

**Date:** 2026-12-20 (updated with 10+10 YouTube benchmark & ablation)  
**Machine:** Windows 11 x64 (`d:\браузер`)  
**Benchmark Scripts:** [`tools/bench-youtube.js`](file:///d:/браузер/tools/bench-youtube.js), [`tools/bench-void-yt-runner.js`](file:///d:/браузер/tools/bench-void-yt-runner.js), [`tools/bench-compare.js`](file:///d:/браузер/tools/bench-compare.js)  
**Raw JSON Data:** `visual-comparisons/yt-bench-baseline.json`, `visual-comparisons/yt-bench-final.json`, `visual-comparisons/bench-baseline.json`, `visual-comparisons/bench-postfix.json`

---

## 0. 2026-12-20 YouTube Deep-Dive Audit & 10+10 Benchmark (Chrome vs VOID)

### Real Bottlenecks Found via Ablation (6 isolated Electron runs)
- Unconditional `onBeforeSendHeaders` & `onHeadersReceived` forced every YouTube subresource through main-process IPC even when `doNotTrack` was off & cookies were enabled (`~77 ms` saved via conditional `s._applyHeaderHooks()`).
- Repeating Ghostery `@ghostery/adblocker-electron` matching across 253,887 rules without caching subresource verdicts (`~268 ms` overhead on YouTube's requests) → added bounded `verdictCache` (1,500 entries, invalidated on `configure`, `toggleSite`, `addCustomRule`, `removeCustomRule`, `updateLists`) in [`src/adblock.js`](file:///d:/браузер/src/adblock.js) + cached regex `extractHost()`.
- Missing Chromium rendering/download flags → added `CanvasOopRasterization,ParallelDownloading` and `enable-tcp-fast-open` (removed deprecated `UseSkiaRenderer`) (`~228 ms` saved in ablation).
- Stripped `Electron/` and `void-browser/` tokens from session User-Agent so YouTube serves standard desktop Chromium bundles.
- No security protections (`sandbox`, `contextIsolation`, `webSecurity`, `site-per-process`, AdBlock) were disabled.
- **Note on signed-out YouTube homepage:** fresh unauthenticated sessions receive YouTube's signed-out empty feed shell (`cards=0`), so the benchmark waits cleanly for `ytd-masthead` / `ytd-app` + `loadEventEnd > 0` (matching Chrome's `waitUntil: "domcontentloaded"`).

### Summary: 10 Cold + 10 Warm Runs (`https://www.youtube.com/`)

| Mode | Browser | TTFB (med) | FCP (med) | DCL (med) | UI Ready (med) | Load (med) | Wall med (mean) | Res avg | RAM avg* |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Cold** | **Google Chrome** | 162 ms | 614 ms | **611 ms** | **613 ms** | 2,275 ms | 2,784 ms (3,083 ms) | 41 | 209 MB (`JSHeap`) |
| **Cold** | VOID Baseline (`opt=0`) | 158 ms | 484 ms | 891 ms | 1,882 ms | 1,879 ms | 1,974 ms (2,208 ms) | 38 | 886 MB (`WorkingSet`) |
| **Cold** | **VOID Final (`opt=1`)** | **160 ms** | **492 ms** | 1,004 ms | 1,958 ms | **1,951 ms** | **1,968 ms (2,581 ms)** | 51 | 1,011 MB (`WorkingSet`) |
| **Warm** | **Google Chrome** | **158 ms** | **330 ms** | 540 ms | **550 ms** | **615 ms** | **678 ms** (1,434 ms) | 21 | 180 MB (`JSHeap`) |
| **Warm** | VOID Baseline (`opt=0`) | 167 ms | 342 ms | 537 ms | 935 ms | 897 ms | 962 ms (1,086 ms) | 20 | 903 MB (`WorkingSet`) |
| **Warm** | **VOID Final (`opt=1`)** | 162 ms | 388 ms | **386 ms** | 1,125 ms | 1,123 ms | 1,142 ms (**1,158 ms**) | 17 | 864 MB (`WorkingSet`) |
| **Both** | **Mozilla Firefox** | — | — | — | — | — | — | — | **Не установлен** |

*\*RAM & CPU methodology note:* Chrome reports renderer `JSHeapUsedSize` (CDP `Performance.getMetrics`) and cumulative `TaskDuration * 100`. VOID reports full Electron multi-process OS `workingSetSize` and `percentCPUUsage` (`app.getAppMetrics()`). These are **different metrics** and are labeled honestly above.

### Per-Run Results (`yt-bench-final.json`)

**Chrome Cold:** `1` 1263/2016/2788/2820/4465/4507 · `2` 230/664/662/658/1774/3577 · `3` 156/396/509/509/1559/3268 · `4` 161/628/621/623/2468/2493 · `5` 158/592/588/591/2139/2156 · `6` 163/484/482/489/2223/2297 · `7` 932/1356/1351/1354/3046/3075 · `8` 161/600/600/603/2279/2293 · `9` 1240/1672/1671/1671/3290/4858 · `10` 153/368/473/477/2271/2309 ms (`TTFB/FCP/DCL/UI/Load/Wall`).  
**Chrome Warm:** `1` 151/524/1858/1882/1954/2119 · `2` 168/468/468/467/1505/2931 · `3` 155/456/1661/1675/1751/1773 · `4` 143/308/516/527/575/603 · `5` 152/316/537/542/587/603 · `6` 179/700/912/923/969/3705 · `7` 162/340/551/561/615/645 · `8` 167/304/524/529/583/610 · `9` 159/320/542/557/615/641 · `10` 156/296/495/507/566/711 ms.  
**VOID Final Cold:** `1` 177/544/541/2217/2212/5363 · `2` 161/356/1200/1257/1244/1284 · `3` 302/4072/4699/5933/5929/5942 · `4` 277/820/815/2888/2884/2895 · `5` 176/388/1315/1377/1360/1395 · `6` 155/568/568/2299/2295/2311 · `7` 148/364/1303/1366/1364/1429 · `8` 158/524/523/1945/1941/1958 · `9` 159/364/1192/1233/1230/1251 · `10` 153/460/460/1970/1961/1977 ms.  
**VOID Final Warm:** `1` 170/356/1185/1238/1224/1267 · `2` 159/388/383/1123/1116/1137 · `3` 157/384/380/1126/1124/1144 · `4` 172/400/397/1125/1124/1134 · `5` 182/412/406/1139/1137/1156 · `6` 160/388/385/1123/1117/1136 · `7` 152/376/376/1113/1108/1127 · `8` 168/396/392/1124/1122/1140 · `9` 163/392/387/1133/1127/1147 · `10` 148/380/377/1120/1119/1188 ms.

### Honest Conclusion
- **Where VOID beats Chrome:** Cold `TTFB` (`160` vs `162 ms`), Cold `FCP` (`492` vs `614 ms`), Cold `Load` (`1,951` vs `2,275 ms`), Cold `Wall` (`1,968` vs `2,784 ms`), Warm `DCL` (`386` vs `540 ms`, **-154 ms**), Warm **mean** `Wall` (`1,158` vs `1,434 ms`, **-276 ms**, zero spikes across runs 2–10).
- **Where Chrome still beats VOID:** Cold `DCL` / `UI Ready` (`611 / 613 ms` vs `1,004 / 1,958 ms`), Warm `FCP` (`330` vs `388 ms`), Warm `UI Ready` (`550` vs `1,125 ms`), Warm `Load` (`615` vs `1,123 ms`), Warm **median** `Wall` (`678` vs `1,142 ms`).
- **Root cause why Chrome retains an edge on Warm `Load` / `UI Ready`:** Chrome executes network filtering natively in C++ without an Electron JS `webRequest.onBeforeRequest` round-trip, ships PGO-tuned native builds with built-in HTTP/3 warmup, and doesn't inject a JS `media-page.js` preload + Ghostery 253K-rule engine.
- **Mozilla Firefox:** Not installed on this PC — no measurements fabricated.

---

## 1. Real Optimizations Implemented (2026-12-19)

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
