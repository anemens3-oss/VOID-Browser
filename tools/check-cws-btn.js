const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-cwsbtn-"));
  let app;
  try {
    app = await electron.launch({
      args: ["."],
      cwd: "d:/браузер",
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    let ui;
    for (let i = 0; i < 40; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    await ui.waitForTimeout(3400);
    await ui.evaluate(async () => {
      await window.void.command("welcome");
      await window.void.command("go", "https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh");
    });
    let found = null;
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      found = await app.evaluate(async ({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes("ui.html"));
        for (const v of w.contentView.children) {
          try {
            const u = v.webContents.getURL();
            if (u.includes("chromewebstore")) {
              const info = await v.webContents.executeJavaScript(`(() => {
                const patched = [...document.querySelectorAll("button[data-void-patched]")].map(b => ({ txt: b.textContent.trim(), disabled: b.disabled }));
                const disabledInstall = [...document.querySelectorAll("button[disabled]")].filter(b => /Установить|Add to Chrome/i.test(b.textContent || "")).map(b => b.textContent.trim());
                const banners = [...document.querySelectorAll("div,section")].filter(el => el.children.length <= 4 && el.offsetHeight > 0 && el.offsetHeight < 120 && (el.textContent || "").includes("Чтобы устанавливать расширения и темы")).length;
                return { patched, disabledInstall, banners };
              })()`);
              return { url: u.slice(0, 100), ...info };
            }
          } catch {}
        }
        return null;
      });
      if (found?.patched?.length) break;
    }
    console.log("CWS IN-PAGE CHECK:", JSON.stringify(found));
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
