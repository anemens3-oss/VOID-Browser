const { _electron } = require("playwright-core"),
  { GIFEncoder, quantize, applyPalette } = require("gifenc"),
  { PNG } = require("pngjs"),
  path = require("node:path"),
  fs = require("node:fs");
let app, page;
const dir = "src/guide/",
  wait = (n) => new Promise((r) => setTimeout(r, n));
async function run() {
  fs.mkdirSync(dir, { recursive: true });
  app = await _electron.launch({
    executablePath: path.resolve(".tools/electron/electron.exe"),
    args: [".", "--user-data-dir=" + path.resolve(".tools/gif-" + Date.now())],
  });
  page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(1000, 620),
  );
  const cmd = (a, v) =>
    page.evaluate(([a, v]) => window.void.command(a, v), [a, v]);
  await page.waitForSelector("#welcome article");
  await page.screenshot({ path: "release/Build-Logs/welcome.png" });
  await cmd("welcome");
  await cmd("prefs", { theme: "dark", motion: false });
  await cmd("new");
  await page.screenshot({ path: "release/Build-Logs/home.png" });
  async function scene(name, actions) {
    let gif = GIFEncoder();
    for (let i = 0; i < actions.length; i++) {
      let [a, v] = actions[i];
      await cmd(a, v);
      await wait(150);
      let buf = await page.screenshot({ animations: "disabled" });
      let { data, width, height } = PNG.sync.read(buf);
      if (i === 1) fs.writeFileSync(dir + name + ".png", buf);
      let palette = quantize(data, 96);
      gif.writeFrame(applyPalette(data, palette), width, height, {
        palette,
        delay: 1050,
      });
    }
    gif.finish();
    fs.writeFileSync(dir + name + ".gif", gif.bytes());
    console.log(name, gif.bytes().length);
  }
  await scene("tabs", [["new"], ["select", 1], ["close", 2], ["select", 3]]);
  await scene("zen", [
    ["prefs", { zen: false }],
    ["prefs", { zen: true }],
    ["prefs", { collapsed: true }],
    ["prefs", { collapsed: false }],
  ]);
  await scene("spaces", [
    ["panel", "spaces"],
    ["space", 1],
    ["new"],
    ["space", 0],
  ]);
  await scene("style", [
    ["panel", "studio"],
    ["prefs", { style: "Paper" }],
    ["prefs", { style: "Loft" }],
    ["prefs", { style: "Night" }],
    ["panel", ""],
  ]);
  await scene("privacy", [
    ["private"],
    ["panel", "privacy"],
    ["panel", ""],
    ["close"],
  ]);
  await cmd("prefs", { motion: true });
  await cmd("tutorial");
  await wait(600);
  for (let i = 0; i < 6; i++) await page.locator("[data-act=nextStep]").click();
  await page.locator("[data-act=welcome]").last().click();
  await page.waitForSelector("#address");
  console.log("PASS tutorial");
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());
