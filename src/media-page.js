/* P · A · E · S Media Session Bridge — intercepts BOTH main-world navigator.mediaSession action handlers
 * (via webFrame.executeJavaScript, respecting contextIsolation!) AND site player transport buttons
 * (YouTube, YouTube Music, Yandex Music, VK Music, Spotify, SoundCloud). */
const { ipcRenderer, webFrame } = require("electron");

if (process.isMainFrame) {
  // Enable clickable "Установить в P · A · E · S" button right inside Chrome Web Store detail pages
  if (/^(?:chromewebstore\.google\.com|chrome\.google\.com)$/i.test(location.hostname)) {
    const getCwsId = () => {
      const m = /\/detail\/[^?#]*\/([a-p]{32})(?:[/?#]|$)/i.exec(location.pathname);
      return m ? m[1] : "";
    };
    const enhanceCws = () => {
      const extId = getCwsId();
      if (!extId) return;
      // Hide the "Перейдите на браузер Chrome" nag banner safely
      for (const el of document.querySelectorAll("div, section")) {
        if (el.children.length <= 4 && el.textContent && el.textContent.includes("Чтобы устанавливать расширения и темы")) {
          if (el.offsetHeight > 0 && el.offsetHeight < 120) el.style.display = "none";
        }
      }
      // Replace the disabled "Установить" / "Add to Chrome" button with a clickable P · A · E · S install button
      const candidates = [...document.querySelectorAll("button[disabled]")].filter((b) => {
        const txt = (b.textContent || "").trim();
        return /^(Установить|Добавить в Chrome|Add to Chrome|Get)$/i.test(txt);
      });
      for (const orig of candidates) {
        if (orig.dataset.voidPatched) continue;
        orig.dataset.voidPatched = "1";
        orig.disabled = false;
        orig.removeAttribute("disabled");
        orig.removeAttribute("aria-disabled");
        orig.style.cssText = "background:#0b57d0 !important;color:#fff !important;cursor:pointer !important;opacity:1 !important;pointer-events:auto !important;border-radius:999px !important;padding:0 22px !important;height:40px !important;font-weight:600 !important;font-size:14px !important;border:0 !important;";
        orig.textContent = "Установить в P · A · E · S";
        orig.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          orig.textContent = "Загрузка…";
          ipcRenderer.send("cws-page-install", extId);
        }, true);
      }
    };
    ipcRenderer.on("cws-install-done", (_, ok, already) => {
      for (const b of document.querySelectorAll("button[data-void-patched]")) {
        if (ok) {
          b.textContent = already ? "Установлено ✓" : "Установлено в P · A · E · S ✓";
          b.style.background = "#15803d";
        } else {
          b.textContent = "Установить в P · A · E · S";
        }
      }
    });
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", enhanceCws, { once: true });
    } else {
      enhanceCws();
    }
    let cwsRaf = 0;
    const cwsObs = new MutationObserver(() => {
      if (cwsRaf) return;
      cwsRaf = requestAnimationFrame(() => { cwsRaf = 0; enhanceCws(); });
    });
    cwsObs.observe(document.documentElement, { childList: true, subtree: true });
  }

  let player = null;
  let timer = null;
  let watch = null;

  // Inject main-world MediaSession hook so previoustrack/nexttrack/play/pause/seekto set by
  // YouTube Music, Yandex Music, Spotify, VK, SoundCloud, etc. are genuinely callable!
  try {
    webFrame.executeJavaScript(`(() => {
      if (window.__voidMsHooked) return;
      window.__voidMsHooked = true;
      const handlers = (window.__voidMsHandlers = {});
      const ms = navigator.mediaSession;
      if (ms && typeof ms.setActionHandler === "function") {
        const orig = ms.setActionHandler.bind(ms);
        ms.setActionHandler = function (action, fn) {
          handlers[action] = fn || null;
          return orig(action, fn);
        };
      }
      window.addEventListener("void-media-exec", (ev) => {
        const { op, value } = ev.detail || {};
        const h = handlers[op];
        if (typeof h === "function") {
          try {
            if (op === "seekto") h({ action: "seekto", seekTime: value, fastSeek: false });
            else h({ action: op });
          } catch {}
        }
      });
    })();`).catch(() => {});
  } catch {}

  const PREV_SELECTORS = [
    "ytmusic-player-bar .previous-button",
    ".ytp-prev-button",
    "[data-testid='control-button-skip-back']",
    "[data-test-id='PREV_BTN']",
    ".player-controls__btn_prev",
    ".audio_page_player_prev",
    ".skipControl__previous",
    "button[aria-label*='Предыдущ' i]",
    "button[aria-label*='Previous' i]",
    "button[title*='Предыдущ' i]",
    "button[title*='Previous' i]",
  ];
  const NEXT_SELECTORS = [
    "ytmusic-player-bar .next-button",
    ".ytp-next-button",
    "[data-testid='control-button-skip-forward']",
    "[data-test-id='NEXT_BTN']",
    ".player-controls__btn_next",
    ".audio_page_player_next",
    ".skipControl__next",
    "button[aria-label*='Следующ' i]",
    "button[aria-label*='Next' i]",
    "button[title*='Следующ' i]",
    "button[title*='Next' i]",
  ];
  const TOGGLE_SELECTORS = [
    "ytmusic-player-bar #play-pause-button",
    ".ytp-play-button",
    "[data-testid='control-button-playpause']",
    "[data-test-id='PLAY_BTN']",
    "[data-test-id='PAUSE_BTN']",
    ".player-controls__btn_play",
    ".audio_page_player_play",
    ".playControl",
  ];

  function findButton(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && !el.disabled && el.getAttribute("aria-disabled") !== "true") {
        return el;
      }
    }
    return null;
  }

  function findActiveMedia() {
    if (player?.isConnected && !player.ended && (player.currentSrc || player.srcObject)) return player;
    const all = [...document.querySelectorAll("video,audio")];
    return all.find((x) => !x.paused && !x.ended && (x.currentSrc || x.srcObject))
      || all.find((x) => !x.ended && x.readyState >= 1 && (x.currentSrc || x.srcObject))
      || null;
  }

  async function invokeMainHandler(op, value) {
    try {
      return await webFrame.executeJavaScript(`(() => {
        const h = window.__voidMsHandlers && window.__voidMsHandlers[${JSON.stringify(op)}];
        if (typeof h === "function") {
          h(${op === "seekto" ? `{ action: "seekto", seekTime: ${Number(value) || 0}, fastSeek: false }` : `{ action: ${JSON.stringify(op)} }`});
          return true;
        }
        return false;
      })()`);
    } catch {
      return false;
    }
  }

  let lastSent = 0, sendGeneration = 0;
  async function send() {
    const generation = ++sendGeneration;
    clearTimeout(timer);
    timer = null;
    lastSent = Date.now();
    const active = findActiveMedia();
    if (!active || active.ended) {
      player = null;
      watch?.disconnect();
      ipcRenderer.send("media-update", null);
      return;
    }
    player = active;
    const [prevHandler, nextHandler] = await Promise.all([hasHandler("previoustrack"), hasHandler("nexttrack")]);
    if (generation !== sendGeneration || !player?.isConnected) return;
    const m = navigator.mediaSession?.metadata;
    const host = location.hostname.replace(/^www\./i, "");
    const title = (m?.title || (!/^https?:\/\//i.test(document.title) ? document.title : host) || host).slice(0, 160);
    ipcRenderer.send("media-update", {
      playing: !player.paused,
      time: player.currentTime || 0,
      duration: Number.isFinite(player.duration) ? player.duration : 0,
      volume: Number.isFinite(player.volume) ? Math.round(player.volume * 100) / 100 : 1,
      muted: !!player.muted,
      title,
      artist: (m?.artist || host).slice(0, 120),
      artwork: m?.artwork?.map((x) => { try { return new URL(x.src, location.href); } catch { return null; } }).find((x) => x && (x.protocol === "https:" || x.origin === location.origin))?.href || "",
      prev: !!findButton(PREV_SELECTORS) || prevHandler,
      next: !!findButton(NEXT_SELECTORS) || nextHandler,
    });
  }
  async function hasHandler(action) {
    try { return await webFrame.executeJavaScript(`typeof window.__voidMsHandlers?.[${JSON.stringify(action)}] === "function"`); }
    catch { return false; }
  }
  function register(el) {
    if (!el?.isConnected || el.ended || !(el.currentSrc || el.srcObject)) return;
    player = el;
    if (!watch) {
      watch = new MutationObserver(() => {
        if (player && !player.isConnected) send();
      });
    }
    watch.observe(document, { subtree: true, childList: true });
    send();
  }

  for (const type of ["play", "playing", "pause", "timeupdate", "seeked", "ended", "emptied", "durationchange", "volumechange"]) {
    document.addEventListener(type, (e) => {
      if (!(e.target instanceof HTMLMediaElement)) return;
      if (type === "play" || type === "playing") {
        if (e.target !== player) register(e.target);
      }
      if (e.target !== player) return;
      if (type === "timeupdate") timer ??= setTimeout(send, Math.max(100, 1500 - (Date.now() - lastSent)));
      else send();
    }, true);
  }

  async function triggerSkip(dir) {
    const action = dir === "prev" ? "previoustrack" : "nexttrack";
    // 1. Main-world MediaSession handler (works on YouTube Music, Yandex Music, Spotify, SoundCloud, etc.!)
    if (await invokeMainHandler(action)) return true;
    // 2. Direct player button click
    const btn = findButton(dir === "prev" ? PREV_SELECTORS : NEXT_SELECTORS);
    if (btn) { btn.click(); return true; }
    // 3. YouTube / YouTube Music keyboard fallback
    if (/youtube\.com$/i.test(location.hostname)) {
      const code = dir === "prev" ? "KeyP" : "KeyN";
      const key = dir === "prev" ? "P" : "N";
      document.dispatchEvent(new KeyboardEvent("keydown", { key, code, shiftKey: true, bubbles: true }));
      return true;
    }
    // 4. Restart track fallback for prev
    if (dir === "prev" && player) {
      player.currentTime = 0;
      return true;
    }
    return false;
  }

  ipcRenderer.on("media-command", async (_, op, value) => {
    const active = findActiveMedia();
    if (op === "unmute") { if (active) active.muted = false; send(); return; }
    if (op === "pause") {
      if (active && !active.paused && !(await invokeMainHandler("pause"))) active.pause();
      send();
      return;
    }
    if (op === "toggle") {
      if (active) {
        if (active.paused) {
          if (!(await invokeMainHandler("play"))) active.play().catch(() => findButton(TOGGLE_SELECTORS)?.click());
        } else {
          if (!(await invokeMainHandler("pause"))) active.pause();
        }
      } else {
        findButton(TOGGLE_SELECTORS)?.click();
      }
      setTimeout(send, 120);
      return;
    }
    if (op === "prev" || op === "next") {
      await triggerSkip(op);
      setTimeout(send, 180);
      setTimeout(send, 600);
      return;
    }
    if (!active) return;
    if (op === "seek" && Number.isFinite(value)) {
      const target = Math.max(0, Number.isFinite(active.duration) ? Math.min(active.duration, value) : value);
      if (!(await invokeMainHandler("seekto", target))) active.currentTime = target;
    }
    if (op === "volume" && Number.isFinite(value)) {
      active.volume = Math.max(0, Math.min(1, value));
      if (value > 0 && active.muted) active.muted = false;
    }
    if (op === "pip" && active.tagName === "VIDEO") {
      try {
        if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
        else active.requestPictureInPicture().catch(() => {});
      } catch {}
    }
    send();
  });
}

// --- P · A · E · S Web Tools & Super Drag & Drop (inlined for sandbox:true compatibility) ---
if (process.isMainFrame && /^https?:$/i.test(location.protocol)) {
  let wtCfg = {
    autoCopySelection: false,
    middleClickPaste: false,
    altClickSaveImage: true,
    videoToolbar: true,
    siteDarkMode: false,
    siteDarkIntensity: 85,
    siteDarkExclude: "",
    eyeCareMode: false,
    eyeCareStrength: 28,
    superDrag: false,
    superDragLinkDir: "right",
    superDragTextDir: "left",
    superDragImgAction: "open",
  };
  const wtIsExcluded = (hostList) => {
    const host = location.hostname.toLowerCase();
    return String(hostList || "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
      .some((d) => host === d || host.endsWith("." + d));
  };
  const wtApplyFilters = () => {
    let darkEl = document.getElementById("void-site-dark-style");
    if (wtCfg.siteDarkMode && !wtIsExcluded(wtCfg.siteDarkExclude)) {
      const pct = Math.max(20, Math.min(100, Number(wtCfg.siteDarkIntensity) || 85)) / 100;
      const css = `html{filter:invert(${pct}) hue-rotate(180deg)!important;background:#111!important}img,video,picture,canvas,iframe,[style*="background-image"]:not(html):not(body){filter:invert(1) hue-rotate(180deg)!important}`;
      if (!darkEl) {
        darkEl = document.createElement("style");
        darkEl.id = "void-site-dark-style";
        (document.head || document.documentElement).appendChild(darkEl);
      }
      darkEl.textContent = css;
    } else if (darkEl) darkEl.remove();

    let eyeEl = document.getElementById("void-eyecare-overlay");
    if (wtCfg.eyeCareMode) {
      const alpha = Math.max(5, Math.min(70, Number(wtCfg.eyeCareStrength) || 28)) / 100;
      if (!eyeEl) {
        eyeEl = document.createElement("div");
        eyeEl.id = "void-eyecare-overlay";
        eyeEl.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;mix-blend-mode:multiply;";
        (document.documentElement || document.body).appendChild(eyeEl);
      }
      eyeEl.style.background = `rgba(255, 196, 118, ${alpha})`;
    } else if (eyeEl) eyeEl.remove();
  };
  ipcRenderer.on("void-page-config", (_, nextCfg) => {
    if (nextCfg && typeof nextCfg === "object") { wtCfg = { ...wtCfg, ...nextCfg }; wtApplyFilters(); }
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { ipcRenderer.send("page-tool-ready"); wtApplyFilters(); }, { once: true });
  } else {
    ipcRenderer.send("page-tool-ready");
    wtApplyFilters();
  }
  let wtLastCopied = "";
  const wtAutoCopy = (ev) => {
    if (!wtCfg.autoCopySelection) return;
    const t = ev.target;
    if (t && (t.type === "password" || t.autocomplete === "current-password" || t.autocomplete === "new-password")) return;
    const sel = String(window.getSelection?.() || "").trim();
    if (!sel || sel === wtLastCopied || sel.length > 50000) return;
    wtLastCopied = sel;
    ipcRenderer.send("page-tool", { op: "copy", text: sel });
  };
  document.addEventListener("mouseup", wtAutoCopy, true);
  document.addEventListener("keyup", (e) => { if (e.shiftKey && e.key.startsWith("Arrow")) wtAutoCopy(e); }, true);
  document.addEventListener("auxclick", (e) => {
    if (!wtCfg.middleClickPaste || e.button !== 1) return;
    const el = e.target?.closest?.("input, textarea, [contenteditable='true'], [contenteditable='']");
    if (!el || el.readOnly || el.disabled) return;
    if (el.tagName === "INPUT" && ["button", "submit", "checkbox", "radio", "file", "image", "range"].includes(el.type)) return;
    e.preventDefault(); el.focus();
    ipcRenderer.send("page-tool", { op: "paste" });
  }, true);
  let wtHoverImg = "";
  const wtFindImageAt = (target, x, y) => {
    const direct = target?.closest?.("img");
    if (direct?.currentSrc || direct?.src) return direct;
    if (typeof document.elementsFromPoint === "function" && Number.isFinite(x) && Number.isFinite(y)) {
      const stack = document.elementsFromPoint(x, y);
      for (const el of stack) {
        if (el.tagName === "IMG" && (el.currentSrc || el.src)) return el;
        const inner = el.querySelector?.("img");
        if (inner && (inner.currentSrc || inner.src)) {
          const r = inner.getBoundingClientRect();
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return inner;
        }
      }
    }
    return null;
  };
  document.addEventListener("pointermove", (e) => {
    const img = wtFindImageAt(e.target, e.clientX, e.clientY);
    if (img) wtHoverImg = img.currentSrc || img.src || "";
  }, { passive: true, capture: true });
  document.addEventListener("click", (e) => {
    if (!wtCfg.altClickSaveImage || !e.altKey || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const img = wtFindImageAt(e.target, e.clientX, e.clientY);
    if (!img) return;
    const src = img.currentSrc || img.src || "";
    if (!src) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    ipcRenderer.send("page-tool", { op: "altSaveImage", url: src, alt: String(img.alt || "").slice(0, 120) });
  }, true);
  ipcRenderer.on("void-request-save-image", () => {
    const src = wtHoverImg || document.querySelector("img[src]")?.currentSrc || document.querySelector("img[src]")?.src || "";
    ipcRenderer.send("page-tool", { op: "altSaveImage", url: src, alt: "" });
  });
  let wtDrag = null;
  document.addEventListener("dragstart", (e) => {
    if (!wtCfg.superDrag) { wtDrag = null; return; }
    const link = e.target?.closest?.("a[href]");
    const img = e.target?.closest?.("img");
    const sel = String(window.getSelection?.() || "").trim();
    const imgSrc = img?.currentSrc || img?.src || "";
    if (link && /^https?:\/\//i.test(link.href)) wtDrag = { kind: "link", val: link.href, x: e.clientX, y: e.clientY };
    else if (img && /^https?:\/\//i.test(imgSrc)) wtDrag = { kind: "image", val: imgSrc, x: e.clientX, y: e.clientY };
    else if (sel && sel.length <= 300) wtDrag = { kind: "text", val: sel, x: e.clientX, y: e.clientY };
    else wtDrag = null;
  }, true);
  document.addEventListener("dragend", (e) => {
    if (!wtCfg.superDrag || !wtDrag) return;
    const d = wtDrag; wtDrag = null;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) < 42) return;
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    if (d.kind === "link" && dir === (wtCfg.superDragLinkDir || "right")) ipcRenderer.send("page-tool", { op: "openBgTab", url: d.val });
    else if (d.kind === "text" && dir === (wtCfg.superDragTextDir || "left")) ipcRenderer.send("page-tool", { op: "search", text: d.val });
    else if (d.kind === "image") {
      const act = wtCfg.superDragImgAction || "open";
      if (act === "save") ipcRenderer.send("page-tool", { op: "download", url: d.val });
      else if (act === "copy") ipcRenderer.send("page-tool", { op: "copy", text: d.val });
      else ipcRenderer.send("page-tool", { op: "openBgTab", url: d.val });
    }
  }, true);
  let wtVBar = null, wtVideo = null, wtHideTimer = null;
  const wtEnsureVBar = () => {
    if (wtVBar?.isConnected) return wtVBar;
    wtVBar = document.createElement("div");
    wtVBar.id = "void-video-toolbar";
    wtVBar.style.cssText = "position:fixed;z-index:2147483645;display:none;align-items:center;gap:4px;padding:4px 6px;border-radius:10px;background:rgba(16,18,24,0.86);backdrop-filter:blur(10px);color:#f3f4f8;font:600 11px/1 Segoe UI,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.14);user-select:none;";
    const mkBtn = (label, title, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label; b.title = title;
      b.style.cssText = "background:rgba(255,255,255,0.08);color:#fff;border:0;border-radius:6px;padding:4px 7px;font:600 11px Segoe UI,sans-serif;cursor:pointer;";
      b.onmouseenter = () => { b.style.background = "rgba(138,164,255,0.32)"; };
      b.onmouseleave = () => { b.style.background = "rgba(255,255,255,0.08)"; };
      b.onclick = (ev) => { ev.stopPropagation(); ev.preventDefault(); fn(); };
      return b;
    };
    const speedBtn = mkBtn("1×", "Скорость видео", () => {
      if (!wtVideo) return;
      const steps = [0.75, 1, 1.25, 1.5, 2];
      const next = steps[(steps.indexOf(wtVideo.playbackRate) + 1) % steps.length] || 1;
      wtVideo.playbackRate = next; speedBtn.textContent = next + "×";
    });
    const pipBtn = mkBtn("PiP", "Картинка в картинке", () => {
      if (!wtVideo) return;
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
      else wtVideo.requestPictureInPicture?.().catch(() => {});
    });
    const fsBtn = mkBtn("⛶", "Полный экран", () => {
      if (!wtVideo) return;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else wtVideo.requestFullscreen?.().catch(() => {});
    });
    const dlBtn = mkBtn("↓", "Скачать прямое видео", () => {
      const src = wtVideo?.currentSrc || wtVideo?.src || "";
      if (/^https?:\/\//i.test(src) && !/googlevideo\.com/i.test(src)) ipcRenderer.send("page-tool", { op: "download", url: src });
    });
    dlBtn.dataset.role = "dl";
    wtVBar.append(speedBtn, pipBtn, fsBtn, dlBtn);
    wtVBar.onmouseenter = () => clearTimeout(wtHideTimer);
    wtVBar.onmouseleave = () => { wtHideTimer = setTimeout(() => { if (wtVBar) wtVBar.style.display = "none"; }, 600); };
    document.documentElement.appendChild(wtVBar);
    return wtVBar;
  };
  document.addEventListener("mousemove", (e) => {
    if (!wtCfg.videoToolbar) { if (wtVBar) wtVBar.style.display = "none"; return; }
    const v = e.target?.closest?.("video");
    if (!v) return;
    const r = v.getBoundingClientRect();
    if (r.width < 180 || r.height < 100) return;
    wtVideo = v;
    const bar = wtEnsureVBar();
    clearTimeout(wtHideTimer);
    const dlBtn = bar.querySelector('[data-role="dl"]');
    const directSrc = v.currentSrc || v.src || "";
    if (dlBtn) dlBtn.style.display = /^https?:\/\//i.test(directSrc) && !directSrc.startsWith("blob:") && !/googlevideo\.com/i.test(directSrc) ? "inline-block" : "none";
    if (bar.firstChild) bar.firstChild.textContent = (v.playbackRate || 1) + "×";
    bar.style.display = "flex";
    bar.style.top = Math.max(8, Math.round(r.top + 8)) + "px";
    bar.style.left = Math.max(8, Math.round(r.right - 165)) + "px";
  }, { passive: true });
}
