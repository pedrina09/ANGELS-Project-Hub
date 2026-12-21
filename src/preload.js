
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("angelsDesktop", {
  version: () => ipcRenderer.invoke("angels:version"),
  checkForUpdates: () => ipcRenderer.invoke("angels:check-updates")
});
