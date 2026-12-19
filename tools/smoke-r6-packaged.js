const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const EXE = path.join(ROOT, ".tools", "dist", "win-unpacked", "VOID Browser.exe");

(async () => {
  const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), "void-pkg-r6-"));
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "void-det-r6-"));
  let app, det;
  try {
    app = await electron.launch({
      executablePath: EXE,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp1 },
    });
    let ui;
    for (let i = 0; i < 40; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ui) throw new Error("Packaged ui.html not found");
    await ui.waitForTimeout(3500);
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("prefs", { designProfile: "chrome" });
      await window.void.command("go", "https://example.com");
      await window.void.command("new");
      await window.void.command("go", "https://example.org");
    });
    await ui.waitForTimeout(900);
    const ab = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      return { rules: st.adblock?.rulesCount, source: st.adblock?.source, tabs: st.tabs.length };
    });
    console.log("PACKAGED MAIN:", JSON.stringify(ab));

    // Check split bar in packaged EXE
    const splitRes = await ui.evaluate(async () => {
      const st = await window.void.command("state");
      const other = st.tabs.find((x) => x.id !== st.activeId && x.url);
      await window.void.command("split", other.id);
      await new Promise((r) => setTimeout(r, 300));
      const open = !document.getElementById("splitBar").hidden;
      await window.void.command("split", 0);
      await new Promise((r) => setTimeout(r, 200));
      const closed = document.getElementById("splitBar").hidden;
      return { open, closed };
    });
    console.log("PACKAGED SPLIT:", JSON.stringify(splitRes));

    // Check importer in packaged EXE
    const imp = await ui.evaluate(async () => {
      const list = await window.void.command("detectBrowsers");
      return { count: list.length, withLogos: list.filter((b) => b.logo).length };
    });
    console.log("PACKAGED IMPORTER:", JSON.stringify(imp));

    // Check popup metrics in packaged EXE
    await ui.evaluate(() => {
      const b = document.querySelector('#nav [data-val="menu"]');
      const r = b.getBoundingClientRect();
      window.void.command("browserMenu", { x: r.left, y: r.bottom + 3, width: r.width });
    });
    await ui.waitForTimeout(500);
    const pop = app.windows().find((w) => w.url().includes("popup.html"));
    if (pop) {
      const pm = await pop.evaluate(() => {
        const root = document.getElementById("root");
        const cs = getComputedStyle(root);
        return { margin: cs.margin, border: cs.borderWidth, shadow: cs.boxShadow, hasImport: !!document.querySelector('[data-val="import"]') };
      });
      console.log("PACKAGED POPUP:", JSON.stringify(pm));
    }

    // Smoke-test --void-detached tear-off window mode directly
    det = await electron.launch({
      executablePath: EXE,
      args: ["--void-detached", "--void-url=https://example.org", "--void-profile=zen"],
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp2 },
    });
    let dui;
    for (let i = 0; i < 40; i++) {
      dui = det.windows().find((w) => w.url().includes("ui.html"));
      if (dui) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    await dui.waitForTimeout(3400);
    const detState = await dui.evaluate(async () => {
      const st = await window.void.command("state");
      return { tabs: st.tabs.length, url: st.tabs[0]?.url, profile: st.prefs.designProfile, welcomed: st.welcomed };
    });
    console.log("PACKAGED DETACHED:", JSON.stringify(detState));
  } finally {
    if (det) await det.close().catch(() => {});
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp1, { recursive: true, force: true });
    fs.rmSync(tmp2, { recursive: true, force: true });
  }
})();
