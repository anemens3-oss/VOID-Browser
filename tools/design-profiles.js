const { _electron } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");

const ids = ["void", "zen", "chrome", "firefox", "opera", "opera-gx", "vivaldi", "arc", "brave", "edge"];
const side = new Set(["void", "zen", "arc", "edge"]);
const docked = new Set(["opera", "opera-gx", "vivaldi"]);
const { profileToolbar } = require("../src/design-profiles/profiles");
const scale = Number(process.argv[2] || 1);
const packaged = process.argv[3];
if (![1, 1.25, 1.5, 1.75, 2].includes(scale)) throw new Error("Scale must be 1, 1.25, 1.5, 1.75 or 2");
const output = path.resolve("release/Build-Logs/design-profiles", String(Math.round(scale * 100)) + (packaged ? "-packaged" : ""));
const userData = path.resolve(".tools/profile-test-" + Date.now());

async function run() {
  fs.mkdirSync(output, { recursive: true });
  console.log("Launching Electron design profile test");
  const app = await _electron.launch({
    executablePath: path.resolve(packaged || ".tools/electron/electron.exe"),
    args: [...(packaged ? [] : ["."]), "--user-data-dir=" + userData, "--force-device-scale-factor=" + scale],
    timeout: 15000,
  });
  try {
    console.log("Waiting for UI window");
    const page = await app.firstWindow();
    await page.locator("#launch").waitFor({ state: "detached", timeout: 12000 });
    if (await page.locator("#welcome").isVisible()) {
      const welcome = await page.locator(".welcomeTitle").innerText();
      if (!welcome.includes("Привет") || !welcome.includes("Это браузер") || !welcome.includes("все в одном"))
        throw new Error("Incorrect welcome text: " + welcome);
      if (await page.locator(".launchWord").count()) throw new Error("Old bottom VOID word remains");
      if (scale === 1) await page.screenshot({path:path.join(output, "welcome.png")});
      await page.locator('[data-act="welcome"]').first().click();
    }
    await page.evaluate(() => window.void.command("new"));
    await page.locator(".tab").last().waitFor({ state: "visible" });
    const openTabs = await page.evaluate(() => window.void.command("state"));
    for (const tab of openTabs.tabs) {
      await page.evaluate((id) => window.void.command("group", { id, name: "Work" }), tab.id);
    }
    const before = await page.evaluate(() => window.void.command("state"));
    for (const id of ids) {
      await page.evaluate((profile) => window.void.command("prefs", { designProfile: profile }), id);
      await page.locator("body.profile-" + id).waitFor({ state: "visible", timeout: 5000 });
      await page.waitForFunction((profile) => {
        const style = document.querySelector("#designProfileStyle");
        return style?.sheet && style.getAttribute("href").includes("/" + profile + "/");
      }, id);
      const observed = await page.evaluate(() => ({
        profile: document.body.className,
        rail: document.querySelector("#rail").hidden,
        strip: document.querySelector("#strip").hidden,
        dock: document.querySelector("#dock").hidden,
        tabCount: document.querySelectorAll(".tab").length,
        address: !!document.querySelector("#address"),
        home: !!document.querySelector(".home"),
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        addressWidth: document.querySelector("#address")?.getBoundingClientRect().width,
      }));
      if (observed.rail === side.has(id) || observed.strip !== side.has(id))
        throw new Error(id + ": wrong tab layout " + JSON.stringify(observed));
      if (observed.dock === docked.has(id))
        throw new Error(id + ": wrong accessory dock " + JSON.stringify(observed));
      if (!observed.address || !observed.home || observed.tabCount < 1)
        throw new Error(id + ": incomplete UI " + JSON.stringify(observed));
      if (observed.scrollWidth > observed.width + 2 || observed.addressWidth < (id === "zen" ? 150 : 180))
        throw new Error(id + ": horizontal overflow or narrow address " + JSON.stringify(observed));
      const caption = await page.evaluate(() => {
        const side = !document.querySelector('#rail').hidden;
        const top = side ? document.querySelector('#rail').getBoundingClientRect().top : document.querySelector('#strip').getBoundingClientRect().top;
        const target = side ? (document.body.classList.contains('profile-zen') ? '#rail button' : '#nav > button') : '#strip button';
        const rightmost = Math.max(0,...[...document.querySelectorAll(target)]
          .filter(el => getComputedStyle(el).display !== 'none')
          .map(el => el.getBoundingClientRect().right));
        const drag = side ? (document.body.classList.contains('profile-zen') ? document.querySelector('#titlebar') : document.querySelector('#nav')) : document.querySelector('#strip');
        return {text:document.querySelector('#titlebar').textContent.trim(),padding:getComputedStyle(document.body).paddingTop,top,rightmost,width:innerWidth,drag:getComputedStyle(drag).webkitAppRegion};
      });
      if (caption.text || caption.padding !== '0px' || Math.abs(caption.top) > 1 || caption.drag !== 'drag' ||
          (id !== 'zen' && caption.rightmost > caption.width - 137))
        throw new Error(id + ': extra title row or controls overlap caption buttons ' + JSON.stringify(caption));
      const actions = await page.locator("#nav > button").evaluateAll((buttons) =>
        buttons.map((button) => button.dataset.act === "panel" ? button.dataset.val : button.dataset.act));
      for (const action of profileToolbar[id])
        if (!actions.includes(action === "bookmark" || action === "private" ? action : action === "menu" ? "menu" : action))
          throw new Error(id + ": missing toolbar action " + action);
      const after = await page.evaluate(() => window.void.command("state"));
      if (after.tabs.length !== before.tabs.length || after.activeId !== before.activeId)
        throw new Error(id + ": tab state changed");
      if (id === "chrome") {
        const group = page.locator('.group[data-val="Work"]');
        await group.click();
        if (await page.locator(".tab").count() !== 1 || await group.getAttribute("aria-expanded") !== "false")
          throw new Error("Tab group did not collapse");
        await group.click();
        if (await page.locator(".tab").count() !== 2) throw new Error("Tab group did not expand");
      }
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(output, id + ".png") });
      const address = page.locator("#address");
      await address.fill("void");
      await page.locator("#suggest .suggestRow").first().waitFor({ state: "visible" });
      const popup = await page.locator("#suggest").boundingBox();
      const nav = await page.locator("#nav").boundingBox();
      if (!popup || popup.x < 0 || popup.x + popup.width > observed.width + 2 || popup.y < 0 || popup.y > nav.y + 75)
        throw new Error(id + ": address suggestions outside window " + JSON.stringify(popup));
      const inputFocus = await address.evaluate((input) => ({
        outline:getComputedStyle(input).outlineStyle,
        border:getComputedStyle(input).borderTopWidth,
        formOutline:getComputedStyle(input.closest("form")).boxShadow,
      }));
      if (inputFocus.outline !== "none" || inputFocus.border !== "0px" || inputFocus.formOutline === "none")
        throw new Error(id + ": nested address focus borders " + JSON.stringify(inputFocus));
      await page.screenshot({ path: path.join(output, id + "-suggestions.png") });
      await address.press("Escape");
      if (await page.locator("#suggest").isVisible()) throw new Error(id + ": suggestions did not close");
      if (scale === 1) {
        await page.evaluate(() => window.void.command("panel", "studio"));
        await page.locator('#surface[data-panel="studio"]').waitFor({ state: "visible" });
        await page.waitForTimeout(350);
        await page.screenshot({ path: path.join(output, id + "-studio.png") });
        await page.evaluate(() => window.void.command("panel", ""));
      }
      console.log(id, "OK", observed.tabCount, observed.profile);
    }
    if (scale === 1) {
      await page.evaluate(() => window.void.command("panel", "studio"));
      const chooser = page.locator('select[data-pref="designProfile"]');
      await chooser.selectOption("zen");
      await page.locator("body.profile-zen").waitFor({ state: "visible" });
      const chosen = await page.evaluate(() => window.void.command("state"));
      if (chosen.prefs.designProfile !== "zen") throw new Error("Studio selector did not update profile");
      console.log("Studio selector OK");
    }
  } finally {
    await app.close();
  }
  if (scale === 1) {
    const saved = JSON.parse(fs.readFileSync(path.join(userData, "state.json"), "utf8"));
    if (saved.prefs.designProfile !== "zen") throw new Error("Design profile was not persisted");
    console.log("Saved profile OK");
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
