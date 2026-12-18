const { _electron } = require("playwright-core");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const sampleRate = 8000, seconds = process.argv.includes("--soak") ? 190 : 24, samples = sampleRate * seconds;
const wav = Buffer.alloc(44 + samples * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36);
wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 220 / sampleRate) * 2000), 44 + i * 2);

async function run() {
  const packaged = process.argv.slice(2).find(arg => arg.toLowerCase().endsWith(".exe"));
  const zen = process.argv.includes("--zen");
  const captures = path.resolve("release/Build-Logs/media");
  fs.mkdirSync(captures, {recursive:true});
  const video = fs.readFileSync(path.resolve("src/void-launch.mp4"));
  const server = http.createServer((request, response) => {
    if (request.url === "/tone.wav") {
      response.writeHead(200, {"content-type":"audio/wav", "content-length":wav.length}); response.end(wav);
    } else if (request.url === "/video.mp4") {
      response.writeHead(200, {"content-type":"video/mp4", "content-length":video.length}); response.end(video);
    } else {
      response.writeHead(200, {"content-type":"text/html; charset=utf-8"});
      response.end('<!doctype html><title>Media regression</title><video id="preview" muted src="/video.mp4" preload="auto"></video><audio id="real" src="/tone.wav" preload="auto"></audio>');
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/";
  let app;
  try {
    app = await _electron.launch({
      executablePath:path.resolve(packaged || ".tools/electron/electron.exe"),
      args:[...(packaged ? [] : ["."]), "--user-data-dir=" + path.resolve(".tools/media-regression-" + Date.now())],
    });
    const page = await app.firstWindow();
    await page.locator("#launch").waitFor({state:"detached", timeout:12000});
    if (await page.locator("#welcome").isVisible()) await page.locator('[data-act="welcome"]').first().click();
    if (zen) {
      await page.evaluate(() => window.void.command("prefs", {designProfile:"zen"}));
      await page.waitForFunction(() => document.body.classList.contains("profile-zen") && document.querySelector("#designProfileStyle")?.sheet);
    }
    await page.evaluate(target => window.void.command("go", target), url);
    await page.waitForFunction(() => window.void.command("state").then(s => s.tabs.find(t => t.id === s.activeId)?.title === "Media regression"));
    const inPage = code => app.evaluate(async ({BrowserWindow}, source) =>
      BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith("ui.html"))
        .contentView.children[0].webContents.executeJavaScript(source, true), code);
    const media = () => page.evaluate(() => window.void.command("state").then(s => s.media));
    await inPage("document.querySelector('#preview').play().then(()=>true)");
    await page.waitForTimeout(1500);
    if ((await media()).length) throw new Error("Muted hover preview was registered");
    await inPage("document.querySelector('#preview').pause(); document.querySelector('#real').play().then(()=>true)");
    await page.waitForFunction(() => window.void.command("state").then(s => s.media.length === 1 && s.media[0].playing), null, {timeout:5000});
    await page.locator(".miniPlayer").waitFor({state:"visible", timeout:5000});
    if (await page.locator(".miniControls button").count() !== 3) throw new Error("Compact player has extra controls");
    if (zen) {
      const card = await page.locator('.miniPlayer').boundingBox();
      const foot = await page.locator('#rail .railFoot').boundingBox();
      if (!card || !foot || card.y < foot.y - 145 || card.y + card.height > foot.y + 2)
        throw new Error('Zen player is not above the bottom toolbar: ' + JSON.stringify({card,foot}));
      if (/https?:\/\//i.test(await page.locator('.miniHead strong').innerText()))
        throw new Error('Zen player shows a raw URL as title');
    }
    await page.screenshot({path:path.join(captures, (zen ? "zen-" : "") + (packaged ? "playing-packaged.png" : "playing.png"))});
    await inPage("document.querySelector('#real').pause(); true");
    await page.waitForFunction(() => window.void.command("state").then(s => s.media.length === 1 && !s.media[0].playing));
    if (!await page.locator(".miniPlayer").isVisible()) throw new Error("Paused player disappeared");
    const first = (await media())[0].tabId;
    await page.evaluate(id => window.void.command("mediaAction", {id, op:"toggle"}), first);
    await page.waitForFunction(() => window.void.command("state").then(s => s.media.length === 1 && s.media[0].playing));
    await page.evaluate(() => window.void.command("new"));
    await page.locator(".home").waitFor({state:"visible"});
    await page.evaluate(() => {
      window.__stableHome = document.querySelector(".home");
      window.__stableTabs = document.querySelector("#rail .tabs");
      const address = document.querySelector("#address");
      address.focus(); address.value = "unsubmitted draft";
    });
    await page.waitForTimeout(process.argv.includes("--soak") ? 180000 : 3200);
    const stable = await page.evaluate(() => ({
      home: window.__stableHome === document.querySelector(".home"),
      tabs: window.__stableTabs === document.querySelector("#rail .tabs"),
      draft: document.querySelector("#address").value,
    }));
    if (!stable.home || !stable.tabs || stable.draft !== "unsubmitted draft")
      throw new Error("Media time update reset browser UI: " + JSON.stringify(stable));
    await page.evaluate(target => window.void.command("go", target), url);
    await page.waitForFunction(() => window.void.command("state").then(s => s.tabs.find(t => t.id === s.activeId)?.title === "Media regression"));
    await inPage("document.querySelector('#real').play().then(()=>true)");
    await page.waitForFunction(() => window.void.command("state").then(s => s.media.length === 2), null, {timeout:5000});
    await page.locator('[data-act="mediaSources"]').click();
    if (await page.locator(".miniSources button").count() !== 2) throw new Error("Source switcher does not show both tabs");
    await page.screenshot({path:path.join(captures, packaged ? "sources-packaged.png" : "sources.png")});
    await page.locator('.miniSources button[data-val="' + first + '"]').click();
    if ((await page.locator('.miniPlayer [data-act="player"][title="Играть"]').count()) !== 0)
      throw new Error("Selected player state is stale");
    await page.evaluate(id => window.void.command("close", id), first);
    await page.waitForFunction(() => window.void.command("state").then(s => s.media.length === 1));
    console.log("media regression OK: muted preview, playback, pause, controls, two sources, close");
  } finally {
    if (app) await app.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
