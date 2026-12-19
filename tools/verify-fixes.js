/* End-to-end verification of:
 * 1) Real 253K-rule AdBlock (EasyList + EasyPrivacy + RUAdList) blocking Yandex Direct/RSya/Google Ads + cosmetic CSS
 * 2) Real Zen Media Player (horizontal seek slider geometry, Prev/Next MediaSession triggers, Play/Pause, screenshot)
 */
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { _electron: electron } = require("playwright-core");

const os = require("node:os");
const ROOT = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === "/tone.wav") {
        // Generate valid 3-second silent WAV so HTML5 <audio> plays cleanly without network
        const sr = 8000, secs = 3, samples = sr * secs;
        const buf = Buffer.alloc(44 + samples);
        buf.write("RIFF", 0); buf.writeUInt32LE(36 + samples, 4); buf.write("WAVE", 8);
        buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
        buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
        buf.write("data", 36); buf.writeUInt32LE(samples, 40); buf.fill(128, 44);
        res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": buf.length });
        res.end(buf);
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>Easy On Me</title></head>
      <body style="background:#111;color:#fff;font-family:sans-serif;padding:40px">
        <h1 id="trackTitle">Track 1 — Easy On Me</h1>
        <div id="yandex_rtb_R-A-123" style="padding:30px;background:red">YANDEX AD SHOULD BE HIDDEN</div>
        <div id="adfox_999" style="padding:30px;background:red">ADFOX SHOULD BE HIDDEN</div>
        <div class="adsbygoogle" style="padding:30px;background:red">GOOGLE AD SHOULD BE HIDDEN</div>
        <script src="https://an.yandex.ru/meta/1234"></script>
        <script src="https://yandex.ru/ads/system/context.js"></script>
        <img src="https://avatars.mds.yandex.net/get-direct/12345/abc/x" style="display:none">
        <script src="https://doubleclick.net/ad.js"></script>
        <audio id="a" src="/tone.wav" controls loop></audio>
        <script>
          window.__events = [];
          const tracks = ['Track 1 — Easy On Me', 'Track 2 — Hello', 'Track 3 — Skyfall'];
          let idx = 0;
          function updateMeta() {
            document.title = tracks[idx];
            document.getElementById('trackTitle').textContent = tracks[idx];
            if (navigator.mediaSession) {
              navigator.mediaSession.metadata = new MediaMetadata({ title: tracks[idx], artist: 'Adele' });
            }
          }
          if (navigator.mediaSession) {
            navigator.mediaSession.setActionHandler('previoustrack', () => {
              idx = (idx - 1 + tracks.length) % tracks.length;
              window.__events.push('prev:' + idx);
              updateMeta();
            });
            navigator.mediaSession.setActionHandler('nexttrack', () => {
              idx = (idx + 1) % tracks.length;
              window.__events.push('next:' + idx);
              updateMeta();
            });
          }
          updateMeta();
          document.getElementById('a').play().catch(()=>{});
        </script>
      </body></html>`);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

(async () => {
  const { server, url } = await startTestServer();
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "void-vfix-"));
  const app = await electron.launch({
    args: ["."],
    cwd: ROOT,
    env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpProfile },
  });
  try {
    await sleep(1500);
    const ui = app.windows().find((w) => w.url().includes("ui.html"));
    if (!ui) throw new Error("ui.html not found");
    await sleep(3400);

    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "zen", collapsed: false, adblockEnabled: true });
    });
    await sleep(300);

    const before = await ui.evaluate(async () => (await window.void.command("state")).adblock);
    await ui.evaluate(async (u) => { await window.void.command("go", u); }, url);
    await sleep(1800);

    const after = await ui.evaluate(async () => (await window.void.command("state")).adblock);
    const delta = after.blockedTotal - before.blockedTotal;
    console.log("ADBLOCK:", JSON.stringify({ rulesCount: after.rulesCount, source: after.source, before: before.blockedTotal, after: after.blockedTotal, blockedDelta: delta }));

    // Check cosmetic CSS actually hid Yandex RTB / AdFox / Google Ads inside the page!
    const pageWin = app.windows().find((w) => w.url().startsWith(url));
    const hiddenCheck = pageWin ? await pageWin.evaluate(() => ({
      yandexRtbDisplay: getComputedStyle(document.getElementById("yandex_rtb_R-A-123")).display,
      adfoxDisplay: getComputedStyle(document.getElementById("adfox_999")).display,
      googleAdDisplay: getComputedStyle(document.querySelector(".adsbygoogle")).display,
    })) : null;
    console.log("COSMETIC HIDE:", JSON.stringify(hiddenCheck));

    // Wait for media player card to appear in Zen rail
    await ui.waitForSelector(".miniPlayer", { timeout: 6000 });
    await sleep(400);

    const seekRect = await ui.evaluate(() => {
      const r = document.querySelector(".miniSeek")?.getBoundingClientRect();
      return r ? { width: Math.round(r.width), height: Math.round(r.height) } : null;
    });
    console.log("SEEK SLIDER RECT:", JSON.stringify(seekRect));

    // Click NEXT and PREV directly inside the Zen Media Player!
    await ui.click('.miniControls button[title="Следующая"]');
    await sleep(500);
    const afterNextTitle = await ui.evaluate(() => document.querySelector(".miniMeta strong")?.textContent);
    await ui.click('.miniControls button[title="Предыдущая"]');
    await sleep(500);
    const afterPrevTitle = await ui.evaluate(() => document.querySelector(".miniMeta strong")?.textContent);
    const events = pageWin ? await pageWin.evaluate(() => window.__events) : [];
    console.log("MEDIA CONTROLS:", JSON.stringify({ afterNextTitle, afterPrevTitle, events }));

    // Capture full Zen window screenshot WITH the polished Zen Media Player!
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setSize(1280, 800);
    });
    await sleep(300);
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "zen-media-fixed.png") });
    console.log("SAVED: visual-comparisons/zen-media-fixed.png");

    // Also try real live gdz.ru check!
    try {
      await ui.evaluate(async () => { await window.void.command("go", "https://gdz.ru/class-1/matematika/"); });
      await sleep(5500);
      const gdzAb = await ui.evaluate(async () => (await window.void.command("state")).adblock);
      console.log("LIVE GDZ.RU ADBLOCK:", JSON.stringify({ blockedSession: gdzAb.blockedSession, siteBlocked: gdzAb.siteBlocked, host: gdzAb.siteHost }));
    } catch (e) {
      console.log("LIVE GDZ.RU SKIPPED:", e.message);
    }
  } finally {
    await app.close().catch(() => {});
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
