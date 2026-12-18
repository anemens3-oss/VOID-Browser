const { _electron } = require("playwright-core");
const path = require("node:path"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const { address, safe, clean } = require("../src/profile");
const dir = path.resolve(".tools/check-" + Date.now());
let app;
const delay = (n) => new Promise((r) => setTimeout(r, n));
async function check() {
  for (let url of [
    "file:///C:/test",
    "javascript:void(0)",
    "https://user:pass@example.org",
    "data:text/plain,x",
    "ftp://example.org",
  ])
    assert.equal(safe(url), "");
  assert.equal(
    address("!d privacy", clean(), false),
    "https://duckduckgo.com/?q=privacy",
  );
  assert.equal(
    address("один два", clean(), true),
    "https://duckduckgo.com/?q=" + encodeURIComponent("один два"),
  );
  console.log("PASS URL policy and search");
  app = await _electron.launch({
    executablePath: process.argv[2],
    args: ["--user-data-dir=" + dir],
  });
  let p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  let cmd = (a, v) => p.evaluate(([a, v]) => window.void.command(a, v), [a, v]);
  let st = () => cmd("state");
  await p.locator("#welcome article").waitFor();
  await delay(1200);
  await p.screenshot({ path: "release/Build-Logs/welcome.png" });
  for (let i = 0; i < 5; i++) {
    await p.locator("[data-act=nextStep]").click();
    await p.waitForFunction(
      () => document.querySelector("#welcome img")?.naturalWidth > 0,
    );
  }
  await p.click("[data-act=nextStep]");
  await p.locator("[data-act=welcome]").last().click();
  await p.locator("#address").waitFor();
  console.log("PASS five guide images, first run");
  await cmd("new");
  await cmd("group", { id: 2, name: "Research" });
  await cmd("pin", 2);
  await cmd("move", [2, 1]);
  await cmd("create", "Test");
  await cmd("rename", "QA");
  await cmd("shiftSpace", -1);
  await cmd("shiftSpace", -1);
  await cmd("space", 1);
  let s = await st();
  assert.equal(s.spaces[0].name, "QA");
  assert(s.tabs[0].pin && s.tabs[0].group === "Research");
  console.log("PASS group, pin, reorder, workspace");
  await app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = async () => ({ filePaths: [f] });
  }, path.resolve("android/app/src/main/res/drawable-nodpi/void_icon.png"));
  await cmd("wall");
  assert((await cmd("wallData")).startsWith("data:image/"));
  await cmd("noWall");
  await cmd("prefs", {
    theme: "light",
    width: 200,
    style: "Glass",
    density: 36,
    collapsed: true,
  });
  await p.waitForSelector("body.compact");
  await cmd("prefs", { theme: "dark", collapsed: false, style: "Minimal" });
  await p.waitForSelector("body.dark");
  await p.screenshot({ path: "release/Build-Logs/studio-check.png" });
  console.log("PASS wallpaper and geometry");
  const policies = await app.evaluate(({ app, BrowserWindow }) => [
    app.commandLine.hasSwitch("site-per-process"),
    app.commandLine.hasSwitch("no-sandbox"),
    BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
      .sandbox,
  ]);
  console.log("site-per-process, no-sandbox, shell sandbox", policies);
  assert.deepEqual(policies, [true, false, true]);
  assert.deepEqual(errors, []);
  console.log("PASS policy checks");
}
check()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());
