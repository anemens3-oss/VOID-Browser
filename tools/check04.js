const { _electron } = require("playwright-core"),
  path = require("path"),
  assert = require("node:assert/strict");
let app;
const wait = (n) => new Promise((r) => setTimeout(r, n));
async function run() {
  let start = Date.now();
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [
      ...(process.argv[2] ? [] : ["."]),
      "--user-data-dir=" + path.resolve(".tools/check04-" + Date.now()),
    ],
  });
  let p = await app.firstWindow();
  p.setDefaultTimeout(5800);
  p.on("pageerror", console.error);
  const click = async (sel) => {
    await p.locator(sel).first().click();
    await wait(260);
  };
  const shot = (name) =>
    p.screenshot({ path: "release/Build-Logs/" + name + ".png" });
  await click("[data-act=welcome]");
  console.log("start with click", Date.now() - start);
  await shot("zen04");
  let a = Date.now();
  await p.keyboard.press("Control+t");
  await p.waitForSelector('[data-tab="2"]');
  console.log("new tab", Date.now() - a);
  await click(".customize");
  await wait(500);
  await shot("photos04");
  assert.equal(await p.locator(".tile").count(), 44);
  await click(".previewWall");
  await click("dialog [data-act=dismiss]");
  await p.selectOption("#category", "Space");
  await click(".tile:visible .fav");
  await click(".tile:visible .tileBtn");
  await click("[data-val=settings]");
  await shot("settings04");
  for (let q of ["blur", "tabs", "VPN", "mouse wheel"]) {
    await p.fill("#settingsSearch", q);
    console.log(
      q,
      await p.locator("[data-keywords]:visible").allTextContents(),
    );
  }
  await p.fill("#settingsSearch", "");
  await click(".sections [data-val=studio]");
  await click("[data-pref=glass]");
  await shot("studio04");
  console.log(
    "material",
    await p.evaluate(async () => (await window.void.command("state")).material),
  );
  await click('[data-act=mode][data-val="0"]');
  await click('.wrap [data-act=panel][data-val=""]');
  await shot("classic04");
  await click("nav [data-val=store]");
  await click(".wrap [data-val=amo]");
  await p.fill("#amoForm input", "ublock origin");
  await p.press("#amoForm input", "Enter");
  await wait(4800);
  console.log((await p.locator("#amoResults").innerText()).slice(0, 125));
  await shot("amo04");
  await click(".sections [data-val=perf]");
  console.log(await p.locator("#metrics").innerText());
  await click('.wrap [data-act=panel][data-val=""]');
  await p.keyboard.press("Control+Shift+p");
  await p.fill("#filter", "media");
  await shot("commands04");
  console.log(
    "frame interval ms",
    await p.evaluate(async () => {
      let a = performance.now();
      for (let i = 0; i < 30; i++)
        await new Promise((r) => requestAnimationFrame(r));
      return (performance.now() - a) / 30;
    }),
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());
