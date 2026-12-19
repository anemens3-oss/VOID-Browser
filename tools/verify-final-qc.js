const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "final-qc");
fs.mkdirSync(OUT, { recursive: true });

const PROFILES = ["chrome", "firefox", "edge", "safari", "opera", "opera-gx", "brave", "vivaldi", "arc", "zen", "void"];
const VIEWPORTS = [[1920, 1080], [1600, 900], [1366, 768], [1280, 720], [1024, 768], [820, 640]];

async function waitUi(app) {
  for (let i = 0; i < 60; i++) {
    const w = app.windows().find((x) => x.url().includes("ui.html"));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("ui.html not found");
}

async function auditLayout(ui, label) {
  return await ui.evaluate((lbl) => {
    const issues = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    if (document.documentElement.scrollWidth > vw + 2) {
      issues.push({ label: lbl, kind: "hscroll", sw: document.documentElement.scrollWidth, vw });
    }
    for (const sel of ["#rail", "#strip", "#nav", "#bookmarksBar", "#dock", "#statusBar"]) {
      const c = document.querySelector(sel);
      if (!c) continue;
      const cs = getComputedStyle(c);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) continue;
      const cr = c.getBoundingClientRect();
      if (cr.width < 2 || cr.height < 2) continue;
      const items = [...c.querySelectorAll("button, input, select")].filter((el) => {
        if (el.hidden || el.closest("[hidden]")) return false;
        const s = getComputedStyle(el);
        if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
        if (el.closest(".tabs") || el.closest(".bmScroll")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 2 && r.height >= 2;
      });
      for (const el of items) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 2 || r.left < -2 || r.bottom > vh + 2 || r.top < -2) {
          issues.push({ label: lbl, kind: "offscreen", sel, act: el.dataset.act || el.id || el.className });
        }
      }
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (a.contains(b) || b.contains(a)) continue;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 3 && oy > 3) {
            issues.push({ label: lbl, kind: "overlap", sel, a: a.dataset.act || a.id, b: b.dataset.act || b.id, px: [Math.round(ox), Math.round(oy)] });
          }
        }
      }
    }
    return issues;
  }, label);
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-finalqc-"));
  const errs = [];
  let app;
  try {
    app = await electron.launch({ args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp } });
    const ui = await waitUi(app);
    ui.on("pageerror", (e) => errs.push(e.message));
    await ui.waitForTimeout(3400);
    await ui.evaluate(() => window.void.command("welcome"));
    await ui.waitForTimeout(400);

    // 1. Seed bookmarks with folders + enable Bookmarks Bar + wallpaper for visual inspection
    await ui.evaluate(async () => {
      await window.void.command("addBookmark", { title: "YouTube", url: "https://www.youtube.com/", folder: "Медиа" });
      await window.void.command("addBookmark", { title: "GitHub", url: "https://github.com/", folder: "Работа" });
      await window.void.command("addBookmark", { title: "Wikipedia", url: "https://www.wikipedia.org/", folder: "" });
      await window.void.command("editBookmark", { oldUrl: "https://github.com/", title: "GitHub Dev", url: "https://github.com/", folder: "Работа" });
      await window.void.command("background", "art-5");
      await window.void.command("prefs", { designProfile: "opera-gx", bookmarksBar: true, glass: true, alpha: 60, blur: 16, theme: "dark", style: "Graphite" });
    });
    await ui.waitForTimeout(450);

    // Capture Opera GX (chamfered borders + bookmarks bar + glass!)
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      w?.setContentSize(1280, 720);
    });
    await ui.waitForTimeout(350);
    await ui.screenshot({ path: path.join(OUT, "opera-gx-1280x720.png") });
    const gxGeom = await ui.evaluate(() => {
      const card = document.querySelector(".gxCard");
      const tab = document.querySelector("#strip .tab.active");
      const bmBar = document.getElementById("bookmarksBar");
      return {
        cardBeforeBg: card ? getComputedStyle(card, "::before").backgroundColor : null,
        cardAfterBg: card ? getComputedStyle(card, "::after").backgroundColor : null,
        cardBorderTop: card ? getComputedStyle(card).borderTopWidth : null,
        tabBeforeBg: tab ? getComputedStyle(tab, "::before").backgroundColor : null,
        tabBorderTop: tab ? getComputedStyle(tab).borderTopWidth : null,
        bmBarVisible: bmBar ? !bmBar.hidden : false,
        bmBarChips: document.querySelectorAll("#bookmarksBar .bmChip").length,
      };
    });

    // Capture Bookmarks panel with folders & edit button
    await ui.evaluate(() => window.void.command("panel", "bookmarks"));
    await ui.waitForTimeout(350);
    await ui.screenshot({ path: path.join(OUT, "bookmarks-panel.png") });
    await ui.evaluate(() => window.void.command("panel", ""));

    // Capture Chrome with Bookmarks Bar & Glass
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "chrome", bookmarksBar: true }));
    await ui.waitForTimeout(300);
    await ui.screenshot({ path: path.join(OUT, "chrome-bookmarks-bar.png") });

    // 2. Audit ALL 11 profiles at 1280x720
    const allIssues = [];
    for (const pr of PROFILES) {
      await ui.evaluate((id) => window.void.command("prefs", { designProfile: id, bookmarksBar: true }), pr);
      await ui.waitForTimeout(220);
      allIssues.push(...(await auditLayout(ui, `${pr}@1280x720`)));
    }

    // 3. Audit 6 resolutions (including 1920x1080 down to 820x640!)
    for (const [w, h] of VIEWPORTS) {
      await app.evaluate(({ BrowserWindow }, [W, H]) => {
        const win = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        win?.setContentSize(W, H);
      }, [w, h]);
      for (const pr of ["opera-gx", "chrome", "zen", "void"]) {
        await ui.evaluate((id) => window.void.command("prefs", { designProfile: id }), pr);
        await ui.waitForTimeout(180);
        allIssues.push(...(await auditLayout(ui, `${pr}@${w}x${h}`)));
      }
      if (w === 1024 && h === 768) {
        await ui.evaluate(() => window.void.command("prefs", { designProfile: "opera-gx" }));
        await ui.waitForTimeout(220);
        await ui.screenshot({ path: path.join(OUT, "opera-gx-1024x768.png") });
      }
    }
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
      win?.setContentSize(1280, 720);
    });

    // 4. Test Extensions button opens CWS in a NEW tab!
    await ui.evaluate(() => window.void.command("prefs", { designProfile: "chrome", bookmarksBar: true }));
    await ui.waitForTimeout(250);
    const tabsBefore = (await ui.evaluate(() => window.void.command("state"))).tabs.length;
    await ui.click('#nav [data-act="openCws"]');
    await ui.waitForTimeout(1000);
    const stAfterCws = await ui.evaluate(() => window.void.command("state"));
    const cwsNewTabCheck = {
      tabsBefore,
      tabsAfter: stAfterCws.tabs.length,
      openedInNewTab: stAfterCws.tabs.length === tabsBefore + 1,
      activeUrl: stAfterCws.tabs.find((t) => t.id === stAfterCws.activeId)?.url || "",
    };

    // 5. Test Anchored, Individually-Sized Extension Popups (uBlock Origin Lite vs Bitwarden!)
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
    const ub = await ui.evaluate(() => window.void.command("installCws", "ddkjiahejlhfcafbddmgiahcphecmpfh"));
    const bw = await ui.evaluate(() => window.void.command("installCws", "nngceckbapebfimnlniiiahkandclblb"));
    await ui.waitForTimeout(450);

    const measureExtPopup = async (id) => {
      const btnRect = await ui.evaluate((eid) => {
        const b = document.querySelector(`#extToolbar .extTbBtn[data-val="${eid}"]`);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
      }, id);
      if (!btnRect) return { found: false };
      await ui.evaluate(([eid, rect]) => window.void.command("addon", { id: eid, op: "popup", anchor: rect }), [id, btnRect]);
      await ui.waitForTimeout(2400);
      const popBounds = await app.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        const pop = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith("chrome-extension://"));
        if (!main || !pop) return null;
        const mb = main.getContentBounds(), pb = pop.getBounds();
        return {
          relX: pb.x - mb.x, relY: pb.y - mb.y,
          w: pb.width, h: pb.height,
          mainW: mb.width, mainH: mb.height,
          nearIconRight: Math.abs((pb.x + pb.width) - (mb.x + 1280)),
          belowIcon: pb.y > mb.y + 40,
          notCentered: Math.abs((pb.x + pb.width / 2) - (mb.x + mb.width / 2)) > 80,
          url: pop.webContents.getURL().slice(0, 60),
        };
      });
      // Verify tab switch closes the extension popup!
      await ui.evaluate(() => window.void.command("new"));
      await ui.waitForTimeout(250);
      const closedOnSwitch = await app.evaluate(({ BrowserWindow }) =>
        !BrowserWindow.getAllWindows().some((x) => x.webContents.getURL().startsWith("chrome-extension://"))
      );
      return { found: true, btnRect, popBounds, closedOnSwitch };
    };

    const ubPop = await measureExtPopup("cws-ddkjiahejlhfcafbddmgiahcphecmpfh");
    const bwPop = await measureExtPopup("cws-nngceckbapebfimnlniiiahkandclblb");

    // 6. Glass material check
    const stFinal = await ui.evaluate(() => window.void.command("state"));

    console.log(JSON.stringify({
      material: stFinal.material,
      gxGeom,
      cwsNewTabCheck,
      ubInstalled: ub.ok,
      bwInstalled: bw.ok,
      ubPop,
      bwPop,
      differentSizes: !!(ubPop.popBounds && bwPop.popBounds && (ubPop.popBounds.w !== bwPop.popBounds.w || ubPop.popBounds.h !== bwPop.popBounds.h)),
      bookmarksCount: stFinal.bookmarks.length,
      bookmarksSample: stFinal.bookmarks.map((b) => ({ title: b.title, folder: b.folder })),
      layoutIssueCount: allIssues.length,
      layoutIssues: allIssues.slice(0, 25),
      errs,
    }, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
