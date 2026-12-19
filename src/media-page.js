/* VOID Media Session Bridge — intercepts BOTH main-world navigator.mediaSession action handlers
 * (via webFrame.executeJavaScript, respecting contextIsolation!) AND site player transport buttons
 * (YouTube, YouTube Music, Yandex Music, VK Music, Spotify, SoundCloud). */
const { ipcRenderer, webFrame } = require("electron");

if (process.isMainFrame) {
  // Enable clickable "Установить в VOID" button right inside Chrome Web Store detail pages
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
      // Replace the disabled "Установить" / "Add to Chrome" button with a clickable VOID install button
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
        orig.textContent = "Установить в VOID";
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
          b.textContent = already ? "Установлено ✓" : "Установлено в VOID ✓";
          b.style.background = "#15803d";
        } else {
          b.textContent = "Установить в VOID";
        }
      }
    });
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", enhanceCws);
    } else {
      enhanceCws();
    }
    const cwsObs = new MutationObserver(() => enhanceCws());
    cwsObs.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(enhanceCws, 1200);
  }

  let player = null;
  let candidate = null;
  let candidateTimer = null;
  let candidateStarted = 0;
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
    if (player?.isConnected && (player.currentSrc || player.srcObject)) return player;
    const all = [...document.querySelectorAll("video,audio")];
    return all.find((x) => !x.paused && !x.ended && (x.currentSrc || x.srcObject))
      || all.find((x) => x.readyState >= 1 && (x.currentSrc || x.srcObject))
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

  function send() {
    clearTimeout(timer);
    timer = null;
    const active = findActiveMedia();
    if (!active || active.ended) {
      player = null;
      watch?.disconnect();
      ipcRenderer.send("media-update", null);
      return;
    }
    player = active;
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
      prev: true,
      next: true,
    });
  }

  function canRegister(el) {
    return el?.isConnected && !el.paused && !el.ended &&
      !el.muted && el.volume > 0 && el.readyState >= 1 &&
      (el.currentSrc || el.srcObject);
  }

  function register(el) {
    if (candidate !== el || !canRegister(el)) return;
    player = el;
    candidate = null;
    candidateTimer = null;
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
        if (e.target !== player && e.target !== candidate) {
          clearTimeout(candidateTimer);
          candidate = e.target;
          candidateStarted = performance.now();
          candidateTimer = setTimeout(() => register(e.target), 400);
        }
      }
      if (type === "timeupdate" && e.target === candidate && performance.now() - candidateStarted >= 400) {
        register(e.target);
      }
      if (e.target === candidate && ["pause", "ended", "emptied"].includes(type)) {
        clearTimeout(candidateTimer);
        candidateTimer = null;
        candidate = null;
      }
      if (e.target !== player) return;
      if (type === "timeupdate") timer ??= setTimeout(send, 850);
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
