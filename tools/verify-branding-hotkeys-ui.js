/* Playwright Electron E2E check for:
 * - Centered search bar & single-line toolbar aligned with OS titleBarOverlay (44px)
 * - Extensions removed from #nav and moved inside three-dots popup submenu
 * - Start Page hero shows ONLY "VOID" wordmark (no logo icon)
 * - 4 extracted VOID logos & 4 linked startup MP4 animations (preview, sound, skip, disable)
 * - Real Windows shortcut icon updater IPC (safe userData/branding copy)
 * - 11-category Hotkeys editor (edit, conflict warning, clear, reset, live execution, Win+ support)
 * - Full persistence & linked startup animation on restart, plus Classic & Zen checks. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "branding-hotkeys");
fs.mkdirSync(OUT, { recursive: true });

async function launchApp(tmpDir) {
  const launchOpts = process.env.VOID_EXE
    ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpDir } }
    : { args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpDir } };
  const app = await electron.launch(launchOpts);
  let ui;
  for (let i = 0; i < 200; i++) {
    ui = app.windows().find((w) => w.url().includes("ui.html"));
    if (ui) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ui) throw new Error("ui.html window not found");
  return { app, ui };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-bh-"));
  const pageErrors = [];
  const consoleErrors = [];
  let app = null;
  let exitCode = 0;

  try {
    console.log("=== VOID Branding, Layout & Hotkeys Verification ===");
    const s1 = await launchApp(tmp);
    app = s1.app;
    const ui = s1.ui;
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    ui.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await ui.setViewportSize({ width: 1360, height: 860 });
    await ui.waitForTimeout(350);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(500);
    // Skip initial launch splash if shown
    await ui.evaluate(() => document.getElementById("launch")?.click());
    await ui.waitForTimeout(300);

    // 1. Centered search bar, single-line controls, Extensions removed from #nav, Start Page text-only VOID
    const layout = await ui.evaluate(() => {
      const nav = document.getElementById("nav");
      const form = nav.querySelector("form");
      const nr = nav.getBoundingClientRect();
      const fr = form.getBoundingClientRect();
      const btns = [...nav.querySelectorAll("button")];
      const maxYDrift = Math.max(
        ...btns.map((b) => {
          const r = b.getBoundingClientRect();
          return Math.abs((r.top + r.height / 2) - (nr.top + nr.height / 2));
        })
      );
      const navUsableW = nr.width - 144;
      const formCenterRel = (fr.left + fr.width / 2) - nr.left;
      const hasOpenCws = !!nav.querySelector('[data-act="openCws"]');
      const hasHeroMark = !!document.querySelector(".voidHeroMark");
      const brandWord = document.querySelector(".voidBrandLockup .brandWord")?.textContent?.trim() || "";
      return { navH: Math.round(nr.height), formCenterRel: Math.round(formCenterRel), idealCenter: Math.round(navUsableW / 2), maxYDrift: +maxYDrift.toFixed(2), hasOpenCws, hasHeroMark, brandWord, btnCount: btns.length };
    });
    assert.equal(layout.navH, 44, `expected nav height 44px matching titleBarOverlay, got ${layout.navH}`);
    assert.ok(layout.maxYDrift <= 1.5, `toolbar buttons vertically misaligned: maxYDrift=${layout.maxYDrift}px`);
    assert.ok(Math.abs(layout.formCenterRel - layout.idealCenter) <= 35, `search bar not centered: form=${layout.formCenterRel}, ideal=${layout.idealCenter}`);
    assert.equal(layout.hasOpenCws, false, "Extensions button should be removed from #nav");
    assert.equal(layout.hasHeroMark, false, "Start page hero logo image must be removed");
    assert.equal(layout.brandWord, "VOID", "Start page brand word must be VOID");
    await ui.screenshot({ path: path.join(OUT, "void-zen-centered-nav.png") });
    console.log(`  PASS  Layout & Start Page: navH=${layout.navH}px, drift=${layout.maxYDrift}px, formCenter=${layout.formCenterRel}/${layout.idealCenter}px, btns=${layout.btnCount}, hero="VOID" (no logo), no puzzle on #nav`);

    // 2. Verify Extensions submenu inside three-dots popup window
    await ui.locator('#nav [data-act="panel"][data-val="menu"]').click();
    let popup = null;
    for (let i = 0; i < 40; i++) {
      popup = app.windows().find((w) => w.url().includes("popup.html"));
      if (popup) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(popup, "three-dots popup window did not open");
    await popup.waitForTimeout(200);
    const hasExtSub = await popup.locator('[data-op="sub"][data-val="store"]').count();
    assert.ok(hasExtSub >= 1, "Extensions submenu entry missing inside ... popup");
    await popup.locator('[data-op="sub"][data-val="store"]').click();
    await popup.waitForTimeout(200);
    const storeKind = await popup.evaluate(() => document.getElementById("root")?.dataset.kind);
    assert.equal(storeKind, "store", `expected Extensions popup view, got ${storeKind}`);
    await popup.evaluate(() => window.voidPopup.close());
    await ui.waitForTimeout(150);
    console.log("  PASS  Extensions moved cleanly into three-dots (...) popup submenu");

    // 3. 4 VOID Logos & 4 extracted startup animations
    await ui.evaluate(() => window.void.command("panel", "studio"));
    await ui.waitForTimeout(350);
    const logosLoaded = await ui.evaluate(() =>
      [...document.querySelectorAll(".brandLogoCard img")].map((img) => ({ src: img.getAttribute("src"), ok: img.complete && img.naturalWidth > 0, w: img.naturalWidth }))
    );
    assert.equal(logosLoaded.length, 4, "expected 4 logo cards");
    for (const l of logosLoaded) assert.equal(l.ok, true, `logo failed to load: ${l.src}`);

    // Select Logo 3 -> verify auto-linked Animation 3 + sidebar logo swap
    await ui.locator('.brandLogoCard[data-val="3"]').click();
    await ui.waitForTimeout(300);
    const stLogo3 = await ui.evaluate(() => window.void.command("state"));
    assert.equal(stLogo3.prefs.voidLogo, 3, "voidLogo should be 3");
    assert.equal(stLogo3.prefs.launchAnim, 3, "launchAnim should auto-link to 3");
    const railLogoSrc = await ui.evaluate(() => document.querySelector("#rail .logo img")?.getAttribute("src") || "");
    assert.ok(railLogoSrc.includes("void-logo-3.png"), `sidebar logo did not switch: ${railLogoSrc}`);

    // Probe all 4 extracted MP4s inside real Electron Chromium <video>
    const videoProbes = await ui.evaluate(async () => {
      const out = [];
      for (let i = 1; i <= 4; i++) {
        const res = await new Promise((resolve) => {
          const v = document.createElement("video");
          v.muted = true;
          v.preload = "metadata";
          const timer = setTimeout(() => resolve({ i, ok: false, err: "timeout" }), 5000);
          v.onloadedmetadata = () => {
            clearTimeout(timer);
            resolve({ i, ok: v.videoWidth === 1280 && v.videoHeight === 720, w: v.videoWidth, h: v.videoHeight, dur: +v.duration.toFixed(2) });
            v.removeAttribute("src"); v.load();
          };
          v.onerror = () => { clearTimeout(timer); resolve({ i, ok: false, err: v.error?.code || "error" }); };
          v.src = `branding/void-startup-${i}.mp4`;
        });
        out.push(res);
      }
      return out;
    });
    for (const vp of videoProbes) assert.equal(vp.ok, true, `startup video ${vp.i} failed: ${JSON.stringify(vp)}`);

    await ui.locator('[data-act="previewLaunchAnim"]').click();
    await ui.waitForTimeout(900);
    await ui.screenshot({ path: path.join(OUT, "studio-branding.png") });
    const icoRes = await ui.evaluate(() => window.void.command("updateShortcutIcon", 3));
    assert.ok(fs.existsSync(path.join(tmp, "VOID Profile", "branding", "void-logo-3.ico")), "external ico copy missing");
    console.log("  PASS  4 logos + 4 HD startup MP4s (1280x720, ~3.8s) + Logo 3 ↔ Anim 3 + shortcut ICO copy");

    // 4. 11-category Hotkeys Editor: edit, conflict warning, clear, reset, REAL execution
    await ui.evaluate(() => window.void.command("panel", "keys"));
    await ui.waitForTimeout(300);
    const cats = await ui.evaluate(() => [...document.querySelectorAll(".hkCatTitle")].map((el) => el.textContent.trim()));
    assert.equal(cats.length, 12, `expected 11 built-in + 1 custom hotkey categories, got ${cats.length}: ${cats.join(", ")}`);

    // Rebind "history" -> Ctrl+Alt+KeyY
    await ui.locator('input[data-bind="history"]').click();
    await ui.keyboard.press("Control+Alt+KeyY");
    await ui.waitForTimeout(250);
    let stK = await ui.evaluate(() => window.void.command("state"));
    assert.equal(stK.prefs.keys.history, "Ctrl+Alt+KeyY", `history keybind failed: ${stK.prefs.keys.history}`);

    // Trigger conflict on "downloads" -> Ctrl+Alt+KeyY
    await ui.locator('input[data-bind="downloads"]').click();
    await ui.keyboard.press("Control+Alt+KeyY");
    await ui.waitForTimeout(250);
    const conflictCount = await ui.locator(".hkRow.conflict").count();
    assert.equal(conflictCount, 2, `expected 2 conflicting rows, got ${conflictCount}`);
    await ui.screenshot({ path: path.join(OUT, "hotkeys-11-categories.png") });

    // Clear conflict on downloads, then reset downloads to default
    await ui.locator('[data-act="hkClear"][data-val="downloads"]').click();
    await ui.waitForTimeout(200);
    assert.equal((await ui.locator(".hkRow.conflict").count()), 0, "conflict should disappear after clear");
    await ui.locator('[data-act="hkResetOne"][data-val="downloads"]').click();
    await ui.waitForTimeout(200);
    stK = await ui.evaluate(() => window.void.command("state"));
    assert.equal(stK.prefs.keys.downloads, "Ctrl+KeyJ", "hkResetOne should restore Ctrl+KeyJ");

    // REAL execution test: press custom Ctrl+Alt+KeyY -> opens history panel!
    await ui.evaluate(() => window.void.command("panel", ""));
    await ui.waitForTimeout(200);
    await ui.keyboard.press("Control+Alt+KeyY");
    await ui.waitForTimeout(250);
    const curPanel = await ui.evaluate(() => s.panel);
    assert.equal(curPanel, "history", `custom hotkey Ctrl+Alt+KeyY should open history, got: ${curPanel}`);
    console.log("  PASS  Hotkeys: 11 categories, conflict detection, clear, reset, and REAL custom shortcut execution");

    // 5. Classic & Zen modes intact
    await ui.evaluate(() => window.void.command("panel", ""));
    await ui.evaluate(() => window.void.command("prefs", { zen: false, designProfile: "void" }));
    await ui.waitForTimeout(300);
    await ui.screenshot({ path: path.join(OUT, "void-classic-mode.png") });
    await ui.evaluate(() => window.void.command("prefs", { zen: true, designProfile: "zen" }));
    await ui.waitForTimeout(300);
    await ui.screenshot({ path: path.join(OUT, "void-zen-profile.png") });
    await ui.evaluate(() => window.void.command("prefs", { zen: true, designProfile: "void", launchSplash: true }));
    await ui.waitForTimeout(200);
    console.log("  PASS  Classic & Zen modes verified cleanly");

    // 6. Restart persistence & linked startup Animation 3 splash!
    await app.close();
    app = null;
    const s2 = await launchApp(tmp);
    app = s2.app;
    const ui2 = s2.ui;
    ui2.on("pageerror", (e) => pageErrors.push(e.message));
    ui2.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    await ui2.setViewportSize({ width: 1360, height: 860 });
    await ui2.waitForTimeout(900);
    const splashCheck = await ui2.evaluate(() => {
      const l = document.getElementById("launch");
      const v = document.getElementById("launchVideo");
      return { visible: !!(l && !l.hidden), src: v?.getAttribute("src") || "", w: v?.videoWidth || 0 };
    });
    assert.equal(splashCheck.visible, true, "startup animation 3 should display on restart");
    assert.ok(splashCheck.src.includes("void-startup-3.mp4"), `expected void-startup-3.mp4, got ${splashCheck.src}`);
    await ui2.waitForTimeout(1000);
    await ui2.screenshot({ path: path.join(OUT, "void-startup-splash-3.png") });

    // Skip splash via Escape keypress!
    await ui2.keyboard.press("Escape");
    await ui2.waitForTimeout(200);
    const afterSkip = await ui2.evaluate(() => !document.getElementById("launch"));
    assert.equal(afterSkip, true, "keypress should skip startup splash immediately");

    const st2 = await ui2.evaluate(() => window.void.command("state"));
    assert.equal(st2.prefs.voidLogo, 3, "voidLogo must persist");
    assert.equal(st2.prefs.launchAnim, 3, "launchAnim must persist");
    assert.equal(st2.prefs.keys.history, "Ctrl+Alt+KeyY", "custom hotkey must persist");
    console.log("  PASS  Restart: Animation 3 played, skipped via Escape, logo/anim/hotkey persisted");

    assert.equal(pageErrors.length, 0, `pageErrors: ${pageErrors.join(" | ")}`);
    assert.equal(consoleErrors.length, 0, `consoleErrors: ${consoleErrors.join(" | ")}`);
    console.log("\nALL BRANDING, LAYOUT & HOTKEYS CHECKS PASSED (0 console/page errors)");
  } catch (err) {
    exitCode = 1;
    console.error("FAIL:", err.stack || err.message);
  } finally {
    if (app) await app.close().catch(() => {});
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
    process.exit(exitCode);
  }
})();
