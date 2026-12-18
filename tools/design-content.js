const { _electron } = require("playwright-core");
const http = require("node:http");
const path = require("node:path");
const ids = ["void", "zen", "chrome", "firefox", "opera", "opera-gx", "vivaldi", "arc", "brave", "edge"];

async function run() {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end('<!doctype html><title>VOID Geometry Probe</title><style>body{margin:0;background:#58b7a3;color:#102624;font:24px Segoe UI;padding:30px}</style><h1>Content starts here</h1>');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/";
  let app;
  try {
    app = await _electron.launch({
      executablePath: path.resolve(process.argv[2] || ".tools/electron/electron.exe"),
      args: [...(process.argv[2] ? [] : ["."]), "--user-data-dir=" + path.resolve(".tools/content-test-" + Date.now())],
    });
    const page = await app.firstWindow();
    await page.locator("#launch").waitFor({ state: "detached", timeout: 12000 });
    if (await page.locator("#welcome").isVisible())
      await page.locator('[data-act="welcome"]').first().click();
    await page.evaluate((target) => window.void.command("go", target), url);
    await page.waitForFunction(() => window.void.command("state").then((s) =>
      s.tabs.find((tab) => tab.id === s.activeId)?.title === "VOID Geometry Probe"), null, { timeout: 12000 });
    await page.waitForFunction((target) => window.void.command("state").then((s) =>
      s.history.some((entry) => entry.url === target)), url, { timeout: 12000 });
    const active = await page.evaluate(() => window.void.command("state"));
    await page.evaluate((id) => window.void.command("group", { id, name: "Research" }), active.activeId);
    await page.evaluate(() => window.void.command("bookmark"));
    await page.waitForTimeout(120);
    const baseline = await page.evaluate(() => window.void.command("state"));
    await app.evaluate(({ Menu }) => {
      globalThis.__voidMenuLabels = [];
      Menu.buildFromTemplate = (template) => ({
        popup: () => globalThis.__voidMenuLabels.push(template.map((item) => item.label).filter(Boolean)),
      });
    });
    const preserved = (state) => JSON.stringify({
      tabs: state.tabs.map(({ id, url, group, pin, space }) => ({ id, url, group, pin, space })),
      activeId: state.activeId,
      history: state.history?.map(({ url }) => url),
      bookmarks: state.bookmarks,
      spaces: state.spaces,
      downloads: state.downloads,
      extensions: state.extensions,
      media: state.media,
    });
    for (const id of ids) {
      await page.evaluate((profile) => window.void.command("prefs", { designProfile: profile }), id);
      await page.locator("body.profile-" + id).waitFor({ state: "visible" });
      await page.waitForFunction((profile) => {
        const style = document.querySelector('#designProfileStyle');
        return style?.sheet && style.getAttribute('href').includes('/' + profile + '/');
      }, id);
      await page.waitForTimeout(250);
      const surface = await page.locator("#surface").boundingBox();
      const views = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().find((window) => window.webContents.getURL().endsWith("ui.html"))
          .contentView.children.map((view) => view.getBounds()));
      const view = views[0];
      if (!view) throw new Error(id + ": no content view");
      const delta = ["x", "y", "width", "height"].map((key) => Math.abs(Math.round(surface[key]) - view[key]));
      if (delta.some((amount) => amount > 2))
        throw new Error(id + ": content geometry mismatch " + JSON.stringify({ surface, view, delta, rail:await page.locator('#rail').evaluate(el => ({rect:el.getBoundingClientRect().toJSON(), width:getComputedStyle(el).width, min:getComputedStyle(el).minWidth, side:getComputedStyle(document.body).getPropertyValue('--side'), flex:getComputedStyle(el).flex})) }));
      const state = await page.evaluate(() => window.void.command("state"));
      if (preserved(state) !== preserved(baseline)) {
        const before = JSON.parse(preserved(baseline)), after = JSON.parse(preserved(state));
        const changes = Object.keys(before).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
        throw new Error(id + ": browser state changed during profile switch: " + changes.join(", ") +
          " history=" + JSON.stringify({ before: before.history, after: after.history }));
      }
      await page.evaluate((tabId) => window.void.command("context", tabId), baseline.activeId);
      const contextLabels = await app.evaluate(() => globalThis.__voidMenuLabels.at(-1));
      const expected = {
        zen: "Разделить экран с этой вкладкой",
        chrome: "Копировать адрес вкладки",
        firefox: "Отключить звук вкладки",
        opera: "Копировать адрес вкладки",
        "opera-gx": "Разделить экран с этой вкладкой",
        vivaldi: "Копировать адрес вкладки",
        arc: "Закрепить в избранном",
        brave: "Копировать адрес вкладки",
        edge: "Разделить экран с этой вкладкой",
      }[id] || "Закрепить";
      if (!contextLabels.includes(expected)) throw new Error(id + ": missing profile tab action " + expected);
      await page.evaluate(() => window.void.command("panel", "menu"));
      const browserLabels = await app.evaluate(() => globalThis.__voidMenuLabels.at(-1));
      if (!browserLabels.includes("Дизайн браузера")) throw new Error(id + ": missing design menu");
      console.log(id, "content aligned", view.x, view.y, view.width, view.height);
    }
  } finally {
    if (app) await app.close();
    await new Promise((resolve) => server.close(resolve));
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
