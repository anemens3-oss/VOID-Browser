const { ipcRenderer } = require("electron");
if (process.isMainFrame) {
  let player, candidate, candidateTimer, candidateStarted = 0, timer, watch;
  const button = (direction) =>
    document.querySelector(
      ".ytp-" +
        direction +
        '-button:not([disabled]):not([aria-disabled=true]),[data-testid="control-button-' +
        (direction === "prev" ? "skip-back" : "skip-forward") +
        '"]:not([disabled])',
    );
  function send() {
    clearTimeout(timer);
    timer = null;
    if (
      !player?.isConnected ||
      player.ended ||
      (!player.currentSrc && !player.srcObject)
    ) {
      player = null;
      watch?.disconnect();
      ipcRenderer.send("media-update", null);
      return;
    }
    let m = navigator.mediaSession?.metadata;
    ipcRenderer.send("media-update", {
      playing: !player.paused,
      time: player.currentTime,
      duration: Number.isFinite(player.duration) ? player.duration : 0,
      title: (m?.title || (!/^https?:\/\//i.test(document.title) ? document.title : ""))?.slice(0, 160),
      artist: m?.artist?.slice(0, 120),
      artwork: m?.artwork?.map((x) => { try { return new URL(x.src, location.href); } catch { return null; } }).find((x) => x && (x.protocol === "https:" || x.origin === location.origin))?.href || "",
      prev: !!button("prev")?.offsetWidth,
      next: !!button("next")?.offsetWidth,
    });
  }
  const canRegister = (element) =>
    element?.isConnected && !element.paused && !element.ended &&
    !element.muted && element.volume > 0 && element.readyState >= 2 &&
    (element.currentSrc || element.srcObject);
  function register(element) {
    if (candidate !== element || !canRegister(element)) return;
    player = element;
    candidate = null;
    candidateTimer = null;
    if (!watch)
      watch = new MutationObserver(() => {
        if (player && !player.isConnected) send();
      });
    watch.observe(document, { subtree: true, childList: true });
    send();
  }
  for (const type of [
    "play",
    "playing",
    "pause",
    "timeupdate",
    "seeked",
    "ended",
    "emptied",
    "durationchange",
  ])
    document.addEventListener(
      type,
      (e) => {
        if (!(e.target instanceof HTMLMediaElement)) return;
        if (type === "play" || type === "playing") {
          if (e.target !== player && e.target !== candidate) {
            clearTimeout(candidateTimer);
            candidate = e.target;
            candidateStarted = performance.now();
            candidateTimer = setTimeout(() => register(e.target), 1100);
          }
        }
        if (type === "timeupdate" && e.target === candidate && performance.now() - candidateStarted >= 1100)
          register(e.target);
        if (e.target === candidate && ["pause", "ended", "emptied"].includes(type)) {
          clearTimeout(candidateTimer);
          candidateTimer = null;
          candidate = null;
        }
        if (e.target !== player) return;
        if (type === "timeupdate") {
          timer ??= setTimeout(send, 950);
        } else send();
      },
      true,
    );
  ipcRenderer.on("media-command", (_, op, value) => {
    if (!player) return;
    if (op === "toggle")
      player.paused ? player.play().catch(send) : player.pause();
    if ((op === "prev" || op === "next") && button(op)?.offsetWidth)
      button(op).click();
    if (
      op === "seek" &&
      Number.isFinite(value) &&
      Number.isFinite(player.duration)
    )
      player.currentTime = Math.max(0, Math.min(player.duration, value));
    send();
  });
}
