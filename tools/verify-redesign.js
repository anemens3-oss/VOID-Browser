const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "redesign");
fs.mkdirSync(OUT, { recursive: true });

const PROFILES = ["chrome", "firefox", "edge", "safari", "opera", "opera-gx", "brave", "vivaldi", "arc", "zen", "void"];

async function waitUi(app) {
  for (let i = 0; i < 60; i++) {
    const w = app.windows().find((x) => x.url().includes("ui.html"));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("ui.html did not appear");
}

async function auditLayout(ui, label) {
  return await ui.evaluate((lbl) => {
    const issues = [];
    const containers = ["#rail", "#strip", "#nav", "#dock", "#statusBar"];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const sel of containers) {
      const c = document.querySelector(sel);
      if (!c) continue;
      const cr = c.getBoundingClientRect();
      if (cr.width === 0 || cr.height === 0) continue;
      const style = getComputedStyle(c);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      // Direct visible interactive controls (excluding hidden/collapsed tab close buttons inside .tab)
      const items = [...c.querySelectorAll("button, input, select")].filter((el) => {
        if (el.hidden || el.closest("[hidden]")) return false;
        const s = getComputedStyle(el);
        if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        // Skip items scrolled off-screen inside scrollable .tabs
        if (el.closest(".tabs")) return false;
        return true;
      });
      for (const el of items) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 2 || r.left < -2 || r.bottom > vh + 2 || r.top < -2) {
          issues.push({ label: lbl, kind: "offscreen", sel, act: el.dataset.act || el.id || el.tagName, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
        }
      }
      // Check pairwise overlaps among non-ancestor/descendant visible buttons/inputs in same container
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (a.contains(b) || b.contains(a)) continue;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 3 && oy > 3) {
            issues.push({
              label: lbl, kind: "overlap", sel,
              a: a.dataset.act || a.id || a.className || a.tagName,
              b: b.dataset.act || b.id || b.className || b.tagName,
              px: [Math.round(ox), Math.round(oy)],
            });
          }
        }
      }
    }
    return issues;
  }, label);
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-redesign-"));
  const pageErrors = [];
  let app;
  try {
    app = await electron.launch({
      args: ["."],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    const ui = await waitUi(app);
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 800);
    });
    await ui.waitForTimeout(3400);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(500);

    // 1. Check Acrylic Desktop Glass UI state
    const st0 = await ui.evaluate(() => window.void.command("state"));
    const glassCheck = await ui.evaluate(() => {
      const bg = document.getElementById("appBg");
      const r = bg?.getBoundingClientRect();
      const rail = document.getElementById("rail");
      return {
        bodyClass: document.body.className,
        appBgRect: r ? { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
        railBg: rail ? getComputedStyle(rail).backgroundColor : null,
        railBlur: rail ? getComputedStyle(rail).backdropFilter : null,
        hasVoidMarkInTab: !!document.querySelector(".voidTabIcon img[src*='void-mark']"),
        hasNewTabGlyph: !!document.querySelector(".newTabGlyph svg"),
      };
    });

    // 2. Audit ALL 11 profiles at 1280x800 + capture key screenshots
    const allIssues = [];
    const shotProfiles = new Set(["zen", "chrome", "firefox", "edge", "safari", "opera-gx", "void"]);
    for (const pr of PROFILES) {
      await ui.evaluate((id) => window.void.command("prefs", { designProfile: id, glass: true, alpha: 58, blur: 16, theme: "dark", style: "Graphite" }), pr);
      await ui.waitForTimeout(300);
      const iss = await auditLayout(ui, `${pr}@1280x800`);
      allIssues.push(...iss);
      if (shotProfiles.has(pr)) {
        const fname = pr === "zen" ? "zen-glass-dark.png" : pr === "chrome" ? "chrome-glass.png" : `${pr}.png`;
        await ui.screenshot({ path: path.join(OUT, fname) });
      }
    }

    // 3. Test Zen Glass Light mode contrast + zeroGlass
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 52, blur: 16, theme: "light", style: "Light" }));
    await ui.waitForTimeout(300);
    await ui.screenshot({ path: path.join(OUT, "zen-glass-light.png") });
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "zen", glass: true, alpha: 0, blur: 0, theme: "dark", style: "Graphite" }));
    await ui.waitForTimeout(250);
    const zeroGlassCheck = await ui.evaluate(() => {
      const r = document.getElementById("rail");
      return {
        hasClass: document.body.classList.contains("zeroGlass"),
        railBg: r ? getComputedStyle(r).backgroundColor : null,
        railBlur: r ? getComputedStyle(r).backdropFilter : null,
      };
    });

    // 4. Test responsive widths (1024x700 and 1600x900) on Zen, Chrome, Firefox, Edge, Void
    for (const [w, h] of [[1024, 700], [1600, 900]]) {
      await app.evaluate(({ BrowserWindow }, [W, H]) => {
        const win = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        win?.setContentSize(W, H);
      }, [w, h]);
      for (const pr of ["zen", "chrome", "firefox", "edge", "void"]) {
        await ui.evaluate((id) => window.void.command("prefs", { designProfile: id, alpha: 58, blur: 16 }), pr);
        await ui.waitForTimeout(200);
        allIssues.push(...(await auditLayout(ui, `${pr}@${w}x${h}`)));
      }
    }
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      win?.setContentSize(1280, 800);
    });

    // 5. Test Extensions Center (search, category filter, pin/unpin, context menu!)
    await ui.evaluate(() => {
      window.void.command("prefs", { designProfile: "chrome", alpha: 58, blur: 16 });
      window.void.command("panel", "store");
    });
    await ui.waitForTimeout(450);
    await ui.screenshot({ path: path.join(OUT, "extensions-center.png") });
    const extCenterCheck = await ui.evaluate(async () => {
      const totalCards = document.querySelectorAll(".extCard.tile").length;
      const catBtns = document.querySelectorAll(".extCatBtn").length;
      const searchInput = document.getElementById("catalogQuery");
      if (searchInput) {
        searchInput.value = "ublock";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const afterSearch = [...document.querySelectorAll(".extCard.tile")].filter((el) => !el.hidden).length;
      if (searchInput) {
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      return { totalCards, catBtns, afterSearch };
    });

    // Check popup bounds for menu, downloads, history, bookmarks, store, shield
    const popupCheck = [];
    for (const kind of ["menu", "downloads", "history", "bookmarks", "store", "shield"]) {
      await ui.evaluate((k) => window.void.command("debugPopup", { kind: k, pos: { x: 1180, y: 44, width: 32, height: 32 } }), kind);
      await ui.waitForTimeout(260);
      const pb = await app.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        const pop = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("popup.html"));
        if (!main || !pop || !pop.isVisible()) return { visible: false };
        const mb = main.getContentBounds(), p = pop.getBounds();
        return {
          visible: true,
          insideX: p.x >= mb.x - 2 && p.x + p.width <= mb.x + mb.width + 2,
          insideY: p.y >= mb.y - 2 && p.y + p.height <= mb.y + mb.height + 2,
          w: p.width, h: p.height,
        };
      });
      popupCheck.push({ kind, ...pb });
    }

    // Install real CWS ext (uBlock Origin Lite), test pin/unpin & toolbar in BOTH Chrome and Zen
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
    const cwsRes = await ui.evaluate(() => window.void.command("installCws", "ddkjiahejlhfcafbddmgiahcphecmpfh"));
    await ui.waitForTimeout(350);
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "chrome" }));
    await ui.waitForTimeout(300);
    const tbPinnedChrome = await ui.evaluate(() => document.querySelectorAll("#extToolbar .extTbBtn").length);
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "zen" }));
    await ui.waitForTimeout(300);
    const tbPinnedZen = await ui.evaluate(() => document.querySelectorAll("#railExtStrip .extTbBtn").length);
    await ui.evaluate(() => window.void.command("addon", { id: "cws-ddkjiahejlhfcafbddmgiahcphecmpfh", op: "pin" }));
    await ui.waitForTimeout(250);
    const tbUnpinnedZen = await ui.evaluate(() => document.querySelectorAll("#railExtStrip .extTbBtn").length);

    console.log(JSON.stringify({
      material: st0.material,
      glassCheck,
      zeroGlassCheck,
      extCenterCheck,
      cwsRes,
      pinTest: { tbPinnedChrome, tbPinnedZen, tbUnpinnedZen },
      popupCheck,
      layoutIssueCount: allIssues.length,
      layoutIssues: allIssues.slice(0, 40),
      pageErrors,
    }, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
