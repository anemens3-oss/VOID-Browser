/* Round 4 Verification:
 * - Visible inline SVG icons in Media Player (no invisible context-fill <img>!)
 * - Zen rail frosted glass + wallpaper rendering on Zen & VOID
 * - Horizontal tab strip scroller buttons
 * - Inline Add Bookmark (title + URL) + multi-browser detectBrowsers()
 * - RU -> EN live language switching
 * - Honest live YouTube load timing measurement
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startMediaServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === "/tone.wav") {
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
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`<audio id="a" src="/tone.wav" loop></audio><script>document.title="Photograph";navigator.mediaSession.metadata=new MediaMetadata({title:"Photograph",artist:"Ed Sheeran"});document.getElementById("a").play().catch(()=>{});</script>`);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

(async () => {
  const { server, url } = await startMediaServer();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-r4-"));
  const app = await electron.launch({ args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } });
  try {
    await sleep(1500);
    const ui = app.windows().find((w) => w.url().includes("ui.html"));
    await ui.waitForTimeout(3400);
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "zen", glass: true, blur: 20, alpha: 68, language: "ru" });
      await window.void.command("background", "art-2");
    });
    await sleep(450);

    // 1. Zen wallpaper + glass rail check
    const zenCheck = await ui.evaluate(() => {
      const rail = getComputedStyle(document.getElementById("rail"));
      const wall = getComputedStyle(document.getElementById("wall"));
      return {
        railBackdrop: rail.backdropFilter,
        railBg: rail.backgroundColor,
        wallBgImg: wall.backgroundImage.slice(0, 60),
        wallOpacity: wall.opacity,
      };
    });
    console.log("ZEN GLASS + WALL:", JSON.stringify(zenCheck));

    // 2. Media Player inline SVG icons check
    await ui.evaluate(async (u) => { await window.void.command("go", u); }, url);
    await ui.waitForSelector(".miniPlayer", { timeout: 6000 });
    await sleep(400);
    const iconCheck = await ui.evaluate(() => {
      const btns = [...document.querySelectorAll(".miniControls button")];
      return {
        btnCount: btns.length,
        svgCount: btns.filter((b) => !!b.querySelector("svg")).length,
        invisibleImgCount: btns.filter((b) => !!b.querySelector("img")).length,
        firstSvgSize: (() => {
          const s = btns[0]?.querySelector("svg")?.getBoundingClientRect();
          return s ? { w: Math.round(s.width), h: Math.round(s.height) } : null;
        })(),
      };
    });
    console.log("MEDIA ICONS:", JSON.stringify(iconCheck));
    await ui.screenshot({ path: path.join(ROOT, "visual-comparisons", "r4-zen-glass-player.png") });

    // 3. Inline Add Bookmark + detectBrowsers check
    await ui.evaluate(async () => {
      await window.void.command("panel", "bookmarks");
    });
    await sleep(300);
    const bmRes = await ui.evaluate(async () => {
      const add = await window.void.command("addBookmark", { title: "VOID Test Site", url: "https://example.org" });
      const detected = await window.void.command("detectBrowsers");
      const st = await window.void.command("state");
      return {
        addOk: !add || add.ok !== false,
        hasAdded: st.bookmarks.some((b) => b.url === "https://example.org"),
        detected: detected.filter((b) => b.available).map((b) => b.name),
      };
    });
    console.log("BOOKMARKS + IMPORTER:", JSON.stringify(bmRes));

    // 4. Tab strip scroller check (Chrome horizontal mode)
    await ui.evaluate(async () => {
      await window.void.command("panel", "");
      await window.void.command("prefs", { designProfile: "chrome" });
    });
    await sleep(300);
    const scrollerCheck = await ui.evaluate(() => ({
      scrollBtns: document.querySelectorAll("#strip .tabScrollBtn").length,
    }));
    console.log("TAB SCROLLER:", JSON.stringify(scrollerCheck));

    // 5. Live language switching RU -> EN
    await ui.evaluate(async () => {
      await window.void.command("prefs", { language: "en" });
      await window.void.command("panel", "settings");
    });
    await sleep(350);
    const i18nCheck = await ui.evaluate(() => ({
      navPlaceholder: document.getElementById("address")?.placeholder || "",
      settingsHeading: document.querySelector(".control h2")?.textContent || "",
      searchSettings: document.getElementById("settingsSearch")?.placeholder || "",
    }));
    console.log("I18N EN:", JSON.stringify(i18nCheck));

    // 6. Honest YouTube load timing benchmark
    try {
      const t0 = Date.now();
      await ui.evaluate(async () => { await window.void.command("go", "https://www.youtube.com"); });
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        const yt = app.windows().find((w) => w.url().includes("youtube.com"));
        if (yt) {
          const ready = await yt.evaluate(() => ({ rs: document.readyState, imgs: document.querySelectorAll("img[src]").length })).catch(() => null);
          if (ready && ready.rs === "complete" && ready.imgs > 3) {
            console.log("YOUTUBE TIMING:", JSON.stringify({ ms: Date.now() - t0, ...ready }));
            break;
          }
        }
      }
    } catch (e) {
      console.log("YOUTUBE TIMING SKIPPED:", e.message);
    }
  } finally {
    await app.close().catch(() => {});
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
