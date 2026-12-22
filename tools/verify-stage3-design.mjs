import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { PNG } from "pngjs";

const output = path.resolve(".tools/visual-captures/stage3");
fs.mkdirSync(output, { recursive: true });
const server = http.createServer((_, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end("<!doctype html><title>Проверка сайта VOID</title><h1>Проверка навигации</h1>");
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let app;
try {
  app = await _electron.launch({
    executablePath: path.resolve(".tools/electron/electron.exe"),
    args: [".", "--user-data-dir=" + path.resolve(".tools/stage3-qa-" + Date.now())],
  });
  const page = await app.firstWindow();
  await page.waitForFunction(() => window.void && document.querySelector("#strip"));
  if (await page.locator("#launch").isVisible()) await page.locator("#launch").click();
  await page.evaluate(() => window.void.command("welcome", { reason: "skipped" }));
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setSize(1440, 900);
  });
  const command = (name, value) => page.evaluate(([n, v]) => window.void.command(n, v), [name, value]);
  const profiles = ["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"];
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const results = [];
  for (const id of profiles) {
    await page.evaluate(async () => {
      const state = await window.void.command("state");
      for (const tab of state.tabs) if (tab.id !== state.activeId) await window.void.command("close", tab.id);
    });
    await command("panel", "");
    await command("new");
    await page.evaluate(async () => {
      const state = await window.void.command("state");
      for (const tab of state.tabs) if (tab.id !== state.activeId) await window.void.command("close", tab.id);
    });
    await command("prefs", { designProfile: id, zen: false, verticalTabs: ["arc","zen"].includes(id) });
    await page.waitForFunction(id => document.body.classList.contains("profile-" + id) &&
      document.querySelector("#designProfileStyle")?.sheet?.href.includes("/" + id + "/"), id);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(output, id + "-home.png") });
    const home = await page.locator("#surface .home").count();
    assert.ok(home, id + " home missing");
    const menu = page.locator('[data-act="panel"][data-val="menu"]:visible').first();
    if (await menu.count()) {
      await menu.click();
      await page.waitForTimeout(180);
      const popup = app.windows().find(w => w !== page && w.url().includes("popup.html"));
      if (popup) {
        await popup.screenshot({ path: path.join(output, id + "-menu.png") });
        await popup.keyboard.press("Escape");
      }
    }
    await command("new");
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(output, id + "-tabs.png") });
    if (!["arc","zen"].includes(id)) {
      await command("prefs", { bmEdgeSidebar: true });
      await page.evaluate(() => renderBmEdgeDrawer(true));
    }
    if (id === "void") {
      await page.locator('.voidQuickActions [data-act="focus"]').click();
      assert.equal(await page.locator(".voidSearch input").evaluate(el => el === document.activeElement), true);
      await page.locator(".voidWeatherSetup").click();
      assert.equal(await page.locator("#voidWeatherCity").isVisible(), true);
      await page.locator("dialog button[type=button]").click();
      await command("prefs", { voidHomeFont: "mono", voidHomeShape: "soft", voidHomeScale: 110, voidOutlineMotion: true });
      await page.waitForFunction(() => getComputedStyle(document.body).getPropertyValue("--void-home-radius").trim() === "12px");
      const state = await command("state");
      assert.equal(state.prefs.voidHomeScale, 110);
      await command("prefs", { voidHomeFont: "system", voidHomeShape: "round", voidHomeScale: 100, voidOutlineMotion: false });
    }
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(output, id + "-sidebar.png") });
    if (!["arc","zen"].includes(id)) {
      await page.evaluate(() => renderBmEdgeDrawer(false));
      await command("prefs", { bmEdgeSidebar: false });
    }
    await command("go", "http://127.0.0.1:" + server.address().port + "/");
    await page.waitForFunction(() => window.void.command("state").then(s =>
      s.tabs.find(t => t.id === s.activeId)?.title === "Проверка сайта VOID"));
    const siteShot = await page.screenshot();
    const rect = await page.locator("#surface").boundingBox();
    const dataUrl = await app.evaluate(async ({ webContents }) => {
      const contents = webContents.getAllWebContents().find(w => w.getURL().startsWith("http://127.0.0.1:"));
      return contents ? (await contents.capturePage()).toPNG().toString("base64") : "";
    });
    if (dataUrl && rect) {
      const base = PNG.sync.read(siteShot), site = PNG.sync.read(Buffer.from(dataUrl, "base64"));
      for (let y = 0; y < Math.min(site.height, Math.round(rect.height)); y++) {
        const width = Math.min(site.width, Math.round(rect.width), base.width - Math.round(rect.x));
        if (width > 0) site.data.copy(base.data, ((y + Math.round(rect.y)) * base.width + Math.round(rect.x)) * 4, y * site.width * 4, (y * site.width + width) * 4);
      }
      fs.writeFileSync(path.join(output, id + "-site.png"), PNG.sync.write(base));
    } else fs.writeFileSync(path.join(output, id + "-site.png"), siteShot);
    await command("panel", "settings");
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(output, id + "-settings.png") });
    await command("close");
    results.push({ profile: id, home: true, navigation: true, settings: true });
  }
  assert.deepEqual(errors, [], "renderer errors");
  fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(results, null, 2));
  console.log("Stage 3 profiles checked:", results.length, "Screenshots:", output);
} finally {
  if (app) await app.close();
  await new Promise(resolve => server.close(resolve));
}
