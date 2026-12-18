const { _electron } = require("playwright-core"),
  path = require("path");
let app;
async function run() {
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [
      ...(process.argv[2] ? [] : ["."]),
      "--user-data-dir=" + path.resolve(".tools/net-" + Date.now()),
    ],
  });
  let p = await app.firstWindow();
  await p.click("[data-act=welcome]");
  await app.evaluate(({ session, app }) => {
    const s = session.fromPartition("persist:void");
    global.netEvents = [];
    s.webRequest.onCompleted((d) => {
      if (d.resourceType === "mainFrame")
        global.netEvents.push([
          new URL(d.url).hostname,
          d.statusCode,
          d.fromCache,
        ]);
    });
    s.webRequest.onErrorOccurred((d) => {
      if (d.resourceType === "mainFrame") global.netEvents.push([d.error]);
    });
    app.on("render-process-gone", (_, w, d) =>
      global.netEvents.push(["crash", d.reason]),
    );
  });
  console.log(
    await p.evaluate(() => {
      let v = document.createElement("video");
      return {
        ua: navigator.userAgent,
        h264: v.canPlayType('video/mp4; codecs="avc1.42E01E"'),
        vp9: v.canPlayType('video/webm; codecs="vp9"'),
        av1: v.canPlayType('video/mp4; codecs="av01.0.05M.08"'),
        aac: v.canPlayType('audio/mp4; codecs="mp4a.40.2"'),
      };
    }),
  );
  for (let host of [
    "www.youtube.com",
    "m.youtube.com","music.youtube.com","open.spotify.com",
    "www.google.com",
    "github.com",
    "mail.google.com",
    "www.wikipedia.org",
    "www.reddit.com",
  ]) {
    let url = "https://" + host + "/";
    await p.fill("#address", url);
    await p.press("#address", "Enter");
    for (let n = 0; n < 100; n++) {
      await new Promise((r) => setTimeout(r, 200));
      if (await app.evaluate(() => global.netEvents.length)) break;
    }
    console.log(
      host,
      await app.evaluate(async ({ session }, url) => {
        const s = session.fromPartition("persist:void");
        return {
          events: global.netEvents.splice(0),
          cookies: (await s.cookies.get({ url })).length,
          workers: Object.keys(s.serviceWorkers.getAllRunning()).length,
        };
      }, url),
    );
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());
