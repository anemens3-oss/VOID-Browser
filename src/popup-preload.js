const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("voidPopup", {
  onInit: (fn) => ipcRenderer.on("popup-init", (_, payload) => fn(payload)),
  onMedia: (fn) => ipcRenderer.on("popup-media-state", (_, media) => fn(media)),
  action: (op, value) => ipcRenderer.invoke("popup-action", { op, value }),
  close: () => ipcRenderer.send("popup-close"),
  resize: (width, height) => ipcRenderer.send("popup-resize", { width, height }),
});
