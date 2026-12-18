const { _electron } = require("playwright-core"),
  path = require("path");
let app;
const delay = (n) => new Promise((r) => setTimeout(r, n));
async function run() {
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [
      ...(process.argv[2] ? [] : ["."]),
      "--user-data-dir=" + path.resolve(".tools/video-" + Date.now()),
    ],
  });
  let p = await app.firstWindow();
  await p.locator('#launch').waitFor({state:'attached',timeout:8000});
  await p.locator('#launch').waitFor({state:'detached',timeout:8000});
  await p.click("[data-act=welcome]");
  await p.fill("#address", "https://www.youtube.com/");
  await p.press("#address", "Enter");
  for (
    let i = 0;
    i < 75 && !app.windows().some((w) => w.url().includes("youtube.com"));
    i++
  )
    await delay(600);
  let web = app.windows().find((w) => w.url().includes("youtube.com"));
  if (!web) {
    console.log((await p.evaluate(() => window.void.command("state"))).tabs);
    throw Error("No YouTube");
  }
  web.setDefaultTimeout(14000);
  console.log("home", await web.title());
  let input = web.locator("input[name=search_query]").first();
  await input.fill("Me at the zoo jawed");
  await input.press("Enter");
  await web.waitForURL("**/results?**");
  console.log("search", await web.title());
  await app.evaluate(({ webContents }) =>
    webContents
      .getAllWebContents()
      .find((w) => w.getURL().includes("youtube.com"))
      .setAudioMuted(true),
  );
  await delay(8500);
  console.log(
    "result view",
    await web.evaluate(() => [
      document.title,
      document.querySelectorAll("ytd-video-renderer").length,
      document.querySelector("ytd-error-screen-renderer")?.innerText,
    ]),
  );
  console.log("results", await web.locator('a[href*="/watch?"]').count());
  await p.fill("#address", "https://www.youtube.com/watch?v=jNQXAC9IVRw");
  await p.press("#address", "Enter");
  await delay(7500);
  for (let i = 0; i < 2; i++) {
    console.log(
      await web.evaluate(() => {
        let v = document.querySelector("video");
        return {
          title: document.title,
          time: v?.currentTime,
          frames: v?.getVideoPlaybackQuality().totalVideoFrames,
          error: v?.error?.code,
          audio: v?.webkitAudioDecodedByteCount,
          notice: document.querySelector(".ytp-error-content-wrap")?.innerText,
        };
      }),
    );
    await delay(2400);
  }
  await web.locator(".ytp-fullscreen-button").first().click({ timeout: 4000 });
  await delay(1400);
  console.log(
    "fullscreen",
    await web.evaluate(() => !!document.fullscreenElement),
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isFullScreen(),
    ),
  );
  await web.keyboard.press("Escape");
  await delay(900);
  console.log(
    "after Escape",
    await web.evaluate(() => !!document.fullscreenElement),
  );
}
run()
  .catch((e) => {
    console.error(e.message.slice(0, 350));
    process.exitCode = 1;
  })
  .finally(() => app?.close());
