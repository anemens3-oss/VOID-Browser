const { _electron } = require("playwright-core"),
  fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
let app, p;
const delay = (n) => new Promise((r) => setTimeout(r, n)),
  folder = path.resolve(".tools/redesign-" + Date.now()),
  dir = "release/Build-Logs/";
const srv = require("http").createServer((req, res) => {
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(
    "<style>body{margin:0;max-width:470px;padding:45px;background:#eff4f7;color:#233444;font:20px/1.6 Georgia}a{color:teal;text-decoration:none}img{width:120px;float:right}</style><article><img src=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='50' r='46' fill='teal'/%3E%3C/svg%3E\"><h2>VOID Journal</h2><aside>Новости · Галерея</aside><a href=\"/\">Искусство чтения</a><p>Тишина начинается с одной страницы.</p></article>",
  );
});
const click = async (sel) => {
  await p.locator(sel).first().click();
  await delay(200);
};
async function launch() {
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [...(process.argv[2] ? [] : ["."]), "--user-data-dir=" + folder],
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on("pageerror", console.error);
  app.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await delay(500);
}
async function shot(name) {
  await delay(350);
  console.log(
    name,
    await p.evaluate(() => [
      innerWidth,
      innerHeight,
      document.body.scrollWidth,
      Array.from(
        document.querySelectorAll("nav,aside,#address,.search,#strip"),
      ).filter(
        (el) =>
          el.offsetWidth && el.getBoundingClientRect().right > innerWidth + 1,
      ).length,
      document.querySelectorAll("button:not([aria-label]):empty").length,
    ]),
  );
  await p.screenshot({ path: dir + name + ".png" });
}
async function run() {
  await launch();
  await click("[data-act=welcome]");
  await shot("zen3");
  await click(".customize");
  await shot("gallery3");
  await p.fill("#catalogQuery", "альмзе");
  await click(".fav");
  await click(".tileBtn");
  await click("[data-val=studio]");
  await click('[data-act=mode][data-val="0"]');
  await click('.wrap [data-val=""][data-act=panel]');
  await shot("classic3");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(804, 520),
  );
  await shot("small3");
 await click('[data-act=panel][data-val=menu]')
 await click('.wrap [data-val=settings]')
 await shot('small-settings');await click('.sections [data-val=studio]')
 await click('[data-act=mode][data-val="1"]')
 await shot('small-zen')
 await click('[data-act=mode][data-val="0"]')
 await click('.wrap [data-val=""][data-act=panel]')
  await click("[data-val=store]");
  await shot("store3");
  await p.fill("#catalogQuery", "zzz");
  assert(await p.locator("#none").isVisible());
  await p.fill("#catalogQuery", "");
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_, o) => {
      console.log(o.message);
      return { response: 1 };
    };
  });
  const url = "http://127.0.0.1:" + srv.address().port;
  for (let id of ["links", "contrast", "focus"]) {
    await click("[data-val=" + id + "]");
    await shot("detail-" + id);
    await click("[data-val=install]");
    await p.waitForSelector("[data-val=disable]");
    await p.fill("#address", url);
    await p.press("#address", "Enter");
    await delay(900);
    let w = app.windows().find((w) => w.url().startsWith(url));
    assert(w);
    console.log(
      id,
      await w.evaluate(() => [
        getComputedStyle(document.querySelector("a")).textDecorationLine,
        getComputedStyle(document.querySelector("aside")).display,
        getComputedStyle(document.querySelector("img")).filter,
      ]),
    );
    assert(await w.locator("#void-" + id).count());
    if (!process.argv[2])
      await w.screenshot({
        path: "src/samples/" + id + ".png",
        clip: { x: 0, y: 0, width: 580, height: 340 },
      });
    await click("[data-val=store]");
    await click("[data-val=" + id + "]");
    await click("[data-val=options]");
    let opt = app.windows().find((w) => w.url().includes("options.html"));
    if (opt) {
      await delay(450);
      console.log(
        "worker",
        await opt.locator("input").getAttribute("data-worker"),
      );
      await opt.click("input");
      await opt.close();
    }
    await click("[data-val=disable]");
    await click("[data-val=enable]");
    await click("[data-val=remove]");
    await p.waitForSelector("[data-val=install]");
    await click("[data-act=detail]");
  }
  await app.close();
  await launch();
  p = app.windows().find((w) => w.url().endsWith("ui.html"));
  await p.waitForSelector("#strip");
  console.log("PASS restart Classic");
}
fs.mkdirSync("src/samples", { recursive: true });
srv.listen(0, "127.0.0.1", () =>
  run()
    .catch(async (e) => {
      console.error(e);
      process.exitCode = 1;
      await shot("failure3").catch(() => {});
    })
    .finally(async () => {
      srv.close();
      await app?.close();
    }),
);
