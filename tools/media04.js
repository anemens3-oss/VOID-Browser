const { _electron } = require("playwright-core"),
  path = require("path"),
  assert = require("assert/strict");
const artwork = require('node:fs').readFileSync('src/void-symbol.png');
let app;
const server = require("http").createServer((req, res) => {
  if (req.url === '/art.png') { res.setHeader('content-type','image/png'); res.end(artwork); return; }
  res.setHeader("content-type", "text/html");
  res.end(
    "<title>Player " +
      req.url +
      '</title><canvas></canvas><video muted></video><script>let c=document.querySelector("canvas"),v=document.querySelector("video");navigator.mediaSession.metadata=new MediaMetadata({title:"Track",artist:"Test",artwork:[{src:"/art.png",sizes:"64x64",type:"image/png"}]});setInterval(()=>c.getContext("2d").fillRect(0,0,3,3),100);v.srcObject=c.captureStream(10);v.play()</script>',
  );
});
const wait = (n) => new Promise((r) => setTimeout(r, n));
async function test() {
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [
      ...(process.argv[2] ? [] : ["."]),
      "--user-data-dir=" + path.resolve(".tools/m04-" + Date.now()),
    ],
  });
  let p = await app.firstWindow();
  p.setDefaultTimeout(4800);
  p.on("pageerror", console.error);
  await p.click("[data-act=welcome]");
  for (let i of [1, 2]) {
    if (i === 2) await p.keyboard.press("Control+t");
    await wait(300);
    await p.fill(
      "#address",
      "http://127.0.0.1:" + server.address().port + "/" + i,
    );
    await p.press("#address", "Enter");
    await wait(850);
  }
  let ms = Date.now();
  await p.click("[data-val=media]");
  await p.waitForSelector(".player");
  console.log("media ms", Date.now() - ms);
  await wait(500);
  assert.equal(await p.locator(".player").count(), 2);
  await p.click('[data-val^="1|toggle"]');
  await wait(400);
  let sessions = await p.evaluate(
    async () => (await window.void.command("state")).media,
  );
  console.log(sessions.map(({artwork, ...session}) => ({...session, artwork:!!artwork})));
  assert(sessions[0].artwork.startsWith('data:image/png;base64,'));
  assert(!sessions[0].playing && sessions[1].playing);
  await p.click('[data-val^="2|solo"]');
  await wait(250);
  assert(
    (
      await p.evaluate(async () => (await window.void.command("state")).media)
    )[0].muted,
  );
  await p.screenshot({ path: "release/Build-Logs/media04.png" });
  await p.click('[data-act=close][data-val="1"]');
  await wait(300);
  assert.equal(await p.locator(".player").count(), 1);
  console.log("PASS multiple players, targeted pause, solo, close");
}
server.listen(0, "127.0.0.1", () =>
  test()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => {
      server.close();
      app?.close();
    }),
);
