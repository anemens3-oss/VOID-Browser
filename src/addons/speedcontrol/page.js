(() => {
  if (window.__voidSpeedBound) return;
  window.__voidSpeedBound = true;
  const showToast = (txt) => {
    let el = document.getElementById("void-speed-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "void-speed-toast";
      el.style.cssText = "position:fixed;top:18px;right:18px;z-index:2147483647;background:rgba(15,17,22,.88);color:#fff;padding:7px 14px;border-radius:99px;font:600 13px system-ui,sans-serif;pointer-events:none;transition:opacity .2s";
      document.body?.appendChild(el);
    }
    el.textContent = txt;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 1100);
  };
  window.addEventListener("keydown", (e) => {
    if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName) || e.target?.isContentEditable) return;
    const v = document.querySelector("video");
    if (!v) return;
    if (e.key === "]") { v.playbackRate = Math.min(4, Math.round((v.playbackRate + 0.25) * 100) / 100); showToast(v.playbackRate + "x"); }
    else if (e.key === "[") { v.playbackRate = Math.max(0.25, Math.round((v.playbackRate - 0.25) * 100) / 100); showToast(v.playbackRate + "x"); }
    else if (e.key === "\\") { v.playbackRate = 1; showToast("1.0x"); }
  });
})();
