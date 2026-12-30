const { contextBridge, ipcRenderer } = require("electron");
window.addEventListener("error", event => {
  const node = event.target;
  if ((node?.tagName === "LINK" && node.rel === "stylesheet") || node?.tagName === "SCRIPT")
    ipcRenderer.send("startup-failed");
}, true);
let keys = [];
function update(state) {
  const p = state?.prefs || {};
  const list = [
    ...Object.values(p.keys || {}),
    ...Object.values(p.altKeys || {}),
    ...((p.customHotkeys || []).flatMap((x) => [x.shortcut, x.altShortcut])),
  ].filter(Boolean);
  keys = list;
  return state;
}
window.addEventListener("keydown", (e) => {
  if (e.target?.dataset?.bind || e.target?.dataset?.bindAlt || e.target?.dataset?.bindCustom) return;
  if (e.target?.id === "address" && !document.getElementById("suggest")?.hidden && e.code === "Escape") return;
  let id = (e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + (e.metaKey ? "Win+" : "") + e.code;
  if (id && (keys.includes(id) || id === "Escape" || id === "F5")) {
    e.preventDefault();
    ipcRenderer.send("ui-key", {
      type: "keyDown",
      control: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
      meta: e.metaKey,
      code: e.code,
    });
  }
});
contextBridge.exposeInMainWorld("void", {
  startupReady: () => ipcRenderer.invoke("startup-ready"),
  startupFailed: () => ipcRenderer.send("startup-failed"),
  command: async (name, value) => {
    let result = await ipcRenderer.invoke("command", name, value);
    return name === "state" ? update(result) : result;
  },
  onState: (fn) => {
    ipcRenderer.on("state", (_, s) => fn(update(s)));
  },
  onFocus: (fn) => {
    ipcRenderer.on("focus-address", () => fn());
  },
  onUiAction: (fn) => {
    ipcRenderer.on("ui-action", (_, payload) => fn(payload));
  },
  onPlaySound: (fn) => {
    ipcRenderer.on("play-sound", (_, name) => fn(name));
  },
  onAiLog: (fn) => {
    ipcRenderer.on("ai-log", (_, entry) => fn(entry));
  },
  onAiStream: (fn) => {
    ipcRenderer.on("ai-stream", (_, payload) => fn(payload));
  },
});
