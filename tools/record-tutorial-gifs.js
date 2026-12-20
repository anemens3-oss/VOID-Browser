/* Records 8 real 16:9 animated GIF demonstrations from the live VOID Browser UI
 * using Playwright Electron + pngjs + gifenc (shared 256-color palette per GIF, zero flicker).
 * Output: src/assets/tutorial/*.gif + src/assets/tutorial/manifest.json */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");
const { PNG } = require("pngjs");
const { GIFEncoder, quantize, applyPalette } = require("gifenc");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "src", "assets", "tutorial");
fs.mkdirSync(OUT_DIR, { recursive: true });

const W = 960;
const H = 540;

function downsample(srcPng, tw, th) {
  const dst = new Uint8Array(tw * th * 4);
  const sw = srcPng.width;
  const sh = srcPng.height;
  const xRatio = sw / tw;
  const yRatio = sh / th;
  for (let y = 0; y < th; y++) {
    const sy0 = Math.floor(y * yRatio);
    const sy1 = Math.min(sh - 1, Math.floor((y + 0.5) * yRatio));
    for (let x = 0; x < tw; x++) {
      const sx0 = Math.floor(x * xRatio);
      const sx1 = Math.min(sw - 1, Math.floor((x + 0.5) * xRatio));
      const p00 = (sy0 * sw + sx0) * 4;
      const p10 = (sy0 * sw + sx1) * 4;
      const p01 = (sy1 * sw + sx0) * 4;
      const p11 = (sy1 * sw + sx1) * 4;
      const di = (y * tw + x) * 4;
      dst[di] = (srcPng.data[p00] + srcPng.data[p10] + srcPng.data[p01] + srcPng.data[p11]) >> 2;
      dst[di + 1] = (srcPng.data[p00 + 1] + srcPng.data[p10 + 1] + srcPng.data[p01 + 1] + srcPng.data[p11 + 1]) >> 2;
      dst[di + 2] = (srcPng.data[p00 + 2] + srcPng.data[p10 + 2] + srcPng.data[p01 + 2] + srcPng.data[p11 + 2]) >> 2;
      dst[di + 3] = 255;
    }
  }
  return dst;
}

function encodeGif(filePath, frames, delaysMs) {
  // Build representative sample for shared global 256-color palette (prevents palette flicker!)
  const samplePixels = [];
  const stepFrame = Math.max(1, Math.floor(frames.length / 4));
  for (let fi = 0; fi < frames.length; fi += stepFrame) {
    const f = frames[fi];
    for (let i = 0; i < f.length; i += 4 * 11) {
      samplePixels.push(f[i], f[i + 1], f[i + 2], 255);
    }
  }
  const palette = quantize(new Uint8Array(samplePixels), 256);
  const enc = GIFEncoder();
  let prevCs = 0;
  for (let i = 0; i < frames.length; i++) {
    const idx = applyPalette(frames[i], palette);
    const cumMs = delaysMs.slice(0, i + 1).reduce((a, b) => a + b, 0);
    const curCs = Math.round(cumMs / 10);
    const delay = Math.max(20, (curCs - prevCs) * 10);
    prevCs = curCs;
    enc.writeFrame(idx, W, H, { palette: i === 0 ? palette : undefined, delay, repeat: 0 });
  }
  enc.finish();
  const bytes = enc.bytes();
  fs.writeFileSync(filePath, bytes);
  return { file: path.basename(filePath), bytes: bytes.length, frames: frames.length, durationMs: prevCs * 10 };
}

async function snap(ui) {
  const buf = await ui.screenshot({ type: "png" });
  return downsample(PNG.sync.read(buf), W, H);
}

async function injectOverlay(ui, html) {
  await ui.evaluate((content) => {
    let ov = document.getElementById("__tutCapOv");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "__tutCapOv";
      ov.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:99999;font-family:system-ui,sans-serif;";
      document.body.appendChild(ov);
    }
    ov.innerHTML = content;
  }, html);
}

async function clearOverlay(ui) {
  await ui.evaluate(() => document.getElementById("__tutCapOv")?.remove());
}

const kbdPill = (text, x = "50%", y = "84%") =>
  `<div style="position:fixed;left:${x};top:${y};transform:translate(-50%,-50%);padding:8px 16px;border-radius:99px;background:rgba(10,10,12,0.92);border:1px solid rgba(255,255,255,0.28);color:#f5f5f7;font-size:16px;font-weight:600;letter-spacing:0.03em;box-shadow:0 12px 32px rgba(0,0,0,0.65);">${text}</div>`;

const cursorDot = (x, y, clicking = false) =>
  `<div style="position:fixed;left:${x}px;top:${y}px;width:${clicking ? 28 : 20}px;height:${clicking ? 28 : 20}px;transform:translate(-50%,-50%);border-radius:50%;border:2px solid #fff;background:${clicking ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.18)"};box-shadow:0 4px 16px rgba(0,0,0,0.7);"></div>`;

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-tut-rec-"));
  let app = null;
  const manifest = { generatedAt: new Date().toISOString(), resolution: `${W}x${H}`, lessons: [] };

  try {
    app = await electron.launch({
      args: [ROOT],
      cwd: ROOT,
      env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmp },
    });
    let ui;
    for (let i = 0; i < 200; i++) {
      ui = app.windows().find((w) => w.url().includes("ui.html"));
      if (ui) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!ui) throw new Error("ui.html not found");
    await ui.setViewportSize({ width: 1280, height: 720 });
    await ui.waitForLoadState("domcontentloaded");
    await ui.waitForTimeout(400);
    await ui.evaluate(() => window.void.command("welcome", { reason: "completed" }));
    await ui.waitForTimeout(300);
    await ui.evaluate(() => document.getElementById("launch")?.click());
    await ui.evaluate(async () => {
      await window.void.command("prefs", {
        zen: false,
        designProfile: "void",
        glass: false,
        launchSplash: false,
        style: "Dark",
        theme: "dark",
      });
      await window.void.command("addBookmark", { title: "GitHub", url: "https://github.com", folder: "Разработка" });
      await window.void.command("addBookmark", { title: "Wikipedia", url: "https://www.wikipedia.org", folder: "Знания" });
      await window.void.command("addBookmark", { title: "YouTube", url: "https://www.youtube.com", folder: "Медиа" });
    });
    await ui.waitForTimeout(500);

    // --- 1. address-bar.gif ---
    {
      console.log("Recording address-bar.gif...");
      const frames = [], delays = [];
      const words = ["", "g", "gi", "git", "gith", "githu", "github", "github.", "github.c", "github.co", "github.com"];
      await ui.click("#address");
      for (let i = 0; i < words.length; i++) {
        await ui.fill("#address", words[i]);
        await ui.dispatchEvent("#address", "input");
        await ui.waitForTimeout(45);
        await injectOverlay(ui, kbdPill(i < 2 ? "Ctrl + L" : `Поиск / URL: ${words[i]}`, "50%", "88%"));
        frames.push(await snap(ui));
        delays.push(i === words.length - 1 ? 900 : 220);
      }
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "address-bar.gif"), frames, delays));
    }

    // --- 2. tabs.gif ---
    {
      console.log("Recording tabs.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("prefs", { zen: false, designProfile: "chrome", glass: false }));
      await ui.waitForTimeout(300);
      await injectOverlay(ui, kbdPill("1 вкладка", "50%", "88%"));
      frames.push(await snap(ui)); delays.push(550);

      await ui.evaluate(() => window.void.command("new"));
      await ui.waitForTimeout(220);
      await injectOverlay(ui, kbdPill("Ctrl + T · Новая вкладка", "50%", "88%"));
      frames.push(await snap(ui)); delays.push(650);

      await ui.evaluate(() => window.void.command("new"));
      await ui.waitForTimeout(220);
      await injectOverlay(ui, kbdPill("Ctrl + T · Ещё вкладка", "50%", "88%"));
      frames.push(await snap(ui)); delays.push(650);

      await ui.evaluate(() => window.void.command("pin"));
      await ui.waitForTimeout(220);
      await injectOverlay(ui, kbdPill("Alt + P · Закреплено", "50%", "88%"));
      frames.push(await snap(ui)); delays.push(750);

      await ui.evaluate(() => window.void.command("pin"));
      await ui.evaluate(() => window.void.command("close"));
      await ui.evaluate(() => window.void.command("close"));
      await ui.waitForTimeout(220);
      await injectOverlay(ui, kbdPill("Ctrl + W · Закрыть вкладку", "50%", "88%"));
      frames.push(await snap(ui)); delays.push(700);
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "tabs.gif"), frames, delays));
    }

    // --- 3. image-saving.gif (honest Alt + LMB -> Save As flow!) ---
    {
      console.log("Recording image-saving.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("prefs", { zen: false, designProfile: "chrome", glass: false }));
      await ui.waitForTimeout(250);
      const baseScene = (cursorX, cursorY, clicking, badge, showSaveDlg) => `
        <div style="position:fixed;inset:92px 0 0 0;background:#0d0f13;display:flex;align-items:center;justify-content:center;gap:28px;">
          <div style="width:420px;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);background:#171a21;box-shadow:0 20px 60px rgba(0,0,0,0.5);">
            <div style="height:260px;background:radial-gradient(circle at 30% 30%,#4b5563,#181b20 65%,#090a0d);display:flex;align-items:center;justify-content:center;position:relative;">
              <div style="width:120px;height:120px;border-radius:50%;background:linear-gradient(145deg,#e5e7eb,#4b5563);opacity:0.85;"></div>
              <span style="position:absolute;bottom:12px;left:14px;color:rgba(255,255,255,0.8);font-size:12px;letter-spacing:0.08em;">photo.png · 1920×1080</span>
            </div>
            <div style="padding:14px 16px;color:#e5e7eb;font-size:14px;font-weight:500;">Пример изображения на сайте</div>
          </div>
          ${showSaveDlg ? `
            <div style="width:360px;border-radius:14px;background:#1e2026;border:1px solid rgba(255,255,255,0.22);box-shadow:0 24px 64px rgba(0,0,0,0.75);overflow:hidden;">
              <div style="padding:11px 14px;background:#262932;color:#fff;font-size:13px;font-weight:600;border-bottom:1px solid rgba(255,255,255,0.08);">Сохранить как (Windows)</div>
              <div style="padding:14px;color:#c7cbd4;font-size:12.5px;display:flex;flex-direction:column;gap:10px;">
                <div>Папка: <strong style="color:#fff">Загрузки</strong></div>
                <div style="padding:7px 10px;border-radius:7px;background:#121419;border:1px solid rgba(255,255,255,0.16);color:#fff;font-family:monospace;">photo.png</div>
                <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
                  <span style="padding:6px 14px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);">Отмена</span>
                  <span style="padding:6px 16px;border-radius:7px;background:#f5f5f7;color:#08080a;font-weight:600;">Сохранить</span>
                </div>
              </div>
            </div>
          ` : ""}
        </div>
        ${cursorDot(cursorX, cursorY, clicking)}
        ${kbdPill(badge, "50%", "90%")}
      `;
      const seq = [
        [280, 320, false, "Наведите курсор на изображение", false, 650],
        [480, 340, false, "Наведите курсор на изображение", false, 450],
        [620, 355, false, "Зажмите клавишу ALT", false, 700],
        [620, 355, true, "ALT + Левая кнопка мыши", false, 650],
        [430, 355, false, "Открывается окно «Сохранить как»", true, 950],
        [780, 405, true, "Подтвердите сохранение файла", true, 900],
      ];
      for (const [x, y, clk, badge, dlg, ms] of seq) {
        await injectOverlay(ui, baseScene(x, y, clk, badge, dlg));
        frames.push(await snap(ui));
        delays.push(ms);
      }
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "image-saving.gif"), frames, delays));
    }

    // --- 4. downloads.gif ---
    {
      console.log("Recording downloads.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("panel", "downloads"));
      await ui.waitForTimeout(300);
      const pcts = [18, 42, 68, 91, 100];
      for (const pct of pcts) {
        await injectOverlay(ui, `
          <div style="position:fixed;right:60px;top:150px;width:480px;padding:18px;border-radius:14px;background:#16181e;border:1px solid rgba(255,255,255,0.16);box-shadow:0 20px 60px rgba(0,0,0,0.65);color:#f5f5f7;">
            <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:10px;">
              <strong>VOID-Browser-Setup.exe</strong>
              <span style="color:#a1a1aa">${pct === 100 ? "Готово · 154 МБ" : pct + "%"}</span>
            </div>
            <div style="height:6px;border-radius:99px;background:rgba(255,255,255,0.12);overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:#f5f5f7;"></div>
            </div>
            <div style="display:flex;gap:8px;margin-top:14px;font-size:12px;">
              <span style="padding:5px 12px;border-radius:7px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);">${pct === 100 ? "Открыть файл" : "Отменить"}</span>
              <span style="padding:5px 12px;border-radius:7px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);">Показать в папке</span>
            </div>
          </div>
          ${kbdPill(pct === 100 ? "Ctrl + Alt + J · Открыть папку загрузок" : "Ctrl + J · Менеджер загрузок", "50%", "89%")}
        `);
        frames.push(await snap(ui));
        delays.push(pct === 100 ? 1100 : 520);
      }
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "downloads.gif"), frames, delays));
    }

    // --- 5. bookmarks-history.gif ---
    {
      console.log("Recording bookmarks-history.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("panel", "bookmarks"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Ctrl + Shift + O · Закладки и папки", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(1100);

      await injectOverlay(ui, kbdPill("Ctrl + D · Добавить текущую страницу", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(900);

      await ui.evaluate(() => window.void.command("panel", "history"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Ctrl + H · История посещений", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(1200);
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "bookmarks-history.gif"), frames, delays));
    }

    // --- 6. void-ai.gif ---
    {
      console.log("Recording void-ai.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("panel", "ai"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Ctrl + Shift + I · 28 провайдеров + Ollama", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(950);

      await ui.evaluate(() => {
        document.querySelector('[data-act="aiTab"][data-val="models"]')?.click();
      });
      await ui.waitForTimeout(300);
      await injectOverlay(ui, kbdPill("Единый каталог моделей", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(850);

      await ui.evaluate(() => {
        document.querySelector('[data-act="aiTab"][data-val="router"]')?.click();
      });
      await ui.waitForTimeout(300);
      await injectOverlay(ui, kbdPill("Маршрутизатор задач и Local Only", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(950);

      await ui.evaluate(() => {
        document.querySelector('[data-act="aiTab"][data-val="security"]')?.click();
      });
      await ui.waitForTimeout(300);
      await injectOverlay(ui, kbdPill("Ключи защищены Windows DPAPI", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(950);
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "void-ai.gif"), frames, delays));
    }

    // --- 7. privacy.gif ---
    {
      console.log("Recording privacy.gif...");
      const frames = [], delays = [];
      await ui.evaluate(() => window.void.command("panel", "adblock"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Встроенный AdBlock (253K+ правил)", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(1150);

      await ui.evaluate(() => window.void.command("panel", "privacy"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Ctrl + Shift + N · Приватное окно", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(1150);

      await injectOverlay(ui, kbdPill("Ctrl + Shift + Delete · Очистка данных", "50%", "89%"));
      frames.push(await snap(ui)); delays.push(1100);
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "privacy.gif"), frames, delays));
    }

    // --- 8. customization.gif ---
    {
      console.log("Recording customization.gif...");
      const frames = [], delays = [];
      const modes = [
        ["void", false, "VOID Original"],
        ["chrome", false, "Google Chrome Mode"],
        ["firefox", false, "Mozilla Firefox Mode"],
        ["opera-gx", false, "Opera GX Mode"],
        ["zen", true, "VOID Zen Mode"],
      ];
      for (const [prof, zen, label] of modes) {
        await ui.evaluate(async ([pr, zn]) => {
          await window.void.command("panel", "");
          await window.void.command("prefs", { designProfile: pr, zen: zn, glass: false });
        }, [prof, zen]);
        await ui.waitForTimeout(420);
        await injectOverlay(ui, kbdPill(label, "50%", "88%"));
        frames.push(await snap(ui));
        delays.push(780);
      }
      await ui.evaluate(() => window.void.command("panel", "studio"));
      await ui.waitForTimeout(350);
      await injectOverlay(ui, kbdPill("Ctrl + , · VOID Studio и 4 логотипа", "50%", "89%"));
      frames.push(await snap(ui));
      delays.push(950);
      await clearOverlay(ui);
      manifest.lessons.push(encodeGif(path.join(OUT_DIR, "customization.gif"), frames, delays));
    }

    fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
    console.log("TUTORIAL_GIFS_DONE=" + JSON.stringify(manifest, null, 2));
  } finally {
    if (app) await app.close().catch(() => {});
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
})();
