const { _electron } = require("playwright-core");
const path = require("node:path");
const fs = require("node:fs");

async function run() {
  const packaged = process.argv.slice(2).find(arg => arg.toLowerCase().endsWith(".exe"));
  const profile = process.argv.slice(2).find(arg => ["void", "zen", "firefox", "chrome"].includes(arg)) || "void";
  const app = await _electron.launch({
    executablePath:path.resolve(packaged || ".tools/electron/electron.exe"),
    args:[...(packaged ? [] : ["."]), "--user-data-dir=" + path.resolve(".tools/settings-stability-" + Date.now())],
  });
  try {
    const page = await app.firstWindow();
    await page.locator("#launch").waitFor({state:"detached", timeout:12000});
    if (await page.locator("#welcome").isVisible()) await page.locator('[data-act="welcome"]').first().click();
    await page.evaluate(id => window.void.command("prefs", {designProfile:id}), profile);
    await page.locator("body.profile-" + profile).waitFor({state:"visible"});
    await page.evaluate(() => window.void.command("panel", "studio"));
    await page.locator('#surface[data-panel="studio"] .control').waitFor({state:"visible"});
    const toggle = page.locator('[data-pref="motion"]');
    await toggle.scrollIntoViewIfNeeded();
    await page.locator('.control').evaluate(el => { if (el.scrollTop < 40) el.scrollTop = 300; });
    const shape = await toggle.evaluate(input => ({
      role:input.getAttribute("role"), width:input.getBoundingClientRect().width,
      height:input.getBoundingClientRect().height,
      radius:getComputedStyle(input).borderRadius,
      thumbRadius:getComputedStyle(input,"::before").borderRadius,
    }));
    if (shape.role !== "switch" || shape.width < 42 || shape.height < 23 || shape.radius === "0px" || shape.thumbRadius === "0px")
      throw new Error("Switch geometry/semantics failed: " + JSON.stringify(shape));
    const captures = path.resolve("release/Build-Logs/settings"); fs.mkdirSync(captures,{recursive:true});
    await page.screenshot({path:path.join(captures, profile + (packaged ? "-packaged" : "") + ".png")});
    const before = await page.locator(".control").evaluate(el => ({top:el.scrollTop, total:el.scrollHeight, view:el.clientHeight}));
    if (before.total <= before.view || before.top < 40) throw new Error("Studio content did not scroll: " + JSON.stringify(before));
    const wasChecked = await toggle.isChecked();
    await toggle.click();
    await page.waitForFunction(old => window.void.command("state").then(s => s.prefs.motion !== old), wasChecked);
    await page.waitForTimeout(300);
    const after = await page.locator(".control").evaluate(el => ({top:el.scrollTop, total:el.scrollHeight, view:el.clientHeight}));
    if (Math.abs(after.top - before.top) > 4) throw new Error("Studio scroll reset: " + JSON.stringify({before,after}));
    const focus = await page.evaluate(() => document.activeElement?.dataset.pref);
    if (focus !== "motion") throw new Error("Toggle lost keyboard focus after update: " + focus);
    console.log("settings stable", JSON.stringify({profile,before,after,focus}));
  } finally { await app.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
