const { contextBridge, ipcRenderer } = require("electron");
let keys = [];
function update(state) {
  keys = Object.values(state.prefs.keys);
  return state;
}
window.addEventListener("keydown", (e) => {
  if (e.target?.dataset?.bind || e.metaKey || e.altKey) return;
  if (e.target?.id === "address" && !document.getElementById("suggest")?.hidden && e.code === "Escape") return;
  let id = (e.ctrlKey ? "Ctrl+" : "") + (e.shiftKey ? "Shift+" : "") + e.code;
  if (keys.includes(id) || id === "Escape" || id === "F5") {
    e.preventDefault();
    ipcRenderer.send("ui-key", {
      type: "keyDown",
      control: e.ctrlKey,
      shift: e.shiftKey,
      code: e.code,
    });
  }
});
contextBridge.exposeInMainWorld("void", {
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
});
