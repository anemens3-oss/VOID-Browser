# Stage 2 — Security, privacy and performance

Status IN_PROGRESS. Changes use the existing Electron session, Ghostery and tab architecture.

## Changes

- Filtering supports standard, strict and maximum levels. Maximum additionally blocks ping and CSP report requests. Site exceptions clear existing cosmetic styles. Statistics count actual blocked requests; private sessions do not contribute to persistent statistics.
- Filter updates require all configured lists, validate responses and replace the cached engine after successful serialization. Updates are initiated from settings.
- Privacy settings control third-party cookies, WebRTC IP handling, HTTPS upgrades, DNS-over-HTTPS and system, direct or custom proxies. DNS changes take effect after restart. System proxy mode uses OS configuration and routing, including system VPNs.
- Local blocked-domain entries apply to navigation and subresources. The suspicious-address warning covers Punycode. There is no live threat reputation service.
- Game Mode reduces interface animations and enables five-minute background tab sleep when no explicit sleep interval is set. Tabs with forms, embedded content or media are preserved. Sleeping tabs retain navigation history in memory.

## Measurements

Windows, Electron 45.7.0, isolated profiles, same local fixture and YouTube video, one run per revision. Baseline 4d4818cf versus Stage 2. CPU is summed Electron process percentage over a 1.5-second sample. RAM is summed working set in MiB and can include shared pages.

| Condition | Before RAM / CPU | After RAM / CPU |
|---|---:|---:|
| Startup | 605 / 7.93% | 592 / 9.38% |
| Five tabs | 1143 / 0.87% | 1140 / 0.18% |
| Idle | 1105 / 0.11% | 1124 / 0.15% |
| YouTube playback | 1814 / 2.65% | 1816 / 3.22% |
| After 60 seconds | 1606 / 0.32% | 1617 / 0.40% |

Startup to UI ready was 915 ms before and 814 ms after. YouTube reported unpaused video with readyState 4 in both runs. These samples do not establish a general performance improvement or rule out memory leaks.

## Verification

`node tools/test-stage2-policy.js` passed. `node tools/test-stage2-runtime.mjs` passed in an isolated Electron profile, including network blocking, site exceptions, cosmetic filtering, preference levels, sleep and history restoration. The benchmark supports `VOID_BENCH_YOUTUBE=1` and `VOID_BENCH_LONG_MS=60000`.

Further work includes live threat reputation, physical VPN/proxy interoperability, DNS resolver verification on the target network and repeated longer-duration profiling. No external browser comparison was performed.

## Files

Runtime changes are in `src/adblock.js`, `src/privacy-policy.js`, `src/main.js`, `src/profile.js`, `src/ui.js`, `src/popup.js` and `src/profile-surfaces.js`. Dependency declaration and lockfile, the two Stage 2 test scripts and this report were updated.
