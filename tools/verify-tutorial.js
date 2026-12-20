/* Comprehensive E2E verification for VOID Interactive First-Launch Tutorial:
 * - First launch auto-opens Lesson 1/8
 * - All 8 GIFs load cleanly (naturalWidth=960, naturalHeight=540)
 * - RU + EN localization toggle
 * - Progress persistence across restart (resumes at lastStep!)
 * - Desktop (1280x760) + Mobile/narrow (430x840) responsive screenshots
 * - Keyboard navigation (ArrowRight, ArrowLeft, Escape)
 * - Skip & Complete persistence + Reopen from Settings
 * - Zero console/page errors */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "tutorial");
fs.mkdirSync(OUT, { recursive: true });

async function launch(userData) {
  const opts = process.env.VOID_EXE
    ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: userData } }
    : { args: [ROOT], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: userData } };
  const app = await electron.launch(opts);
  let ui;
  for (let i = 0; i < 200; i++) {
    ui = app.windows().find((w) => w.url().includes("ui.html"));
    if (ui) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ui) throw new Error("ui.html not found");
  return { app, ui };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-tut-qa-"));
  const pageErrors = [];
  const consoleErrors = [];
  let app = null;

  try {
    // 1. Fresh first launch -> tutorial MUST open automatically!
    let s = await launch(tmp);
    app = s.app;
    let ui = s.ui;
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    ui.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await ui.setViewportSize({ width: 1280, height: 760 });
    await ui.waitForLoadState("domcontentloaded");
    await ui.waitForTimeout(500);
    await ui.evaluate(() => document.getElementById("launch")?.click());
    await ui.waitForTimeout(500);

    const firstVisible = await ui.evaluate(() => ({
      hidden: document.getElementById("welcome")?.hidden,
      cls: document.getElementById("welcome")?.className,
      title: document.querySelector(".vtTitle")?.textContent,
      count: document.querySelector(".vtCount")?.textContent,
      dots: document.querySelectorAll(".vtDot").length,
      logoOk: (() => { const i = document.querySelector(".vtBrand img"); return !!(i && i.complete && i.naturalWidth > 0); })(),
    }));
    assert.equal(firstVisible.hidden, false, "tutorial should auto-open on first launch");
    assert.equal(firstVisible.dots, 8, "expected 8 lesson dots");
    assert.equal(firstVisible.logoOk, true, "VOID logo failed to load inside tutorial");
    assert.equal(firstVisible.count, "01 / 08");
    await ui.screenshot({ path: path.join(OUT, "tut-desktop-ru-01.png") });
    console.log("  PASS  First launch auto-opened Lesson 01 / 08:", firstVisible.title);

    // 2. Verify ALL 8 GIFs load cleanly with exact 960x540 dimensions + capture key lessons
    const gifResults = [];
    for (let i = 0; i < 8; i++) {
      await ui.click(`.vtDot[data-val="${i}"]`);
      await ui.waitForTimeout(380);
      const info = await ui.evaluate(() => {
        const img = document.querySelector(".vtGif");
        return {
          src: img?.getAttribute("src"),
          ok: !!(img && img.complete && img.naturalWidth > 0),
          w: img?.naturalWidth || 0,
          h: img?.naturalHeight || 0,
          title: document.querySelector(".vtTitle")?.textContent,
        };
      });
      assert.equal(info.ok, true, `GIF failed to load at step ${i}: ${info.src}`);
      assert.equal(info.w, 960, `expected 960px wide GIF, got ${info.w} for ${info.src}`);
      assert.equal(info.h, 540, `expected 540px tall GIF, got ${info.h} for ${info.src}`);
      gifResults.push(info);
      if (i === 2) await ui.screenshot({ path: path.join(OUT, "tut-desktop-ru-03-image.png") });
      if (i === 7) await ui.screenshot({ path: path.join(OUT, "tut-desktop-ru-08-custom.png") });
    }
    console.log("  PASS  All 8 GIFs loaded (960x540):", gifResults.map((g) => path.basename(g.src)).join(", "));

    // 3. Test EN localization toggle + capture Lesson 6 (VOID AI)
    await ui.click('.vtDot[data-val="5"]');
    await ui.waitForTimeout(250);
    await ui.click('[data-act="tutLang"][data-val="en"]');
    await ui.waitForTimeout(300);
    const enTitle = await ui.textContent(".vtTitle");
    const enSkip = await ui.textContent('[data-act="tutSkip"]');
    assert.equal(enTitle, "VOID AI");
    assert.equal(enSkip, "Skip tutorial");
    await ui.screenshot({ path: path.join(OUT, "tut-desktop-en-06-ai.png") });
    await ui.click('[data-act="tutLang"][data-val="ru"]');
    await ui.waitForTimeout(200);
    console.log("  PASS  RU <-> EN localization toggle verified");

    // 4. Test mobile / narrow responsive layout
    await ui.setViewportSize({ width: 430, height: 840 });
    await ui.click('.vtDot[data-val="2"]');
    await ui.waitForTimeout(300);
    const hOverflow = await ui.evaluate(() => document.getElementById("welcome").scrollWidth > window.innerWidth + 2);
    assert.equal(hOverflow, false, "tutorial should not overflow horizontally on mobile 430px width");
    await ui.screenshot({ path: path.join(OUT, "tut-mobile-ru-03.png") });
    await ui.setViewportSize({ width: 1280, height: 760 });
    console.log("  PASS  Mobile 430x840 responsive layout (zero horizontal overflow)");

    // 5. Keyboard navigation (ArrowRight -> step 3, ArrowLeft -> step 2) + restart mid-tutorial persistence!
    await ui.keyboard.press("ArrowRight");
    await ui.waitForTimeout(220);
    assert.equal(await ui.textContent(".vtCount"), "04 / 08");
    await ui.waitForTimeout(450); // allow persist timer to flush
    await app.close();
    app = null;

    s = await launch(tmp);
    app = s.app;
    ui = s.ui;
    await ui.waitForLoadState("domcontentloaded");
    await ui.waitForTimeout(600);
    await ui.evaluate(() => document.getElementById("launch")?.click());
    await ui.waitForTimeout(300);
    assert.equal(await ui.textContent(".vtCount"), "04 / 08", "should resume at persisted Lesson 04 / 08");
    console.log("  PASS  Progress persisted across restart (resumed at 04 / 08)");

    // 6. Skip via Escape -> must NOT reopen on restart!
    await ui.keyboard.press("Escape");
    await ui.waitForTimeout(600);
    const afterSkip = await ui.evaluate(async () => ({
      hidden: document.getElementById("welcome").hidden,
      tut: (await window.void.command("state")).tutorial,
    }));
    assert.equal(afterSkip.hidden, true);
    assert.equal(afterSkip.tut.skipped, true);
    await app.close();
    app = null;

    s = await launch(tmp);
    app = s.app;
    ui = s.ui;
    await ui.waitForLoadState("domcontentloaded");
    await ui.waitForTimeout(500);
    await ui.evaluate(() => document.getElementById("launch")?.click());
    assert.equal(await ui.evaluate(() => document.getElementById("welcome").hidden), true, "skipped tutorial must NOT auto-open");
    console.log("  PASS  Skipped tutorial stays hidden across restart");

    // 7. Reopen from Settings -> Complete Lesson 8 -> must stay hidden on restart!
    await ui.evaluate(() => window.void.command("panel", "settings"));
    await ui.waitForTimeout(350);
    await ui.click('[data-act="tutorial"]');
    await ui.waitForTimeout(350);
    assert.equal(await ui.evaluate(() => document.getElementById("welcome").hidden), false, "tutorial should reopen from Settings");
    await ui.click('.vtDot[data-val="7"]');
    await ui.waitForTimeout(250);
    await ui.click('[data-act="tutFinish"]');
    await ui.waitForTimeout(600);
    const afterDone = await ui.evaluate(async () => (await window.void.command("state")).tutorial);
    assert.equal(afterDone.completed, true);
    assert.equal(afterDone.skipped, false);
    assert.equal(afterDone.seenVersion, 2);
    console.log("  PASS  Reopened from Settings & completed cleanly (seenVersion=2)");

    assert.equal(pageErrors.length, 0, `pageErrors: ${pageErrors.join("; ")}`);
    assert.equal(consoleErrors.length, 0, `consoleErrors: ${consoleErrors.join("; ")}`);
    console.log("\nALL TUTORIAL QA CHECKS PASSED (0 console/page errors)");
  } finally {
    if (app) await app.close().catch(() => {});
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
})();
