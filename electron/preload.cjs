const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  load: () => ipcRenderer.invoke("load"),
  save: (data) => ipcRenderer.invoke("save", data),
  notify: (body) => ipcRenderer.invoke("notify", body),
  fullscreen: () => ipcRenderer.invoke("fullscreen"),
  onPause: (callback) => {
    const listener = (_, time) => callback(time);
    ipcRenderer.on("pause", listener);
    return () => ipcRenderer.removeListener("pause", listener);
  },
});
