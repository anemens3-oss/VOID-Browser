# Stage 4 — New tab widgets

The new-tab widget panel adds world clocks, timers, a stopwatch, calendar and notes. Existing clock and weather preferences remain compatible. Widgets can be reordered, positioned, scaled and styled in the widget settings. The native profile clock and weather can also be moved into the panel.

Timers and the stopwatch use timestamps owned by the browser process. They continue across tab switches and restarts. A completed timer shows a system notification where supported. Notes and settings are stored with the browser profile. Weather uses the existing Open-Meteo integration and exposes retry on failure.

## Verification

- `node tools/test-stage4-widgets.js` passed, including UTC, Berlin daylight saving time and Tokyo.
- `node tools/test-stage4-runtime.mjs` passed in isolated Electron profiles. It checked the settings entry in all 11 profiles, clock styles, zone selection, timer controls, tab switching, note persistence, restart and timer completion.
- Open-Meteo returned a live Berlin forecast. Missing-city error handling passed.
- Three-second samples with visible running widgets reported 0.25–0.37% summed Electron CPU. These short observations do not establish long-duration performance.
- Visual capture is stored locally under `.tools/visual-captures/stage4/`.

System notification display depends on Windows notification settings. The timer cannot display a notification while the browser is closed; an expired timer is handled on the next launch.
