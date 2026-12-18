const { _electron } = require("playwright-core"),
  path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
let app, page;
const dir = path.resolve(".tools/features-" + Date.now());
const wait = (n) => new Promise((r) => setTimeout(r, n));
async function run() {
  const server = require("node:http").createServer((req, res) => {
    res.setHeader("content-type", "text/html");
    res.setHeader("Set-Cookie", "site=void; Path=/; HttpOnly");
    res.end(
      "<title>VOID Video</title><video muted playsinline></video><canvas></canvas>",
    );
  });
  server.listen(0, "127.0.0.1");
  server.unref();
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [...(process.argv[2] ? [] : ["."]), "--user-data-dir=" + dir],
  });
  page = await app.firstWindow();
  let errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  page.on("dialog", (d) => d.accept());
  const cmd = (a, v) =>
    page.evaluate(([a, v]) => window.void.command(a, v), [a, v]);
  const state = () => cmd("state");
  await page.locator("[data-act=welcome]").click();
  await page.locator("#address").waitFor();
  await page.keyboard.press("Control+t");
  await wait(400);
  assert.equal((await state()).tabs.length, 2);
  await page.keyboard.press("Control+w");
  await wait(250);
  assert.equal((await state()).tabs.length, 1);
  await page.keyboard.press("Control+,");
  await page.locator("[data-act=mode][data-val='0']").click();
  assert.equal((await state()).prefs.zen, false);
  for (let name of ["Glass", "Paper", "Classic", "Loft", "Night", "Minimal"]) {
    await page.selectOption("[data-pref=style]", name);
    await page.waitForSelector("body." + name);
  }
  console.log("PASS Ctrl+T Ctrl+W Ctrl+, Classic, themes");
  await cmd("panel", "keys");
  await page.locator("[data-bind=new]").press("Control+Shift+y");
  await page.waitForFunction(
    () => document.querySelector("[data-bind=new]").value === "Ctrl+Shift+Y",
  );
  await page.keyboard.press("Control+Shift+y");
  await wait(250);
  assert.equal((await state()).tabs.length, 2);
  await cmd("close");
  await cmd("resetKeys");
  console.log("PASS custom shortcut and reset");
  await cmd("panel", "");
  let url = "http://127.0.0.1:" + server.address().port + "/";
  await cmd("go", url);
  for (let i = 0; i < 80; i++) {
    await wait(150);
    if (
      (await state()).tabs.some((t) => t.title === "VOID Video" && !t.loading)
    )
      break;
  }
  console.log(
    (await state()).tabs,
    await app.evaluate(({ webContents }) =>
      webContents.getAllWebContents().map((w) => w.getURL()),
    ),
  );
  let prefs = await app.evaluate(({ webContents }) =>
    webContents
      .getAllWebContents()
      .find((w) => w.getURL().startsWith("http:"))
      .getLastWebPreferences(),
  );
  assert(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration);
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1 });
  });
  assert.equal((await cmd("siteInfo")).count, 1);
  await cmd("clearSite");
  assert.equal((await cmd("siteInfo")).count, 0);
  console.log("PASS site cookie count and clearing");
  const media = await app.evaluate(async ({ webContents }) => {
    let w = webContents
      .getAllWebContents()
      .find((w) => w.getURL().startsWith("http:"));
    return w.executeJavaScript(
      "(" +
        async function () {
          let c = document.querySelector("canvas"),
            v = document.querySelector("video"),
            ctx = c.getContext("2d");
          let timer = setInterval(() => {
            ctx.fillStyle = "navy";
            ctx.fillRect(0, 0, 300, 150);
            ctx.fillStyle = "white";
            ctx.fillText(String(performance.now()), 50, 80);
          }, 40);
          let rec = new MediaRecorder(c.captureStream(25), {
            mimeType: "video/webm;codecs=vp8",
          });
          let blob = new Promise(
            (r) => (rec.ondataavailable = (e) => r(e.data)),
          );
          rec.start();
          await new Promise((r) => setTimeout(r, 1400));
          rec.stop();
          clearInterval(timer);
          v.src = URL.createObjectURL(await blob);
          v.loop = true;
          await v.play();
          await new Promise((r) => setTimeout(r, 850));
          return [
            typeof require,
            typeof window.void,
            v.currentTime,
            v.getVideoPlaybackQuality().totalVideoFrames,
          ];
        }.toString() +
        ")().catch(e=>[e.name,e.message])",
    );
  });
  console.log("media", media);
  assert(
    media[0] === "undefined" &&
      media[1] === "undefined" &&
      media[2] > 0 &&
      media[3] > 0,
  );
  console.log("PiP", await cmd("pip"));
  await cmd("bookmark");
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, opt) => ({
      filePath: dir + "/" + opt.defaultPath,
    });
    dialog.showOpenDialog = async (_, opt) => ({
      filePaths: [
        dir +
          "/" +
          (opt.filters[0].extensions.includes("html")
            ? "VOID.html"
            : "VOID.json"),
      ],
    });
    dialog.showMessageBox = async () => ({ response: 1 });
  }, dir);
  await cmd("backup", true);
  await cmd("export");
  assert(fs.existsSync(path.join(dir, "VOID.html")));
  await cmd("remove", url);
  await cmd("panel", "bookmarks");
  await page.click("[data-act=import]");
  await wait(200);
  assert.equal((await state()).bookmarks[0].url, url);
  await cmd("remove", url);
  await cmd("restore");
  assert.equal((await state()).bookmarks[0].url, url);
  assert.deepEqual(errors, []);
  console.log(
    "PASS sandbox, JS isolation, WebM, bookmark HTML roundtrip, JSON restore",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());
